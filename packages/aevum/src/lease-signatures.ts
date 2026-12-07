import type { Address, Hex } from "viem";

export const LEASE_VAULT_DOMAIN_NAME = "LeaseVault";
export const LEASE_FORWARDER_DOMAIN_NAME = "LeaseVaultForwarder";

const inviteClaimTypes = {
  InviteClaim: [
    { name: "leaseId", type: "uint256" },
    { name: "tenant", type: "address" },
  ],
} as const;

const forwardRequestTypes = {
  ForwardRequest: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "gas", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint48" },
    { name: "data", type: "bytes" },
  ],
} as const;

export function inviteClaimTypedData(chainId: number, vault: Address, leaseId: bigint, tenant: Address) {
  return {
    domain: { name: LEASE_VAULT_DOMAIN_NAME, version: "1", chainId, verifyingContract: vault },
    types: inviteClaimTypes,
    primaryType: "InviteClaim",
    message: { leaseId, tenant },
  } as const;
}

export interface ForwardedLeaseAction {
  from: Address;
  to: Address;
  gas: bigint;
  nonce: bigint;
  deadline: number;
  data: Hex;
}

/** The nonce is signed, but read by the forwarder rather than passed in its execute tuple. */
export function forwardRequestTypedData(chainId: number, forwarder: Address, action: ForwardedLeaseAction) {
  return {
    domain: { name: LEASE_FORWARDER_DOMAIN_NAME, version: "1", chainId, verifyingContract: forwarder },
    types: forwardRequestTypes,
    primaryType: "ForwardRequest",
    message: { ...action, value: 0n },
  } as const;
}
