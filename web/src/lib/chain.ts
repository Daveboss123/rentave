import { createPublicClient, http, parseEventLogs, type Address, type Hash } from "viem";
import { aevumDeployment, aevumTestnet, erc20Abi, leaseVaultAbi, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { leaseHasStarted, rentSchedule, type PeriodView } from "./lease-schedule";

export type { PeriodView } from "./lease-schedule";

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

export async function readPeriods(id: bigint, lease: Lease, now: bigint): Promise<PeriodView[]> {
  if (!leaseHasStarted(lease)) return rentSchedule(lease, now);
  const [paid, covered] = await Promise.all([
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "paidBitmap", args: [id] }),
    publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "coveredBitmap", args: [id] }),
  ]);
  return rentSchedule(lease, now, paid, covered);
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
  return (await readActivity(leaseId)).events;
}

export async function readActivity(leaseId: string, scope?: "recent" | "full"): Promise<{ events: FeedEvent[]; partial?: boolean }> {
  const response = await fetch(`/api/events?leaseId=${encodeURIComponent(leaseId)}&limit=120${scope ? `&scope=${scope}` : ""}`, { cache: "no-store" });
  if (!response.ok) throw new Error("The activity feed is unavailable.");
  return response.json() as Promise<{ events: FeedEvent[]; partial?: boolean }>;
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
