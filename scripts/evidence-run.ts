import { randomBytes } from "node:crypto";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import {
  erc20Abi, forwardRequestTypedData, inviteClaimTypedData, leaseVaultAbi, leaseVaultForwarderAbi,
  receiveTypedData, txUrl,
} from "@aevum-kit/aevum";
import {
  encodeFunctionData, getAddress, hashTypedData, keccak256, parseAbi, parseEventLogs, parseSignature,
  toHex, zeroAddress, type Address, type Hex, type TransactionReceipt,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  chain, client, createJournal, endMarker, ensure, EvidenceError, evidencePath, FORWARD_GAS,
  forwarder, journalPath, loadConfig, markdownPath, recordRefusal, resumeJournal, saveJournal, signDigest,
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
const STEPS = {
  fund: "Fund sample tenant (0.50 tUSD8)", create: "Create invite lease",
  accept: "Accept, fund reserve, pay first rent", pay: "Pay second rent", claim: "Cover missed rent from reserve",
  topUp: "Restore the reserve", moveOut: "Start move-out", proposal: "Propose itemized deductions",
  counter: "Counter; release the uncontested reserve", split: "Propose a split of the disputed amount",
  close: "Confirm split and close lease",
} as const;
const proofOrder = [
  [STEPS.fund, token, "Transfer"], [STEPS.create, forwarder.address, "LeaseCreated"],
  [STEPS.accept, vault.address, "LeaseAccepted,RentPaid"], [STEPS.pay, vault.address, "RentPaid"],
  [STEPS.claim, forwarder.address, "RentClaimedFromReserve"], [STEPS.topUp, vault.address, "ReserveToppedUp"],
  [STEPS.moveOut, forwarder.address, "MoveOutStarted"], [STEPS.proposal, forwarder.address, "DeductionsProposed"],
  [STEPS.counter, forwarder.address, "DeductionsDisputed"], [STEPS.split, forwarder.address, "SplitProposed"],
  [STEPS.close, forwarder.address, "SplitAgreed,SettlementFinalized"],
] as const;
const earlyRefusals = [
  ["Claim before grace ends", "TooEarly"], ["Tenant tries to claim rent", "NotLandlord"],
  ["Claim a paid period", "PeriodAlreadySettled"], ["Replay signed rent payment", "PeriodAlreadySettled"],
  ["Landlord tries to change payout alone", "No payout-change entry point"],
] as const;
const lockPath = new URL("../deployments/.aevum-evidence-in-progress.lock", import.meta.url);
const salt = () => toHex(randomBytes(32));
const sampleHash = (json: unknown) => keccak256(toHex(JSON.stringify(json)));
const balance = (address: Address) => client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] });
const latest = () => client.getBlock({ blockTag: "latest" });

async function waitUntil(timestamp: bigint, reason: string) {
  const wallDeadline = Date.now() + 10 * 60_000;
  let observed = await latest();
  if (observed.timestamp >= timestamp) return;
  console.log(`Waiting for the real ${reason} on Aevum.`);
  while (Date.now() < wallDeadline) {
    await delay(3_000);
    const number = await client.getBlockNumber({ cacheTime: 0 });
    observed = await client.getBlock({ blockNumber: number });
    if (observed.timestamp >= timestamp) return;
  }
  throw new EvidenceError(`Aevum did not reach ${reason} within the wait budget (block ${observed.number}: ${observed.timestamp}; target ${timestamp}).`);
}

function verifyCompletedPrefix(journal: Journal, receipts: TransactionReceipt[], id: bigint) {
  ensure(receipts.length >= 4 && receipts.length <= proofOrder.length, "Resume requires confirmed acceptance and second rent.");
  for (const [i, receipt] of receipts.entries()) {
    const [step, target, names] = proofOrder[i];
    ensure(journal.transactions[i].step === step && receipt.to && getAddress(receipt.to) === target
      && (i === 0 || receipt.blockNumber >= receipts[i - 1].blockNumber), "Receipts are not a prefix of the expected lifecycle.");
    if (i === 0) {
      const transfers = parseEventLogs({ abi: erc20Abi, eventName: "Transfer",
        logs: receipt.logs.filter(({ address }) => getAddress(address) === token) });
      ensure(transfers.some(({ args }) => getAddress(args.from) === journal.wallets.deployer
        && getAddress(args.to) === journal.wallets.tenant && args.value === FUNDING), "Initial funding did not match the journal.");
    } else {
      const events = parseEventLogs({ abi: leaseVaultAbi, logs: receipt.logs.filter(({ address }) => getAddress(address) === vault.address) });
      ensure(events.map(({ eventName }) => eventName).join(",") === names
        && events.every(({ args }) => args && "leaseId" in args && args.leaseId === id), `Receipt does not prove ${step} for this lease.`);
    }
  }
  for (const [label, reason] of earlyRefusals) {
    ensure(journal.refusals.some((item) => item.attempt === label && item.reason === reason
      && item.method === "eth_call" && /^\d+$/.test(item.block)), `Missing recorded early refusal: ${label}.`);
  }
  return new Set(journal.transactions.map(({ step }) => step));
}

function finish(journal: Journal, settlement: Record<string, string>) {
  ensure(journal.transactions.length === proofOrder.length && journal.refusals.length === 8, "Lifecycle evidence is incomplete.");
  const completed = { ...journal, finishedAt: new Date().toISOString(), settlement };
  const rows = journal.transactions.map(({ step, block, hash }) => `| ${step} | ${block} | [Receipt](${txUrl(hash)}) |`);
  const failures = journal.refusals.map(({ attempt, reason, block }) => `| ${attempt} | \`${reason}\` | ${block} |`);
  const report = [
    "## Live lease lifecycle", "",
    `**Sample lease ${journal.leaseId}** on Aevum Testnet · evidence runner commit \`${journal.scriptCommit}\`.`, "",
    ...(journal.resumes?.length ? [`Continued the same lease from confirmed receipts at ${journal.resumes.map(({ at, commit }) => `${at} (\`${commit}\`)`).join(", ")}. No funding or rent transaction was repeated.`, ""] : []),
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
  const mode = process.argv[2];
  ensure(process.argv.length === 3 && (mode === "--live" || mode === "--resume"), "Use --check, --live, or --resume for the authorized evidence run.");
  try { writeFileSync(lockPath, String(process.pid), { flag: "wx" }); }
  catch { throw new EvidenceError("Could not lock the evidence journal. Check for another runner before continuing."); }
  try { await run(mode === "--resume"); } finally { unlinkSync(lockPath); }
}

async function run(resuming: boolean) {
  await verifyDeployment();
  const config = loadConfig();
  const { deployer, relayer, landlord, tenant } = config.wallets;
  const [relayerGas, landlordGas, tenantGas, landlordBefore, tenantBefore, vaultBalance] = await Promise.all([
    client.getBalance({ address: relayer.address }),
    client.getBalance({ address: landlord.address }), client.getBalance({ address: tenant.address }),
    balance(landlord.address), balance(tenant.address), balance(vault.address),
  ]);
  ensure(relayerGas >= 30_000_000_000_000_000n, "The relayer needs 0.03 tQDAY available for the bounded run.");
  ensure(landlordGas === 0n && tenantGas === 0n, "The evidence landlord and tenant must have zero tQDAY.");
  const termsHash = sampleHash({ label: "Sample", periodSeconds: PERIOD, periods: 3, rentBaseUnits: String(RENT), reserveTargetBaseUnits: String(RESERVE) });
  let journal: Journal;
  let id: bigint | undefined;
  let past = new Set<string>();
  let vaultBefore = vaultBalance;
  if (resuming) {
    const recovered = await resumeJournal(config);
    journal = recovered.journal;
    ensure(journal.leaseId && /^[1-9]\d*$/.test(journal.leaseId), "No confirmed lease id in the journal.");
    id = BigInt(journal.leaseId);
    past = verifyCompletedPrefix(journal, recovered.receipts, id);
    const [lease, paid, covered] = await Promise.all([
      client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "getLease", args: [id] }),
      client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "paidBitmap", args: [id] }),
      client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "coveredBitmap", args: [id] }),
    ]);
    const countered = past.has(STEPS.counter);
    const closed = past.has(STEPS.close);
    const claimed = past.has(STEPS.claim);
    const toppedUp = past.has(STEPS.topUp);
    const expectedHeld = countered ? 0n : claimed && !toppedUp ? RENT : RESERVE;
    const expectedContested = countered && !closed ? DEDUCTIONS - CONCEDED : 0n;
    const expectedStatus = closed ? 4 : countered ? 3 : past.has(STEPS.moveOut) ? 2 : 1;
    ensure(lease.status === expectedStatus && lease.termsHash === termsHash && lease.rent === RENT
      && lease.reserveTarget === RESERVE && getAddress(lease.tenant) === tenant.address
      && getAddress(lease.landlord) === landlord.address && getAddress(lease.payout) === landlord.address
      && lease.reserveHeld === expectedHeld && lease.contested === expectedContested
      && paid === 3n && covered === (claimed ? 4n : 0n), "Live lease differs from the confirmed evidence prefix.");
    const tenantExpected = RENT - (toppedUp ? RENT : 0n) + (countered ? RESERVE - DEDUCTIONS : 0n)
      + (closed ? DEDUCTIONS - CONCEDED - SPLIT : 0n);
    const landlordExpected = 2n * RENT + (claimed ? RENT : 0n) + (countered ? CONCEDED : 0n) + (closed ? SPLIT : 0n);
    ensure(tenantBefore === tenantExpected && landlordBefore === landlordExpected && vaultBalance >= expectedHeld + expectedContested,
      "Live balances do not match the confirmed evidence prefix.");
    vaultBefore = vaultBalance - expectedHeld - expectedContested;
    ensure(journal.vaultBaselineBaseUnits === undefined || journal.vaultBaselineBaseUnits === String(vaultBefore),
      "Vault balance changed outside of this evidence run.");
    (journal.resumes ??= []).push({ commit: recovered.commit, at: new Date().toISOString() });
    console.log(`Resuming sample lease ${id}; verified ${past.size} receipts without resending.`);
  } else {
    ensure(await balance(deployer.address) >= FUNDING, "The deployer needs 0.50 tUSD8 for a new run.");
    ensure(landlordBefore === 0n && tenantBefore === 0n, "Use fresh landlord and tenant wallets for a new run.");
    journal = createJournal(config);
  }
  journal.vaultBaselineBaseUnits = String(vaultBefore);
  saveJournal(journal);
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

  const claimData = (leaseId: bigint, period: number) => encodeFunctionData({
    abi: leaseVaultAbi, functionName: "claimMissedRent", args: [leaseId, period],
  });
  if (!resuming) {
    await send(STEPS.fund, "deployer", token, encodeFunctionData({
      abi: erc20Abi, functionName: "transfer", args: [tenant.address, FUNDING],
    }));
    ensure(await balance(tenant.address) === FUNDING, "The tenant funding amount is incorrect.");
    const invite = privateKeyToAccount(generatePrivateKey());
    const created = await forward(STEPS.create, "landlord", encodeFunctionData({
      abi: leaseVaultAbi, functionName: "createLease", args: [{
        tenant: zeroAddress, inviteSigner: invite.address, payout: landlord.address, rent: RENT, reserveTarget: RESERVE,
        period: PERIOD, numPeriods: 3, grace: GRACE, cureWindow: WINDOW, claimWindow: WINDOW,
        responseWindow: WINDOW, hardTimeout: WINDOW, termsHash,
      }],
    }));
    const creations = parseEventLogs({ abi: leaseVaultAbi, eventName: "LeaseCreated",
      logs: created.logs.filter(({ address }) => getAddress(address) === vault.address) });
    ensure(creations.length === 1 && getAddress(creations[0].args.landlord) === landlord.address, "Could not confirm lease creation.");
    id = creations[0].args.leaseId;
    journal.leaseId = String(id);
    saveJournal(journal);

    const acceptSalt = salt();
    const acceptNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "acceptNonce", args: [id, acceptSalt] });
    const inviteSig = await invite.signTypedData(inviteClaimTypedData(chain.id, vault.address, id, tenant.address));
    await relay(STEPS.accept, encodeFunctionData({ abi: leaseVaultAbi, functionName: "acceptLease",
      args: [id, tenant.address, inviteSig, acceptSalt, ...await payment(RESERVE + RENT, acceptNonce)],
    }));
    const rentSalt = salt();
    const rentNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "rentNonce", args: [id, 1, rentSalt] });
    const payData = encodeFunctionData({ abi: leaseVaultAbi, functionName: "payRent",
      args: [id, 1, rentSalt, ...await payment(RENT, rentNonce)],
    });
    await relay(STEPS.pay, payData);
    ensure(await balance(landlord.address) === 2n * RENT && await balance(vault.address) === vaultBefore + RESERVE,
      "Rent did not reach the payee while leaving only the reserve in the vault.");

    const payoutChangeProbeAbi = parseAbi(["function requestPayoutChange(uint256 id, address newPayout)"]);
    const checks: [Address, Hex][] = [
      [landlord.address, claimData(id, 2)], [tenant.address, claimData(id, 2)],
      [landlord.address, claimData(id, 1)], [relayer.address, payData],
      [landlord.address, encodeFunctionData({ abi: payoutChangeProbeAbi, functionName: "requestPayoutChange", args: [id, tenant.address] })],
    ];
    for (const [index, [label, reason]] of earlyRefusals.entries()) {
      const [from, data] = checks[index];
      await recordRefusal(journal, label, from, data, reason);
    }
  }

  ensure(id !== undefined, "No evidence lease to continue.");
  const blockOf = (step: string) => {
    const block = journal.transactions.find((entry) => entry.step === step)?.block;
    ensure(block, `No confirmed block for ${step}.`);
    return BigInt(block);
  };
  if (!past.has(STEPS.claim)) {
    const missedDue = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "dueAt", args: [id, 2] });
    await waitUntil(missedDue + BigInt(GRACE), "end of the missed-rent grace period");
    await forward(STEPS.claim, "landlord", claimData(id, 2));
  }
  await recordRefusal(journal, "Claim the same missed period again", landlord.address, claimData(id, 2), "PeriodAlreadySettled", blockOf(STEPS.claim));

  if (!past.has(STEPS.topUp)) {
    const refillSalt = salt();
    const refillNonce = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "topUpNonce", args: [id, RENT, refillSalt] });
    await relay(STEPS.topUp, encodeFunctionData({ abi: leaseVaultAbi, functionName: "topUpReserve",
      args: [id, RENT, refillSalt, ...await payment(RENT, refillNonce)],
    }));
  }
  if (!past.has(STEPS.moveOut)) {
    const end = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "leaseEndAt", args: [id] });
    await waitUntil(end, "lease end");
    await forward(STEPS.moveOut, "landlord", encodeFunctionData({ abi: leaseVaultAbi, functionName: "startMoveOut",
      args: [id, toHex(0n, { size: 32 })],
    }));
  }
  if (!past.has(STEPS.proposal)) {
    const itemsHash = sampleHash([{ amountBaseUnits: "30000", label: "Sample curtain rail" }, { amountBaseUnits: "50000", label: "Sample door finish" }]);
    await forward(STEPS.proposal, "landlord", encodeFunctionData({ abi: leaseVaultAbi,
      functionName: "proposeDeductions", args: [id, DEDUCTIONS, itemsHash],
    }));
  }
  await recordRefusal(journal, "Finalize before the tenant can respond", relayer.address, encodeFunctionData({
    abi: leaseVaultAbi, functionName: "finalizeSilent", args: [id],
  }), "WindowNotElapsed", blockOf(STEPS.proposal));
  if (!past.has(STEPS.counter)) {
    await forward(STEPS.counter, "tenant", encodeFunctionData({ abi: leaseVaultAbi,
      functionName: "counterDeductions", args: [id, CONCEDED, sampleHash({ acceptedBaseUnits: "30000", label: "Sample counter" })],
    }));
  }
  if (!past.has(STEPS.close)) {
    const disputed = await client.readContract({ address: vault.address, abi: leaseVaultAbi, functionName: "getLease", args: [id] });
    ensure(disputed.reserveHeld === 0n && disputed.contested === DEDUCTIONS - CONCEDED
      && await balance(vault.address) === vaultBefore + disputed.contested, "The counter did not leave exactly the contested amount in custody.");
  }
  await recordRefusal(journal, "Finalize before the dispute timeout", relayer.address, encodeFunctionData({
    abi: leaseVaultAbi, functionName: "finalizeTimeout", args: [id],
  }), "WindowNotElapsed", blockOf(STEPS.counter));
  if (!past.has(STEPS.split)) {
    await forward(STEPS.split, "landlord", encodeFunctionData({ abi: leaseVaultAbi, functionName: "proposeSplit", args: [id, SPLIT] }));
  }
  if (!past.has(STEPS.close)) {
    await forward(STEPS.close, "tenant", encodeFunctionData({ abi: leaseVaultAbi, functionName: "confirmSplit", args: [id, SPLIT] }));
  }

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
