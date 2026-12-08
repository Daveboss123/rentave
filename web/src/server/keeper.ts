import { timingSafeEqual } from "node:crypto";
import { encodeFunctionData } from "viem";
import { leaseVaultAbi } from "@aevum-kit/aevum";
import { contractIssue, readLease } from "./chain";
import { syncEvents } from "./events";
import { ApiError, json, requireApi } from "./http";
import type { Services } from "./services";
import { sendLegacy } from "./tx";

const MAX_PER_RUN = 10;

function authorized(request: Request, secret: string | undefined) {
  if (!secret) return false;
  const supplied = request.headers.get("x-keeper-secret")
    ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!supplied) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function dueAction(context: Services, id: bigint, now: bigint) {
  const lease = await readLease(context, id);
  if (lease.status === 2) {
    const proposal = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "proposals", args: [id] });
    if (proposal[2] !== 0 && now > BigInt(proposal[2])) {
      return { name: "finalizeSilent", data: encodeFunctionData({ abi: leaseVaultAbi, functionName: "finalizeSilent", args: [id] }) };
    }
    if (proposal[2] === 0 && now > BigInt(lease.moveOutAt) + BigInt(lease.claimWindow)) {
      return { name: "releaseIfLandlordSilent", data: encodeFunctionData({ abi: leaseVaultAbi, functionName: "releaseIfLandlordSilent", args: [id] }) };
    }
  }
  if (lease.status === 3) {
    const dispute = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "disputes", args: [id] });
    if (now > BigInt(dispute[1])) {
      return { name: "finalizeTimeout", data: encodeFunctionData({ abi: leaseVaultAbi, functionName: "finalizeTimeout", args: [id] }) };
    }
  }
  return null;
}

export async function runKeeper(request: Request, context: Services) {
  requireApi(authorized(request, context.config.keeperSecret), 401, "KEEPER_AUTH", "The keeper token is not valid.");
  const synced = await syncEvents(context);
  const block = await context.client.getBlock({ blockTag: "latest" });
  const pending = await context.store.pending(MAX_PER_RUN);
  const finalized: string[] = [];
  const skipped: { leaseId: string; reason: string }[] = [];
  for (const value of pending) {
    const id = BigInt(value);
    let action: Awaited<ReturnType<typeof dueAction>>;
    try { action = await dueAction(context, id, block.timestamp); }
    catch (error) {
      if (error instanceof ApiError) { skipped.push({ leaseId: value, reason: error.code }); continue; }
      throw error;
    }
    if (!action) continue;
    try {
      await sendLegacy(context, context.config.vault, action.data);
      finalized.push(`${value}:${action.name}`);
      await context.store.removePending(value);
    } catch (error) {
      if (error instanceof ApiError) { skipped.push({ leaseId: value, reason: error.code }); continue; }
      const issue = contractIssue(error);
      skipped.push({ leaseId: value, reason: issue || "CALL_REFUSED" });
      if (issue === "WrongStatus" || issue === "LeaseNotFound") await context.store.removePending(value);
    }
  }
  return json({ synced: { ...synced, from: String(synced.from), through: String(synced.through) }, finalized, skipped, checked: pending.length });
}
