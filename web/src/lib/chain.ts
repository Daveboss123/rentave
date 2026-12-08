import { createPublicClient, http, parseEventLogs, type Address, type Hash } from "viem";
import { aevumDeployment, aevumTestnet, erc20Abi, leaseVaultAbi, TUSD8_ADDRESS } from "@aevum-kit/aevum";

export const deployment = aevumDeployment;
export const token = TUSD8_ADDRESS;
export const publicClient = createPublicClient({
  chain: aevumTestnet,
  cacheTime: 0,
  transport: http(process.env.NEXT_PUBLIC_AEVUM_RPC_URL || aevumTestnet.rpcUrls.default.http[0], { timeout: 20_000 }),
});

export type Lease = Awaited<ReturnType<typeof readLease>>;
export async function readLease(id: bigint) {
  return publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "getLease", args: [id] });
}

export type PeriodView = { period: number; state: "paid" | "covered" | "overdue" | "due" | "upcoming"; due: bigint };
export async function readPeriods(id: bigint, lease: Lease, now: bigint): Promise<PeriodView[]> {
  const [paid, covered] = await Promise.all([
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "paidBitmap", args: [id] }),
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "coveredBitmap", args: [id] }),
  ]);
  const started = lease.status !== 0 && lease.status !== 5;
  const periods: PeriodView[] = [];
  for (let period = 0; period < lease.numPeriods; period++) {
    const bit = 1n << BigInt(period);
    const due = started
      ? await publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "dueAt", args: [id, period] })
      : 0n;
    const state: PeriodView["state"] = (paid & bit) !== 0n ? "paid"
      : (covered & bit) !== 0n ? "covered"
      : !started ? "upcoming"
      : now >= due + BigInt(lease.grace) ? "overdue"
      : now >= due ? "due" : "upcoming";
    periods.push({ period, state, due });
  }
  return periods;
}

export async function readLeaseIds(address: Address) {
  const [landlord, tenant] = await Promise.all([
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "leasesOfLandlord", args: [address] }),
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "leasesOfTenant", args: [address] }),
  ]);
  return [...new Set([...landlord, ...tenant])].sort((a, b) => (a < b ? 1 : -1));
}

export async function readTokenBalance(address: Address) {
  return publicClient.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] });
}

export async function readChainTime() {
  const block = await publicClient.getBlock({ blockTag: "latest" });
  return { now: block.timestamp, block: block.number };
}

export async function readLeaseEnd(id: bigint) {
  return publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "leaseEndAt", args: [id] });
}

export async function readNextDue(id: bigint) {
  const [found, period, due] = await publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "nextDue", args: [id] });
  return { found, period, due };
}

export async function readProposal(id: bigint) {
  return publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "proposals", args: [id] });
}

export async function readDispute(id: bigint) {
  return publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "disputes", args: [id] });
}

export async function readChecklistHash(id: bigint) {
  return publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "moveOutChecklistHash", args: [id] });
}

export type FeedEvent = {
  txHash: Hash;
  logIndex: number;
  block: string;
  leaseId: string;
  name: string;
  args: Record<string, unknown>;
};
export async function readEvents(leaseId: string): Promise<FeedEvent[]> {
  const response = await fetch(`/api/events?leaseId=${encodeURIComponent(leaseId)}&limit=120`, { cache: "no-store" });
  if (!response.ok) throw new Error("The activity feed is unavailable.");
  const body = await response.json() as { events: FeedEvent[] };
  return body.events;
}

export async function readReceipt(hash: Hash) {
  const [receipt, transaction] = await Promise.all([
    publicClient.getTransactionReceipt({ hash }),
    publicClient.getTransaction({ hash }),
  ]);
  const [block, leaseEvents, tokenEvents] = await Promise.all([
    publicClient.getBlock({ blockNumber: receipt.blockNumber }),
    Promise.resolve(parseEventLogs({ abi: leaseVaultAbi, logs: receipt.logs.filter((log) => log.address.toLowerCase() === deployment.vault.address.toLowerCase()) })),
    Promise.resolve(parseEventLogs({ abi: erc20Abi, logs: receipt.logs.filter((log) => log.address.toLowerCase() === token.toLowerCase()) })),
  ]);
  return { receipt, transaction, block, events: [...leaseEvents, ...tokenEvents] };
}
