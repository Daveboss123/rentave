// Authorization typed data adapted from Aevum Starter Kit, PQA Labs (MIT).
import type { Address, Hex } from "viem";
import { tusd8Domain } from "./contracts";

/** EIP-712 types for a signed token payment to the vault. */
export const receiveWithAuthorizationTypes = {
  ReceiveWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export interface ReceiveAuthorization {
  from: Address;
  /** Must be the vault. */
  to: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  /** Must match the vault's nonce for the lease and action. */
  nonce: Hex;
}

/**
 * Typed data for `signTypedData` (viem / wagmi). Pass the result straight to the wallet.
 *
 *   const sig = await walletClient.signTypedData({ account, ...receiveTypedData(...) })
 */
export function receiveTypedData(chainId: number, token: Address, message: ReceiveAuthorization) {
  return {
    domain: tusd8Domain(chainId, token),
    types: receiveWithAuthorizationTypes,
    primaryType: "ReceiveWithAuthorization" as const,
    message,
  };
}

/** Allow a minute of clock skew and expire after 30 minutes by default. */
export function authorizationWindow(seconds = 1800, nowMs = Date.now()) {
  const now = BigInt(Math.floor(nowMs / 1000));
  return { validAfter: now > 60n ? now - 60n : 0n, validBefore: now + BigInt(seconds) };
}
