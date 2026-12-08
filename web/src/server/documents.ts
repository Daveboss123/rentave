import { zeroAddress, type Address, type Hex } from "viem";
import { z } from "zod";
import { canonicalJson, termsDigest } from "../lib/canonical";
import { sessionWallet } from "./auth";
import { checkOrigin, json, readJson, requireApi } from "./http";
import { validate } from "./shape";
import type { Services } from "./services";

type LeaseParties = { landlord: Address; tenant: Address; termsHash: Hex; inviteSigner: Address; status: number };
type Context = Pick<Services, "config" | "controls" | "store"> & { readLease(id: bigint): Promise<LeaseParties> };
const payload = z.strictObject({ canonicalJson: z.string().min(2).max(24_576), inviteEnvelope: z.strictObject({
  iv: z.string().regex(/^0x[0-9a-fA-F]{24}$/).transform((value) => value as Hex),
  ciphertext: z.string().max(49_186).regex(/^0x(?:[0-9a-fA-F]{2}){16,}$/).transform((value) => value as Hex),
}).optional() });

export async function documentForParty(request: Request, id: bigint, context: Context) {
  const wallet = await sessionWallet(request, context);
  requireApi(wallet, 401, "SIGN_IN_REQUIRED", "Sign in to read this document.");
  const lease = await context.readLease(id);
  requireApi(wallet === lease.landlord || wallet === lease.tenant, 403, "NOT_PARTY", "Only the parties can read this document.");
  const document = await context.store.document(String(id));
  requireApi(document?.termsHash === lease.termsHash, 404, "DOCUMENT_NOT_FOUND", "The verified lease document is not available.");
  return json({ canonicalJson: document.canonicalJson, termsHash: document.termsHash });
}

export async function saveDocument(request: Request, id: bigint, context: Context) {
  checkOrigin(request, context.config.origin, true);
  const wallet = await sessionWallet(request, context);
  requireApi(wallet, 401, "SIGN_IN_REQUIRED", "Sign in to save this document.");
  const lease = await context.readLease(id);
  requireApi(wallet === lease.landlord, 403, "NOT_LANDLORD", "Only the landlord can save the lease document.");
  const input = validate(payload, await readJson(request, 131_072));
  let canonical: string | undefined;
  try {
    const document: unknown = JSON.parse(input.canonicalJson);
    if (document && typeof document === "object" && !Array.isArray(document)) canonical = canonicalJson(document);
  } catch { /* Do not echo document content. */ }
  requireApi(canonical && input.canonicalJson === canonical && new TextEncoder().encode(canonical).length <= 24_576,
    422, "BAD_DOCUMENT", "Use a canonical JSON object for the lease document.");
  const hash = termsDigest(canonical);
  requireApi(hash === lease.termsHash, 422, "HASH_MISMATCH", "This document does not match the lease on Aevum.");
  requireApi(!input.inviteEnvelope || (lease.inviteSigner !== zeroAddress && lease.status === 0),
    409, "NO_INVITE_PREVIEW", "Only proposed invite leases can have an encrypted preview.");
  await context.store.putDocument({ leaseId: String(id), canonicalJson: canonical, termsHash: hash,
    inviteEnvelope: input.inviteEnvelope ?? null, createdBy: wallet, createdAt: new Date().toISOString() });
  return json({ termsHash: hash });
}

export async function encryptedInvitePreview(id: bigint, context: Context) {
  const lease = await context.readLease(id);
  requireApi(lease.status === 0 && lease.inviteSigner !== zeroAddress, 404, "NO_INVITE_PREVIEW", "No encrypted preview is available.");
  const document = await context.store.document(String(id));
  requireApi(document?.termsHash === lease.termsHash && document.inviteEnvelope,
    404, "NO_INVITE_PREVIEW", "No encrypted preview is available.");
  return json({ termsHash: document.termsHash, ...document.inviteEnvelope });
}
