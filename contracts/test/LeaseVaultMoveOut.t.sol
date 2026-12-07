// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {LeaseVault} from "../src/LeaseVault.sol";
import {LeaseVaultFixture} from "./helpers/LeaseVaultFixture.sol";

contract LeaseVaultMoveOutTest is LeaseVaultFixture {
    function test_naturalMoveOutRequiresEndAndLandlord() public {
        uint256 id = _active();
        uint256 end = vault.leaseEndAt(id);
        vm.warp(end - 1);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.TooEarly.selector);
        vault.startMoveOut(id, ITEMS);
        vm.warp(end);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NotLandlord.selector);
        vault.startMoveOut(id, ITEMS);

        vm.expectEmit(address(vault));
        emit LeaseVault.MoveOutStarted(id, landlord, SafeCast.toUint40(end), ITEMS);
        vm.prank(landlord);
        vault.startMoveOut(id, ITEMS);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Ending));
        assertEq(vault.moveOutChecklistHash(id), ITEMS);
        assertEq(vault.getLease(id).moveOutAt, end);

        vm.prank(landlord);
        vm.expectRevert(LeaseVault.ChecklistAlreadyRecorded.selector);
        vault.startMoveOut(id, COUNTER_ITEMS);
        assertEq(vault.moveOutChecklistHash(id), ITEMS);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        vault.claimMissedRent(id, 4);
        Payment memory auth;
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        _submitRent(id, 4, RENT_SALT, auth);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        _submitTopUp(id, 1, TOPUP_SALT, auth);
        (bool found,,) = vault.nextDue(id);
        assertFalse(found);
    }

    function test_cannotMoveOutFromProposed() public {
        uint256 id = _create(_params());
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        vault.startMoveOut(id, ITEMS);
    }

    function test_checklistAfterDefaultDoesNotRestartClaimWindow() public {
        uint256 id = _active();
        vm.warp(vault.dueAt(id, 1) + GRACE);
        _claim(id, 1);
        vm.warp(uint256(vault.getLease(id).cureDeadline) + 1);
        vm.prank(landlord);
        vault.terminateForDefault(id);
        uint40 began = vault.getLease(id).moveOutAt;
        vm.warp(uint256(began) + 15);
        vm.prank(landlord);
        vault.startMoveOut(id, ITEMS);
        assertEq(vault.getLease(id).moveOutAt, began);
        vm.warp(uint256(began) + _params().claimWindow + 1);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.startMoveOut(id, COUNTER_ITEMS);

        vm.prank(outsider);
        vault.releaseIfLandlordSilent(id);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
        assertEq(token.balanceOf(address(vault)), 0);
    }

    function test_proposalNeedsLandlordWindowReserveAndItems() public {
        uint256 id = _ending();
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotLandlord.selector);
        vault.proposeDeductions(id, 10, ITEMS);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.AmountExceedsReserve.selector);
        vault.proposeDeductions(id, TARGET + 1, ITEMS);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.MissingItemsHash.selector);
        vault.proposeDeductions(id, 1, bytes32(0));

        vm.warp(block.timestamp + _params().claimWindow);
        uint40 responseEnds = uint40(block.timestamp + _params().responseWindow);
        vm.expectEmit(address(vault));
        emit LeaseVault.DeductionsProposed(id, landlord, TARGET, ITEMS, responseEnds);
        vm.prank(landlord);
        vault.proposeDeductions(id, TARGET, ITEMS);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.ProposalAlreadyExists.selector);
        vault.proposeDeductions(id, 0, bytes32(0));

        (uint128 amount, bytes32 itemsHash, uint40 respondBy) = vault.proposals(id);
        assertEq(amount, TARGET);
        assertEq(itemsHash, ITEMS);
        assertEq(respondBy, responseEnds);
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.ProposalAlreadyExists.selector);
        vault.releaseIfLandlordSilent(id);
    }

    function test_zeroDeductionsReleaseEverythingImmediately() public {
        uint256 id = _ending();
        uint256 tenantBefore = token.balanceOf(tenant);
        vm.expectEmit(address(vault));
        emit LeaseVault.SettlementFinalized(
            id, payout, tenant, 0, TARGET, LeaseVault.Resolution.ZeroDeductions
        );
        vm.prank(landlord);
        vault.proposeDeductions(id, 0, bytes32(0));
        assertEq(token.balanceOf(tenant) - tenantBefore, TARGET);
        assertEq(token.balanceOf(payout), RENT);
        assertEq(token.balanceOf(address(vault)), 0);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
    }

    function test_landlordSilenceReleasesReserveAfterClaimWindow() public {
        uint256 id = _ending();
        uint256 tenantBefore = token.balanceOf(tenant);
        vm.warp(block.timestamp + _params().claimWindow);
        vm.expectRevert(LeaseVault.WindowNotElapsed.selector);
        vault.releaseIfLandlordSilent(id);
        vm.warp(block.timestamp + 1);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.proposeDeductions(id, 1, ITEMS);
        vm.expectEmit(address(vault));
        emit LeaseVault.ReserveReleased(id, tenant, TARGET);
        vm.prank(outsider);
        vault.releaseIfLandlordSilent(id);
        assertEq(token.balanceOf(tenant) - tenantBefore, TARGET);
        assertEq(vault.getLease(id).reserveHeld, 0);
        assertEq(vault.getLease(id).contested, 0);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        vault.releaseIfLandlordSilent(id);
    }

    function test_noProposalCannotBeAcceptedCounteredOrFinalised() public {
        uint256 id = _ending();
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NoProposal.selector);
        vault.acceptDeductions(id);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NoProposal.selector);
        vault.counterDeductions(id, 0, COUNTER_ITEMS);
        vm.expectRevert(LeaseVault.NoProposal.selector);
        vault.finalizeSilent(id);
    }

    function test_tenantMayAcceptThroughResponseDeadline() public {
        uint128 amount = 80_000;
        uint256 id = _proposedDeductions(amount);
        (,, uint40 respondBy) = vault.proposals(id);
        vm.warp(respondBy);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.NotTenant.selector);
        vault.acceptDeductions(id);
        uint256 tenantBefore = token.balanceOf(tenant);
        vm.expectEmit(address(vault));
        emit LeaseVault.SettlementFinalized(
            id, payout, tenant, amount, TARGET - amount, LeaseVault.Resolution.Accepted
        );
        vm.prank(tenant);
        vault.acceptDeductions(id);
        assertEq(token.balanceOf(tenant) - tenantBefore, TARGET - amount);
        assertEq(token.balanceOf(payout), RENT + amount);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
    }

    function test_tenantSilenceFinalisesOnlyAfterResponseDeadline() public {
        uint128 amount = 44_000;
        uint256 id = _proposedDeductions(amount);
        (,, uint40 respondBy) = vault.proposals(id);
        vm.warp(respondBy);
        vm.expectRevert(LeaseVault.WindowNotElapsed.selector);
        vault.finalizeSilent(id);
        vm.warp(uint256(respondBy) + 1);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.acceptDeductions(id);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.counterDeductions(id, 0, COUNTER_ITEMS);

        vm.expectEmit(address(vault));
        emit LeaseVault.SettlementFinalized(
            id, payout, tenant, amount, TARGET - amount, LeaseVault.Resolution.TenantSilent
        );
        vm.prank(outsider);
        vault.finalizeSilent(id);
        assertEq(token.balanceOf(payout), RENT + amount);
        assertEq(token.balanceOf(address(vault)), 0);
        vm.expectRevert(LeaseVault.WrongStatus.selector);
        vault.finalizeSilent(id);
    }

    function test_counterReturnsUncontestedAmountsAtOnce() public {
        uint128 amount = 120_000;
        uint128 concession = 35_000;
        uint256 id = _proposedDeductions(amount);
        (,, uint40 respondBy) = vault.proposals(id);
        vm.warp(respondBy);
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotTenant.selector);
        vault.counterDeductions(id, concession, COUNTER_ITEMS);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.AmountExceedsProposal.selector);
        vault.counterDeductions(id, amount + 1, COUNTER_ITEMS);
        uint256 tenantBefore = token.balanceOf(tenant);
        uint40 hardDeadline = uint40(block.timestamp + 90 seconds);
        vm.expectEmit(address(vault));
        emit LeaseVault.DeductionsDisputed(
            id, tenant, payout, concession, TARGET - amount, amount - concession, COUNTER_ITEMS, hardDeadline
        );
        vm.prank(tenant);
        vault.counterDeductions(id, concession, COUNTER_ITEMS);

        LeaseVault.Lease memory l = vault.getLease(id);
        assertEq(uint8(l.status), uint8(LeaseVault.Status.Disputed));
        assertEq(l.reserveHeld, 0);
        assertEq(l.contested, amount - concession);
        assertEq(token.balanceOf(address(vault)), l.contested);
        assertEq(token.balanceOf(tenant) - tenantBefore, TARGET - amount);
        assertEq(token.balanceOf(payout), RENT + concession);
        (uint128 conceded, uint40 deadline,, address proposer, bytes32 counterHash) = vault.disputes(id);
        assertEq(conceded, concession);
        assertEq(deadline, hardDeadline);
        assertEq(proposer, address(0));
        assertEq(counterHash, COUNTER_ITEMS);
    }

    function test_fullCounterConcessionClosesWithoutLockingFunds() public {
        uint256 id = _proposedDeductions(TARGET);
        uint256 tenantBefore = token.balanceOf(tenant);
        vm.prank(tenant);
        vault.counterDeductions(id, TARGET, COUNTER_ITEMS);
        assertEq(token.balanceOf(tenant), tenantBefore);
        assertEq(token.balanceOf(payout), RENT + TARGET);
        assertEq(token.balanceOf(address(vault)), 0);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
    }

    function test_splitRequiresOtherPartyAndExactCurrentOffer() public {
        uint256 id = _disputed(100, 20);
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotParty.selector);
        vault.proposeSplit(id, 30);
        vm.prank(outsider);
        vm.expectRevert(LeaseVault.NotParty.selector);
        vault.confirmSplit(id, 30);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NoSplitProposal.selector);
        vault.confirmSplit(id, 30);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.AmountExceedsReserve.selector);
        vault.proposeSplit(id, 81);

        vm.expectEmit(address(vault));
        emit LeaseVault.SplitProposed(id, tenant, 30);
        vm.prank(tenant);
        vault.proposeSplit(id, 30);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.NotOtherParty.selector);
        vault.confirmSplit(id, 30);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.SplitDoesNotMatch.selector);
        vault.confirmSplit(id, 31);

        (, uint40 deadline,,,) = vault.disputes(id);
        vm.warp(deadline);
        vm.expectEmit(address(vault));
        emit LeaseVault.SplitAgreed(id, landlord, 30, 50);
        vm.prank(landlord);
        vault.confirmSplit(id, 30);
        assertEq(token.balanceOf(payout), RENT + 20 + 30);
        assertEq(token.balanceOf(address(vault)), 0);
    }

    function test_timeoutRoundsTowardTenantAndRejectsExpiredNegotiation() public {
        uint256 id = _disputed(7, 0);
        vm.prank(landlord);
        vault.proposeSplit(id, 1);
        (, uint40 hardDeadline,,,) = vault.disputes(id);
        vm.warp(hardDeadline);
        vm.expectRevert(LeaseVault.WindowNotElapsed.selector);
        vault.finalizeTimeout(id);
        vm.warp(uint256(hardDeadline) + 1);
        vm.prank(landlord);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.proposeSplit(id, 2);
        vm.prank(tenant);
        vm.expectRevert(LeaseVault.TooLate.selector);
        vault.confirmSplit(id, 1);

        uint256 tenantBefore = token.balanceOf(tenant);
        vm.expectEmit(address(vault));
        emit LeaseVault.SettlementFinalized(id, payout, tenant, 3, 4, LeaseVault.Resolution.DisputeTimeout);
        vm.prank(outsider);
        vault.finalizeTimeout(id);
        assertEq(token.balanceOf(tenant) - tenantBefore, 4);
        assertEq(token.balanceOf(payout), RENT + 3);
        assertEq(token.balanceOf(address(vault)), 0);
        assertEq(vault.getLease(id).contested, 0);
    }

    function test_settlementRevertsAtomicallyIfTokenRefusesARecipient() public {
        uint128 amount = 70_000;
        uint256 id = _proposedDeductions(amount);
        uint256 tenantBefore = token.balanceOf(tenant);
        bytes memory notAllowed = abi.encodeWithSignature("Error(string)", "recipient blocked");
        vm.mockCallRevert(
            address(token), abi.encodeCall(IERC20.transfer, (tenant, TARGET - amount)), notAllowed
        );
        vm.prank(tenant);
        vm.expectRevert(notAllowed);
        vault.acceptDeductions(id);
        vm.clearMockedCalls();
        assertEq(token.balanceOf(payout), RENT);
        assertEq(token.balanceOf(tenant), tenantBefore);
        assertEq(token.balanceOf(address(vault)), TARGET);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Ending));
    }

    function test_donationIsNotPartOfAReserveAndPayoutCannotBeChanged() public {
        uint256 id = _proposedDeductions(TARGET);
        vm.prank(tenant);
        assertTrue(token.transfer(address(vault), 1));
        vm.prank(landlord);
        (bool changed,) =
            address(vault).call(abi.encodeWithSignature("requestPayoutChange(uint256,address)", id, outsider));
        assertFalse(changed);
        assertEq(vault.getLease(id).payout, payout);
        vm.prank(tenant);
        vault.acceptDeductions(id);
        assertEq(token.balanceOf(address(vault)), 1);
        assertEq(vault.getLease(id).reserveHeld, 0);
        assertEq(token.balanceOf(outsider), 0);
    }

    function testFuzz_counterAndSplitConserveEveryBaseUnit(
        uint128 amountSeed,
        uint128 concedeSeed,
        uint128 shareSeed
    ) public {
        uint128 amount = uint128(bound(amountSeed, 1, TARGET));
        uint128 concede = uint128(bound(concedeSeed, 0, amount - 1));
        uint128 landlordShare = uint128(bound(shareSeed, 0, amount - concede));
        uint256 tenantBefore = token.balanceOf(tenant);
        uint256 id = _disputed(amount, concede);
        vm.prank(landlord);
        vault.proposeSplit(id, landlordShare);
        vm.prank(tenant);
        vault.confirmSplit(id, landlordShare);

        assertEq(token.balanceOf(address(vault)), 0);
        assertEq(token.balanceOf(payout), RENT + concede + landlordShare);
        assertEq(tenantBefore - token.balanceOf(tenant), RENT + concede + landlordShare);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Closed));
    }
}
