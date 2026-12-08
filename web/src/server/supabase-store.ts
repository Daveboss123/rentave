import { settlementTransitions, type CachedEvent, type DataStore, type LeaseDocument } from "./store";

type DocumentRow = { lease_id: string; terms_hash: LeaseDocument["termsHash"]; canonical_json: string;
  created_by: LeaseDocument["createdBy"]; created_at: string; invite_envelope: LeaseDocument["inviteEnvelope"] };
type EventRow = { tx_hash: CachedEvent["txHash"]; log_index: number; block: string | number;
  lease_id: string; name: string; args_json: CachedEvent["args"] };

export class SupabaseStore implements DataStore {
  constructor(private readonly origin: string, private readonly secret: string, private readonly scope: string) {}

  private async request<T>(table: string, filters: Record<string, string> = {}, method = "GET", value?: unknown) {
    const url = new URL(`/rest/v1/${table}`, this.origin);
    url.search = new URLSearchParams(filters).toString();
    const response = await fetch(url, {
      method, cache: "no-store", signal: AbortSignal.timeout(8_000),
      headers: { apikey: this.secret, Authorization: `Bearer ${this.secret}`, "Content-Type": "application/json",
        ...(method === "POST" ? { Prefer: "resolution=merge-duplicates,return=minimal" } : {}) },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
    if (!response.ok) throw new Error("Document or cache storage unavailable");
    return (method === "GET" ? await response.json() : undefined) as T;
  }

  async document(leaseId: string) {
    const [row] = await this.request<DocumentRow[]>("lease_documents", { deployment: `eq.${this.scope}`, lease_id: `eq.${leaseId}`, limit: "1" });
    return row ? { leaseId: row.lease_id, termsHash: row.terms_hash, canonicalJson: row.canonical_json,
      createdBy: row.created_by, createdAt: row.created_at, inviteEnvelope: row.invite_envelope } : null;
  }
  async putDocument(value: LeaseDocument) {
    await this.request("lease_documents", { on_conflict: "deployment,lease_id" }, "POST", {
      deployment: this.scope, lease_id: value.leaseId, terms_hash: value.termsHash, canonical_json: value.canonicalJson,
      created_by: value.createdBy, created_at: value.createdAt, invite_envelope: value.inviteEnvelope,
    });
  }
  async lastBlock() {
    const [row] = await this.request<{ last_block: string | number }[]>("sync_state", { deployment: `eq.${this.scope}`, limit: "1" });
    return row ? BigInt(row.last_block) : null;
  }
  async sync(events: CachedEvent[], through: bigint) {
    // The keeper holds the shared sync lock. Write idempotent rows first; only then advance the cursor.
    for (let start = 0; start < events.length; start += 100) {
      await this.request("events_cache", { on_conflict: "deployment,tx_hash,log_index" }, "POST", events.slice(start, start + 100)
        .map((event) => ({ deployment: this.scope, tx_hash: event.txHash, log_index: event.logIndex,
          block: event.block, lease_id: event.leaseId, name: event.name, args_json: event.args })));
    }
    const updates = settlementTransitions(events);
    const opens = [...updates].filter(([, open]) => open).map(([leaseId]) => ({ deployment: this.scope, lease_id: leaseId }));
    const closes = [...updates].filter(([, open]) => !open).map(([leaseId]) => leaseId);
    if (opens.length) await this.request("pending_settlements", { on_conflict: "deployment,lease_id" }, "POST", opens);
    for (let i = 0; i < closes.length; i += 100) {
      await this.request("pending_settlements", { deployment: `eq.${this.scope}`, lease_id: `in.(${closes.slice(i, i + 100).join(",")})` }, "DELETE");
    }
    await this.request("sync_state", { on_conflict: "deployment" }, "POST", { deployment: this.scope, last_block: String(through) });
  }
  async events(ids: string[], limit: number) {
    if (!ids.length) return [];
    const rows = await this.request<EventRow[]>("events_cache", { deployment: `eq.${this.scope}`,
      lease_id: `in.(${ids.join(",")})`, order: "block.desc,log_index.desc", limit: String(limit) });
    return rows.map((row) => ({ txHash: row.tx_hash, logIndex: row.log_index, block: String(row.block),
      leaseId: row.lease_id, name: row.name, args: row.args_json }));
  }
  async pending(limit: number) {
    const rows = await this.request<{ lease_id: string }[]>("pending_settlements",
      { deployment: `eq.${this.scope}`, order: "lease_id.asc", limit: String(limit) });
    return rows.map((row) => row.lease_id);
  }
  async removePending(leaseId: string) {
    await this.request("pending_settlements", { deployment: `eq.${this.scope}`, lease_id: `eq.${leaseId}` }, "DELETE");
  }
}
