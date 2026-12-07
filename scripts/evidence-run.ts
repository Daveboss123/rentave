import { randomBytes } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import {
  erc20Abi, forwardRequestTypedData, inviteClaimTypedData, leaseVaultAbi, leaseVaultForwarderAbi,
  receiveTypedData, txUrl,
} from "@aevum-kit/aevum";
import {
  encodeFunctionData, getAddress, hashTypedData, keccak256, parseAbi, parseEventLogs, parseSignature,
  toHex, zeroAddress, type Address, type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  chain, client, createJournal, endMarker, ensure, EvidenceError, evidencePath, FORWARD_GAS,
  forwarder, journalPath, loadConfig, markdownPath, recordRefusal, saveJournal, signDigest,
  startMarker, token, transactionSender, vault, verifyDeployment, type Journal,
} from "./evidence-kit";

const RENT = 100_000n;
const RESERVE = 2n * RENT;
const FUNDING = RESERVE + 3n * RENT;
const PERIOD = 120;
const GRACE = 30;
const WINDOW = 180;
const DEDUCTIONS = 80_000n;
const CONCEDED = 30_000n;
const SPLIT = 20_000n;
const salt = () => toHex(randomBytes(32));
const sampleHash = (json: unknown) => keccak256(toHex(JSON.stringify(json)));
const balance = (address: Address) => client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] });
const latest = () => client.getBlock({ blockTag: "latest" });

async function waitUntil(timestamp: bigint, reason: string) {
  console.log(`Waiting for the real ${reason} on Aevum.`);
  const wallDeadline = Date.now() + 10 * 60_000;
  while (Date.now() < wallDeadline) {
    if ((await latest()).timestamp >= timestamp) return;
    await delay(3_000);
  }
  throw new EvidenceError(`Aevum did not reach ${reason} within the wait budget.`);
}

function finish(journal: Journal, settlement: Record<string, string>) {
  const completed = { ...journal, finishedAt: new Date().toISOString(), settlement };
  const rows = journal.transactions.map(({ step, block, hash }) => `| ${step} | ${block} | [Receipt](${txUrl(hash)}) |`);
  const failures = journal.refusals.map(({ attempt, reason, block }) => `| ${attempt} | \`${reason}\` | ${block} |`);
  const report = [
    "## Live lease lifecycle", "",
    `**Sample lease ${journal.leaseId}** on Aevum Testnet · evidence runner commit \`${journal.scriptCommit}\`.`, "",
    "Three two-minute rent periods. The tenant and landlord both had zero tQDAY before and after the run. The first transfer funded the tenant with 0.50 tUSD8; the relayer submitted every lease action as a successful legacy transaction.", "",
    "| Action | Block | Transaction |", "| --- | ---: | --- |", ...rows, "",
    "The landlord received 0.30 tUSD8 in rent (including one reserve claim) and 0.05 tUSD8 in deductions. The tenant kept 0.15 tUSD8 after the settlement. The lease is **Closed** with zero reserve and zero contested funds.", "",
    "### Refusals on live state", "",
    "Each refusal was simulated against the live vault at the recorded block. The runner checked the revert and did not broadcast known-failing transactions.", "",
    "| Attempt | Refusal | Block |", "| --- | --- | ---: |", ...failures,
  ].join("\n");
  const markdown = readFileSync(markdownPath, "utf8");
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker);
  ensure(start >= 0 && end > start, "The evidence Markdown boundaries disappeared.");
  writeFileSync(evidencePath, JSON.stringify(completed, null, 2) + "\n", { flag: "wx" });
  writeFileSync(markdownPath, `${markdown.slice(0, start)}${startMarker}\n\n${report}\n\n${markdown.slice(end)}`);
  unlinkSync(journalPath);
}

async function main() {
  if (process.argv.length === 3 && process.argv[2] === "--check") {
    await verifyDeployment();
    console.log("Aevum vault bindings and forwarder domain verified. No transactions sent.");
    return;
  }
  ensure(process.argv.length === 3 && process.argv[2] === "--live", "Use --check for read-only verification or --live for an authorized test run.");
  await verifyDeployment();
  const config = loadConfig();
  const { deployer, relayer, landlord, tenant } = config.wallets;
  const [deployerBalance, relayerGas, landlordGas, tenantGas, landlordBefore, tenantBefore, vaultBefore] = await Promise.all([
    balance(deployer.address), client.getBalance({ address: relayer.address }),
    client.getBalance({ address: landlord.address }), client.getBalance({ address: tenant.address }),
    balance(landlord.address), balance(tenant.address), balance(vault.address),
  ]);
  ensure(deployerBalance >= FUNDING, "The deployer needs 0.50 tUSD8 for this run.");
  ensure(relayerGas >= 30_000_000_000_000_000n, "The relayer needs 0.03 tQDAY available for the bounded run.");
  ensure(landlordGas === 0n && tenantGas === 0n && landlordBefore === 0n && tenantBefore === 0n,
    "Use fresh, zero-balance landlord and tenant wallets.");

  const journal = createJournal(config);
  const send = transactionSender(config, journal);
  const relay = (step: string, data: Hex) => send(step, "relayer", vault.address, data);
  async function forward(step: string, role: "landlord" | "tenant", data: Hex) {
    const from = config.wallets[role].address;
    const to = vault.address;
    const nonce = await client.readContract({ address: forwarder.address, abi: leaseVaultForwarderAbi, functionName: "nonces", args: [from] });
    const deadline = Number((await latest()).timestamp + 10n * 60n);
    const signed = forwardRequestTypedData(chain.id, forwarder.address, { from, to, nonce, gas: FORWARD_GAS, deadline, data });
    const request = { from, to, value: 0n, gas: FORWARD_GAS, deadline, data,
      signature: await signDigest(config, role, hashTypedData(signed)) };
    ensure(await client.readContract({ address: forwarder.address, abi: leaseVaultForwarderAbi, functionName: "verify", args: [request] }),
      `The live forwarder rejected the signature for ${step}.`);
    return send(step, "relayer", forwarder.address, encodeFunctionData({ abi: leaseVaultForwarderAbi, functionName: "execute", args: [request] }));
  }
  async function payment(value: bigint, nonce: Hex) {
    const now = (await latest()).timestamp;
    const validAfter = now - 60n;
    const validBefore = now + 1_800n;
    const typed = receiveTypedData(chain.id, token, { from: tenant.address, to: vault.address, value, validAfter, validBefore, nonce });
    const decoded = parseSignature(await signDigest(config, "tenant", hashTypedData(typed)));
    const v = decoded.yParity == null ? Number(decoded.v) : 27 + decoded.yParity;
    ensure(v === 27 || v === 28, "Unexpected authorization recovery identifier.");
    return [validAfter, validBefore, v, decoded.r, decoded.s] as const;
  }

  await send("Fund sample tenant (0.50 tUSD8)", "deployer", token, encodeFunctionData({
    abi: erc20Abi, functionName: "transfer", args: [tenant.address, FUNDING],
  }));
  ensure(await balance(tenant.address) === FUNDING, "The tenant funding amount is incorrect.");

  const invite = privateKeyToAccount(generatePrivateKey());
  const termsHash = sampleHash({ label: "Sample", periodSeconds: PERIOD, periods: 3, rentBaseUnits: String(RENT), reserveTargetBaseUnits: String(RESERVE) });
  const created = await forward("Create invite lease", "landlord", encodeFunctionData({
    abi: leaseVaultAbi, functionName: "createLease", args: [{
      tenant: zeroAddress, inviteSigner: invite.address, payout: landlord.address, rent: RENT, reserveTarget: RESERVE,
      period: PERIOD, numPeriods: 3, grace: GRACE, cureWindow: WINDOW, claimWindow: WINDOW,
      responseWindow: WINDOW, hardTimeout: WINDOW, termsHash,
    }],
  }));
  const creations = parseEventLogs({ abi: leaseVaultAbi, eventName: "LeaseCreated",
    logs: created.logs.filter(({ address }) => getAddress(address) === vault.address) });
  ensure(creations.length === 1 && getAddress(creations[0].args.landlord) === landlord.address, "Could not confirm lease creation.");
  const id = creations[0].args.leaseId;
  journal.leaseId = String(id);
  saveJournal(journal);

  const acceptSalt = salt();
  const acceptNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "acceptNonce", args: [id, acceptSalt] });
  const inviteSig = await invite.signTypedData(inviteClaimTypedData(chain.id, vault.address, id, tenant.address));
  await relay("Accept, fund reserve, pay first rent", encodeFunctionData({ abi: leaseVaultAbi, functionName: "acceptLease",
    args: [id, tenant.address, inviteSig, acceptSalt, ...await payment(RESERVE + RENT, acceptNonce)],
  }));
  const rentSalt = salt();
  const rentNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "rentNonce", args: [id, 1, rentSalt] });
  const payData = encodeFunctionData({ abi: leaseVaultAbi, functionName: "payRent",
    args: [id, 1, rentSalt, ...await payment(RENT, rentNonce)],
  });
  await relay("Pay second rent", payData);
  ensure(await balance(landlord.address) === 2n * RENT && await balance(vault.address) === vaultBefore + RESERVE,
    "Rent did not reach the payee while leaving only the reserve in the vault.");

  const claim = (period: number) => encodeFunctionData({ abi: leaseVaultAbi, functionName: "claimMissedRent", args: [id, period] });
  await recordRefusal(journal, "Claim before grace ends", landlord.address, claim(2), "TooEarly");
  await recordRefusal(journal, "Tenant tries to claim rent", tenant.address, claim(2), "NotLandlord");
  await recordRefusal(journal, "Claim a paid period", landlord.address, claim(1), "PeriodAlreadySettled");
  await recordRefusal(journal, "Replay signed rent payment", relayer.address, payData, "PeriodAlreadySettled");
  const payoutChangeProbeAbi = parseAbi(["function requestPayoutChange(uint256 id, address newPayout)"]);
  await recordRefusal(journal, "Landlord tries to change payout alone", landlord.address, encodeFunctionData({
    abi: payoutChangeProbeAbi, functionName: "requestPayoutChange", args: [id, tenant.address],
  }), "No payout-change entry point");
  const missedDue = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "dueAt", args: [id, 2] });
  await waitUntil(missedDue + BigInt(GRACE), "end of the missed-rent grace period");
  await forward("Cover missed rent from reserve", "landlord", claim(2));
  await recordRefusal(journal, "Claim the same missed period again", landlord.address, claim(2), "PeriodAlreadySettled");

  const refillSalt = salt();
  const refillNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "topUpNonce", args: [id, RENT, refillSalt] });
  await relay("Restore the reserve", encodeFunctionData({ abi: leaseVaultAbi, functionName: "topUpReserve",
    args: [id, RENT, refillSalt, ...await payment(RENT, refillNonce)],
  }));
  const end = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "leaseEndAt", args: [id] });
  await waitUntil(end, "lease end");
  await forward("Start move-out", "landlord", encodeFunctionData({ abi: leaseVaultAbi, functionName: "startMoveOut",
    args: [id, toHex(0n, { size: 32 })],
  }));
  const itemsHash = sampleHash([{ amountBaseUnits: "30000", label: "Sample curtain rail" }, { amountBaseUnits: "50000", label: "Sample door finish" }]);
  await forward("Propose itemized deductions", "landlord", encodeFunctionData({ abi: leaseVaultAbi,
    functionName: "proposeDeductions", args: [id, DEDUCTIONS, itemsHash],
  }));
  await recordRefusal(journal, "Finalize before the tenant can respond", relayer.address, encodeFunctionData({
    abi: leaseVaultAbi, functionName: "finalizeSilent", args: [id],
  }), "WindowNotElapsed");
  await forward("Counter; release the uncontested reserve", "tenant", encodeFunctionData({ abi: leaseVaultAbi,
    functionName: "counterDeductions", args: [id, CONCEDED, sampleHash({ acceptedBaseUnits: "30000", label: "Sample counter" })],
  }));
  const disputed = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "getLease", args: [id] });
  ensure(disputed.reserveHeld === 0n && disputed.contested === DEDUCTIONS - CONCEDED
    && await balance(vault.address) === vaultBefore + disputed.contested, "The counter did not leave exactly the contested amount in custody.");
  await recordRefusal(journal, "Finalize before the dispute timeout", relayer.address, encodeFunctionData({
    abi: leaseVaultAbi, functionName: "finalizeTimeout", args: [id],
  }), "WindowNotElapsed");
  await forward("Propose a split of the disputed amount", "landlord", encodeFunctionData({ abi: leaseVaultAbi,
    functionName: "proposeSplit", args: [id, SPLIT],
  }));
  await forward("Confirm split and close lease", "tenant", encodeFunctionData({ abi: leaseVaultAbi,
    functionName: "confirmSplit", args: [id, SPLIT],
  }));

  const [closed, paid, covered, landlordFinal, tenantFinal, vaultFinal, landlordGasFinal, tenantGasFinal] = await Promise.all([
    client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "getLease", args: [id] }),
    client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "paidBitmap", args: [id] }),
    client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "coveredBitmap", args: [id] }),
    balance(landlord.address), balance(tenant.address), balance(vault.address),
    client.getBalance({ address: landlord.address }), client.getBalance({ address: tenant.address }),
  ]);
  ensure(closed.status === 4 && closed.reserveHeld === 0n && closed.contested === 0n && vaultFinal === vaultBefore
    && getAddress(closed.payout) === landlord.address && closed.termsHash === termsHash && paid === 3n && covered === 4n,
  "The final lease state does not match the expected settlement.");
  ensure(landlordFinal === 350_000n && tenantFinal === 150_000n && landlordGasFinal === 0n && tenantGasFinal === 0n,
    "Final token balances or the gasless claim did not match the run.");
  finish(journal, {
    status: "Closed", landlordTusd8BaseUnits: String(landlordFinal), tenantTusd8BaseUnits: String(tenantFinal),
    reserveHeldBaseUnits: String(closed.reserveHeld), contestedBaseUnits: String(closed.contested),
    landlordGasWei: String(landlordGasFinal), tenantGasWei: String(tenantGasFinal),
  });
  console.log(`Verified sample lease ${id} closed. Evidence written to deployments/aevum-evidence.json.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof EvidenceError ? error.message : `Evidence stopped (${error instanceof Error ? error.name : "unknown error"}). Inspect the local journal and receipts before retrying.`);
  process.exitCode = 1;
});
