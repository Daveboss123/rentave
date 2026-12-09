import { leaseVaultAbi } from "@aevum-kit/aevum";
import { getAddress, isAddress, parseEventLogs, type Address } from "viem";
import { clientBucket, json, requireApi } from "./http";
import type { Services } from "./services";
import type { CachedEvent } from "./store";

const CHUNK = 900n;
const RECENT_BLOCKS = 2n * CHUNK;

export function activityRange(deployBlock: bigint, cursor: bigint | null, latest: bigint, recent: boolean) {
  const afterCache = cursor !== null && cursor >= deployBlock ? cursor + 1n : deployBlock;
  const recentStart = latest - RECENT_BLOCKS + 1n;
  const from = recent && recentStart > afterCache ? recentStart : afterCache;
  return { from, partial: from > afterCache };
}

function jsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, jsonSafe(entry)]));
  return value;
}

function toCached(logs: Awaited<ReturnType<Services["client"]["getLogs"]>>, ids?: Set<string>) {
  const parsed = parseEventLogs({ abi: leaseVaultAbi, logs });
  const events: CachedEvent[] = [];
  for (const event of parsed) {
    const args = event.args as Record<string, unknown> | undefined;
    const leaseId = args?.leaseId === undefined ? null : String(args.leaseId);
    if (!leaseId || (ids && !ids.has(leaseId))) continue;
    events.push({ txHash: event.transactionHash, logIndex: event.logIndex, block: String(event.blockNumber),
      leaseId, name: event.eventName, args: jsonSafe(args) as Record<string, unknown> });
  }
  return events;
}

async function chainEvents(context: Services, fromBlock: bigint, toBlock: bigint, ids?: Set<string>) {
  const events: CachedEvent[] = [];
  for (let start = fromBlock; start <= toBlock; start += CHUNK) {
    const end = start + CHUNK - 1n > toBlock ? toBlock : start + CHUNK - 1n;
    const logs = await context.client.getLogs({ address: context.config.vault, fromBlock: start, toBlock: end });
    events.push(...toCached(logs, ids));
  }
  return events;
}

async function leaseIdsFor(context: Services, wallet: Address) {
  const [landlord, tenant] = await Promise.all([
    context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi, functionName: "leasesOfLandlord", args: [wallet] }),
    context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi, functionName: "leasesOfTenant", args: [wallet] }),
  ]);
  return [...new Set([...landlord, ...tenant].map(String))];
}

export async function eventFeed(request: Request, context: Services) {
  const url = new URL(request.url);
  const minute = Math.floor(Date.now() / 60_000);
  requireApi(await context.controls.reserve([{ key: `events:ip:${clientBucket(request, context.config.trustedHeader)}:${minute}`,
    units: 1, maximum: 40, ttlMs: 120_000 }]), 429, "RATE_LIMITED", "Please wait a moment before refreshing events.");
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "80") || 80, 1), 200);
  const rawId = url.searchParams.get("leaseId");
  const rawAddress = url.searchParams.get("address");
  requireApi(Boolean(rawId) !== Boolean(rawAddress), 400, "BAD_QUERY", "Ask for one lease or one wallet.");
  let ids: string[];
  if (rawId) {
    requireApi(/^[1-9]\d{0,77}$/.test(rawId), 400, "BAD_QUERY", "That lease id is invalid.");
    ids = [rawId];
  } else {
    requireApi(rawAddress && isAddress(rawAddress), 400, "BAD_QUERY", "That wallet address is invalid.");
    ids = await leaseIdsFor(context, getAddress(rawAddress));
    if (!ids.length) return json({ events: [], source: "chain" });
  }
  const scope = url.searchParams.get("scope");
  const [cached, cursor] = await Promise.all([
    context.store.events(ids, limit),
    scope === "recent" || scope === "full" ? context.store.lastBlock() : Promise.resolve(null),
  ]);
  if (scope !== "recent" && scope !== "full" && cached.length) return json({ events: cached, source: "cache" });
  const latest = await context.client.getBlockNumber({ cacheTime: 0 });
  const { from, partial } = activityRange(context.config.deployBlock, cursor, latest, scope === "recent");
  const fetched = await chainEvents(context, from, latest, new Set(ids));
  const merged = new Map([...cached, ...fetched].map((event) => [`${event.txHash}:${event.logIndex}`, event]));
  const rebuilt = [...merged.values()]
    .sort((a, b) => a.block === b.block ? b.logIndex - a.logIndex : BigInt(a.block) < BigInt(b.block) ? 1 : -1)
    .slice(0, limit);
  return json({ events: rebuilt, source: "chain", partial });
}

export async function syncEvents(context: Services) {
  const latest = await context.client.getBlockNumber({ cacheTime: 0 });
  const last = await context.store.lastBlock();
  const from = last === null ? context.config.deployBlock : last + 1n;
  if (from > latest) return { from, through: latest, events: 0, skipped: true };
  let through = from - 1n;
  let count = 0;
  for (let start = from; start <= latest; start += CHUNK) {
    const end = start + CHUNK - 1n > latest ? latest : start + CHUNK - 1n;
    const logs = await context.client.getLogs({ address: context.config.vault, fromBlock: start, toBlock: end });
    const events = toCached(logs);
    if (events.length) {
      await context.store.sync(events, end);
      count += events.length;
    } else {
      await context.store.sync([], end);
    }
    through = end;
  }
  return { from, through, events: count, skipped: false };
}

export async function rebuildIntoCache(context: Services, ids: string[]) {
  const latest = await context.client.getBlockNumber({ cacheTime: 0 });
  return (await chainEvents(context, context.config.deployBlock, latest, new Set(ids)));
}
