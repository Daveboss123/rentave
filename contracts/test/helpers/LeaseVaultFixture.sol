// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {LeaseVault} from "../../src/LeaseVault.sol";
import {ITusd8} from "../../src/interfaces/ITusd8.sol";
import {MockUSD8} from "./MockUSD8.sol";
import {Signing} from "./Signing.sol";

abstract contract LeaseVaultFixture is Test {
    uint128 internal constant RENT = 100_000;
    uint128 internal constant TARGET = 2 * RENT;
    uint32 internal constant PERIOD = 120 seconds;
    uint32 internal constant GRACE = 30 seconds;
    bytes32 internal constant TERMS = keccak256("canonical terms fixture");
    bytes32 internal constant ITEMS = keccak256("itemized deductions fixture");
    bytes32 internal constant COUNTER_ITEMS = keccak256("counter notes fixture");
    bytes32 internal constant ACCEPT_SALT = keccak256("accept fixture");
    bytes32 internal constant RENT_SALT = keccak256("rent fixture");
    bytes32 internal constant TOPUP_SALT = keccak256("top-up fixture");
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    struct Payment {
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    MockUSD8 internal token;
    ERC2771Forwarder internal forwarder;
    LeaseVault internal vault;
    address internal landlord;
    address internal tenant;
    address internal payout;
    address internal inviteSigner;
    address internal outsider;
    address internal relayer;
    uint256 internal landlordKey;
    uint256 internal tenantKey;
    uint256 internal inviteKey;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        (landlord, landlordKey) = makeAddrAndKey("landlord");
        (tenant, tenantKey) = makeAddrAndKey("tenant");
        (inviteSigner, inviteKey) = makeAddrAndKey("invite signer");
        payout = makeAddr("payout");
        outsider = makeAddr("outsider");
        relayer = makeAddr("relayer");
        token = new MockUSD8();
        forwarder = new ERC2771Forwarder("LeaseVaultForwarder");
        vault = new LeaseVault(ITusd8(address(token)), address(forwarder));
        token.mint(tenant, 1_000e6);
    }

    function _params() internal view returns (LeaseVault.CreateParams memory) {
        return LeaseVault.CreateParams({
            tenant: tenant,
            inviteSigner: address(0),
            payout: payout,
            rent: RENT,
            reserveTarget: TARGET,
            period: PERIOD,
            numPeriods: 5,
            grace: GRACE,
            cureWindow: 60 seconds,
            claimWindow: 60 seconds,
            responseWindow: 60 seconds,
            hardTimeout: 90 seconds,
            termsHash: TERMS
        });
    }

    function _create(LeaseVault.CreateParams memory p) internal returns (uint256) {
        vm.prank(landlord);
        return vault.createLease(p);
    }

    function _activate(LeaseVault.CreateParams memory p) internal returns (uint256 id) {
        id = _create(p);
        _submitAccept(id, tenant, "", ACCEPT_SALT, _acceptPayment(id));
    }

    function _active() internal returns (uint256) {
        return _activate(_params());
    }

    function _ending() internal returns (uint256 id) {
        id = _active();
        vm.warp(vault.leaseEndAt(id));
        vm.prank(landlord);
        vault.startMoveOut(id, bytes32(0));
    }

    function _proposedDeductions(uint128 amount) internal returns (uint256 id) {
        id = _ending();
        vm.prank(landlord);
        vault.proposeDeductions(id, amount, ITEMS);
    }

    function _disputed(uint128 amount, uint128 concession) internal returns (uint256 id) {
        id = _proposedDeductions(amount);
        vm.prank(tenant);
        vault.counterDeductions(id, concession, COUNTER_ITEMS);
    }

    function _acceptPayment(uint256 id) internal view returns (Payment memory) {
        LeaseVault.Lease memory l = vault.getLease(id);
        return _payment(
            uint256(l.reserveTarget) + l.rent,
            keccak256(abi.encode("ACCEPT", address(vault), id, l.termsHash, ACCEPT_SALT))
        );
    }

    function _payRent(uint256 id, uint16 period) internal {
        uint128 rent = vault.getLease(id).rent;
        bytes32 nonce = keccak256(abi.encode("RENT", address(vault), id, period, RENT_SALT));
        _submitRent(id, period, RENT_SALT, _payment(rent, nonce));
    }

    function _claim(uint256 id, uint16 period) internal {
        vm.prank(landlord);
        vault.claimMissedRent(id, period);
    }

    function _topUp(uint256 id, uint128 amount, bytes32 salt) internal {
        bytes32 nonce = keccak256(abi.encode("TOPUP", address(vault), id, amount, salt));
        _submitTopUp(id, amount, salt, _payment(amount, nonce));
    }

    function _payment(uint256 amount, bytes32 nonce) internal view returns (Payment memory) {
        return _paymentAt(amount, nonce, block.timestamp - 1, block.timestamp + 30 minutes);
    }

    function _paymentAt(uint256 amount, bytes32 nonce, uint256 validAfter, uint256 validBefore)
        internal
        view
        returns (Payment memory p)
    {
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(
            vm,
            tenantKey,
            token.DOMAIN_SEPARATOR(),
            Signing.Auth({
                from: tenant,
                to: address(vault),
                value: amount,
                validAfter: validAfter,
                validBefore: validBefore,
                nonce: nonce
            })
        );
        return Payment({validAfter: validAfter, validBefore: validBefore, v: v, r: r, s: s});
    }

    function _submitAccept(uint256 id, address lessee, bytes memory invite, bytes32 salt, Payment memory a)
        internal
    {
        vm.prank(relayer);
        vault.acceptLease(id, lessee, invite, salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _submitRent(uint256 id, uint16 period, bytes32 salt, Payment memory a) internal {
        vm.prank(relayer);
        vault.payRent(id, period, salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _submitTopUp(uint256 id, uint128 amount, bytes32 salt, Payment memory a) internal {
        vm.prank(relayer);
        vault.topUpReserve(id, amount, salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _inviteSig(uint256 id, address lessee) internal view returns (bytes memory) {
        bytes32 structHash =
            keccak256(abi.encode(keccak256("InviteClaim(uint256 leaseId,address tenant)"), id, lessee));
        bytes32 digest =
            keccak256(abi.encodePacked("\x19\x01", _domain("LeaseVault", address(vault)), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(inviteKey, digest);
        return abi.encodePacked(r, s, v);
    }

    function _domain(string memory domainName, address verifyingContract) internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256(bytes(domainName)),
                keccak256("1"),
                block.chainid,
                verifyingContract
            )
        );
    }
}
