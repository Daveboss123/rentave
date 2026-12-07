// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {LeaseVault} from "../../src/LeaseVault.sol";
import {ITusd8} from "../../src/interfaces/ITusd8.sol";
import {Signing} from "../helpers/Signing.sol";

interface ITusd8Fork is ITusd8, IERC20Permit {
    function decimals() external view returns (uint8);
    function cancelAuthorization(address authorizer, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external;
}

/// @dev All sends happen inside Foundry's fork, including token funding via `deal`.
contract AevumTusd8ForkTest is Test {
    ITusd8Fork private constant TUSD8 = ITusd8Fork(0x456569838f1d43009A91ebA4263147Afd7233483);
    uint128 private constant RENT = 100_000;
    uint128 private constant RESERVE = 200_000;
    bytes32 private constant TERMS = keccak256("fork terms fixture");
    bytes32 private constant SALT = keccak256("fork authorization fixture");
    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");
    bytes32 private constant CANCEL_TYPEHASH =
        keccak256("CancelAuthorization(address authorizer,bytes32 nonce)");

    struct Authorization {
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    LeaseVault private vault;
    address private tenant;
    address private landlord;
    address private payout;
    address private relayer;
    uint256 private tenantKey;

    function setUp() public {
        assertEq(block.chainid, 44005, "run with make test-fork");
        (tenant, tenantKey) = makeAddrAndKey("Rent Vault fork tenant");
        landlord = makeAddr("Rent Vault fork landlord");
        payout = makeAddr("Rent Vault fork payout");
        relayer = makeAddr("Rent Vault fork relayer");
        ERC2771Forwarder forwarder = new ERC2771Forwarder("LeaseVaultForwarder");
        vault = new LeaseVault(TUSD8, address(forwarder));
        deal(address(TUSD8), tenant, 10e6);
    }

    function test_realTusd8DomainAndDecimals() public view {
        bytes32 domain = keccak256(
            abi.encode(DOMAIN_TYPEHASH, keccak256("tUSD8"), keccak256("2"), uint256(44005), address(TUSD8))
        );
        assertEq(TUSD8.DOMAIN_SEPARATOR(), domain);
        assertEq(TUSD8.decimals(), 6);
    }

    function test_localForkChainIdUsesADifferentTokenDomain() public {
        bytes32 original = TUSD8.DOMAIN_SEPARATOR();
        vm.chainId(440050);
        bytes32 expected = keccak256(
            abi.encode(DOMAIN_TYPEHASH, keccak256("tUSD8"), keccak256("2"), uint256(440050), address(TUSD8))
        );
        assertNotEq(expected, original);
        assertEq(TUSD8.DOMAIN_SEPARATOR(), expected);
    }

    function test_realReceiveAuthorizationCannotBeUsedOutsideTheVault() public {
        uint256 id = _create();
        bytes32 nonce = _acceptNonce(id, SALT);
        Authorization memory a = _sign(RESERVE + RENT, nonce);
        vm.prank(relayer);
        vm.expectRevert();
        TUSD8.receiveWithAuthorization(
            tenant, address(vault), RESERVE + RENT, a.validAfter, a.validBefore, nonce, a.v, a.r, a.s
        );
        assertFalse(TUSD8.authorizationState(tenant, nonce));
        _accept(id, SALT, a);
        assertTrue(TUSD8.authorizationState(tenant, nonce));
        assertEq(TUSD8.balanceOf(address(vault)), RESERVE);
    }

    function test_realPermitSetsExactAllowanceAndCannotReplay() public {
        uint256 allowance = 2 * RENT;
        uint256 deadline = block.timestamp + 30 minutes;
        uint256 nonce = TUSD8.nonces(tenant);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(
            tenantKey,
            _typed(keccak256(abi.encode(PERMIT_TYPEHASH, tenant, address(vault), allowance, nonce, deadline)))
        );
        vm.prank(relayer);
        TUSD8.permit(tenant, address(vault), allowance, deadline, v, r, s);
        assertEq(TUSD8.allowance(tenant, address(vault)), allowance);
        assertEq(TUSD8.nonces(tenant), nonce + 1);
        vm.prank(relayer);
        vm.expectRevert();
        TUSD8.permit(tenant, address(vault), allowance, deadline, v, r, s);
        assertEq(TUSD8.balanceOf(address(vault)), 0);
    }

    function test_realCancelAuthorizationInvalidatesUnspentSignature() public {
        uint256 id = _create();
        bytes32 nonce = _acceptNonce(id, SALT);
        Authorization memory invalidated = _sign(RESERVE + RENT, nonce);
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(tenantKey, _typed(keccak256(abi.encode(CANCEL_TYPEHASH, tenant, nonce))));
        vm.prank(relayer);
        TUSD8.cancelAuthorization(tenant, nonce, v, r, s);
        assertTrue(TUSD8.authorizationState(tenant, nonce));
        vm.expectRevert(LeaseVault.BadNonce.selector);
        _accept(id, SALT, invalidated);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Proposed));
        assertEq(TUSD8.balanceOf(address(vault)), 0);

        bytes32 newSalt = keccak256("new consent after cancellation");
        _accept(id, newSalt, _sign(RESERVE + RENT, _acceptNonce(id, newSalt)));
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Active));
    }

    function test_realTokenFullLifecycle() public {
        uint256 payoutBefore = TUSD8.balanceOf(payout);
        uint256 id = _create();
        _accept(id, SALT, _sign(RESERVE + RENT, _acceptNonce(id, SALT)));
        _pay(id, 1);
        assertEq(TUSD8.balanceOf(payout) - payoutBefore, 2 * RENT);
        assertEq(TUSD8.balanceOf(address(vault)), RESERVE);

        vm.warp(vault.dueAt(id, 2) + 30 seconds);
        vm.prank(landlord);
        vault.claimMissedRent(id, 2);
        assertEq(vault.deficit(id), RENT);
        _restore(id);
        assertEq(vault.deficit(id), 0);
        assertEq(TUSD8.balanceOf(address(vault)), RESERVE);

        vm.warp(vault.leaseEndAt(id));
        vm.startPrank(landlord);
        vault.startMoveOut(id, bytes32(0));
        vault.proposeDeductions(id, 80_000, keccak256("fork proposal items"));
        vm.stopPrank();
        vm.prank(tenant);
        vault.counterDeductions(id, 30_000, keccak256("fork counter items"));
        assertEq(TUSD8.balanceOf(address(vault)), 50_000);
        vm.prank(landlord);
        vault.proposeSplit(id, 20_000);
        vm.prank(tenant);
        vault.confirmSplit(id, 20_000);

        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
        assertEq(TUSD8.balanceOf(address(vault)), 0);
        assertEq(TUSD8.balanceOf(payout) - payoutBefore, 350_000);
        assertEq(10e6 - TUSD8.balanceOf(tenant), 350_000);
    }

    function _create() private returns (uint256) {
        LeaseVault.CreateParams memory p = LeaseVault.CreateParams({
            tenant: tenant,
            inviteSigner: address(0),
            payout: payout,
            rent: RENT,
            reserveTarget: RESERVE,
            period: 120 seconds,
            numPeriods: 3,
            grace: 30 seconds,
            cureWindow: 60 seconds,
            claimWindow: 60 seconds,
            responseWindow: 60 seconds,
            hardTimeout: 90 seconds,
            termsHash: TERMS
        });
        vm.prank(landlord);
        return vault.createLease(p);
    }

    function _accept(uint256 id, bytes32 salt, Authorization memory a) private {
        vm.prank(relayer);
        vault.acceptLease(id, tenant, "", salt, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _pay(uint256 id, uint16 period) private {
        Authorization memory a = _sign(RENT, keccak256(abi.encode("RENT", address(vault), id, period, SALT)));
        vm.prank(relayer);
        vault.payRent(id, period, SALT, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _restore(uint256 id) private {
        Authorization memory a = _sign(RENT, keccak256(abi.encode("TOPUP", address(vault), id, RENT, SALT)));
        vm.prank(relayer);
        vault.topUpReserve(id, RENT, SALT, a.validAfter, a.validBefore, a.v, a.r, a.s);
    }

    function _acceptNonce(uint256 id, bytes32 salt) private view returns (bytes32) {
        return keccak256(abi.encode("ACCEPT", address(vault), id, TERMS, salt));
    }

    function _sign(uint256 amount, bytes32 nonce) private view returns (Authorization memory a) {
        a.validAfter = block.timestamp - 60;
        a.validBefore = block.timestamp + 30 minutes;
        (a.v, a.r, a.s) = Signing.signReceive(
            vm,
            tenantKey,
            TUSD8.DOMAIN_SEPARATOR(),
            Signing.Auth({
                from: tenant,
                to: address(vault),
                value: amount,
                validAfter: a.validAfter,
                validBefore: a.validBefore,
                nonce: nonce
            })
        );
    }

    function _typed(bytes32 structHash) private view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", TUSD8.DOMAIN_SEPARATOR(), structHash));
    }
}
