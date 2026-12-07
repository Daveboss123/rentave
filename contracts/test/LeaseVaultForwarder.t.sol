// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {Errors} from "@openzeppelin/contracts/utils/Errors.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {LeaseVault} from "../src/LeaseVault.sol";
import {LeaseVaultFixture} from "./helpers/LeaseVaultFixture.sol";

contract LeaseVaultForwarderTest is LeaseVaultFixture {
    bytes32 private constant REQUEST_TYPEHASH = keccak256(
        "ForwardRequest(address from,address to,uint256 value,uint256 gas,uint256 nonce,uint48 deadline,bytes data)"
    );

    function test_relayerCanCreateClaimAndCancelForLandlordWithNoGas() public {
        ERC2771Forwarder.ForwardRequestData memory req = _request(
            landlord,
            landlordKey,
            address(vault),
            abi.encodeCall(vault.createLease, (_params())),
            0,
            _deadline()
        );
        assertEq(landlord.balance, 0);
        assertTrue(forwarder.verify(req));
        vm.prank(relayer);
        forwarder.execute(req);
        assertEq(vault.getLease(1).landlord, landlord);
        assertEq(forwarder.nonces(landlord), 1);
        assertFalse(forwarder.verify(req));
        vm.expectRevert();
        forwarder.execute(req);

        _submitAccept(1, tenant, "", ACCEPT_SALT, _acceptPayment(1));
        vm.warp(vault.dueAt(1, 1) + GRACE);
        req = _request(
            landlord,
            landlordKey,
            address(vault),
            abi.encodeCall(vault.claimMissedRent, (1, uint16(1))),
            0,
            _deadline()
        );
        vm.prank(relayer);
        forwarder.execute(req);
        assertEq(vault.coveredBitmap(1), 2);
        assertEq(token.balanceOf(payout), 2 * RENT);

        uint256 otherId = _create(_params());
        req = _request(
            landlord,
            landlordKey,
            address(vault),
            abi.encodeCall(vault.cancelLease, (otherId)),
            0,
            _deadline()
        );
        vm.prank(relayer);
        forwarder.execute(req);
        assertEq(uint8(vault.getLease(otherId).status), uint8(LeaseVault.Status.Cancelled));
        assertEq(forwarder.nonces(landlord), 3);
    }

    function test_relayerCanActForTenantDuringMoveOut() public {
        uint256 id = _proposedDeductions(50_000);
        ERC2771Forwarder.ForwardRequestData memory req = _request(
            tenant,
            tenantKey,
            address(vault),
            abi.encodeCall(vault.counterDeductions, (id, uint128(10_000), COUNTER_ITEMS)),
            0,
            _deadline()
        );
        assertEq(tenant.balance, 0);
        vm.prank(relayer);
        forwarder.execute(req);
        assertEq(vault.getLease(id).contested, 40_000);
        assertEq(forwarder.nonces(tenant), 1);
    }

    function test_forwarderDoesNotMakeWrongActorLandlord() public {
        uint256 id = _create(_params());
        ERC2771Forwarder.ForwardRequestData memory req = _request(
            tenant, tenantKey, address(vault), abi.encodeCall(vault.cancelLease, (id)), 0, _deadline()
        );
        assertTrue(forwarder.verify(req));
        vm.prank(relayer);
        vm.expectRevert(Errors.FailedCall.selector);
        forwarder.execute(req);
        assertEq(forwarder.nonces(tenant), 0);
        assertEq(uint8(vault.getLease(id).status), uint8(LeaseVault.Status.Proposed));
    }

    function test_untrustedCallerCannotAppendLandlordAddress() public {
        uint256 id = _create(_params());
        vm.prank(outsider);
        (bool success, bytes memory revertData) =
            address(vault).call(abi.encodePacked(abi.encodeCall(vault.cancelLease, (id)), landlord));
        assertFalse(success);
        assertEq(revertData, abi.encodeWithSelector(LeaseVault.NotLandlord.selector));
    }

    function test_forwarderRejectsExpiredModifiedAndWrongChainSignatures() public {
        uint256 id = _create(_params());
        bytes memory callData = abi.encodeCall(vault.cancelLease, (id));
        ERC2771Forwarder.ForwardRequestData memory req =
            _request(landlord, landlordKey, address(vault), callData, 0, _deadline());
        req.data = abi.encodeCall(vault.cancelLease, (id + 1));
        assertFalse(forwarder.verify(req));
        vm.expectRevert();
        forwarder.execute(req);

        req.data = callData;
        uint256 initialChain = block.chainid;
        vm.chainId(initialChain + 1);
        assertFalse(forwarder.verify(req));
        vm.chainId(initialChain);
        assertTrue(forwarder.verify(req));

        vm.warp(uint256(req.deadline) + 1);
        assertFalse(forwarder.verify(req));
        vm.expectRevert(
            abi.encodeWithSelector(ERC2771Forwarder.ERC2771ForwarderExpiredRequest.selector, req.deadline)
        );
        forwarder.execute(req);
        assertEq(forwarder.nonces(landlord), 0);
    }

    function test_forwarderRejectsUntrustedTargetAndDoesNotLeaveValueInVault() public {
        uint256 id = _create(_params());
        bytes memory cancel = abi.encodeCall(vault.cancelLease, (id));
        ERC2771Forwarder.ForwardRequestData memory req =
            _request(landlord, landlordKey, address(token), cancel, 0, _deadline());
        assertFalse(forwarder.verify(req));
        vm.expectRevert(
            abi.encodeWithSelector(
                ERC2771Forwarder.ERC2771UntrustfulTarget.selector, address(token), address(forwarder)
            )
        );
        forwarder.execute(req);

        req = _request(landlord, landlordKey, address(vault), cancel, 1, _deadline());
        vm.expectRevert(
            abi.encodeWithSelector(ERC2771Forwarder.ERC2771ForwarderMismatchedValue.selector, 1, 0)
        );
        forwarder.execute(req);

        vm.deal(relayer, 1);
        vm.prank(relayer);
        vm.expectRevert(Errors.FailedCall.selector);
        forwarder.execute{value: 1}(req);
        assertEq(address(vault).balance, 0);
        assertEq(forwarder.nonces(landlord), 0);
    }

    function test_deployRejectsAnyOtherChain() public {
        Deploy script = new Deploy();
        vm.chainId(31337);
        vm.expectRevert(abi.encodeWithSelector(Deploy.UnsupportedChain.selector, uint256(31337)));
        script.run();
    }

    function _deadline() private view returns (uint48) {
        return uint48(block.timestamp + 30 minutes);
    }

    function _request(
        address from,
        uint256 key,
        address to,
        bytes memory data,
        uint256 value,
        uint48 deadline
    ) private view returns (ERC2771Forwarder.ForwardRequestData memory) {
        uint256 callGas = 750_000;
        bytes32 structHash = keccak256(
            abi.encode(
                REQUEST_TYPEHASH, from, to, value, callGas, forwarder.nonces(from), deadline, keccak256(data)
            )
        );
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", _domain("LeaseVaultForwarder", address(forwarder)), structHash)
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return ERC2771Forwarder.ForwardRequestData({
            from: from,
            to: to,
            value: value,
            gas: callGas,
            deadline: deadline,
            data: data,
            signature: abi.encodePacked(r, s, v)
        });
    }
}
