// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {LeaseVault} from "../src/LeaseVault.sol";
import {ITusd8} from "../src/interfaces/ITusd8.sol";
import {MockUSD8} from "./helpers/MockUSD8.sol";
import {Signing} from "./helpers/Signing.sol";

contract LifecycleHandler is Test {
    uint256 private constant TENANT_BALANCE = 2e6;
    bytes32 private constant TERMS = keccak256("invariant terms");
    bytes32 private constant ITEMS = keccak256("invariant deductions");
    LeaseVault private immutable VAULT;
    MockUSD8 private immutable TOKEN;

    struct Ledger {
        address landlord;
        address tenant;
        address payout;
        LeaseVault.Status status;
        uint128 rent;
        uint128 held;
        uint128 contested;
        uint128 deductions;
        uint256 paid;
        uint256 covered;
        uint256 tenantBalance;
    }

    mapping(uint256 => Ledger) private _ledger;
    mapping(uint256 => uint256) private _keys;
    uint256 private _signatureSerial;
    uint256 public donated;

    constructor(LeaseVault vault, MockUSD8 token) {
        VAULT = vault;
        TOKEN = token;
    }

    function ledger(uint256 id) external view returns (Ledger memory) {
        return _ledger[id];
    }

    function create(uint128 rentSeed, uint8 scheduleSeed) external {
        if (VAULT.leaseCount() >= 10) return;
        uint256 id = VAULT.leaseCount() + 1;
        string memory suffix = vm.toString(id);
        Ledger storage ledger_ = _ledger[id];
        (ledger_.tenant, _keys[id]) = makeAddrAndKey(string.concat("model tenant ", suffix));
        ledger_.landlord = makeAddr(string.concat("model landlord ", suffix));
        ledger_.payout = makeAddr(string.concat("model payout ", suffix));
        ledger_.rent = uint128(bound(rentSeed, 1, 100_000));
        ledger_.tenantBalance = TENANT_BALANCE;
        TOKEN.mint(ledger_.tenant, TENANT_BALANCE);

        LeaseVault.CreateParams memory p = LeaseVault.CreateParams({
            tenant: ledger_.tenant,
            inviteSigner: address(0),
            payout: ledger_.payout,
            rent: ledger_.rent,
            reserveTarget: ledger_.rent * (1 + (scheduleSeed % 3)),
            period: 120 seconds,
            numPeriods: 3 + (scheduleSeed % 4),
            grace: 30 seconds,
            cureWindow: 180 seconds,
            claimWindow: 60 seconds,
            responseWindow: 60 seconds,
            hardTimeout: 90 seconds,
            termsHash: TERMS
        });
        vm.prank(ledger_.landlord);
        assertEq(VAULT.createLease(p), id);
    }

    function acceptOrCancel(uint256 idSeed, bool cancel) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (lease.status != LeaseVault.Status.Proposed) return;
        Ledger storage entry = _ledger[id];
        if (cancel) {
            vm.prank(entry.landlord);
            VAULT.cancelLease(id);
            entry.status = LeaseVault.Status.Cancelled;
            return;
        }
        uint256 amount = uint256(lease.reserveTarget) + entry.rent;
        bytes32 salt = _salt();
        LeaseVault.Authorization memory a = _sign(id, amount, VAULT.acceptNonce(id, salt));
        VAULT.acceptLease(id, entry.tenant, "", salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
        entry.status = LeaseVault.Status.Active;
        entry.paid = 1;
        entry.held = lease.reserveTarget;
        entry.tenantBalance -= amount;
    }

    function payOrClaim(uint256 idSeed, uint16 periodSeed, bool claim) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (lease.status != LeaseVault.Status.Active) return;
        uint16 period = 1 + periodSeed % (lease.numPeriods - 1);
        uint256 bit = uint256(1) << period;
        if (((VAULT.paidBitmap(id) | VAULT.coveredBitmap(id)) & bit) != 0) return;
        Ledger storage entry = _ledger[id];
        if (claim) {
            if (block.timestamp < VAULT.dueAt(id, period) + lease.grace || lease.reserveHeld < lease.rent) {
                return;
            }
            vm.prank(entry.landlord);
            VAULT.claimMissedRent(id, period);
            entry.held -= entry.rent;
            entry.covered |= bit;
        } else {
            if (block.timestamp < VAULT.dueAt(id, period - 1)) return;
            uint256 beforeBalance = TOKEN.balanceOf(address(VAULT));
            bytes32 salt = _salt();
            LeaseVault.Authorization memory a = _sign(id, entry.rent, VAULT.rentNonce(id, period, salt));
            VAULT.payRent(id, period, salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
            assertEq(TOKEN.balanceOf(address(VAULT)), beforeBalance, "rent was retained");
            entry.paid |= bit;
            entry.tenantBalance -= entry.rent;
        }
    }

    function topUp(uint256 idSeed, uint128 amountSeed) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        uint128 deficit = VAULT.deficit(id);
        if (lease.status != LeaseVault.Status.Active || deficit == 0) return;
        uint128 amount = 1 + amountSeed % deficit;
        bytes32 salt = _salt();
        LeaseVault.Authorization memory a = _sign(id, amount, VAULT.topUpNonce(id, amount, salt));
        VAULT.topUpReserve(id, amount, salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
        Ledger storage entry = _ledger[id];
        entry.held += amount;
        entry.tenantBalance -= amount;
    }

    function advance(uint32 deltaSeed) external {
        vm.warp(block.timestamp + bound(deltaSeed, 1, 150));
    }

    function end(uint256 idSeed) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (lease.status != LeaseVault.Status.Active) return;
        bool naturalEnd = block.timestamp >= VAULT.leaseEndAt(id);
        bool expiredCure = lease.cureDeadline != 0 && block.timestamp > lease.cureDeadline;
        if (!naturalEnd && !expiredCure) return;
        Ledger storage entry = _ledger[id];
        vm.prank(entry.landlord);
        if (naturalEnd) VAULT.startMoveOut(id, bytes32(0));
        else VAULT.terminateForDefault(id);
        entry.status = LeaseVault.Status.Ending;
    }

    function deductions(uint256 idSeed, uint128 amountSeed) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (
            lease.status != LeaseVault.Status.Ending
                || block.timestamp > uint256(lease.moveOutAt) + lease.claimWindow
        ) return;
        (,, uint40 respondBy) = VAULT.proposals(id);
        if (respondBy != 0) return;
        Ledger storage entry = _ledger[id];
        uint128 amount = amountSeed % (lease.reserveHeld + 1);
        vm.prank(entry.landlord);
        VAULT.proposeDeductions(id, amount, ITEMS);
        if (amount == 0) _close(entry, 0);
    }

    function respond(uint256 idSeed, uint128 concedeSeed, bool counter) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (lease.status != LeaseVault.Status.Ending) return;
        (uint128 amount,, uint40 respondBy) = VAULT.proposals(id);
        if (respondBy == 0 || block.timestamp > respondBy) return;
        Ledger storage entry = _ledger[id];
        vm.prank(entry.tenant);
        if (counter) {
            uint128 concession = concedeSeed % amount;
            VAULT.counterDeductions(id, concession, bytes32(0));
            entry.deductions += concession;
            entry.tenantBalance += entry.held - amount;
            entry.held = 0;
            entry.contested = amount - concession;
            entry.status = LeaseVault.Status.Disputed;
        } else {
            VAULT.acceptDeductions(id);
            _close(entry, amount);
        }
    }

    function negotiate(uint256 idSeed, uint128 shareSeed, bool confirm) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        if (lease.status != LeaseVault.Status.Disputed) return;
        (, uint40 hardDeadline, uint128 proposed, address proposer,) = VAULT.disputes(id);
        if (block.timestamp > hardDeadline) return;
        Ledger storage entry = _ledger[id];
        if (confirm && proposer != address(0)) {
            vm.prank(proposer == entry.landlord ? entry.tenant : entry.landlord);
            VAULT.confirmSplit(id, proposed);
            _close(entry, proposed);
        } else {
            vm.prank(shareSeed % 2 == 0 ? entry.landlord : entry.tenant);
            VAULT.proposeSplit(id, shareSeed % (lease.contested + 1));
        }
    }

    function finalize(uint256 idSeed) external {
        (uint256 id, LeaseVault.Lease memory lease) = _lease(idSeed);
        Ledger storage entry = _ledger[id];
        if (lease.status == LeaseVault.Status.Ending) {
            (uint128 amount,, uint40 respondBy) = VAULT.proposals(id);
            if (respondBy == 0 && block.timestamp > uint256(lease.moveOutAt) + lease.claimWindow) {
                VAULT.releaseIfLandlordSilent(id);
                _close(entry, 0);
            } else if (respondBy != 0 && block.timestamp > respondBy) {
                VAULT.finalizeSilent(id);
                _close(entry, amount);
            }
        } else if (lease.status == LeaseVault.Status.Disputed) {
            (, uint40 hardDeadline,,,) = VAULT.disputes(id);
            if (block.timestamp > hardDeadline) {
                uint128 share = entry.contested / 2;
                VAULT.finalizeTimeout(id);
                _close(entry, share);
            }
        }
    }

    function donate(uint128 seed) external {
        uint128 amount = uint128(bound(seed, 1, 10_000));
        TOKEN.mint(address(this), amount);
        assertTrue(TOKEN.transfer(address(VAULT), amount));
        donated += amount;
    }

    function _close(Ledger storage entry, uint128 landlordShare) private {
        entry.deductions += landlordShare;
        entry.tenantBalance += entry.held + entry.contested - landlordShare;
        entry.held = 0;
        entry.contested = 0;
        entry.status = LeaseVault.Status.Closed;
    }

    function _lease(uint256 seed) private view returns (uint256 id, LeaseVault.Lease memory lease) {
        id = 1 + seed % VAULT.leaseCount();
        lease = VAULT.getLease(id);
    }

    function _salt() private returns (bytes32) {
        return bytes32(++_signatureSerial);
    }

    function _sign(uint256 id, uint256 value, bytes32 nonce)
        private
        view
        returns (LeaseVault.Authorization memory a)
    {
        a.validAfter = block.timestamp - 1;
        a.validBefore = block.timestamp + 30 minutes;
        (a.v, a.r, a.s) = Signing.signReceive(
            vm,
            _keys[id],
            TOKEN.DOMAIN_SEPARATOR(),
            Signing.Auth({
                from: _ledger[id].tenant,
                to: address(VAULT),
                value: value,
                validAfter: a.validAfter,
                validBefore: a.validBefore,
                nonce: nonce
            })
        );
    }
}

contract LeaseVaultInvariantTest is Test {
    LeaseVault private vault;
    MockUSD8 private token;
    LifecycleHandler private handler;

    function setUp() public {
        vm.warp(1_800_000_000);
        token = new MockUSD8();
        ERC2771Forwarder forwarder = new ERC2771Forwarder("LeaseVaultForwarder");
        vault = new LeaseVault(ITusd8(address(token)), address(forwarder));
        handler = new LifecycleHandler(vault, token);
        for (uint8 i; i < 4; ++i) {
            handler.create(10_000 * (i + 1), i);
        }
        handler.acceptOrCancel(0, false);
        handler.acceptOrCancel(1, false);

        bytes4[] memory selectors = new bytes4[](11);
        selectors[0] = handler.create.selector;
        selectors[1] = handler.acceptOrCancel.selector;
        selectors[2] = handler.payOrClaim.selector;
        selectors[3] = handler.topUp.selector;
        selectors[4] = handler.advance.selector;
        selectors[5] = handler.end.selector;
        selectors[6] = handler.deductions.selector;
        selectors[7] = handler.respond.selector;
        selectors[8] = handler.negotiate.selector;
        selectors[9] = handler.finalize.selector;
        selectors[10] = handler.donate.selector;
        targetContract(address(handler));
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariant_escrowMatchesReservesContestedAndDonations() public view {
        uint256 accounted;
        for (uint256 id = 1; id <= vault.leaseCount(); ++id) {
            LeaseVault.Lease memory lease = vault.getLease(id);
            LifecycleHandler.Ledger memory model = handler.ledger(id);
            assertEq(uint8(lease.status), uint8(model.status));
            assertEq(lease.reserveHeld, model.held);
            assertEq(lease.contested, model.contested);
            assertTrue(lease.reserveHeld == 0 || lease.contested == 0);
            if (lease.status == LeaseVault.Status.Closed || lease.status == LeaseVault.Status.Cancelled) {
                assertEq(lease.reserveHeld, 0);
                assertEq(lease.contested, 0);
            }
            accounted += uint256(lease.reserveHeld) + lease.contested;
        }
        assertEq(token.balanceOf(address(vault)), accounted + handler.donated());
    }

    function invariant_eachPeriodIsPaidOrCoveredAtMostOnce() public view {
        for (uint256 id = 1; id <= vault.leaseCount(); ++id) {
            LifecycleHandler.Ledger memory model = handler.ledger(id);
            uint256 paid = vault.paidBitmap(id);
            uint256 covered = vault.coveredBitmap(id);
            assertEq(paid & covered, 0);
            assertEq(paid, model.paid);
            assertEq(covered, model.covered);
        }
    }

    function invariant_onlyScheduledRentAndAllowedDeductionsReachThePayee() public view {
        uint256 total = token.balanceOf(address(vault));
        for (uint256 id = 1; id <= vault.leaseCount(); ++id) {
            LifecycleHandler.Ledger memory model = handler.ledger(id);
            uint256 periods;
            for (uint256 mask = model.paid | model.covered; mask != 0; mask &= mask - 1) {
                ++periods;
            }
            uint256 landlordReceipts = token.balanceOf(model.payout);
            assertEq(landlordReceipts, periods * model.rent + model.deductions);
            assertEq(vault.getLease(id).payout, model.payout);
            uint256 tenantBalance = token.balanceOf(model.tenant);
            assertEq(tenantBalance, model.tenantBalance);
            total += landlordReceipts + tenantBalance;
        }
        // No token from the model can be paid to a third-party address.
        assertEq(total, token.totalSupply());
    }
}
