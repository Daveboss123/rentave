import type { Address, Hash, Hex } from "viem";

export type Bucket = { key: string; units: number; maximum: number; ttlMs: number };

export interface Controls {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlMs: number): Promise<void>;
  take<T>(key: string): Promise<T | null>;
  reserve(buckets: Bucket[]): Promise<boolean>;
  acquire(key: string, owner: string, ttlMs: number): Promise<boolean>;
  release(key: string, owner: string): Promise<void>;
}

export type InviteEnvelope = { iv: Hex; ciphertext: Hex };
export type LeaseDocument = {
  leaseId: string;
  termsHash: Hash;
  canonicalJson: string;
  createdBy: Address;
  createdAt: string;
  inviteEnvelope: InviteEnvelope | null;
};

export type CachedEvent = {
  txHash: Hash;
  logIndex: number;
  block: string;
  leaseId: string;
  name: string;
  args: Record<string, unknown>;
};

export interface DataStore {
  document(leaseId: string): Promise<LeaseDocument | null>;
  putDocument(document: LeaseDocument): Promise<void>;
  lastBlock(): Promise<bigint | null>;
  sync(events: CachedEvent[], through: bigint): Promise<void>;
  events(leaseIds: string[], limit: number): Promise<CachedEvent[]>;
  pending(limit: number): Promise<string[]>;
  removePending(leaseId: string): Promise<void>;
}

export function settlementTransitions(events: CachedEvent[]) {
  const updates = new Map<string, boolean>();
  for (const { name, leaseId } of events) {
    if (name === "MoveOutStarted" || name === "DefaultTerminated" || name === "DeductionsDisputed") updates.set(leaseId, true);
    if (name === "SettlementFinalized") updates.set(leaseId, false);
  }
  return updates;
}
