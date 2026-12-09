import { createHash } from "node:crypto";
import type { Address, Hex } from "viem";
import { z } from "zod";
import { canonicalJson } from "../lib/canonical";
import { EVIDENCE_RETENTION_MS, MAX_EVIDENCE_FILE_BYTES, MAX_EVIDENCE_FILES, MAX_EVIDENCE_ITEMS,
  evidenceAmount, evidenceDigest, evidenceFileProblem, evidenceKinds, evidenceManifest, evidenceTypes,
  type EvidenceFile, type EvidenceKind, type EvidenceManifest, type EvidenceRecord, type EvidenceType } from "../lib/evidence";
import { sameWalletAddress } from "../lib/wallet-address";
import { sessionWallet } from "./auth";
import { checkOrigin, json, readJson, requireApi } from "./http";
import { validate } from "./shape";
import type { Services } from "./services";

export type EvidenceAnchor = { kind: EvidenceKind; hash: Hex; amount: bigint | null };
export type EvidenceContext = Pick<Services, "config" | "controls"> & {
  readLease(id: bigint): Promise<{ landlord: Address; tenant: Address; status: number; reserveHeld: bigint }>;
  readAnchors(id: bigint): Promise<EvidenceAnchor[]>;
};
type StoredEvidence = { author: Address; manifest: EvidenceManifest; expiresAt: number };

const MAX_BASE64 = Math.ceil(MAX_EVIDENCE_FILE_BYTES / 3) * 4;
const MAX_REQUEST = 1_500_000;
const DAY = 86_400_000;
const ZERO_HASH = `0x${"0".repeat(64)}`;
const amountString = z.string().refine((value) => /^(0|[1-9]\d{0,38})$/.test(value) && BigInt(value) < (1n << 128n));
const note = z.string().max(500);
const draft = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("checklist"), entries: z.array(z.strictObject({ item: z.string().trim().min(1).max(100), ok: z.boolean(), note })).min(1).max(MAX_EVIDENCE_ITEMS) }),
  z.strictObject({ kind: z.literal("deductions"), items: z.array(z.strictObject({ label: z.string().trim().min(1).max(100), amountBaseUnits: amountString.refine((value) => value !== "0"), note })).min(1).max(MAX_EVIDENCE_ITEMS), note }),
  z.strictObject({ kind: z.literal("counter"), concededBaseUnits: amountString, note }),
]);
const payload = z.strictObject({ draft, files: z.array(z.strictObject({
  name: z.string().min(1).max(180).refine((name) => !/[\u0000-\u001f\u007f/\\]/.test(name)),
  type: z.enum(evidenceTypes), data: z.string().min(4).max(MAX_BASE64),
})).max(MAX_EVIDENCE_FILES) });
const extension: Record<EvidenceType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

function metaKey(id: string, hash: Hex) { return `evidence:manifest:${id}:${hash.toLowerCase()}`; }
function bytesKey(id: string, hash: Hex) { return `evidence:files:${id}:${hash.toLowerCase()}`; }
function fileDigest(bytes: Buffer): Hex { return `0x${createHash("sha256").update(bytes).digest("hex")}`; }

function fileMatchesType(bytes: Buffer, type: EvidenceType) {
  switch (type) {
    case "image/jpeg": return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png": return bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    case "image/webp": return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
    case "application/pdf": return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  }
}

async function party(request: Request, id: bigint, context: EvidenceContext) {
  const wallet = await sessionWallet(request, context);
  requireApi(wallet, 401, "SIGN_IN_REQUIRED", "Sign in with the wallet on this lease to access evidence.");
  const lease = await context.readLease(id);
  requireApi(sameWalletAddress(wallet, lease.landlord) || sameWalletAddress(wallet, lease.tenant),
    403, "NOT_PARTY", "Only the landlord and tenant on this lease can access evidence.");
  return { wallet, lease };
}

async function matchingManifest(context: Pick<Services, "controls">, id: string, anchor: EvidenceAnchor, now: number) {
  if (anchor.hash === ZERO_HASH) return null;
  const saved = await context.controls.get<StoredEvidence>(metaKey(id, anchor.hash));
  if (!saved || saved.expiresAt <= now || saved.manifest.leaseId !== id || saved.manifest.kind !== anchor.kind) return null;
  if (evidenceDigest(saved.manifest).toLowerCase() !== anchor.hash.toLowerCase() || evidenceAmount(saved.manifest) !== anchor.amount) return null;
  return saved;
}

export async function requireDeductionEvidence(context: Pick<Services, "controls">, id: bigint, landlord: Address, hash: Hex, amount: bigint) {
  const record = await matchingManifest(context, String(id), { kind: "deductions", hash, amount }, Date.now());
  requireApi(record && sameWalletAddress(record.author, landlord), 422, "EVIDENCE_REQUIRED",
    "Save the matching itemised evidence before proposing a deduction. Reopen the move-out form and try again.");
}

export async function stageEvidence(request: Request, id: bigint, context: EvidenceContext, now = Date.now()) {
  checkOrigin(request, context.config.origin, true);
  const { wallet, lease } = await party(request, id, context);
  // Rate-limit before reading any attachment body. Duplicate saves do not consume extra storage quota.
  requireApi(await context.controls.reserve([{ key: `evidence:upload:${wallet.toLowerCase()}:${Math.floor(now / 60_000)}`,
    units: 1, maximum: 8, ttlMs: 120_000 }]), 429, "RATE_LIMITED", "Please wait before uploading evidence again.");
  const input = validate(payload, await readJson(request, MAX_REQUEST));
  const kind = input.draft.kind;
  requireApi(sameWalletAddress(wallet, kind === "counter" ? lease.tenant : lease.landlord),
    403, "WRONG_EVIDENCE_ROLE", "Only the party making this move-out action can attach evidence for it.");
  requireApi(lease.status === 2 || (kind === "checklist" && lease.status === 1), 409, "WRONG_STATUS", "This lease is not ready for this evidence.");

  const amount = evidenceAmount(input.draft);
  if (kind === "deductions") requireApi(amount !== null && amount > 0n && amount <= lease.reserveHeld,
    422, "BAD_EVIDENCE_AMOUNT", "Itemised deductions must be positive and no larger than the reserve held.");
  if (kind === "counter") {
    const proposal = (await context.readAnchors(id)).find((anchor) => anchor.kind === "deductions");
    requireApi(proposal?.amount != null && amount !== null && amount < proposal.amount,
      422, "BAD_EVIDENCE_AMOUNT", "The amount conceded must be smaller than the landlord’s proposal.");
  }

  const files: EvidenceFile[] = input.files.map(({ name, type, data }) => {
    requireApi(data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data), 422, "BAD_FILE", "An attachment could not be decoded.");
    const bytes = Buffer.from(data, "base64");
    requireApi(bytes.toString("base64") === data && fileMatchesType(bytes, type), 422, "BAD_FILE", "The attachment content does not match its selected type.");
    return { name, type, size: bytes.length, sha256: fileDigest(bytes) };
  });
  const problem = evidenceFileProblem(files);
  requireApi(!problem, 422, "BAD_FILE", problem ?? "Invalid evidence files.");
  const leaseId = String(id);
  const manifest = evidenceManifest(leaseId, input.draft, files);
  let hash: Hex;
  try { hash = evidenceDigest(manifest); }
  catch { requireApi(false, 422, "BAD_EVIDENCE", "Some evidence text could not be read. Check the file names and notes."); }
  const existing = await matchingManifest(context, leaseId, { kind, hash, amount }, now);
  if (existing) return json({ hash, expiresAt: existing.expiresAt });

  const expiresAt = now + EVIDENCE_RETENTION_MS;
  const encoded = input.files.map(({ data }) => data);
  const storageBytes = encoded.reduce((total, data) => total + data.length, Buffer.byteLength(canonicalJson(manifest), "utf8") + 1024);
  requireApi(await context.controls.reserve([
    { key: `evidence:lease:${leaseId}:${kind}:${Math.floor(now / DAY)}`, units: 1, maximum: 6, ttlMs: 2 * DAY },
    { key: `evidence:bytes:${Math.floor(now / EVIDENCE_RETENTION_MS)}`, units: storageBytes, maximum: 12 * 1024 * 1024, ttlMs: EVIDENCE_RETENTION_MS },
  ]), 429, "EVIDENCE_LIMIT", "The testnet evidence storage limit has been reached. No transaction was submitted.");
  if (encoded.length) await context.controls.set(bytesKey(leaseId, hash), encoded, EVIDENCE_RETENTION_MS);
  await context.controls.set(metaKey(leaseId, hash), { author: wallet, manifest, expiresAt } satisfies StoredEvidence, EVIDENCE_RETENTION_MS);
  return json({ hash, expiresAt }, 201);
}

export async function viewEvidence(request: Request, id: bigint, context: EvidenceContext, now = Date.now()) {
  const { wallet } = await party(request, id, context);
  requireApi(await context.controls.reserve([{ key: `evidence:read:${wallet.toLowerCase()}:${Math.floor(now / 60_000)}`,
    units: 1, maximum: 40, ttlMs: 120_000 }]), 429, "RATE_LIMITED", "Please wait before requesting more evidence.");
  const query = new URL(request.url).searchParams;
  const requestedKind = query.get("kind");
  const index = query.get("file");
  const downloadManifest = query.get("manifest") === "1";
  const leaseId = String(id);
  const anchors = (await context.readAnchors(id)).filter(({ hash }) => hash !== ZERO_HASH);
  if (requestedKind === null) {
    requireApi(index === null && !downloadManifest, 400, "BAD_QUERY", "Choose which evidence to download.");
    const records = await Promise.all(anchors.map(async (anchor): Promise<EvidenceRecord> => {
      const saved = await matchingManifest(context, leaseId, anchor, now);
      return { kind: anchor.kind, hash: anchor.hash, manifest: saved?.manifest ?? null, expiresAt: saved?.expiresAt ?? null };
    }));
    return json({ records });
  }

  requireApi(evidenceKinds.some((kind) => kind === requestedKind) && (downloadManifest ? index === null : index !== null && /^[0-2]$/.test(index)),
    400, "BAD_QUERY", "Choose a valid evidence download.");
  const anchor = anchors.find(({ kind }) => kind === requestedKind);
  const saved = anchor && await matchingManifest(context, leaseId, anchor, now);
  requireApi(anchor && saved, 404, "EVIDENCE_NOT_FOUND", "No matching shared evidence is available for this on-chain record.");
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (downloadManifest) return new Response(canonicalJson(saved.manifest), { headers: { ...headers, "Content-Type": "application/json",
    "Content-Disposition": `attachment; filename="rentave-${anchor.kind}-${leaseId}.json"` } });
  const at = Number(index);
  const file = saved.manifest.files[at];
  requireApi(file, 404, "FILE_NOT_FOUND", "That attachment is not part of the verified evidence.");
  const stored = (await context.controls.get<string[]>(bytesKey(leaseId, anchor.hash)))?.[at];
  requireApi(stored, 404, "FILE_NOT_FOUND", "The attachment is no longer available.");
  const bytes = Buffer.from(stored, "base64");
  requireApi(bytes.length === file.size && fileDigest(bytes) === file.sha256 && fileMatchesType(bytes, file.type),
    409, "FILE_MISMATCH", "The attachment no longer matches its recorded fingerprint.");
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="rentave-${anchor.kind}-${leaseId}-${at + 1}.${extension[file.type]}"` } });
}
