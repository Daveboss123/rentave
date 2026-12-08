import { randomBytes } from "node:crypto";
import { z } from "zod";
import { sessionWallet } from "./auth";
import { readLease } from "./chain";
import { checkOrigin, json, readJson, requireApi } from "./http";
import { leaseId, validate } from "./shape";
import type { Services } from "./services";

const SHARE_MS = 30 * 24 * 60 * 60_000;
type Share = { leaseId: string; tenant: string; expiresAt: number };
const createInput = z.strictObject({ leaseId });
const revokeInput = z.strictObject({ token: z.string().regex(/^[0-9a-f]{64}$/) });

export async function createShare(request: Request, context: Services) {
  checkOrigin(request, context.config.origin, true);
  const wallet = await sessionWallet(request, context);
  requireApi(wallet, 401, "SIGN_IN_REQUIRED", "Sign in to share a rent record.");
  const input = validate(createInput, await readJson(request, 2_048));
  const lease = await readLease(context, input.leaseId);
  requireApi(wallet === lease.tenant, 403, "NOT_TENANT", "Only the tenant can share this rent record.");
  const token = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SHARE_MS;
  await context.controls.set(`share:${token}`, { leaseId: String(input.leaseId), tenant: wallet, expiresAt } satisfies Share, SHARE_MS);
  return json({ token, path: `/r/${token}`, expiresAt });
}

export async function revokeShare(request: Request, context: Services) {
  checkOrigin(request, context.config.origin, true);
  const wallet = await sessionWallet(request, context);
  requireApi(wallet, 401, "SIGN_IN_REQUIRED", "Sign in to revoke a share link.");
  const input = validate(revokeInput, await readJson(request, 2_048));
  const share = await context.controls.get<Share>(`share:${input.token}`);
  requireApi(share, 404, "SHARE_NOT_FOUND", "That share link is not active.");
  requireApi(share.tenant === wallet, 403, "NOT_TENANT", "Only the tenant can revoke this share link.");
  await context.controls.take(`share:${input.token}`);
  return json({ revoked: true });
}

export async function readShare(request: Request, context: Services) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  requireApi(/^[0-9a-f]{64}$/.test(token), 404, "SHARE_NOT_FOUND", "That share link is not active.");
  const share = await context.controls.get<Share>(`share:${token}`);
  requireApi(share && share.expiresAt > Date.now(), 404, "SHARE_NOT_FOUND", "That share link is not active.");
  return json({ leaseId: share.leaseId, expiresAt: share.expiresAt });
}
