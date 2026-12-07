import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  aevumDeployment, aevumTestnet, isAnvilAccount, leaseVaultAbi, leaseVaultForwarderAbi,
  LEASE_FORWARDER_DOMAIN_NAME, txUrl,
} from "@aevum-kit/aevum";
import {
  createPublicClient, createWalletClient, decodeErrorResult, getAddress, http, isAddress,
  keccak256, parseTransaction, recoverAddress, recoverTransactionAddress, toHex,
  type Address, type Hash, type Hex, type TransactionReceipt, type TransactionSerializedLegacy,
} from "viem";

export const { vault, forwarder, token } = aevumDeployment;
export const chain = aevumTestnet;
export const rpc = chain.rpcUrls.default.http[0];
export const client = createPublicClient({ chain, cacheTime: 0, transport: http(rpc, { timeout: 20_000 }) });
const broadcaster = createWalletClient({ chain, transport: http(rpc, { retryCount: 0, timeout: 20_000 }) });
const root = fileURLToPath(new URL("../", import.meta.url));
export const journalPath = new URL("../deployments/.aevum-evidence-in-progress.json", import.meta.url);
export const evidencePath = new URL("../deployments/aevum-evidence.json", import.meta.url);
export const markdownPath = new URL("../ONCHAIN-EVIDENCE.md", import.meta.url);
export const startMarker = "<!-- aevum-lifecycle:start -->";
export const endMarker = "<!-- aevum-lifecycle:end -->";
export const FORWARD_GAS = 500_000n;
const MAX_GAS = 950_000n;
const MAX_PRICE = 3_000_000_000n;
const MAX_FEE_BUDGET = 30_000_000_000_000_000n;

export class EvidenceError extends Error {}

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new EvidenceError(message);
}

const roles = ["deployer", "relayer", "landlord", "tenant"] as const;
type Role = (typeof roles)[number];
type Wallet = { address: Address; keystore: string; passwordFile: string };
type Config = { cast: string; wallets: Record<Role, Wallet> };
type Tx = { step: string; hash: Hash; sender: Address; block: string | null; gasUsed?: string; feeWei?: string };
type Refusal = { attempt: string; reason: string; method: "eth_call"; block: string };

export type Journal = {
  chainId: number;
  vault: Address;
  forwarder: Address;
  deploymentCommit: string;
  scriptCommit: string;
  startedAt: string;
  resumes?: { commit: string; at: string }[];
  vaultBaselineBaseUnits?: string;
  wallets: Record<Role, Address>;
  leaseId: string | null;
  transactions: Tx[];
  refusals: Refusal[];
};

function runLocal(binary: string, args: string[], detail: string) {
  try {
    return execFileSync(binary, args, {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true, timeout: 60_000,
    }).trim();
  } catch {
    // Do not print child process arguments, signed calldata, stdout or stderr.
    throw new EvidenceError(`Local command failed while ${detail}.`);
  }
}

export function loadConfig(): Config {
  const path = process.env.RENT_VAULT_EVIDENCE_CONFIG;
  ensure(path && existsSync(path), "Set RENT_VAULT_EVIDENCE_CONFIG to a local keystore configuration outside the repo.");
  const settings = JSON.parse(readFileSync(path, "utf8")) as Partial<Config>;
  ensure(typeof settings.cast === "string" && settings.cast.length > 0, "The evidence config needs a Cast executable.");
  const wallets = {} as Config["wallets"];
  for (const role of roles) {
    const item = settings.wallets?.[role];
    ensure(item && typeof item.address === "string" && isAddress(item.address), `Missing valid ${role} address.`);
    ensure(typeof item.keystore === "string" && existsSync(item.keystore), `Missing ${role} keystore.`);
    ensure(typeof item.passwordFile === "string" && existsSync(item.passwordFile), `Missing ${role} local unlock file.`);
    ensure(!isAnvilAccount(item.address), "Public Anvil accounts cannot sign this live run.");
    wallets[role] = { ...item, address: getAddress(item.address) };
  }
  ensure(new Set(Object.values(wallets).map((wallet) => wallet.address)).size === roles.length, "Use distinct test wallets.");
  ensure(wallets.deployer.address === aevumDeployment.deployer, "The evidence funding wallet must be the recorded deployer.");
  return { cast: settings.cast, wallets };
}

export async function verifyDeployment() {
  ensure(await client.getChainId() === chain.id && aevumDeployment.chainId === chain.id, "Only Aevum Testnet is allowed.");
  const [tokenBinding, trusted, domain] = await Promise.all([
    client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "TOKEN" }),
    client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "trustedForwarder" }),
    client.readContract({ address: forwarder.address, abi: leaseVaultForwarderAbi, functionName: "eip712Domain" }),
  ]);
  ensure(getAddress(tokenBinding) === token && getAddress(trusted) === forwarder.address, "Vault bindings differ from the manifest.");
  const [, name, version, chainId, verifyingContract] = domain;
  ensure(name === LEASE_FORWARDER_DOMAIN_NAME && version === "1" && chainId === BigInt(chain.id)
    && getAddress(verifyingContract) === forwarder.address, "Forwarder domain differs from the verified deployment.");
}

function committedSource() {
  ensure(runLocal("git", ["status", "--porcelain"], "checking the source checkout") === "", "Commit the evidence source before broadcasting.");
  return runLocal("git", ["rev-parse", "HEAD"], "recording the source commit");
}

export function createJournal(config: Config): Journal {
  ensure(!existsSync(journalPath) && !existsSync(evidencePath), "An evidence run already exists; inspect its transaction hashes before retrying.");
  const markdown = readFileSync(markdownPath, "utf8");
  ensure(markdown.includes(startMarker) && markdown.includes(endMarker), "Missing lifecycle markers in ONCHAIN-EVIDENCE.md.");
  const journal: Journal = {
    chainId: chain.id, vault: vault.address, forwarder: forwarder.address,
    deploymentCommit: aevumDeployment.sourceCommit,
    scriptCommit: committedSource(),
    startedAt: new Date().toISOString(),
    wallets: { deployer: config.wallets.deployer.address, relayer: config.wallets.relayer.address,
      landlord: config.wallets.landlord.address, tenant: config.wallets.tenant.address },
    leaseId: null, transactions: [], refusals: [],
  };
  writeFileSync(journalPath, JSON.stringify(journal, null, 2) + "\n", { flag: "wx" });
  return journal;
}

export async function resumeJournal(config: Config) {
  ensure(existsSync(journalPath) && !existsSync(evidencePath), "Only an unfinished evidence journal can be resumed.");
  const commit = committedSource();
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;
  ensure(journal.chainId === chain.id && journal.deploymentCommit === aevumDeployment.sourceCommit
    && getAddress(journal.vault) === vault.address && getAddress(journal.forwarder) === forwarder.address,
  "The journal belongs to a different deployment.");
  for (const role of roles) {
    ensure(journal.wallets[role] === config.wallets[role].address, `The evidence ${role} account does not match the journal.`);
  }
  ensure(new Set(journal.transactions.map(({ hash }) => hash)).size === journal.transactions.length, "The journal repeats a transaction hash.");
  ensure(new Set(journal.refusals.map(({ attempt }) => attempt)).size === journal.refusals.length, "The journal repeats a refusal.");
  const receipts: TransactionReceipt[] = [];
  for (const [i, entry] of journal.transactions.entries()) {
    const actual = await client.getTransactionReceipt({ hash: entry.hash }).catch(() => undefined);
    // A signed hash with no receipt is an uncertain write, not permission to retry it.
    ensure(actual, `No confirmed receipt for ${entry.hash}; resolve the pending write before resuming.`);
    const fee = String(actual.gasUsed * actual.effectiveGasPrice);
    ensure(actual.transactionHash === entry.hash && actual.status === "success" && actual.type === "legacy"
      && getAddress(actual.from) === config.wallets[i === 0 ? "deployer" : "relayer"].address
      && getAddress(actual.from) === getAddress(entry.sender), `Unexpected receipt for ${entry.step}.`);
    if (entry.block !== null) {
      ensure(entry.block === String(actual.blockNumber) && entry.feeWei === fee
        && entry.gasUsed === String(actual.gasUsed), `Recorded receipt differs for ${entry.step}.`);
    }
    entry.block = String(actual.blockNumber);
    entry.gasUsed = String(actual.gasUsed);
    entry.feeWei = fee;
    receipts.push(actual);
  }
  return { journal, receipts, commit };
}

export function saveJournal(journal: Journal) {
  writeFileSync(journalPath, JSON.stringify(journal, null, 2) + "\n");
}

function keyArgs(wallet: Wallet) {
  return ["--keystore", wallet.keystore, "--password-file", wallet.passwordFile];
}

export async function signDigest(config: Config, role: "landlord" | "tenant", hash: Hash) {
  const wallet = config.wallets[role];
  const signature = runLocal(config.cast, ["wallet", "sign", hash, "--no-hash", ...keyArgs(wallet)], `signing for the ${role}`);
  ensure(/^0x[0-9a-f]{130}$/i.test(signature), "Expected a signed digest from Cast.");
  const signed = signature as Hex;
  ensure(getAddress(await recoverAddress({ hash, signature: signed })) === wallet.address, `The ${role} keystore signed with an unexpected address.`);
  return signed;
}

export function transactionSender(config: Config, journal: Journal) {
  let maxFeeCommitted = journal.transactions.reduce((total, tx) => total + BigInt(tx.feeWei ?? "0"), 0n);
  return async (step: string, role: "deployer" | "relayer", to: Address, data: Hex): Promise<TransactionReceipt> => {
    const wallet = config.wallets[role];
    ensure(role === "deployer" ? to === token && journal.transactions.length === 0
      : to === vault.address || to === forwarder.address, "Unexpected transaction target for the evidence run.");
    const call = { account: wallet.address, to, data, value: 0n } as const;
    await client.call(call);
    const [estimate, gasPrice, nonce] = await Promise.all([
      client.estimateGas(call), client.getGasPrice(),
      client.getTransactionCount({ address: wallet.address, blockTag: "pending" }),
    ]);
    const padded = (estimate * 125n + 99n) / 100n;
    const forwardMin = FORWARD_GAS + 150_000n;
    const gas = to === forwarder.address && padded < forwardMin ? forwardMin : padded;
    ensure(gas <= MAX_GAS && gasPrice > 0n && gasPrice <= MAX_PRICE, `Fee guard rejected ${step}.`);
    ensure(maxFeeCommitted + gas * gasPrice <= MAX_FEE_BUDGET, "The evidence run exceeded its test fee budget.");

    const raw = runLocal(config.cast, ["mktx", to, data, "--rpc-url", rpc, "--legacy",
      "--nonce", String(nonce), "--gas-limit", String(gas), "--gas-price", String(gasPrice),
      "--value", "0", ...keyArgs(wallet)], `signing ${step}`);
    ensure(/^0x(?:[0-9a-f]{2})+$/i.test(raw), `Cast did not return a serialized transaction for ${step}.`);
    const signed = raw as Hex;
    const tx = parseTransaction(signed);
    ensure(tx.type === "legacy" && tx.chainId === chain.id && tx.to && getAddress(tx.to) === to
      && tx.data?.toLowerCase() === data.toLowerCase() && (tx.value ?? 0n) === 0n
      && tx.nonce === nonce && tx.gas === gas && tx.gasPrice === gasPrice,
    `Signed data differs from the simulated legacy transaction for ${step}.`);
    const legacy = signed as TransactionSerializedLegacy;
    ensure(getAddress(await recoverTransactionAddress({ serializedTransaction: legacy })) === wallet.address,
      `Unexpected signer for the simulated transaction: ${step}.`);

    const hash = keccak256(signed);
    const entry: Tx = { step, hash, sender: wallet.address, block: null };
    journal.transactions.push(entry);
    saveJournal(journal);
    maxFeeCommitted += gas * gasPrice;
    let returned: Hash | undefined;
    try { returned = await broadcaster.sendRawTransaction({ serializedTransaction: legacy }); }
    catch { console.warn(`Broadcast response uncertain for ${hash}; checking that receipt without resending.`); }
    ensure(!returned || returned === hash, "RPC returned a different hash from the signed transaction.");
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90_000, pollingInterval: 2_000 });
    ensure(receipt.transactionHash === hash && receipt.status === "success" && receipt.type === "legacy",
      `Expected a successful legacy receipt for ${step}: ${hash}`);
    entry.block = String(receipt.blockNumber);
    entry.gasUsed = String(receipt.gasUsed);
    entry.feeWei = String(receipt.gasUsed * receipt.effectiveGasPrice);
    saveJournal(journal);
    console.log(`${step} · ${txUrl(hash)}`);
    return receipt;
  };
}

/** A real-chain eth_call, never a knowingly reverting broadcast. */
export async function recordRefusal(journal: Journal, attempt: string, from: Address, data: Hex, expected: string, atBlock?: bigint) {
  const existing = journal.refusals.find((item) => item.attempt === attempt);
  if (existing) {
    ensure(existing.reason === expected && existing.method === "eth_call" && /^\d+$/.test(existing.block),
      `Recorded refusal does not match ${attempt}.`);
    return;
  }
  const block = atBlock ?? await client.getBlockNumber({ cacheTime: 0 });
  const response = await fetch(rpc, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ from, to: vault.address, data }, toHex(block)] }),
  });
  ensure(response.ok, `RPC did not run the refusal check: ${attempt}.`);
  const failure = (await response.json() as { error?: { message?: string; data?: Hex } }).error;
  ensure(failure && /revert/i.test(failure.message ?? ""), `Expected an EVM revert for ${attempt}.`);
  const revertData = failure.data;
  const reason = revertData && revertData !== "0x"
    ? decodeErrorResult({ abi: leaseVaultAbi, data: revertData }).errorName : "No payout-change entry point";
  ensure(reason === expected, `Unexpected refusal for ${attempt}: ${reason}.`);
  journal.refusals.push({ attempt, reason, method: "eth_call", block: String(block) });
  saveJournal(journal);
  console.log(`${attempt} refused · ${reason}`);
}
