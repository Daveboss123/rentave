// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {LeaseVault} from "../src/LeaseVault.sol";
import {ITusd8} from "../src/interfaces/ITusd8.sol";

/// @notice Use `make deploy-aevum ACCOUNT=<encrypted-keystore-name>` to send legacy transactions.
contract Deploy is Script {
    uint256 internal constant AEVUM_CHAIN_ID = 44005;
    uint256 internal constant AEVUM_FORK_CHAIN_ID = 440050;
    ITusd8 internal constant TUSD8 = ITusd8(0x456569838f1d43009A91ebA4263147Afd7233483);

    error UnsupportedChain(uint256 chainId);

    function run() external returns (ERC2771Forwarder forwarder, LeaseVault vault) {
        if (block.chainid != AEVUM_CHAIN_ID && block.chainid != AEVUM_FORK_CHAIN_ID) {
            revert UnsupportedChain(block.chainid);
        }

        vm.startBroadcast();
        forwarder = new ERC2771Forwarder("LeaseVaultForwarder");
        vault = new LeaseVault(TUSD8, address(forwarder));
        vm.stopBroadcast();
    }
}
