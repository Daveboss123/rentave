import { join } from "node:path";
import { createPublicClient, http } from "viem";
import { readConfig } from "./config";
import { ApiError, requireApi } from "./http";
import { LocalStore } from "./local-store";
import { RedisStore } from "./redis-store";
import { SupabaseStore } from "./supabase-store";
import type { Controls, DataStore } from "./store";
import { UpstashControls } from "./upstash";

function serviceUrl(value: string | undefined) {
  let url: URL;
  try { url = new URL(value ?? ""); }
  catch { throw new ApiError(503, "STORE_REQUIRED", "Shared production storage is not configured."); }
  requireApi(url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash,
    503, "STORE_REQUIRED", "Shared production storage must use HTTPS.");
  return url.origin;
}

function init() {
  const config = readConfig();
  let controls: Controls;
  let store: DataStore;
  if (config.production) {
    requireApi(config.redis.key, 503, "STORE_REQUIRED", "Shared production storage is not configured.");
    controls = new UpstashControls(serviceUrl(config.redis.url), config.redis.key, config.scope);
    store = config.supabase.key
      ? new SupabaseStore(serviceUrl(config.supabase.url), config.supabase.key, config.scope)
      : new RedisStore(serviceUrl(config.redis.url), config.redis.key, config.scope);
  } else {
    const local = new LocalStore(join(process.cwd(), ".data", `${config.chain.id}-${config.vault.toLowerCase()}.json`));
    controls = store = local;
  }
  const client = createPublicClient({ chain: config.chain, cacheTime: 0, transport: http(config.rpc, { timeout: 10_000, retryCount: 0 }) });
  return { config, controls, store, client };
}

let instance: ReturnType<typeof init> | undefined;
export function services() { return instance ??= init(); }
export type Services = ReturnType<typeof services>;
