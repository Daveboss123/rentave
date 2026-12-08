import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { settlementTransitions, type Bucket, type CachedEvent, type Controls, type DataStore, type LeaseDocument } from "./store";

type Cell = { value: unknown; expiresAt: number };
type Disk = {
  cells: Record<string, Cell>;
  documents: Record<string, LeaseDocument>;
  events: Record<string, CachedEvent>;
  pending: string[];
  last: string | null;
};

/** Development only, for one server process; production always uses shared services. */
export class LocalStore implements Controls, DataStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly path: string, private readonly clock = Date.now) {}

  private run<T>(change: (state: Disk, now: number) => T, write = false): Promise<T> {
    const task = this.queue.then(async () => {
      let state: Disk;
      try { state = JSON.parse(await readFile(this.path, "utf8")) as Disk; }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        state = { cells: {}, documents: {}, events: {}, pending: [], last: null };
      }
      const now = this.clock();
      for (const [key, cell] of Object.entries(state.cells)) if (cell.expiresAt <= now) delete state.cells[key];
      const result = change(state, now);
      if (write) {
        await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
        const temporary = `${this.path}.${randomBytes(10).toString("hex")}.tmp`;
        try {
          await writeFile(temporary, JSON.stringify(state), { mode: 0o600, flag: "wx" });
          await rename(temporary, this.path);
        } finally { await rm(temporary, { force: true }).catch(() => undefined); }
      }
      return result;
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  get<T>(key: string) { return this.run((state) => (state.cells[key]?.value as T | undefined) ?? null); }
  set(key: string, value: unknown, ttlMs: number) {
    return this.run((state, now) => { state.cells[key] = { value, expiresAt: now + ttlMs }; }, true);
  }
  take<T>(key: string) {
    return this.run((state) => {
      const value = (state.cells[key]?.value as T | undefined) ?? null;
      delete state.cells[key];
      return value;
    }, true);
  }
  reserve(buckets: Bucket[]) {
    return this.run((state, now) => {
      if (buckets.some(({ key, units, maximum }) => Number(state.cells[key]?.value ?? 0) + units > maximum)) return false;
      for (const { key, units, ttlMs } of buckets) {
        const current = state.cells[key];
        state.cells[key] = { value: Number(current?.value ?? 0) + units, expiresAt: current?.expiresAt ?? now + ttlMs };
      }
      return true;
    }, true);
  }
  acquire(key: string, owner: string, ttlMs: number) {
    return this.run((state, now) => {
      if (state.cells[key]) return false;
      state.cells[key] = { value: owner, expiresAt: now + ttlMs };
      return true;
    }, true);
  }
  release(key: string, owner: string) {
    return this.run((state) => { if (state.cells[key]?.value === owner) delete state.cells[key]; }, true);
  }

  document(id: string) { return this.run((state) => state.documents[id] ?? null); }
  putDocument(value: LeaseDocument) { return this.run((state) => { state.documents[value.leaseId] = value; }, true); }
  lastBlock() { return this.run((state) => state.last === null ? null : BigInt(state.last)); }
  sync(events: CachedEvent[], through: bigint) {
    return this.run((state) => {
      if (state.last !== null && BigInt(state.last) >= through) return;
      for (const event of events) state.events[`${event.txHash}:${event.logIndex}`] = event;
      const pending = new Set(state.pending);
      for (const [id, open] of settlementTransitions(events)) open ? pending.add(id) : pending.delete(id);
      state.pending = [...pending];
      state.last = through.toString();
    }, true);
  }
  events(ids: string[], limit: number) {
    const set = new Set(ids);
    return this.run((state) => Object.values(state.events).filter((event) => set.has(event.leaseId))
      .sort((a, b) => a.block === b.block ? b.logIndex - a.logIndex : BigInt(a.block) < BigInt(b.block) ? 1 : -1)
      .slice(0, limit));
  }
  pending(limit: number) { return this.run((state) => state.pending.slice(0, limit)); }
  removePending(id: string) {
    return this.run((state) => { state.pending = state.pending.filter((value) => value !== id); }, true);
  }
}
