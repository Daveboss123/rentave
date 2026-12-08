import type { Bucket, Controls } from "./store";

const TAKE = "local v=redis.call('GET',KEYS[1]); if v then redis.call('DEL',KEYS[1]) end; return v";
const RELEASE = "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0";
const RESERVE = `
for i,key in ipairs(KEYS) do
  local j = (i-1)*3
  local current = tonumber(redis.call('GET',key) or '0')
  if current + tonumber(ARGV[j+1]) > tonumber(ARGV[j+2]) then return 0 end
end
for i,key in ipairs(KEYS) do
  local j = (i-1)*3
  local value = redis.call('INCRBY',key,ARGV[j+1])
  if value == tonumber(ARGV[j+1]) then redis.call('PEXPIRE',key,ARGV[j+3]) end
end
return 1`;

export async function redisCommand<T>(url: string, secret: string, command: (string | number)[]): Promise<T> {
  const response = await fetch(url, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(8_000),
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error("Shared state unavailable");
  const body = await response.json() as { result: T; error?: string };
  if (body.error || !("result" in body)) throw new Error("Shared state unavailable");
  return body.result;
}

export class UpstashControls implements Controls {
  constructor(private readonly url: string, private readonly secret: string, private readonly scope: string) {}
  private key(key: string) { return `rent-vault:${this.scope}:${key}`; }
  private command<T>(command: (string | number)[]) { return redisCommand<T>(this.url, this.secret, command); }
  async get<T>(key: string) {
    const value = await this.command<string | null>(["GET", this.key(key)]);
    return value == null ? null : JSON.parse(value) as T;
  }
  async set(key: string, value: unknown, ttlMs: number) {
    await this.command(["SET", this.key(key), JSON.stringify(value), "PX", ttlMs]);
  }
  async take<T>(key: string) {
    const value = await this.command<string | null>(["EVAL", TAKE, 1, this.key(key)]);
    return value == null ? null : JSON.parse(value) as T;
  }
  async reserve(buckets: Bucket[]) {
    return await this.command<number>(["EVAL", RESERVE, buckets.length, ...buckets.map(({ key }) => this.key(key)),
      ...buckets.flatMap(({ units, maximum, ttlMs }) => [units, maximum, ttlMs])]) === 1;
  }
  async acquire(key: string, owner: string, ttlMs: number) {
    return await this.command(["SET", this.key(key), owner, "NX", "PX", ttlMs]) === "OK";
  }
  async release(key: string, owner: string) {
    await this.command(["EVAL", RELEASE, 1, this.key(key), owner]);
  }
}
