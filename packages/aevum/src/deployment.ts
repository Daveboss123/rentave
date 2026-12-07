import { getAddress, type Hash } from "viem";
import manifest from "../../../deployments/aevum.json";

export const aevumDeployment = {
  ...manifest,
  deployer: getAddress(manifest.deployer),
  token: getAddress(manifest.token),
  deployBlock: BigInt(manifest.deployBlock),
  vault: {
    ...manifest.vault,
    address: getAddress(manifest.vault.address),
    transactionHash: manifest.vault.transactionHash as Hash,
  },
  forwarder: {
    ...manifest.forwarder,
    address: getAddress(manifest.forwarder.address),
    transactionHash: manifest.forwarder.transactionHash as Hash,
  },
} as const;
