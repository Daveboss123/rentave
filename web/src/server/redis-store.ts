import { settlementTransitions, type CachedEvent, type DataStore, type LeaseDocument } from "./store";
import { redisCommand } from "./upstash";

const SCORE_BASE = 100_000;

export class RedisStore implements DataStore {
  constructor(private readonly url: string, private readonly secret: string, private readonly scope: string) {}

  private key(...parts: string[]) { return `rent-vault:${this.scope}:${parts.join(":")}`; }
  private command<T>(command: (string | number)[]) { return redisCommand<T>(this.url, this.secret, command); }

  async document(leaseId: string) {
    const value = await this.command<string | null>(["GET", this.key("document", leaseId)]);
    return value == null ? null : JSON.parse(value) as LeaseDocument;
  }

  async putDocument(value: LeaseDocument) {
    await this.command(["SET", this.key("document", value.leaseId), JSON.stringify(value)]);
  }

  async lastBlock() {
    const value = await this.command<string | null>(["GET", this.key("last-block")]);
    return value == null ? null : BigInt(value);
  }

  async sync(events: CachedEvent[], through: bigint) {
    // The keeper holds the shared sync lock. Write idempotent events first; only then advance the cursor.
    for (let start = 0; start < events.length; start += 100) {
      const batch = events.slice(start, start + 100);
      await this.command(["EVAL", `for i = 1, #ARGV, 3 do
  redis.call('ZADD', KEYS[1] .. ':' .. ARGV[i], tonumber(ARGV[i + 1]), ARGV[i + 2])
end
return 1`, 1, this.key("events"),
        ...batch.flatMap((event) => [event.leaseId, Number(event.block) * SCORE_BASE + event.logIndex, JSON.stringify(event)])]);
    }
    const updates = settlementTransitions(events);
    for (const [leaseId, open] of updates) {
      await this.command([open ? "SADD" : "SREM", this.key("pending"), leaseId]);
    }
    await this.command(["SET", this.key("last-block"), String(through)]);
  }

  async events(ids: string[], limit: number) {
    const rows: CachedEvent[] = [];
    for (const id of ids) {
      const members = await this.command<string[]>(["ZREVRANGE", this.key("events", id), 0, limit - 1]);
      for (const member of members) rows.push(JSON.parse(member) as CachedEvent);
    }
    return rows
      .sort((a, b) => a.block === b.block ? b.logIndex - a.logIndex : BigInt(a.block) < BigInt(b.block) ? 1 : -1)
      .slice(0, limit);
  }

  async pending(limit: number) {
    const rows = await this.command<string[]>(["SMEMBERS", this.key("pending")]);
    return rows.sort().slice(0, limit);
  }

  async removePending(leaseId: string) {
    await this.command(["SREM", this.key("pending"), leaseId]);
  }
}
