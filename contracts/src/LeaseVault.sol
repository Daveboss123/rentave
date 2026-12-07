// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC2771Context} from "@openzeppelin/contracts/metatx/ERC2771Context.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {ITusd8} from "./interfaces/ITusd8.sol";

/// @notice Fixed-payee tUSD8 leases. Only the reserve and contested deductions stay in custody.
/// @dev There is no admin, rescue, upgrade, arbitrary call or allowance-based spending path.
contract LeaseVault is ERC2771Context, EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    enum Status {
        Proposed,
        Active,
        Ending,
        Disputed,
        Closed,
        Cancelled
    }
    enum PeriodState {
        Upcoming,
        Due,
        Overdue,
        Paid,
        CoveredByReserve
    }
    enum Resolution {
        ZeroDeductions,
        Accepted,
        TenantSilent,
        AgreedSplit,
        DisputeTimeout,
        LandlordSilent
    }

    struct CreateParams {
        address tenant;
        address inviteSigner;
        address payout;
        uint128 rent;
        uint128 reserveTarget;
        uint32 period;
        uint16 numPeriods;
        uint32 grace;
        uint32 cureWindow;
        uint32 claimWindow;
        uint32 responseWindow;
        uint32 hardTimeout;
        bytes32 termsHash;
    }

    struct Lease {
        address landlord;
        address tenant;
        address inviteSigner;
        address payout;
        uint128 rent;
        uint128 reserveTarget;
        uint128 reserveHeld;
        uint128 contested;
        uint40 start;
        uint32 period;
        uint16 numPeriods;
        uint32 grace;
        uint32 cureWindow;
        uint32 claimWindow;
        uint32 responseWindow;
        uint32 hardTimeout;
        uint40 cureDeadline;
        uint40 moveOutAt;
        bytes32 termsHash;
        Status status;
    }

    struct Proposal {
        uint128 amount;
        bytes32 itemsHash;
        uint40 respondBy;
    }

    struct Dispute {
        uint128 tenantConceded;
        uint40 hardDeadline;
        uint128 proposedLandlordShare;
        address proposer;
        bytes32 counterItemsHash;
    }

    struct Authorization {
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    bytes32 private constant INVITE_CLAIM_TYPEHASH = keccak256("InviteClaim(uint256 leaseId,address tenant)");
    ITusd8 public immutable TOKEN;
    uint256 public leaseCount;

    mapping(uint256 => Lease) private _leases;
    mapping(address => uint256[]) private _landlordLeases;
    mapping(address => uint256[]) private _tenantLeases;
    mapping(uint256 => bool) private _moveOutRecorded;
    mapping(uint256 => uint256) public paidBitmap;
    mapping(uint256 => uint256) public coveredBitmap;
    mapping(uint256 => Proposal) public proposals;
    mapping(uint256 => Dispute) public disputes;
    mapping(uint256 => bytes32) public moveOutChecklistHash;

    error LeaseNotFound();
    error NotLandlord();
    error NotTenant();
    error NotParty();
    error WrongStatus();
    error OutOfBounds();
    error PeriodAlreadySettled();
    error TooEarly();
    error TooLate();
    error InsufficientReserve();
    error AmountExceedsReserve();
    error BadNonce();
    error BadInviteSignature();
    error WindowNotElapsed();
    error NoDefault();
    error ChecklistAlreadyRecorded();
    error MissingItemsHash();
    error ProposalAlreadyExists();
    error NoProposal();
    error AmountExceedsProposal();
    error NoSplitProposal();
    error NotOtherParty();
    error SplitDoesNotMatch();
    error UnexpectedTokenAmount();

    event LeaseCreated(
        uint256 indexed leaseId,
        address indexed landlord,
        address indexed tenant,
        address inviteSigner,
        address payout,
        uint128 rent,
        uint128 reserveTarget,
        bytes32 termsHash
    );
    event LeaseCancelled(uint256 indexed leaseId, address indexed landlord);
    event LeaseAccepted(uint256 indexed leaseId, address indexed tenant, uint40 start, uint128 reserveHeld);
    event RentPaid(
        uint256 indexed leaseId, uint16 indexed period, address indexed tenant, address payout, uint128 amount
    );
    event RentClaimedFromReserve(
        uint256 indexed leaseId,
        uint16 indexed period,
        address indexed landlord,
        address payout,
        uint128 amount,
        uint128 reserveHeld,
        uint40 cureDeadline
    );
    event ReserveToppedUp(
        uint256 indexed leaseId,
        address indexed tenant,
        uint128 amount,
        uint128 reserveHeld,
        uint40 cureDeadline
    );
    event DefaultTerminated(
        uint256 indexed leaseId, address indexed landlord, uint40 moveOutAt, uint128 reserveHeld
    );
    event MoveOutStarted(
        uint256 indexed leaseId, address indexed landlord, uint40 moveOutAt, bytes32 checklistHash
    );
    event DeductionsProposed(
        uint256 indexed leaseId, address indexed landlord, uint128 amount, bytes32 itemsHash, uint40 respondBy
    );
    event DeductionsDisputed(
        uint256 indexed leaseId,
        address indexed tenant,
        address payout,
        uint128 landlordPaid,
        uint128 tenantReturned,
        uint128 contested,
        bytes32 counterItemsHash,
        uint40 hardDeadline
    );
    event SplitProposed(uint256 indexed leaseId, address indexed proposer, uint128 landlordShare);
    event SplitAgreed(
        uint256 indexed leaseId, address indexed confirmedBy, uint128 landlordShare, uint128 tenantShare
    );
    /// @dev Tracks this final payout, not amounts already transferred by `counterDeductions`.
    event SettlementFinalized(
        uint256 indexed leaseId,
        address indexed payout,
        address indexed tenant,
        uint128 landlordPaid,
        uint128 tenantReturned,
        Resolution resolution
    );
    event ReserveReleased(uint256 indexed leaseId, address indexed tenant, uint128 amount);

    constructor(ITusd8 token_, address forwarder_) ERC2771Context(forwarder_) EIP712("LeaseVault", "1") {
        if (address(token_).code.length == 0 || forwarder_.code.length == 0) revert OutOfBounds();
        TOKEN = token_;
    }

    function createLease(CreateParams calldata p) external nonReentrant returns (uint256 id) {
        if (
            (p.tenant == address(0)) == (p.inviteSigner == address(0)) || p.tenant == address(this)
                || p.payout == address(0) || p.payout == address(this) || p.termsHash == bytes32(0)
                || p.rent == 0 || p.reserveTarget < p.rent || p.reserveTarget > uint256(p.rent) * 3
                || p.numPeriods == 0 || p.numPeriods > 36 || p.period < 1 minutes || p.grace > p.period
                || !_within(p.cureWindow, 60 days) || !_within(p.claimWindow, 60 days)
                || !_within(p.responseWindow, 60 days) || !_within(p.hardTimeout, 90 days)
        ) revert OutOfBounds();

        id = ++leaseCount;
        address landlord = _msgSender();
        Lease storage l = _leases[id];
        l.landlord = landlord;
        l.tenant = p.tenant;
        l.inviteSigner = p.inviteSigner;
        l.payout = p.payout;
        l.rent = p.rent;
        l.reserveTarget = p.reserveTarget;
        l.period = p.period;
        l.numPeriods = p.numPeriods;
        l.grace = p.grace;
        l.cureWindow = p.cureWindow;
        l.claimWindow = p.claimWindow;
        l.responseWindow = p.responseWindow;
        l.hardTimeout = p.hardTimeout;
        l.termsHash = p.termsHash;
        _landlordLeases[landlord].push(id);
        emit LeaseCreated(
            id, landlord, p.tenant, p.inviteSigner, p.payout, p.rent, p.reserveTarget, p.termsHash
        );
    }

    function cancelLease(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Proposed);
        _checkLandlord(l);
        l.status = Status.Cancelled;
        emit LeaseCancelled(id, l.landlord);
    }

    /// @notice Pull exactly the reserve plus the first rent, once, for the signed terms.
    function acceptLease(
        uint256 id,
        address tenant,
        bytes calldata inviteSig,
        bytes32 salt,
        uint256 validAfter,
        uint256 validBefore,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Proposed);
        if (tenant == address(0) || tenant == address(this)) revert OutOfBounds();
        if (l.inviteSigner == address(0)) {
            if (tenant != l.tenant) revert NotTenant();
        } else {
            (address signer, ECDSA.RecoverError err,) =
                ECDSA.tryRecover(inviteClaimDigest(id, tenant), inviteSig);
            if (err != ECDSA.RecoverError.NoError || signer != l.inviteSigner) revert BadInviteSignature();
        }

        l.tenant = tenant;
        l.start = block.timestamp.toUint40();
        l.reserveHeld = l.reserveTarget;
        l.status = Status.Active;
        paidBitmap[id] = 1;
        _tenantLeases[tenant].push(id);

        _receive(
            tenant,
            uint256(l.reserveTarget) + l.rent,
            _acceptNonce(id, l.termsHash, salt),
            Authorization({validAfter: validAfter, validBefore: validBefore, v: v, r: r, s: s})
        );
        _pay(l.payout, l.rent);
        emit LeaseAccepted(id, tenant, l.start, l.reserveHeld);
        emit RentPaid(id, 0, tenant, l.payout, l.rent);
    }

    function payRent(
        uint256 id,
        uint16 period,
        bytes32 salt,
        uint256 validAfter,
        uint256 validBefore,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Active);
        uint256 bit = _unsettledBit(id, l, period);
        // Period 0 is marked paid on acceptance, so an unsettled period is never zero.
        if (block.timestamp < _dueAt(l, period - 1)) revert TooEarly();

        paidBitmap[id] |= bit;
        _receive(
            l.tenant,
            l.rent,
            rentNonce(id, period, salt),
            Authorization({validAfter: validAfter, validBefore: validBefore, v: v, r: r, s: s})
        );
        _pay(l.payout, l.rent);
        emit RentPaid(id, period, l.tenant, l.payout, l.rent);
    }

    function claimMissedRent(uint256 id, uint16 period) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Active);
        _checkLandlord(l);
        uint256 bit = _unsettledBit(id, l, period);
        if (block.timestamp < _dueAt(l, period) + l.grace) revert TooEarly();
        if (l.reserveHeld < l.rent) revert InsufficientReserve();

        coveredBitmap[id] |= bit;
        l.reserveHeld -= l.rent;
        if (l.cureDeadline == 0) l.cureDeadline = (block.timestamp + l.cureWindow).toUint40();

        _pay(l.payout, l.rent);
        emit RentClaimedFromReserve(id, period, l.landlord, l.payout, l.rent, l.reserveHeld, l.cureDeadline);
    }

    function topUpReserve(
        uint256 id,
        uint128 amount,
        bytes32 salt,
        uint256 validAfter,
        uint256 validBefore,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Active);
        if (amount == 0) revert OutOfBounds();
        if (amount > l.reserveTarget - l.reserveHeld) revert AmountExceedsReserve();

        l.reserveHeld += amount;
        if (l.reserveHeld == l.reserveTarget) l.cureDeadline = 0;
        _receive(
            l.tenant,
            amount,
            topUpNonce(id, amount, salt),
            Authorization({validAfter: validAfter, validBefore: validBefore, v: v, r: r, s: s})
        );
        emit ReserveToppedUp(id, l.tenant, amount, l.reserveHeld, l.cureDeadline);
    }

    function terminateForDefault(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Active);
        _checkLandlord(l);
        bool cureExpired =
            l.cureDeadline != 0 && block.timestamp > l.cureDeadline && l.reserveHeld < l.reserveTarget;
        if (!cureExpired && !_hasUncoveredArrears(id, l)) revert NoDefault();

        _beginMoveOut(l);
        emit DefaultTerminated(id, l.landlord, l.moveOutAt, l.reserveHeld);
    }

    function startMoveOut(uint256 id, bytes32 checklistHash) external nonReentrant {
        Lease storage l = _lease(id);
        _checkLandlord(l);
        if (l.status == Status.Active) {
            if (block.timestamp < _endAt(l)) revert TooEarly();
            _beginMoveOut(l);
        } else if (l.status == Status.Ending) {
            if (block.timestamp > _claimDeadline(l)) revert TooLate();
        } else {
            revert WrongStatus();
        }
        if (_moveOutRecorded[id]) revert ChecklistAlreadyRecorded();
        _moveOutRecorded[id] = true;
        moveOutChecklistHash[id] = checklistHash;
        emit MoveOutStarted(id, l.landlord, l.moveOutAt, checklistHash);
    }

    function proposeDeductions(uint256 id, uint128 amount, bytes32 itemsHash) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Ending);
        _checkLandlord(l);
        if (block.timestamp > _claimDeadline(l)) revert TooLate();
        if (proposals[id].respondBy != 0) revert ProposalAlreadyExists();
        if (amount > l.reserveHeld) revert AmountExceedsReserve();
        if (amount != 0 && itemsHash == bytes32(0)) revert MissingItemsHash();

        uint40 respondBy = (block.timestamp + l.responseWindow).toUint40();
        proposals[id] = Proposal({amount: amount, itemsHash: itemsHash, respondBy: respondBy});
        emit DeductionsProposed(id, l.landlord, amount, itemsHash, respondBy);
        if (amount == 0) _close(id, l, 0, Resolution.ZeroDeductions);
    }

    function acceptDeductions(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Ending);
        _checkTenant(l);
        Proposal storage p = _openProposal(id);
        _close(id, l, p.amount, Resolution.Accepted);
    }

    function counterDeductions(uint256 id, uint128 concededAmount, bytes32 counterItemsHash)
        external
        nonReentrant
    {
        Lease storage l = _inStatus(id, Status.Ending);
        _checkTenant(l);
        Proposal storage p = _openProposal(id);
        if (concededAmount > p.amount) revert AmountExceedsProposal();
        if (concededAmount == p.amount) {
            _close(id, l, concededAmount, Resolution.Accepted);
            return;
        }

        uint128 tenantReturned = l.reserveHeld - p.amount;
        uint128 contested = p.amount - concededAmount;
        uint40 hardDeadline = (block.timestamp + l.hardTimeout).toUint40();
        l.reserveHeld = 0;
        l.contested = contested;
        l.status = Status.Disputed;
        disputes[id] = Dispute({
            tenantConceded: concededAmount,
            hardDeadline: hardDeadline,
            proposedLandlordShare: 0,
            proposer: address(0),
            counterItemsHash: counterItemsHash
        });

        _pay(l.payout, concededAmount);
        _pay(l.tenant, tenantReturned);
        emit DeductionsDisputed(
            id, l.tenant, l.payout, concededAmount, tenantReturned, contested, counterItemsHash, hardDeadline
        );
    }

    function proposeSplit(uint256 id, uint128 landlordShare) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Disputed);
        address proposer = _party(l);
        Dispute storage d = _openDispute(id);
        if (landlordShare > l.contested) revert AmountExceedsReserve();
        d.proposer = proposer;
        d.proposedLandlordShare = landlordShare;
        emit SplitProposed(id, proposer, landlordShare);
    }

    function confirmSplit(uint256 id, uint128 landlordShare) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Disputed);
        address confirmer = _party(l);
        Dispute storage d = _openDispute(id);
        if (d.proposer == address(0)) revert NoSplitProposal();
        if (d.proposer == confirmer) revert NotOtherParty();
        if (d.proposedLandlordShare != landlordShare) revert SplitDoesNotMatch();
        emit SplitAgreed(id, confirmer, landlordShare, l.contested - landlordShare);
        _close(id, l, landlordShare, Resolution.AgreedSplit);
    }

    function finalizeSilent(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Ending);
        Proposal storage p = proposals[id];
        if (p.respondBy == 0) revert NoProposal();
        if (block.timestamp <= p.respondBy) revert WindowNotElapsed();
        _close(id, l, p.amount, Resolution.TenantSilent);
    }

    function finalizeTimeout(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Disputed);
        if (block.timestamp <= disputes[id].hardDeadline) revert WindowNotElapsed();
        _close(id, l, l.contested / 2, Resolution.DisputeTimeout);
    }

    function releaseIfLandlordSilent(uint256 id) external nonReentrant {
        Lease storage l = _inStatus(id, Status.Ending);
        if (proposals[id].respondBy != 0) revert ProposalAlreadyExists();
        if (block.timestamp <= _claimDeadline(l)) revert WindowNotElapsed();
        uint128 amount = l.reserveHeld;
        _close(id, l, 0, Resolution.LandlordSilent);
        emit ReserveReleased(id, l.tenant, amount);
    }

    function getLease(uint256 id) external view returns (Lease memory) {
        return _lease(id);
    }

    function leasesOfLandlord(address landlord) external view returns (uint256[] memory) {
        return _landlordLeases[landlord];
    }

    function leasesOfTenant(address tenant) external view returns (uint256[] memory) {
        return _tenantLeases[tenant];
    }

    function periodState(uint256 id, uint16 period) external view returns (PeriodState) {
        Lease storage l = _lease(id);
        uint256 bit = _bit(l, period);
        if ((paidBitmap[id] & bit) != 0) return PeriodState.Paid;
        if ((coveredBitmap[id] & bit) != 0) return PeriodState.CoveredByReserve;
        if (!_hasStarted(l)) return PeriodState.Upcoming;
        uint256 due = _dueAt(l, period);
        if (block.timestamp == due) return PeriodState.Due;
        return block.timestamp > due ? PeriodState.Overdue : PeriodState.Upcoming;
    }

    function dueAt(uint256 id, uint16 period) external view returns (uint256) {
        Lease storage l = _lease(id);
        if (period >= l.numPeriods) revert OutOfBounds();
        return _hasStarted(l) ? _dueAt(l, period) : 0;
    }

    function leaseEndAt(uint256 id) external view returns (uint256) {
        Lease storage l = _lease(id);
        return _hasStarted(l) ? _endAt(l) : 0;
    }

    /// @notice The oldest unsettled period, even if overdue; no payment is due after Ending begins.
    function nextDue(uint256 id) external view returns (bool found, uint16 period, uint256 due) {
        Lease storage l = _lease(id);
        if (l.status != Status.Active) return (false, 0, 0);
        uint256 settled = paidBitmap[id] | coveredBitmap[id];
        for (uint16 i = 1; i < l.numPeriods; ++i) {
            if ((settled & (uint256(1) << i)) == 0) return (true, i, _dueAt(l, i));
        }
        return (false, 0, 0);
    }

    function deficit(uint256 id) external view returns (uint128) {
        Lease storage l = _lease(id);
        return l.status == Status.Active ? l.reserveTarget - l.reserveHeld : 0;
    }

    function acceptNonce(uint256 id, bytes32 salt) external view returns (bytes32) {
        return _acceptNonce(id, _lease(id).termsHash, salt);
    }

    function rentNonce(uint256 id, uint16 period, bytes32 salt) public view returns (bytes32) {
        return keccak256(abi.encode("RENT", address(this), id, period, salt));
    }

    function topUpNonce(uint256 id, uint128 amount, bytes32 salt) public view returns (bytes32) {
        return keccak256(abi.encode("TOPUP", address(this), id, amount, salt));
    }

    function inviteClaimDigest(uint256 id, address tenant) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(INVITE_CLAIM_TYPEHASH, id, tenant)));
    }

    function _acceptNonce(uint256 id, bytes32 termsHash, bytes32 salt) private view returns (bytes32) {
        return keccak256(abi.encode("ACCEPT", address(this), id, termsHash, salt));
    }

    function _receive(address from, uint256 amount, bytes32 nonce, Authorization memory auth) private {
        if (TOKEN.authorizationState(from, nonce)) revert BadNonce();
        uint256 beforeBalance = TOKEN.balanceOf(address(this));
        TOKEN.receiveWithAuthorization(
            from, address(this), amount, auth.validAfter, auth.validBefore, nonce, auth.v, auth.r, auth.s
        );
        if (TOKEN.balanceOf(address(this)) != beforeBalance + amount) revert UnexpectedTokenAmount();
    }

    function _pay(address to, uint128 amount) private {
        if (amount != 0) IERC20(address(TOKEN)).safeTransfer(to, amount);
    }

    function _close(uint256 id, Lease storage l, uint128 landlordShare, Resolution resolution) private {
        uint128 escrow = l.status == Status.Disputed ? l.contested : l.reserveHeld;
        uint128 tenantShare = escrow - landlordShare;
        l.reserveHeld = 0;
        l.contested = 0;
        l.status = Status.Closed;

        _pay(l.payout, landlordShare);
        _pay(l.tenant, tenantShare);
        emit SettlementFinalized(id, l.payout, l.tenant, landlordShare, tenantShare, resolution);
    }

    function _lease(uint256 id) private view returns (Lease storage l) {
        l = _leases[id];
        if (l.landlord == address(0)) revert LeaseNotFound();
    }

    function _inStatus(uint256 id, Status expected) private view returns (Lease storage l) {
        l = _lease(id);
        if (l.status != expected) revert WrongStatus();
    }

    function _checkLandlord(Lease storage l) private view {
        if (_msgSender() != l.landlord) revert NotLandlord();
    }

    function _checkTenant(Lease storage l) private view {
        if (_msgSender() != l.tenant) revert NotTenant();
    }

    function _party(Lease storage l) private view returns (address actor) {
        actor = _msgSender();
        if (actor != l.landlord && actor != l.tenant) revert NotParty();
    }

    function _unsettledBit(uint256 id, Lease storage l, uint16 period) private view returns (uint256 bit) {
        bit = _bit(l, period);
        if (((paidBitmap[id] | coveredBitmap[id]) & bit) != 0) revert PeriodAlreadySettled();
    }

    function _bit(Lease storage l, uint16 period) private view returns (uint256) {
        if (period >= l.numPeriods) revert OutOfBounds();
        return uint256(1) << period;
    }

    function _within(uint32 duration, uint32 maximum) private pure returns (bool) {
        return duration >= 1 minutes && duration <= maximum;
    }

    function _hasStarted(Lease storage l) private view returns (bool) {
        return l.status != Status.Proposed && l.status != Status.Cancelled;
    }

    function _dueAt(Lease storage l, uint16 period) private view returns (uint256) {
        return uint256(l.start) + uint256(l.period) * period;
    }

    function _endAt(Lease storage l) private view returns (uint256) {
        return _dueAt(l, l.numPeriods);
    }

    function _claimDeadline(Lease storage l) private view returns (uint256) {
        return uint256(l.moveOutAt) + l.claimWindow;
    }

    function _beginMoveOut(Lease storage l) private {
        l.status = Status.Ending;
        l.moveOutAt = block.timestamp.toUint40();
        l.cureDeadline = 0;
    }

    function _hasUncoveredArrears(uint256 id, Lease storage l) private view returns (bool) {
        if (l.reserveHeld >= l.rent) return false;
        uint256 settled = paidBitmap[id] | coveredBitmap[id];
        for (uint16 i = 1; i < l.numPeriods; ++i) {
            if (block.timestamp < _dueAt(l, i) + l.grace) return false;
            if ((settled & (uint256(1) << i)) == 0) return true;
        }
        return false;
    }

    function _openProposal(uint256 id) private view returns (Proposal storage p) {
        p = proposals[id];
        if (p.respondBy == 0) revert NoProposal();
        if (block.timestamp > p.respondBy) revert TooLate();
    }

    function _openDispute(uint256 id) private view returns (Dispute storage d) {
        d = disputes[id];
        if (block.timestamp > d.hardDeadline) revert TooLate();
    }
}
