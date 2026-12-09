import { privateKeyToAccount } from "viem/accounts";
import { keccak256, type Address, type Hash, type Hex } from "viem";
import { isKnownPublicAddress } from "../lib/relay-policy";
import { ApiError, requireApi } from "./http";
import type { Services } from "./services";

let cached: ReturnType<typeof privateKeyToAccount> | undefined;

export function relayerAccount(config: Pick<Services["config"], "privateKey">) {
  if (cached) return cached;
  requireApi(config.privateKey && /^0x[0-9a-fA-F]{64}$/.test(config.privateKey),
    503, "RELAYER_UNAVAILABLE", "The relay is not configured.");
  const account = privateKeyToAccount(config.privateKey as Hex);
  requireApi(!isKnownPublicAddress(account.address), 503, "RELAYER_UNAVAILABLE", "The relay key is not acceptable.");
  cached = account;
  return account;
}

export async function sendLegacy(
  services: Pick<Services, "client" | "config" | "controls">,
  to: Address,
  data: Hex,
  options: { account?: ReturnType<typeof privateKeyToAccount> } = {},
): Promise<{ hash: Hash; uncertain: boolean; gas: bigint; gasPrice: bigint }> {
  const account = options.account ?? relayerAccount(services.config);
  requireApi(to === services.config.vault || to === services.config.forwarder, 400, "BAD_TARGET", "That contract is not relayed.");
  const owner = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const lockKey = "relay:submit-lock";
  requireApi(await services.controls.acquire(lockKey, owner, 45_000), 429, "RELAY_BUSY", "Another action is being submitted. Please retry.");
  try {
    const call = { account: account.address, to, data, value: 0n } as const;
    const [estimate, marketPrice, nonce] = await Promise.all([
      // Keep the explicit simulation ahead of the estimate so its revert data isn't lost.
      services.client.call(call).then(() => services.client.estimateGas(call)),
      services.client.getGasPrice(),
      services.client.getTransactionCount({ address: account.address, blockTag: "pending" }),
    ]);
    const gas = (estimate * 125n + 99n) / 100n;
    const gasPrice = marketPrice > 0n ? marketPrice : 1_000_000_000n;
    requireApi(gasPrice <= services.config.gasPriceCeiling, 503, "FEE_CEILING", "Network fees are above the relay limit. Please retry later.");
    const feeUnits = (gas * gasPrice + 999_999_999n) / 1_000_000_000n;
    const day = new Date().toISOString().slice(0, 10);
    const accepted = await services.controls.reserve([
      { key: `relay:fee:${day}`, units: Number(feeUnits), maximum: services.config.feeCapGwei, ttlMs: 26 * 60 * 60_000 },
    ]);
    requireApi(accepted, 503, "DAILY_CAP", "The relay has reached its daily test-gas limit. Please try again tomorrow.");
    const serialized = await account.signTransaction({
      chainId: services.config.chain.id, type: "legacy", nonce, gas, gasPrice, to, data, value: 0n,
    });
    const hash = keccak256(serialized);
    try {
      const returned = await services.client.sendRawTransaction({ serializedTransaction: serialized });
      requireApi(returned === hash, 502, "BAD_RPC_RESPONSE", "The node returned a different transaction.");
      return { hash, uncertain: false, gas, gasPrice };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // The node may have accepted the transaction before the response failed. Never resend it.
      return { hash, uncertain: true, gas, gasPrice };
    }
  } finally {
    await services.controls.release(lockKey, owner).catch(() => undefined);
  }
}
