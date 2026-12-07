// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {LeaseVault} from "../src/LeaseVault.sol";
import {ITusd8} from "../src/interfaces/ITusd8.sol";
import {LeaseVaultFixture} from "./helpers/LeaseVaultFixture.sol";
import {MockUSD8} from "./helpers/MockUSD8.sol";

contract LeaseVaultRentTest is LeaseVaultFixture {
    function test_constructorRejectsAddressesWithoutCode() public {
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        new LeaseVault(ITusd8(address(0)), address(forwarder));
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        new LeaseVault(ITusd8(address(token)), outsider);
    }

    function test_createRejectsInvalidParams() public {
        for (uint256 i; i < 21; ++i) {
            LeaseVault.CreateParams memory p = _params();
            if (i == 0) p.tenant = address(0);
            else if (i == 1) p.inviteSigner = inviteSigner;
            else if (i == 2) p.tenant = address(vault);
            else if (i == 3) p.payout = address(0);
            else if (i == 4) p.payout = address(vault);
            else if (i == 5) p.termsHash = bytes32(0);
            else if (i == 6) p.rent = 0;
            else if (i == 7) p.reserveTarget = RENT - 1;
            else if (i == 8) p.reserveTarget = 3 * RENT + 1;
            else if (i == 9) p.numPeriods = 0;
            else if (i == 10) p.numPeriods = 37;
            else if (i == 11) p.period = 59;
            else if (i == 12) p.grace = PERIOD + 1;
            else if (i == 13) p.cureWindow = 59;
            else if (i == 14) p.cureWindow = 60 days + 1;
            else if (i == 15) p.claimWindow = 59;
            else if (i == 16) p.claimWindow = 60 days + 1;
            else if (i == 17) p.responseWindow = 59;
            else if (i == 18) p.responseWindow = 60 days + 1;
            else if (i == 19) p.hardTimeout = 59;
            else p.hardTimeout = 90 days + 1;
            vm.expectRevert(LeaseVault.OutOfBounds.selector);
            _create(p);
        }
        assertEq(vault.leaseCount(), 0);
    }

    function test_createAcceptsEndsOfBoundsAndSinglePeriod() public {
        LeaseVault.CreateParams memory p = _params();
        p.period = 60;
        p.grace = 0;
        p.hardTimeout = 60;
        p.numPeriods = 1;
        p.rent = 1;
        p.reserveTarget = 1;
        uint256 id = _activate(p);
        (bool found,,) = vault.nextDue(id);
        assertFalse(found);
        assertEq(vault.leaseEndAt(id), block.timestamp + 60);
        p.rent = RENT;
        p.reserveTarget = 3 * RENT;
        p.numPeriods = 36;
        p.grace = p.period;
        p.cureWindow = 60 days;
        p.claimWindow = 60 days;
        p.responseWindow = 60 days;
        p.hardTimeout = 90 days;
        assertEq(_create(p), 2);
    }

    function test_readMissingLeaseAndInvalidPeriod() public {
        vm.expectRevert(LeaseVault.LeaseNotFound.selector);
        vault.getLease(0);
        vm.expectRevert(LeaseVault.LeaseNotFound.selector);
        vault.cancelLease(42);
        uint256 id = _create(_params());
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        vault.dueAt(id, 5);
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        vault.periodState(id, 5);
    }

    function test_createIndexCancelAndNoFunds() public {
        vm.expectEmit(address(vault));
        emit LeaseVault.LeaseCreated(1, landlord, tenant, address(0), payout, RENT, TARGET, TERMS);
        uint256 id = _create(_params());
        uint256[] memory proposed = vault.leasesOfLandlord(landlord);
        assertEq(proposed.length, 1);
        assertEq(proposed[0], id);
        assertEq(vault.leasesOfTenant(tenant).length, 0);
        assertEq(vault.dueAt(id, 1), 0);
        assertEq(vault.leaseEndAt(id), 0);
        assertEq(uint8(vault.periodState(id, 0)), uint8(LeaseVault.PeriodState.Upcoming));

        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotLandlord.selector);
        vault.cancelLease(id);

        Payment memory signedPayment = _acceptPayment(id);
        vm.expectEmit(address(vault));
        emit LeaseVault.LeaseCancelled(id, landlord);
        vm.prank(landlord);
        vault.cancelLease(id);
        LeaseVault.Lease memory l = vault.getLease(id);
        assertEq(uint8(l.status), uint8(LeaseVault.Status.Cancelled));
        assertEq(l.reserveHeld, 0);
        assertEq(l.contested, 0);
        assertEq(token.balanceOf(address(vault)), 0);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, signedPayment);
    }

    function test_acceptWithOneAuthorizationAndFirstRentReceipt() public {
        uint256 id = _create(_params());
        Payment memory signedPayment = _acceptPayment(id);
        uint256 tenantBefore = token.balanceOf(tenant);
        vm.expectEmit(address(vault));
        emit LeaseVault.LeaseAccepted(id, tenant, uint40(block.timestamp), TARGET);
        vm.expectEmit(address(vault));
        emit LeaseVault.RentPaid(id, 0, tenant, payout, RENT);
        _submitAccept(id, tenant, "", ACCEPT_SALT, signedPayment);

        LeaseVault.Lease memory l = vault.getLease(id);
        assertEq(uint8(l.status), uint8(LeaseVault.Status.Active));
        assertEq(l.start, block.timestamp);
        assertEq(l.termsHash, TERMS);
        assertEq(l.payout, payout);
        assertEq(l.reserveHeld, TARGET);
        assertEq(token.balanceOf(address(vault)), TARGET);
        assertEq(token.balanceOf(payout), RENT);
        assertEq(tenantBefore - token.balanceOf(tenant), TARGET + RENT);
        assertEq(vault.paidBitmap(id), 1);
        assertEq(vault.leasesOfTenant(tenant)[0], id);
        assertEq(tenant.balance, 0);

        vm.expectRevert(LeaseVault.WrongStatus.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, signedPayment);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        vault.cancelLease(id);
    }

    function test_acceptRejectsWrongTenantAndZeroTenant() public {
        uint256 id = _create(_params());
        Payment memory signedPayment = _acceptPayment(id);
        vm.expectRevert(LeaseVault.NotTenant.selector);
        _submitAccept(id, outsider, "", ACCEPT_SALT, signedPayment);
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        _submitAccept(id, address(0), "", ACCEPT_SALT, signedPayment);
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        _submitAccept(id, address(vault), "", ACCEPT_SALT, signedPayment);
    }

    function test_inviteRequiresSignerBoundToLeaseAndTenant() public {
        LeaseVault.CreateParams memory p = _params();
        p.tenant = address(0);
        p.inviteSigner = inviteSigner;
        uint256 id = _create(p);
        uint256 otherId = _create(p);
        bytes memory invite = _inviteSig(id, tenant);
        Payment memory signedPayment = _acceptPayment(id);

        vm.expectRevert(LeaseVault.BadInviteSignature.selector);
        _submitAccept(id, tenant, hex"ff", ACCEPT_SALT, signedPayment);
        vm.expectRevert(LeaseVault.BadInviteSignature.selector);
        _submitAccept(id, outsider, invite, ACCEPT_SALT, signedPayment);
        vm.expectRevert(LeaseVault.BadInviteSignature.selector);
        _submitAccept(otherId, tenant, invite, ACCEPT_SALT, signedPayment);
        _submitAccept(id, tenant, invite, ACCEPT_SALT, signedPayment);
        assertEq(vault.getLease(id).tenant, tenant);
        assertEq(vault.leasesOfTenant(tenant).length, 1);
    }

    function test_acceptSignatureBindsAmountTermsLeaseAndSalt() public {
        uint256 id = _create(_params());
        uint256 otherId = _create(_params());
        bytes32 nonce = vault.acceptNonce(id, ACCEPT_SALT);
        assertEq(nonce, keccak256(abi.encode("ACCEPT", address(vault), id, TERMS, ACCEPT_SALT)));
        Payment memory wrongAmount = _payment(TARGET + RENT - 1, nonce);
        Payment memory wrongTerms =
            _payment(TARGET + RENT, keccak256(abi.encode("ACCEPT", address(vault), id, ITEMS, ACCEPT_SALT)));
        Payment memory correct = _acceptPayment(id);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, wrongAmount);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, wrongTerms);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitAccept(otherId, tenant, "", ACCEPT_SALT, correct);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitAccept(id, tenant, "", RENT_SALT, correct);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Proposed));
        assertEq(vault.paidBitmap(id), 0);
        assertEq(vault.leasesOfTenant(tenant).length, 0);
    }

    function test_paymentValidityBoundaries() public {
        uint256 id = _create(_params());
        bytes32 nonce = vault.acceptNonce(id, ACCEPT_SALT);
        Payment memory notYet = _paymentAt(TARGET + RENT, nonce, block.timestamp, block.timestamp + 1);
        Payment memory expired = _paymentAt(TARGET + RENT, nonce, block.timestamp - 1, block.timestamp);
        vm.expectRevert(MockUSD8.AuthorizationNotYetValid.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, notYet);
        vm.expectRevert(MockUSD8.AuthorizationExpired.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, expired);
        assertFalse(token.authorizationState(tenant, nonce));
    }

    function test_shortTransferAndTokenPauseRevertAtomically() public {
        uint256 id = _create(_params());
        Payment memory auth = _acceptPayment(id);
        bytes32 nonce = vault.acceptNonce(id, ACCEPT_SALT);
        uint256 balanceBefore = token.balanceOf(tenant);
        vm.mockCall(address(token), abi.encodePacked(ITusd8.receiveWithAuthorization.selector), "");
        vm.expectRevert(LeaseVault.UnexpectedTokenAmount.selector);
        _submitAccept(id, tenant, "", ACCEPT_SALT, auth);
        vm.clearMockedCalls();

        bytes memory paused = abi.encodeWithSignature("Error(string)", "tUSD8 is paused");
        vm.mockCallRevert(address(token), abi.encodeCall(IERC20.transfer, (payout, RENT)), paused);
        vm.expectRevert(paused);
        _submitAccept(id, tenant, "", ACCEPT_SALT, auth);
        vm.clearMockedCalls();

        assertEq(token.balanceOf(tenant), balanceBefore);
        assertEq(token.balanceOf(address(vault)), 0);
        assertFalse(token.authorizationState(tenant, nonce));
        assertEq(vault.leasesOfTenant(tenant).length, 0);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Proposed));
        _submitAccept(id, tenant, "", ACCEPT_SALT, auth);
        assertTrue(token.authorizationState(tenant, nonce));
    }

    function test_periodStatesAndPrepayExactlyOnePeriodAhead() public {
        uint256 id = _active();
        uint256 firstDue = vault.dueAt(id, 1);
        assertEq(firstDue, block.timestamp + PERIOD);
        assertEq(uint8(vault.periodState(id, 0)), uint8(LeaseVault.PeriodState.Paid));
        assertEq(uint8(vault.periodState(id, 1)), uint8(LeaseVault.PeriodState.Upcoming));
        (bool found, uint16 period, uint256 due) = vault.nextDue(id);
        assertTrue(found);
        assertEq(period, 1);
        assertEq(due, firstDue);

        Payment memory auth = _payment(RENT, vault.rentNonce(id, 2, RENT_SALT));
        vm.warp(firstDue - 1);
        vm.expectRevert(LeaseVault.TooEarly.selector);
        _submitRent(id, 2, RENT_SALT, auth);
        vm.warp(firstDue);
        assertEq(uint8(vault.periodState(id, 1)), uint8(LeaseVault.PeriodState.Due));
        _submitRent(id, 2, RENT_SALT, auth);
        vm.warp(firstDue + 1);
        assertEq(uint8(vault.periodState(id, 1)), uint8(LeaseVault.PeriodState.Overdue));
        assertEq(uint8(vault.periodState(id, 2)), uint8(LeaseVault.PeriodState.Paid));
        assertEq(token.balanceOf(address(vault)), TARGET);
        assertEq(token.balanceOf(payout), 2 * RENT);
    }

    function test_payAndClaimRejectOutOfRangeAndSettledPeriods() public {
        uint256 id = _active();
        Payment memory auth;
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        _submitRent(id, 5, RENT_SALT, auth);
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        _claim(id, 5);
        vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
        _submitRent(id, 0, RENT_SALT, auth);
        _payRent(id, 1);
        vm.warp(vault.dueAt(id, 2) + GRACE);
        vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
        _claim(id, 1);
        vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
        _submitRent(id, 1, RENT_SALT, auth);
        _claim(id, 2);
        vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
        _claim(id, 2);
        vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
        _submitRent(id, 2, RENT_SALT, auth);
    }

    function test_rentIsBoundToPeriodLeaseAndExactAmount() public {
        uint256 id = _active();
        uint256 otherId = _active();
        vm.warp(vault.dueAt(id, 1));
        bytes32 nonce = vault.rentNonce(id, 1, RENT_SALT);
        assertEq(nonce, keccak256(abi.encode("RENT", address(vault), id, uint16(1), RENT_SALT)));
        Payment memory right = _payment(RENT, nonce);
        Payment memory wrong = _payment(RENT + 1, nonce);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitRent(id, 1, RENT_SALT, wrong);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitRent(id, 2, RENT_SALT, right);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitRent(otherId, 1, RENT_SALT, right);
        _submitRent(id, 1, RENT_SALT, right);
        assertEq(token.balanceOf(address(vault)), 2 * TARGET);
    }

    function test_claimActorGraceExactAmountAndCureClock() public {
        uint256 id = _active();
        uint256 claimAt = vault.dueAt(id, 1) + GRACE;
        vm.warp(claimAt - 1);
        vm.expectRevert(LeaseVault.TooEarly.selector);
        _claim(id, 1);
        vm.warp(claimAt);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NotLandlord.selector);
        vault.claimMissedRent(id, 1);
        vm.expectEmit(address(vault));
        emit LeaseVault.RentClaimedFromReserve(
            id, 1, landlord, payout, RENT, RENT, SafeCast.toUint40(claimAt + 60)
        );
        _claim(id, 1);
        assertEq(vault.coveredBitmap(id), 2);
        assertEq(vault.paidBitmap(id), 1);
        assertEq(vault.deficit(id), RENT);
        assertEq(uint8(vault.periodState(id, 1)), uint8(LeaseVault.PeriodState.CoveredByReserve));
        assertEq(token.balanceOf(payout), 2 * RENT);
        assertEq(token.balanceOf(address(vault)), RENT);
    }

    function test_partialTopUpsAndSecondClaimDoNotResetCure() public {
        LeaseVault.CreateParams memory p = _params();
        p.cureWindow = 14 days;
        uint256 id = _activate(p);
        vm.warp(vault.dueAt(id, 1) + GRACE);
        _claim(id, 1);
        uint40 deadline = vault.getLease(id).cureDeadline;
        _topUp(id, RENT / 2, TOPUP_SALT);
        assertEq(vault.getLease(id).cureDeadline, deadline);
        vm.warp(vault.dueAt(id, 2) + GRACE);
        _claim(id, 2);
        assertEq(vault.getLease(id).cureDeadline, deadline);
        _topUp(id, vault.deficit(id), TOPUP_SALT);
        assertEq(vault.getLease(id).cureDeadline, 0);
        assertEq(token.balanceOf(address(vault)), TARGET);
    }

    function test_topUpRejectsZeroOverDeficitChangingAmountAndReplay() public {
        uint256 id = _active();
        vm.warp(vault.dueAt(id, 1) + GRACE);
        _claim(id, 1);
        bytes32 nonce = vault.topUpNonce(id, RENT, TOPUP_SALT);
        assertEq(nonce, keccak256(abi.encode("TOPUP", address(vault), id, RENT, TOPUP_SALT)));
        Payment memory auth = _payment(RENT, nonce);
        vm.expectRevert(LeaseVault.OutOfBounds.selector);
        _submitTopUp(id, 0, TOPUP_SALT, auth);
        vm.expectRevert(LeaseVault.AmountExceedsReserve.selector);
        _submitTopUp(id, RENT + 1, TOPUP_SALT, auth);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitTopUp(id, RENT - 1, TOPUP_SALT, auth);
        _submitTopUp(id, RENT, TOPUP_SALT, auth);
        vm.warp(vault.dueAt(id, 2) + GRACE);
        _claim(id, 2);
        vm.expectRevert(LeaseVault.BadNonce.selector);
        _submitTopUp(id, RENT, TOPUP_SALT, auth);
        assertEq(vault.deficit(id), RENT);
    }

    function test_defaultRequiresExpiredCureOrDueUncoveredArrears() public {
        uint256 id = _active();
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotLandlord.selector);
        vault.terminateForDefault(id);
        vm.warp(vault.dueAt(id, 1) + GRACE);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.NoDefault.selector);
        vault.terminateForDefault(id);
        _claim(id, 1);
        uint256 deadline = vault.getLease(id).cureDeadline;
        vm.warp(deadline);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.NoDefault.selector);
        vault.terminateForDefault(id);
        vm.warp(deadline + 1);
        vm.prank(landlord);
        vault.terminateForDefault(id);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Ending));
        assertEq(vault.getLease(id).moveOutAt, deadline + 1);
        assertEq(vault.getLease(id).reserveHeld, RENT);
    }

    function test_reserveExhaustionCanEndLeaseBeforeCureExpires() public {
        LeaseVault.CreateParams memory p = _params();
        p.reserveTarget = RENT;
        p.cureWindow = 14 days;
        uint256 id = _activate(p);
        vm.warp(vault.dueAt(id, 1) + GRACE);
        _claim(id, 1);
        uint256 claimAt = vault.dueAt(id, 2) + GRACE;
        vm.warp(claimAt - 1);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.NoDefault.selector);
        vault.terminateForDefault(id);
        vm.warp(claimAt);
        assertLt(block.timestamp, vault.getLease(id).cureDeadline);
        vm.expectRevert(LeaseVault.InsufficientReserve.selector);
        _claim(id, 2);
        vm.prank(landlord);
        vault.terminateForDefault(id);
        assertEq(vault.getLease(id).reserveHeld, 0);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Ending));
    }

    function test_acceptSumWiderThanUint128() public {
        LeaseVault.CreateParams memory p = _params();
        p.rent = type(uint128).max;
        p.reserveTarget = p.rent;
        token.mint(tenant, uint256(p.rent) + p.reserveTarget);
        _activate(p);
        assertEq(token.balanceOf(payout), p.rent);
        assertEq(token.balanceOf(address(vault)), p.reserveTarget);
    }

    function testFuzz_acceptExactAmounts(uint128 rentSeed, uint8 multiplierSeed, uint16 periodsSeed) public {
        LeaseVault.CreateParams memory p = _params();
        p.rent = uint128(bound(rentSeed, 1, 1e12));
        p.reserveTarget = p.rent * uint128(bound(multiplierSeed, 1, 3));
        p.numPeriods = uint16(bound(periodsSeed, 1, 36));
        token.mint(tenant, uint256(p.rent) + p.reserveTarget);
        uint256 id = _activate(p);
        assertEq(token.balanceOf(address(vault)), p.reserveTarget);
        assertEq(token.balanceOf(payout), p.rent);
        assertEq(vault.leaseEndAt(id), block.timestamp + uint256(p.period) * p.numPeriods);
    }

    function testFuzz_claimOrPayCannotSettleTwice(uint16 k, uint32 timeSeed, bool payFirst, uint128 partSeed)
        public
    {
        uint256 id = _active();
        uint16 period = uint16(bound(k, 1, 4));
        uint256 due = vault.dueAt(id, period);
        vm.warp(due + bound(timeSeed, 0, 2 * PERIOD));
        if (payFirst) {
            _payRent(id, period);
            vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
            _claim(id, period);
        } else {
            if (block.timestamp < due + GRACE) {
                vm.expectRevert(LeaseVault.TooEarly.selector);
                _claim(id, period);
                vm.warp(due + GRACE);
            }
            _claim(id, period);
            uint128 part = uint128(bound(partSeed, 1, RENT));
            _topUp(id, part, TOPUP_SALT);
            assertEq(vault.deficit(id), RENT - part);
            Payment memory auth;
            vm.expectRevert(LeaseVault.PeriodAlreadySettled.selector);
            _submitRent(id, period, RENT_SALT, auth);
        }
        assertEq(vault.paidBitmap(id) & vault.coveredBitmap(id), 0);
        assertEq(token.balanceOf(payout), 2 * RENT);
    }
}
