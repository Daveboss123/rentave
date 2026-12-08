export type LocalShare = { token: string; leaseId: string; path: string; expiresAt: number };

const KEY = "rent-vault-shares";

export function listLocalShares(): LocalShare[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is LocalShare => Boolean(item && typeof item === "object"
      && typeof (item as LocalShare).token === "string" && typeof (item as LocalShare).leaseId === "string"
      && typeof (item as LocalShare).path === "string" && typeof (item as LocalShare).expiresAt === "number"
      && (item as LocalShare).expiresAt > Date.now()));
  } catch { return []; }
}

export function rememberShare(share: LocalShare) {
  if (typeof window === "undefined") return;
  const next = [share, ...listLocalShares().filter((item) => item.token !== share.token)].slice(0, 20);
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Storage is optional. */ }
}

export function forgetShare(token: string) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(listLocalShares().filter((item) => item.token !== token))); }
  catch { /* Storage is optional. */ }
}
