import type { Hex } from "viem";
import { canonicalJson, termsDigest } from "./canonical";
import type { ChecklistEntry, DeductionItem } from "./moveout";

export const evidenceKinds = ["checklist", "deductions", "counter"] as const;
export type EvidenceKind = (typeof evidenceKinds)[number];
export const evidenceTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type EvidenceType = (typeof evidenceTypes)[number];
export const MAX_EVIDENCE_FILES = 3;
export const MAX_EVIDENCE_FILE_BYTES = 512 * 1024;
export const MAX_EVIDENCE_BYTES = 1024 * 1024;
export const MAX_EVIDENCE_ITEMS = 16;
export const EVIDENCE_DAYS = 90;
export const EVIDENCE_RETENTION_MS = EVIDENCE_DAYS * 86_400_000;

export type EvidenceDraft =
  | { kind: "checklist"; entries: ChecklistEntry[] }
  | { kind: "deductions"; items: DeductionItem[]; note: string }
  | { kind: "counter"; concededBaseUnits: string; note: string };
export type EvidenceFile = { name: string; type: EvidenceType; size: number; sha256: Hex };
export type EvidenceManifest = EvidenceDraft & { version: "rentave-evidence-v1"; leaseId: string; files: EvidenceFile[] };
export type EvidenceRecord = { kind: EvidenceKind; hash: Hex; manifest: EvidenceManifest | null; expiresAt: number | null };

export function evidenceFileProblem(files: readonly { type: string; size: number }[]) {
  if (files.length > MAX_EVIDENCE_FILES) return "Attach at most 3 files.";
  if (files.some((file) => !evidenceTypes.some((type) => type === file.type))) return "Use JPEG, PNG, WebP or PDF files.";
  if (files.some((file) => file.size <= 0 || file.size > MAX_EVIDENCE_FILE_BYTES)) return "Each file must be between 1 byte and 512 KiB.";
  if (files.reduce((total, file) => total + file.size, 0) > MAX_EVIDENCE_BYTES) return "The files must total 1 MiB or less.";
  return null;
}

export function evidenceManifest(leaseId: string, draft: EvidenceDraft, files: EvidenceFile[]): EvidenceManifest {
  const base = { version: "rentave-evidence-v1" as const, leaseId, files };
  switch (draft.kind) {
    case "checklist": return { ...base, kind: draft.kind, entries: draft.entries.map(({ item, ok, note }) => ({ item: item.trim(), ok, note: note.trim() })) };
    case "deductions": return { ...base, kind: draft.kind, items: draft.items.map(({ label, amountBaseUnits, note }) => ({ label: label.trim(), amountBaseUnits, note: note.trim() })), note: draft.note.trim() };
    case "counter": return { ...base, kind: draft.kind, concededBaseUnits: draft.concededBaseUnits, note: draft.note.trim() };
  }
}

export function evidenceDigest(manifest: EvidenceManifest) { return termsDigest(canonicalJson(manifest)); }

export function evidenceAmount(draft: EvidenceDraft): bigint | null {
  if (draft.kind === "deductions") return draft.items.reduce((amount, item) => amount + BigInt(item.amountBaseUnits), 0n);
  return draft.kind === "counter" ? BigInt(draft.concededBaseUnits) : null;
}
