import { aevumDeployment, aevumFork, aevumTestnet, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { getAddress, isAddress, type Address, type Hex } from "viem";
import { ApiError, requireApi } from "./http";

function localAddress(value: string | undefined) {
  requireApi(value && isAddress(value), 503, "LOCAL_DEPLOYMENT_REQUIRED", "Configure the local fork contracts first.");
  return getAddress(value);
}

function positive(value: string, maximum: number) {
  requireApi(/^\d+$/.test(value) && Number(value) > 0 && Number(value) <= maximum,
    503, "BAD_SERVER_CONFIG", "The server fee limits are not configured correctly.");
  return Number(value);
}

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const production = env.NODE_ENV === "production";
  const isFork = env.RENT_VAULT_LOCAL_FORK === "1";
  requireApi(!(production && isFork), 503, "BAD_SERVER_CONFIG", "A production server must use the Aevum deployment.");
  const chain = isFork ? aevumFork : aevumTestnet;
  const deployBlock = isFork ? env.LOCAL_FORK_DEPLOY_BLOCK : (env.AEVUM_DEPLOY_BLOCK || String(aevumDeployment.deployBlock));
  requireApi(deployBlock && /^\d{1,20}$/.test(deployBlock), 503, "LOCAL_DEPLOYMENT_REQUIRED", "A deploy block is required.");
  const vault: Address = isFork ? localAddress(env.LOCAL_FORK_VAULT_ADDRESS) : aevumDeployment.vault.address;
  const forwarder: Address = isFork ? localAddress(env.LOCAL_FORK_FORWARDER_ADDRESS) : aevumDeployment.forwarder.address;
  let origin: URL;
  try { origin = new URL(env.APP_ORIGIN ?? (production ? "" : "http://localhost:3000")); }
  catch { throw new ApiError(503, "BAD_SERVER_CONFIG", "The app origin is not configured."); }
  requireApi((origin.protocol === "https:" || (!production && origin.protocol === "http:")) && !origin.username
    && !origin.password && origin.pathname === "/" && !origin.search && !origin.hash,
  503, "BAD_SERVER_CONFIG", "Configure the exact app origin.");

  return {
    production, chain, origin: origin.origin, secureCookies: origin.protocol === "https:",
    rpc: env.AEVUM_RPC_URL || chain.rpcUrls.default.http[0], vault, forwarder, deployBlock: BigInt(deployBlock), token: TUSD8_ADDRESS,
    scope: `${chain.id}:${vault.toLowerCase()}`,
    privateKey: env.RELAYER_PRIVATE_KEY as Hex | undefined,
    trustedHeader: env.TRUSTED_IP_HEADER?.trim().toLowerCase() || undefined,
    keeperSecret: env.KEEPER_SECRET,
    feeCapGwei: positive(env.RELAYER_DAILY_FEE_GWEI || "20000000", 100_000_000),
    gasPriceCeiling: BigInt(positive(env.RELAYER_MAX_GAS_PRICE_GWEI || "3", 20)) * 1_000_000_000n,
    supabase: { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY },
    redis: { url: env.UPSTASH_REDIS_REST_URL, key: env.UPSTASH_REDIS_REST_TOKEN },
  };
}

export type ServerConfig = ReturnType<typeof readConfig>;
