import { keccak256, toHex, type Hex } from "viem";
import { canonicalJson } from "./canonical";

export const CHECKLIST_ITEMS = [
  "Walls, ceilings and paint",
  "Floors and carpets",
  "Kitchen units and appliances",
  "Bathroom and plumbing",
  "Windows, doors and locks",
  "Keys and access fobs returned",
  "Furniture and included items",
  "Rubbish removed",
] as const;

export type ChecklistEntry = { item: string; ok: boolean; note: string };
export type DeductionItem = { label: string; amountBaseUnits: string; note: string };

export function emptyChecklist(): ChecklistEntry[] {
  return CHECKLIST_ITEMS.map((item) => ({ item, ok: true, note: "" }));
}

export function checklistHash(entries: ChecklistEntry[]): Hex {
  return keccak256(toHex(canonicalJson({
    kind: "rent-vault-checklist-v1",
    entries: entries.map((entry) => ({ item: entry.item, ok: entry.ok, note: entry.note.trim() })),
  })));
}

export function deductionsHash(items: DeductionItem[], note: string): Hex {
  return keccak256(toHex(canonicalJson({
    kind: "rent-vault-deductions-v1",
    note: note.trim(),
    items: items.map((item) => ({
      label: item.label.trim(),
      amountBaseUnits: item.amountBaseUnits,
      note: item.note.trim(),
    })),
  })));
}

export function deductionsTotal(items: DeductionItem[]): bigint {
  return items.reduce((total, item) => total + (BigInt(item.amountBaseUnits || "0")), 0n);
}

/** P0 has no evidence upload. Keep the plain-language list in this browser so it can be copied to the other party. */
const KEY = "rent-vault-moveout-lists";

export type SavedList = { leaseId: string; hash: Hex; label: string; body: string; savedAt: number };

export function saveList(list: SavedList) {
  if (typeof window === "undefined") return;
  try {
    const current = listSavedLists().filter((entry) => entry.hash !== list.hash);
    window.localStorage.setItem(KEY, JSON.stringify([list, ...current].slice(0, 20)));
  } catch { /* Storage is optional. */ }
}

export function listSavedLists(): SavedList[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is SavedList => Boolean(entry && typeof entry === "object"
      && typeof (entry as SavedList).leaseId === "string" && typeof (entry as SavedList).hash === "string"
      && typeof (entry as SavedList).label === "string" && typeof (entry as SavedList).body === "string"
      && typeof (entry as SavedList).savedAt === "number"));
  } catch { return []; }
}

export function findList(leaseId: string, hash: Hex | null) {
  if (!hash) return null;
  return listSavedLists().find((entry) => entry.leaseId === leaseId && entry.hash.toLowerCase() === hash.toLowerCase()) ?? null;
}
