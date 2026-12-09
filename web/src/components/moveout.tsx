"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Address, Hex } from "viem";
import { zeroAddress } from "viem";
import {
  acceptDeductions, confirmSplit, counterDeductions, finalizeSilent, finalizeTimeout, proposeDeductions,
  proposeSplit, releaseIfLandlordSilent, startMoveOut,
} from "@/lib/actions";
import { saveEvidence } from "@/lib/api";
import { readChecklistHash, readDispute, readProposal } from "@/lib/chain";
import { MAX_EVIDENCE_ITEMS, type EvidenceDraft } from "@/lib/evidence";
import { formatDate, formatDateTime, formatDuration, formatTusd8, formatTusd8Input, parseTusd8 } from "@/lib/format";
import { roleOf, statusLabel, statusTone } from "@/lib/lease-view";
import { leaseEndAt } from "@/lib/lease-schedule";
import { useSession } from "@/lib/session";
import {
  checklistHash, deductionsHash, deductionsTotal, emptyChecklist, findList, saveList,
  type ChecklistEntry, type DeductionItem,
} from "@/lib/moveout";
import { useLeaseData } from "@/lib/use-lease";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { EvidenceAttachments, LeaseEvidence } from "./lease-evidence";
import { Countdown, ErrorBlock, LoadingBlock, StatusChip } from "./lease-parts";

type Extra = {
  checklist: Hex;
  proposal: readonly [bigint, Hex, number] | null;
  dispute: readonly [bigint, number, bigint, Address, Hex] | null;
};

const ZERO_HASH = `0x${"0".repeat(64)}` as Hex;

function itemLine(item: DeductionItem) {
  return `${item.label}: ${formatTusd8(item.amountBaseUnits)}${item.note ? ` — ${item.note}` : ""}`;
}

function checklistText(entries: ChecklistEntry[]) {
  return entries.map((entry) => `${entry.ok ? "OK" : "Issue"}: ${entry.item}${entry.note ? ` — ${entry.note}` : ""}`).join("\n");
}

export function MoveOut({ id }: { id: string }) {
  const wallet = useWallet();
  const session = useSession();
  const leaseId = /^[1-9]\d{0,17}$/.test(id) ? BigInt(id) : null;
  const { data, loading, error: loadError, reload } = useLeaseData(leaseId);
  const [extra, setExtra] = useState<Extra | null>(null);
  const [checklist, setChecklist] = useState<ChecklistEntry[]>(emptyChecklist);
  const [items, setItems] = useState<DeductionItem[]>([{ label: "", amountBaseUnits: "", note: "" }]);
  const [note, setNote] = useState("");
  const [conceded, setConceded] = useState("");
  const [counterNote, setCounterNote] = useState("");
  const [checklistFiles, setChecklistFiles] = useState<File[]>([]);
  const [deductionFiles, setDeductionFiles] = useState<File[]>([]);
  const [counterFiles, setCounterFiles] = useState<File[]>([]);
  const [evidenceRevision, setEvidenceRevision] = useState(0);
  const [landlordShare, setLandlordShare] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const lease = data?.lease ?? null;
  const role = lease ? roleOf(lease, wallet.address) : "observer";
  const signer = wallet.address ? { address: wallet.address, signTypedData: wallet.signTypedData } : null;

  useEffect(() => {
    if (!lease || !leaseId) return;
    let active = true;
    void (async () => {
      const [checklistRecord, proposal, dispute] = await Promise.all([
        readChecklistHash(leaseId),
        readProposal(leaseId),
        readDispute(leaseId),
      ]);
      if (!active) return;
      setExtra({ checklist: checklistRecord, proposal, dispute });
    })().catch(() => undefined);
    return () => { active = false; };
  }, [leaseId, lease?.status, data?.now, lease]);

  const proposalOpen = Boolean(extra?.proposal && extra.proposal[2] > 0);
  const proposalAmount = extra?.proposal?.[0] ?? 0n;
  const proposalHash = extra?.proposal?.[1] ?? null;
  const respondBy = extra?.proposal?.[2] ?? 0;
  const savedProposalList = findList(id, proposalHash);
  const checklistRecorded = Boolean(extra && extra.checklist !== ZERO_HASH);
  const claimDeadline = lease ? BigInt(lease.moveOutAt) + BigInt(lease.claimWindow) : 0n;
  const end = lease ? leaseEndAt(lease) : 0n;

  const total = useMemo(() => {
    try { return deductionsTotal(items.map((item) => ({ ...item, amountBaseUnits: String(parseTusd8(item.amountBaseUnits || "0")) }))); }
    catch { return null; }
  }, [items]);

  async function run(label: string, task: () => Promise<unknown>, message?: string) {
    if (!signer) { setError("Connect your wallet first."); return; }
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      if (wallet.chainId !== 44005) await wallet.switchToAevum();
      await task();
      await reload();
      if (message) setNotice(message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That action did not complete.");
    } finally {
      setBusy(null);
    }
  }

  async function prepareSharedEvidence(draft: EvidenceDraft, files: File[]) {
    if (!session.signedIn) {
      setBusy("Sign in to save private evidence…");
      await session.signIn();
    }
    setBusy("Saving private evidence before signing…");
    const saved = await saveEvidence(id, draft, files);
    setBusy("Confirm the move-out action in your wallet…");
    return saved.hash;
  }

  function updateChecklist(index: number, patch: Partial<ChecklistEntry>) {
    setChecklist((current) => current.map((entry, at) => at === index ? { ...entry, ...patch } : entry));
  }

  function updateItem(index: number, patch: Partial<DeductionItem>) {
    setItems((current) => current.map((entry, at) => at === index ? { ...entry, ...patch } : entry));
  }

  async function recordChecklist() {
    if (!leaseId || !lease) return;
    await run("Recording the checklist on Aevum…", async () => {
      const hash = checklistFiles.length ? await prepareSharedEvidence({ kind: "checklist", entries: checklist }, checklistFiles) : checklistHash(checklist);
      await startMoveOut(leaseId, hash, signer!);
      saveList({ leaseId: id, hash, label: "Move-out condition checklist", body: checklistText(checklist), savedAt: Date.now() });
      setChecklistFiles([]);
      setEvidenceRevision((value) => value + 1);
    }, checklistFiles.length ? "The checklist and files now match the on-chain record. Both parties can view them." : "The checklist fingerprint is on-chain. A copy of the list stays in this browser.");
  }

  async function propose() {
    if (!leaseId || !lease) return;
    const clean = items.filter((item) => item.label.trim() || item.amountBaseUnits.trim());
    if (!clean.length) { setError("Add at least one deduction, or propose zero deductions."); return; }
    let amount = 0n;
    const parsed: DeductionItem[] = [];
    try {
      for (const item of clean) {
        if (!item.label.trim()) throw new Error("Every deduction needs a short label.");
        const value = parseTusd8(item.amountBaseUnits);
        if (value <= 0n) throw new Error("Every deduction needs an amount greater than zero.");
        amount += value;
        parsed.push({ ...item, amountBaseUnits: String(value) });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check the deduction amounts.");
      return;
    }
    if (amount > BigInt(lease.reserveHeld)) { setError("The deductions are larger than the reserve held by the vault."); return; }
    const body = `${parsed.map(itemLine).join("\n")}${note ? `\n\nNote: ${note}` : ""}\n\nTotal: ${formatTusd8(amount)}`;
    await run("Proposing the itemised deductions…", async () => {
      const hash = await prepareSharedEvidence({ kind: "deductions", items: parsed, note }, deductionFiles);
      await proposeDeductions(leaseId, amount, hash, signer!);
      saveList({ leaseId: id, hash, label: `Deductions of ${formatTusd8(amount)}`, body, savedAt: Date.now() });
      setDeductionFiles([]);
      setEvidenceRevision((value) => value + 1);
    }, "The proposal is on-chain. The tenant can review the itemised list and any files under Shared move-out evidence.");
  }

  async function proposeZero() {
    if (!leaseId) return;
    if (!window.confirm("Propose no deductions and return the whole reserve to the tenant?")) return;
    await run("Returning the full reserve…", () => proposeDeductions(leaseId, 0n, ZERO_HASH, signer!),
      "The lease closed and the full reserve went back to the tenant.");
  }

  async function accept() {
    if (!leaseId) return;
    if (!window.confirm(`Accept the landlord's deduction of ${formatTusd8(proposalAmount)}? The rest of the reserve returns to you.`)) return;
    await run("Accepting the proposal…", () => acceptDeductions(leaseId, signer!), "The lease closed and the uncontested reserve returned to you.");
  }

  async function counter() {
    if (!leaseId) return;
    let value: bigint;
    try { value = parseTusd8(conceded); }
    catch { setError("Enter the amount you agree the landlord should keep in tUSD8, like 0.03."); return; }
    if (value > proposalAmount) { setError("You cannot concede more than the landlord proposed."); return; }
    if (value === proposalAmount) { await accept(); return; }
    const body = `Tenant concedes ${formatTusd8(value)} of the ${formatTusd8(proposalAmount)} proposed.${counterNote ? `\n\nReason: ${counterNote}` : ""}`;
    await run("Countering the proposal…", async () => {
      const hash = counterFiles.length
        ? await prepareSharedEvidence({ kind: "counter", concededBaseUnits: String(value), note: counterNote }, counterFiles)
        : deductionsHash([{ label: "Tenant concession", amountBaseUnits: String(value), note: counterNote }], counterNote);
      await counterDeductions(leaseId, value, hash, signer!);
      saveList({ leaseId: id, hash, label: `Counter of ${formatTusd8(value)}`, body, savedAt: Date.now() });
      setCounterFiles([]);
      setEvidenceRevision((revision) => revision + 1);
    }, "The accepted amount was paid to the landlord and the undisputed remainder returned. Only the contested difference stays in the vault.");
  }

  async function split() {
    if (!leaseId) return;
    let value: bigint;
    try { value = parseTusd8(landlordShare); }
    catch { setError("Enter the landlord's share of the contested amount in tUSD8, like 0.02."); return; }
    const contested = BigInt(lease!.contested);
    if (value > contested) { setError("The landlord share cannot be larger than the contested amount."); return; }
    const proposed = extra?.dispute && extra.dispute[3] !== zeroAddress ? extra.dispute[2] : null;
    if (proposed !== null) {
      if (value !== proposed) { setError(`The proposal on-chain is ${formatTusd8(proposed)}. Confirm that amount or wait for the other party.`); return; }
      await run("Confirming the split…", () => confirmSplit(leaseId, value, signer!), "The split was agreed and the lease closed.");
    } else {
      await run("Proposing the split…", () => proposeSplit(leaseId, value, signer!), "The other party can now confirm the split.");
    }
  }

  if (!leaseId) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Move-out</span>
            <h1 className="page-title">That lease number is not valid.</h1>
          </div>
        </header>
        <div className="error-box" role="alert">Open move-out from your dashboard or the lease room.</div>
        <div className="row"><Link className="button secondary" href="/app">All leases</Link></div>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="stack-lg" aria-busy="true">
        <header className="page-head">
          <div>
            <span className="serial">Move-out · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">Settle the reserve.</h1>
          </div>
        </header>
        <span className="sr-only">Loading the lease…</span>
        <LoadingBlock lines={6} />
      </div>
    );
  }

  if (loadError || !lease || !data) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Move-out · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">This lease could not be read.</h1>
          </div>
        </header>
        <ErrorBlock message={loadError ?? "That lease could not be read."} retry={() => void reload()} />
        <div className="row"><Link className="button secondary" href={`/app/leases/${id}`}>Back to the lease</Link></div>
      </div>
    );
  }

  const canStart = role === "landlord" && lease.status === 1 && end > 0n && data.now >= end;
  const canRecordChecklist = role === "landlord" && !checklistRecorded && (
    (lease.status === 1 && end > 0n && data.now >= end) || (lease.status === 2 && data.now <= claimDeadline)
  );
  const canPropose = role === "landlord" && lease.status === 2 && !proposalOpen && data.now <= claimDeadline;
  const canRespond = role === "tenant" && lease.status === 2 && proposalOpen && data.now <= BigInt(respondBy);
  const canFinalizeSilent = lease.status === 2 && proposalOpen && data.now > BigInt(respondBy);
  const canRelease = lease.status === 2 && !proposalOpen && data.now > claimDeadline;
  const disputed = lease.status === 3;
  const proposedShare = extra?.dispute && extra.dispute[3] !== zeroAddress ? extra.dispute[2] : null;
  const proposer = extra?.dispute?.[3] ?? zeroAddress;
  const splitOpen = disputed && extra?.dispute && data.now <= BigInt(extra.dispute[1]);
  const canConfirm = splitOpen && proposedShare !== null && wallet.address && proposer.toLowerCase() !== wallet.address.toLowerCase() && role !== "observer";
  const canProposeSplit = splitOpen && proposedShare === null && role !== "observer";
  const canTimeout = disputed && extra?.dispute && data.now > BigInt(extra.dispute[1]);

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">Move-out · RA-{id.padStart(4, "0")}</span>
          <h1 className="page-title">Settle the reserve.</h1>
        </div>
        <div className="page-head-actions">
          <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
          <Link className="button secondary small" href={`/app/leases/${id}`}>Back to the lease</Link>
        </div>
      </header>

      <div className="notice">
        <p>
          The vault holds {formatTusd8(lease.reserveHeld)}. Deductions need an itemised proposal and a fixed response window.
          Silence from the landlord returns the reserve; silence from the tenant accepts the proposal. A dispute locks only the
          contested amount.
        </p>
      </div>

      {!wallet.address && (
        <div className="notice">
          <div className="between">
            <span>Connect the wallet you use for this lease.</span>
            <button className="button secondary small" onClick={() => void wallet.connect()} disabled={wallet.busy}>
              {wallet.busy ? "Connecting…" : "Connect wallet"}
            </button>
          </div>
        </div>
      )}
      {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
      {error && <div className="error-box" role="alert">{error}</div>}
      {notice && <div className="success-box" role="status">{notice}</div>}

      <div className="wizard">
        <div className="wizard-form">
          {role !== "observer" && lease.status >= 2 && lease.status <= 4 && <LeaseEvidence leaseId={id} revision={evidenceRevision} />}
          {lease.status === 1 && (
            <section className="step-block" aria-labelledby="active-heading">
              <h2 id="active-heading">The lease is still active</h2>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Lease ends</span><span className="value">{end ? formatDateTime(end) : "—"}</span></div>
                <div className="ledger-row"><span className="label">Reserve held</span><span className="value">{formatTusd8(lease.reserveHeld)}</span></div>
              </div>
              {role === "landlord" ? (
                <p className="small muted">
                  {end && data.now < end
                    ? <>Move-out can start after {formatDateTime(end)}. The tenant cannot start this clock alone.</>
                    : "The lease has ended. Record the condition checklist to start move-out."}
                </p>
              ) : (
                <p className="small muted">
                  {role === "tenant"
                    ? "The landlord starts move-out when the lease ends. You can review and respond to the proposal here."
                    : "Only the landlord can start move-out at the end of the lease."}
                </p>
              )}
            </section>
          )}

          {canRecordChecklist && (
            <section className="step-block" aria-labelledby="checklist-heading">
              <div className="between">
                <h2 id="checklist-heading">Condition checklist</h2>
                <span className="serial">{canStart ? "Starts move-out" : "Recorded on-chain"}</span>
              </div>
              <p className="lede">Tick each item and note anything that is damaged, missing or left behind. The chain stores a fingerprint of this list.</p>
              <div className="checklist">
                {checklist.map((entry, index) => (
                  <div className="check-row" key={entry.item}>
                    <label className="row" style={{ gap: 8, alignItems: "center" }}>
                      <input type="checkbox" checked={entry.ok} onChange={(event) => updateChecklist(index, { ok: event.target.checked })} />
                      <span className="small"><strong>{entry.item}</strong></span>
                    </label>
                     <input aria-label={`Note for ${entry.item}`} placeholder="Optional note" maxLength={500} value={entry.note}
                      onChange={(event) => updateChecklist(index, { note: event.target.value })} />
                  </div>
                ))}
              </div>
              <EvidenceAttachments id="checklist-files" files={checklistFiles} onChange={setChecklistFiles} disabled={Boolean(busy)} />
              <div className="wizard-foot">
                <button className="button" onClick={() => void recordChecklist()} disabled={Boolean(busy)}>
                  {busy ?? (canStart ? "Record checklist and start move-out" : "Record checklist")}
                </button>
                <CopyButton value={checklistText(checklist)} label="Copy the checklist" />
              </div>
            </section>
          )}

          {lease.status === 2 && checklistRecorded && (
            <section className="step-block" aria-labelledby="checklist-recorded-heading">
              <h2 id="checklist-recorded-heading">Condition checklist recorded</h2>
              <p className="small muted">Fingerprint <span className="mono tiny">{extra!.checklist}</span></p>
              <div className="row"><CopyButton value={extra!.checklist} label="Copy checklist hash" /></div>
              {findList(id, extra!.checklist) && (
                <>
                  <pre className="mono tiny saved-list">{findList(id, extra!.checklist)!.body}</pre>
                  <div className="row"><CopyButton value={findList(id, extra!.checklist)!.body} label="Copy the checklist" /></div>
                </>
              )}
            </section>
          )}

          {canPropose && (
            <section className="step-block" aria-labelledby="deductions-heading">
              <div className="between">
                <h2 id="deductions-heading">Itemised deductions</h2>
                <Countdown deadline={claimDeadline} now={data.now} prefix="Claim window" />
              </div>
               <p className="lede">List only what is damaged, missing or unpaid. The reserve is {formatTusd8(lease.reserveHeld)}. The tenant has {formatDuration(lease.responseWindow)} to respond.</p>
              <div className="stack" style={{ gap: 10 }}>
                {items.map((item, index) => (
                  <div className="item-row" key={index}>
                    <div className="field"><label htmlFor={`item-${index}`}>Item</label>
                       <input id={`item-${index}`} maxLength={100} placeholder="Kitchen worktop burn" value={item.label} onChange={(event) => updateItem(index, { label: event.target.value })} /></div>
                    <div className="field"><label htmlFor={`amount-${index}`}>Amount in tUSD8</label>
                      <input id={`amount-${index}`} inputMode="decimal" placeholder="0.08" value={item.amountBaseUnits} onChange={(event) => updateItem(index, { amountBaseUnits: event.target.value })} /></div>
                    <div className="field"><label htmlFor={`note-${index}`}>Evidence note</label>
                       <input id={`note-${index}`} maxLength={500} placeholder="Photo taken at move-out" value={item.note} onChange={(event) => updateItem(index, { note: event.target.value })} /></div>
                    <button className="button ghost small" type="button" onClick={() => setItems((current) => current.length > 1 ? current.filter((_, at) => at !== index) : current)}>Remove</button>
                  </div>
                ))}
              </div>
              <div className="row">
                 <button className="button secondary small" type="button" disabled={items.length >= MAX_EVIDENCE_ITEMS} onClick={() => setItems((current) => [...current, { label: "", amountBaseUnits: "", note: "" }])}>Add another item</button>
                <span className="small">Total <strong className="mono">{total === null ? "—" : formatTusd8(total)}</strong></span>
              </div>
              <div className="field"><label htmlFor="deduction-note">Overall note</label>
                 <textarea id="deduction-note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Anything the tenant should know about these items." /></div>
              <EvidenceAttachments id="deduction-files" files={deductionFiles} onChange={setDeductionFiles} disabled={Boolean(busy)} />
              <div className="wizard-foot">
                <button className="button" onClick={() => void propose()} disabled={Boolean(busy) || total === null}>
                  {busy ?? "Propose these deductions"}
                </button>
                <button className="button secondary" onClick={() => void proposeZero()} disabled={Boolean(busy)}>No deductions</button>
              </div>
               <p className="tiny muted">A positive proposal requires a saved itemised record. Only its fingerprint and the proposed amount go on-chain.</p>
            </section>
          )}

          {lease.status === 2 && proposalOpen && (
            <section className="step-block" aria-labelledby="proposal-heading">
              <div className="between">
                <h2 id="proposal-heading">The landlord&apos;s proposal</h2>
                <Countdown deadline={respondBy} now={data.now} prefix="Response window" />
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Deductions proposed</span><span className="value">{formatTusd8(proposalAmount)}</span></div>
                <div className="ledger-row"><span className="label">Reserve held</span><span className="value">{formatTusd8(lease.reserveHeld)}</span></div>
                <div className="ledger-row"><span className="label">Would return to tenant</span><span className="value">{formatTusd8(BigInt(lease.reserveHeld) - proposalAmount)}</span></div>
                <div className="ledger-row"><span className="label">Item list fingerprint</span><span className="value mono tiny">{proposalHash}</span></div>
              </div>
              {savedProposalList ? (
                <>
                  <pre className="mono tiny saved-list">{savedProposalList.body}</pre>
                  <div className="row"><CopyButton value={savedProposalList.body} label="Copy the itemised list" /></div>
                </>
              ) : (
                 <p className="small muted">Check Shared move-out evidence for the itemised list and attachments. If no shared record is available, ask the landlord for the original list.</p>
              )}
              {canRespond ? (
                <div className="stack" style={{ gap: 12 }}>
                  <div className="field">
                    <label htmlFor="conceded">How much do you accept in tUSD8?</label>
                    <input id="conceded" inputMode="decimal" value={conceded} onChange={(event) => setConceded(event.target.value)} placeholder="0.00" />
                    <span className="hint">The uncontested remainder returns to you immediately. Only the difference is held in dispute.</span>
                  </div>
                  <div className="field">
                    <label htmlFor="counter-note">Why do you disagree? <span className="muted">(optional)</span></label>
                     <textarea id="counter-note" maxLength={500} value={counterNote} onChange={(event) => setCounterNote(event.target.value)} />
                   </div>
                   <EvidenceAttachments id="counter-files" files={counterFiles} onChange={setCounterFiles} disabled={Boolean(busy)} />
                  <div className="wizard-foot">
                    <button className="button" onClick={() => void accept()} disabled={Boolean(busy)}>Accept {formatTusd8(proposalAmount)}</button>
                    <button className="button secondary" onClick={() => void counter()} disabled={Boolean(busy)}>Counter with my amount</button>
                  </div>
                </div>
              ) : (
                <p className="small muted">
                  {role === "landlord"
                     ? "The tenant can accept or counter during the response window. After it closes, anyone can finalise the proposal."
                     : data.now > BigInt(respondBy) ? "The response window is closed." : "Only the tenant can respond to this proposal."}
                </p>
              )}
              {canFinalizeSilent && (
                <button className="button secondary" onClick={() => void run("Finalising after the silent response…", () => finalizeSilent(leaseId, signer!), "The proposal was applied and the lease closed.")} disabled={Boolean(busy)}>
                  Finalise after silence
                </button>
              )}
            </section>
          )}

          {lease.status === 2 && !proposalOpen && data.now > claimDeadline && (
            <section className="step-block" aria-labelledby="silent-heading">
              <h2 id="silent-heading">The claim window has closed</h2>
              <p className="lede">The landlord did not propose deductions in time. Anyone can return the full reserve to the tenant.</p>
              <div className="wizard-foot">
                <button className="button" onClick={() => void run("Returning the full reserve…", () => releaseIfLandlordSilent(leaseId, signer!), "The full reserve went back to the tenant.")} disabled={Boolean(busy) || !signer}>
                  {busy ?? "Return the full reserve"}
                </button>
              </div>
            </section>
          )}

          {disputed && (
            <section className="step-block" aria-labelledby="dispute-heading">
              <div className="between">
                <h2 id="dispute-heading">Disputed amount</h2>
                {extra?.dispute && <Countdown deadline={extra.dispute[1]} now={data.now} prefix="Hard timeout" />}
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Held in dispute</span><span className="value">{formatTusd8(lease.contested)}</span></div>
                <div className="ledger-row"><span className="label">Tenant already conceded</span><span className="value">{extra?.dispute ? formatTusd8(extra.dispute[0]) : "—"}</span></div>
                <div className="ledger-row"><span className="label">Proposed landlord share</span><span className="value">{proposedShare !== null ? formatTusd8(proposedShare) : "None yet"}</span></div>
              </div>
              <p className="lede">If nobody agrees by the hard timeout, the contested amount is split equally. The lease then closes.</p>
              {(canProposeSplit || canConfirm) && (
                <div className="stack" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="split-share">{canConfirm ? "Confirm the proposed share in tUSD8" : "Landlord share in tUSD8"}</label>
                    <input id="split-share" inputMode="decimal" value={landlordShare}
                      onChange={(event) => setLandlordShare(event.target.value)}
                      placeholder={proposedShare !== null ? formatTusd8Input(proposedShare) : "0.02"} />
                    <span className="hint">The tenant receives the rest of the contested amount.</span>
                  </div>
                  <div className="wizard-foot">
                    <button className="button" onClick={() => void split()} disabled={Boolean(busy)}>
                      {busy ?? (canConfirm ? "Confirm the split" : "Propose this split")}
                    </button>
                  </div>
                </div>
              )}
              {proposedShare !== null && !canConfirm && role !== "observer" && (
                <p className="small muted">You proposed {formatTusd8(proposedShare)}. The other party can confirm it, or wait for the timeout.</p>
              )}
              {canTimeout && (
                <button className="button secondary" onClick={() => void run("Applying the dispute timeout…", () => finalizeTimeout(leaseId, signer!), "The timeout split was applied and the lease closed.")} disabled={Boolean(busy) || !signer}>
                  Apply the timeout split
                </button>
              )}
            </section>
          )}

          {(lease.status === 4 || lease.status === 5) && (
            <section className="step-block" aria-labelledby="closed-heading">
              <h2 id="closed-heading">{lease.status === 4 ? "The lease is closed" : "The lease was cancelled"}</h2>
              <p className="lede">
                {lease.status === 4
                  ? "The reserve is fully settled and the vault holds nothing for this lease."
                  : "No money moved for this lease."}
              </p>
              <div className="wizard-foot">
                <Link className="button" href={`/app/leases/${id}`}>See the final record</Link>
              </div>
            </section>
          )}
        </div>

        <aside className="wizard-aside" aria-label="Move-out summary">
          <div className="aside-head">
            <span className="serial">Where things stand</span>
            <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <span className="small muted">Reserve held by the vault</span>
            <span className="aside-total">{formatTusd8(lease.reserveHeld)}</span>
          </div>
          <div className="ledger">
            <div className="ledger-row"><span className="label">Contested</span><span className="value">{formatTusd8(lease.contested)}</span></div>
            <div className="ledger-row"><span className="label">Move-out started</span><span className="value">{lease.moveOutAt ? formatDate(lease.moveOutAt) : "Not yet"}</span></div>
            <div className="ledger-row"><span className="label">Claim window ends</span><span className="value">{lease.moveOutAt ? formatDateTime(claimDeadline) : "—"}</span></div>
            <div className="ledger-row"><span className="label">Response window</span><span className="value">{formatDuration(lease.responseWindow)}</span></div>
            <div className="ledger-row"><span className="label">Dispute timeout</span><span className="value">{formatDuration(lease.hardTimeout)}</span></div>
          </div>
          <p className="tiny muted">Testnet software, not audited. Test tokens only; no real money moves.</p>
        </aside>
      </div>
    </div>
  );
}
