"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Address, Hash, Hex } from "viem";
import { zeroAddress } from "viem";
import {
  claimMissedRent, finalizeSilent, finalizeTimeout, releaseIfLandlordSilent, terminateForDefault,
} from "@/lib/actions";
import { createShare, getDocument } from "@/lib/api";
import { readActivity, readChecklistHash, readDispute, readProposal, type FeedEvent } from "@/lib/chain";
import { formatDate, formatDateTime, formatDuration, formatTusd8, shortAddress } from "@/lib/format";
import { forgetInviteBackup } from "@/lib/invite-backup";
import { nextAction, roleOf, statusLabel, statusTone } from "@/lib/lease-view";
import { leaseEndAt } from "@/lib/lease-schedule";
import { rememberShare } from "@/lib/shares";
import { useSession } from "@/lib/session";
import { parseTerms, PERIOD_SECONDS, termsHash, type LeaseTerms } from "@/lib/terms";
import { useLeaseData } from "@/lib/use-lease";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { CancelLeaseControl } from "./cancel-lease-control";
import { LeaseInvitation } from "./lease-invitation";
import { LeaseEvidence } from "./lease-evidence";
import {
  ActionCard, Countdown, ErrorBlock, LoadingBlock, PeriodRibbon, ReserveGauge, StatusChip,
} from "./lease-parts";
import { TermsDocument } from "./terms-document";

type Extra = {
  checklist: Hex;
  proposal: readonly [bigint, Hex, number] | null;
  dispute: readonly [bigint, number, bigint, Address, Hex] | null;
};

const EVENT_TITLES: Record<string, string> = {
  LeaseCreated: "Lease created",
  LeaseCancelled: "Lease cancelled",
  LeaseAccepted: "Lease accepted and funded",
  RentPaid: "Rent paid",
  RentClaimedFromReserve: "Missed rent claimed from the reserve",
  ReserveToppedUp: "Reserve topped up",
  DefaultTerminated: "Lease ended for default",
  MoveOutStarted: "Move-out started",
  DeductionsProposed: "Deductions proposed",
  DeductionsDisputed: "Deductions countered",
  SplitProposed: "Split proposed",
  SplitAgreed: "Split agreed",
  SettlementFinalized: "Settlement finalised",
  ReserveReleased: "Reserve returned",
};

function money(value: unknown) {
  return typeof value === "string" && /^\d+$/.test(value) ? formatTusd8(value) : null;
}

function describeEvent(name: string, args: Record<string, unknown>): string | null {
  const parts: string[] = [];
  if (name === "LeaseCreated") {
    const rent = money(args.rent); const reserve = money(args.reserveTarget);
    if (rent) parts.push(`Rent ${rent}`);
    if (reserve) parts.push(`reserve target ${reserve}`);
  } else if (name === "LeaseAccepted") {
    const reserve = money(args.reserveHeld); if (reserve) parts.push(`Reserve ${reserve} held`);
  } else if (name === "RentPaid") {
    parts.push(`Period ${Number(args.period) + 1}`);
    const amount = money(args.amount); if (amount) parts.push(amount);
  } else if (name === "RentClaimedFromReserve") {
    parts.push(`Period ${Number(args.period) + 1}`);
    const amount = money(args.amount); if (amount) parts.push(`${amount} from the reserve`);
  } else if (name === "ReserveToppedUp") {
    const amount = money(args.amount); const held = money(args.reserveHeld);
    if (amount) parts.push(amount);
    if (held) parts.push(`reserve now ${held}`);
  } else if (name === "DeductionsProposed") {
    const amount = money(args.amount); if (amount) parts.push(`${amount} proposed`);
  } else if (name === "DeductionsDisputed") {
    const paid = money(args.landlordPaid); const returned = money(args.tenantReturned); const contested = money(args.contested);
    if (paid) parts.push(`${paid} to landlord`);
    if (returned) parts.push(`${returned} returned`);
    if (contested) parts.push(`${contested} contested`);
  } else if (name === "SplitProposed") {
    const share = money(args.landlordShare); if (share) parts.push(`Landlord share ${share}`);
  } else if (name === "SplitAgreed") {
    const landlord = money(args.landlordShare); const tenant = money(args.tenantShare);
    if (landlord) parts.push(`${landlord} to landlord`);
    if (tenant) parts.push(`${tenant} to tenant`);
  } else if (name === "SettlementFinalized") {
    const paid = money(args.landlordPaid); const returned = money(args.tenantReturned);
    if (paid) parts.push(`${paid} to landlord`);
    if (returned) parts.push(`${returned} returned`);
  } else if (name === "ReserveReleased") {
    const amount = money(args.amount); if (amount) parts.push(`${amount} returned`);
  } else if (name === "DefaultTerminated") {
    const reserve = money(args.reserveHeld); if (reserve) parts.push(`Reserve ${reserve} remains`);
  } else if (name === "LeaseCancelled") {
    parts.push("No money moved");
  }
  return parts.length ? parts.join(" · ") : null;
}

export function LeaseRoom({ id }: { id: string }) {
  const wallet = useWallet();
  const session = useSession();
  const leaseId = /^[1-9]\d{0,17}$/.test(id) ? BigInt(id) : null;
  const { data, loading, error: loadError, reload } = useLeaseData(leaseId);
  const [extra, setExtra] = useState<Extra | null>(null);
  const [terms, setTerms] = useState<LeaseTerms | null>(null);
  const [documentState, setDocumentState] = useState<"idle" | "loading" | "missing" | "mismatch">("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<{ token: string; path: string; expiresAt: number } | null>(null);
  const [confirmedCancel, setConfirmedCancel] = useState<{ id: string; hash: Hash } | null>(null);
  const [activityRevision, setActivityRevision] = useState(0);

  const cancelledHere = confirmedCancel?.id === id ? confirmedCancel : null;
  const recordedLease = data?.lease ?? null;
  const lease = recordedLease?.status === 0 && cancelledHere ? { ...recordedLease, status: 5 } : recordedLease;
  const role = lease ? roleOf(lease, wallet.address) : "observer";
  const action = lease && data ? nextAction(lease, leaseId!, role, data.periods, data.now) : null;
  const party = role !== "observer";
  const visibleTerms = party && session.signedIn ? terms : null;
  const signer = wallet.address ? { address: wallet.address, signTypedData: wallet.signTypedData } : null;

  const landlordAddress = lease?.landlord;
  const inviteSigner = lease?.inviteSigner;
  useEffect(() => {
    if (role === "landlord" && lease?.status !== 0 && landlordAddress && inviteSigner && inviteSigner !== zeroAddress) {
      void forgetInviteBackup({ leaseId: id, landlord: landlordAddress, inviteSigner });
    }
  }, [id, role, landlordAddress, inviteSigner, lease?.status]);

  useEffect(() => {
    if (!lease || !data || lease.status === 0 || lease.status === 5) { setExtra(null); return; }
    let active = true;
    void (async () => {
      const [checklist, proposal, dispute] = await Promise.all([
        lease.status === 1 ? Promise.resolve(`0x${"0".repeat(64)}` as Hex) : readChecklistHash(leaseId!),
        lease.status === 2 ? readProposal(leaseId!) : Promise.resolve(null),
        lease.status === 3 ? readDispute(leaseId!) : Promise.resolve(null),
      ]);
      if (active) setExtra({ checklist, proposal, dispute });
    })().catch(() => undefined);
    return () => { active = false; };
  }, [leaseId, lease?.status, data?.now]);

  useEffect(() => {
    if (!lease || !party || !session.signedIn) {
      setTerms(null);
      setDocumentState("idle");
      return;
    }
    let active = true;
    setDocumentState("loading");
    getDocument(id).then((document) => {
      if (!active) return;
      const parsed = parseTerms(document.canonicalJson);
      if (termsHash(parsed).toLowerCase() !== lease.termsHash.toLowerCase()) { setDocumentState("mismatch"); return; }
      setTerms(parsed);
      setDocumentState("idle");
    }).catch(() => { if (active) setDocumentState("missing"); });
    return () => { active = false; };
  }, [id, party, session.signedIn, wallet.address, lease?.termsHash]);

  async function run(label: string, task: () => Promise<unknown>) {
    if (!signer) { setError("Connect your wallet first."); return; }
    setBusy(label);
    setError(null);
    try {
      await task();
      await reload();
      setActivityRevision((count) => count + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That action did not complete.");
    } finally {
      setBusy(null);
    }
  }

  async function shareRecord() {
    if (!wallet.address) return;
    setBusy("Creating a read-only share link…");
    setError(null);
    try {
      if (!session.signedIn) await session.signIn();
      const result = await createShare(id);
      rememberShare({ ...result, leaseId: id });
      setShare(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The share link could not be created.");
    } finally {
      setBusy(null);
    }
  }

  if (!leaseId) {
    return <div className="narrow" style={{ paddingTop: 48 }}><ErrorBlock message="That lease number is not valid." /></div>;
  }
  if (loading && !data) {
    return (
      <div className="shell stack-lg" style={{ paddingTop: 48 }} aria-busy="true">
        <span className="serial">Reading lease RA-{id.padStart(4, "0")} from Aevum…</span>
        <LoadingBlock lines={6} />
      </div>
    );
  }
  if (!lease || !data) {
    return (
      <div className="narrow stack" style={{ paddingTop: 48 }}>
        <ErrorBlock message={loadError ?? "That lease could not be read."} retry={() => void reload()} />
        <Link className="button secondary" href="/app">Back to your leases</Link>
      </div>
    );
  }

  const deficit = BigInt(lease.reserveTarget) - BigInt(lease.reserveHeld);
  const overdue = data.periods.filter((period) => period.state === "overdue");
  const cureExpired = lease.cureDeadline > 0 && data.now > BigInt(lease.cureDeadline) && deficit > 0n;
  const arrears = overdue.length > 0 && BigInt(lease.reserveHeld) < BigInt(lease.rent);
  const claimDeadline = BigInt(lease.moveOutAt) + BigInt(lease.claimWindow);
  const proposalOpen = Boolean(extra?.proposal && extra.proposal[2] > 0);
  const canRelease = lease.status === 2 && extra !== null && !proposalOpen && data.now > claimDeadline;
  const canFinalizeSilent = lease.status === 2 && extra !== null && extra.proposal !== null && data.now > BigInt(extra.proposal[2]);
  const canFinalizeTimeout = lease.status === 3 && extra !== null && extra.dispute !== null && data.now > BigInt(extra.dispute[1]);
  const canInvite = lease.status === 0 && role === "landlord" && lease.inviteSigner !== zeroAddress;
  const end = leaseEndAt(lease);
  const rentLabel = lease.period === PERIOD_SECONDS ? "Monthly rent" : "Rent per period";

  const paidCount = data.periods.filter((period) => period.state === "paid").length;
  const nextPeriod = data.periods.find((period) => period.state === "due" || period.state === "overdue") ?? null;
  const roleLabel = role === "landlord" ? "Landlord view" : role === "tenant" ? "Tenant view" : "Read-only view";
  const title = visibleTerms ? `${visibleTerms.property.address}${visibleTerms.property.unit ? `, ${visibleTerms.property.unit}` : ""}` : `Lease RA-${id.padStart(4, "0")}`;

  return (
    <div className="shell lease-page">
      <header className="lease-head">
        <div>
          <span className="kicker">Lease RA-{id.padStart(4, "0")} · {roleLabel}</span>
          <h1 className="lease-title">{title}</h1>
          <div className="lease-parties">
            <div><span>Landlord</span>{shortAddress(lease.landlord)}</div>
            <div>
              <span>Tenant</span>
              {lease.tenant && lease.tenant !== "0x0000000000000000000000000000000000000000" ? shortAddress(lease.tenant) : "Not accepted yet"}
            </div>
            <div><span>Started</span>{lease.start ? formatDate(lease.start) : "Not yet"}</div>
          </div>
        </div>
        <div className="lease-head-actions">
          <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
          <Link className="button secondary small" href="/app">All leases</Link>
        </div>
      </header>

      {error && <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}><p>{error}</p></div>}
      {party && session.error && <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}>{session.error}</div>}
      {loadError && <div className="notice warn lease-feedback"><p>{loadError} Showing the last confirmed details.</p><button type="button" className="button secondary small" onClick={() => void reload()}>Refresh lease</button></div>}
      {cancelledHere && <div className="success-box lease-feedback" role="status">Cancellation confirmed. No money moved. <Link href={`/app/receipts/${cancelledHere.hash}`}>View receipt</Link></div>}

      <div className="stat-strip" style={{ marginTop: "var(--space-5)" }}>
        <div className="stat"><span className="stat-label">{rentLabel}</span><span className="stat-value">{formatTusd8(lease.rent)}</span></div>
        <div className="stat"><span className="stat-label">Reserve held</span><span className="stat-value">{formatTusd8(lease.reserveHeld)}</span><span className="stat-sub">Target: {formatTusd8(lease.reserveTarget)}</span></div>
        <div className="stat"><span className="stat-label">Periods paid</span><span className="stat-value">{paidCount} / {lease.numPeriods}</span></div>
        <div className="stat"><span className="stat-label">Next</span><span className="stat-value">{nextPeriod ? `P${nextPeriod.period + 1}` : "None due"}</span></div>
      </div>

      <div className="doc-strip">
        <div className="between">
          <div className="row" style={{ gap: "var(--space-3)" }}>
            <span className="kicker">Tenancy document</span>
            {visibleTerms ? (
              <span className="verified">Verified against the chain</span>
            ) : (
              <span className="tiny muted">
                {documentState === "loading" ? "Checking the saved document…" : "Not loaded in this browser"}
              </span>
            )}
          </div>
          <span className="tiny muted mono">
            {lease.termsHash.slice(0, 10)}…{lease.termsHash.slice(-6)}
          </span>
        </div>
      </div>

      <div className="lease-layout">
        <div className="stack-lg">
          {action && (
            <ActionCard label={action.label} title={action.title} aside={<StatusChip tone={action.tone}>{action.label}</StatusChip>}>
              <p>{action.description}</p>
              <div className="row">
                {action.href && <Link className="button" href={action.href}>{action.cta ?? "Open"}</Link>}
                {role === "tenant" && lease.status === 1 && deficit > 0n && (
                  <Link className="button secondary" href={`/app/leases/${id}/pay?topup=1`}>Top up reserve</Link>
                )}
                {role === "landlord" && lease.status === 0 && (
                  <>
                    {canInvite && <button type="button" className="button" onClick={() => {
                      const panel = document.getElementById("invitation");
                      panel?.scrollIntoView({ block: "start" });
                      panel?.focus({ preventScroll: true });
                    }}>Get invitation</button>}
                    <CancelLeaseControl key={id} leaseId={leaseId} signer={signer} disabled={Boolean(busy)} onConfirmed={(hash) => {
                      setConfirmedCancel({ id, hash });
                      setActivityRevision((count) => count + 1);
                      void reload(true);
                    }} />
                  </>
                )}
                {role === "landlord" && lease.status === 1 && (cureExpired || arrears) && (
                  <button className="button danger" disabled={Boolean(busy)}
                    onClick={() => { if (window.confirm("End this lease for default and start move-out?")) void run("Ending the lease for default…", () => terminateForDefault(leaseId, signer!)); }}>
                    End for default
                  </button>
                )}
                {role === "landlord" && lease.status === 1 && end > 0n && data.now >= end && (
                  <Link className="button secondary" href={`/app/leases/${id}/moveout`}>Start move-out</Link>
                )}
              </div>
              {role === "landlord" && lease.status === 1 && overdue.length > 0 && (
                <div className="stack" style={{ gap: 8 }}>
                  <span className="small muted">Overdue periods the reserve can cover:</span>
                  {overdue.map((period) => (
                    <div className="row" key={period.period}>
                      <span className="small">Period {period.period + 1}, due {formatDate(period.due)}</span>
                      <button className="button secondary small" disabled={Boolean(busy) || BigInt(lease.reserveHeld) < BigInt(lease.rent)}
                        onClick={() => void run(`Claiming period ${period.period + 1} from the reserve…`, () => claimMissedRent(leaseId, period.period, signer!))}>
                         Claim {formatTusd8(lease.rent)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {busy && <p className="small muted" role="status">{busy}</p>}
            </ActionCard>
          )}

          <section className="block" aria-labelledby="periods-heading">
            <div className="block-head">
              <h2 id="periods-heading">Rent periods</h2>
              <span className="small muted">{paidCount} of {lease.numPeriods} paid</span>
            </div>
            <PeriodRibbon periods={data.periods} />
            <div className="table-wrap">
              <table className="period-table">
                <thead><tr><th>Period</th><th>Due</th><th>State</th><th>Rent</th><th /></tr></thead>
                <tbody>
                  {data.periods.map((period) => (
                    <tr key={period.period}>
                      <td>P{period.period + 1}</td>
                      <td>{period.due > 0n ? formatDate(period.due) : "When accepted"}</td>
                      <td>
                        <StatusChip tone={period.state === "paid" ? "paid" : period.state === "covered" ? "accent" : period.state === "overdue" ? "late" : period.state === "due" ? "due" : "neutral"}>
                          {period.state === "covered" ? "Covered by reserve" : period.state === "upcoming" ? "Upcoming" : period.state[0].toUpperCase() + period.state.slice(1)}
                        </StatusChip>
                      </td>
                      <td className="money">{formatTusd8(lease.rent)}</td>
                      <td>
                        {role === "tenant" && lease.status === 1 && (period.state === "due" || period.state === "overdue") && (
                          <Link className="button small" href={`/app/leases/${id}/pay?period=${period.period}`}>Pay</Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="block" aria-labelledby="reserve-heading">
            <div className="block-head">
              <h2 id="reserve-heading">Reserve</h2>
              {lease.cureDeadline > 0 && <Countdown deadline={lease.cureDeadline} now={data.now} prefix="Top-up window" />}
            </div>
            <ReserveGauge held={lease.reserveHeld} target={lease.reserveTarget} />
            <p className="small muted">
              The vault holds the reserve. It is not rent and the landlord cannot withdraw it directly. A missed month can
              move exactly one month&apos;s rent from the reserve to the landlord after the grace period.
            </p>
            {lease.cureDeadline > 0 && (
              <div className="notice warn">
                <p>Your reserve covered a missed month. Top it up by {formatDateTime(lease.cureDeadline)} to keep the lease in good standing.</p>
              </div>
            )}
          </section>

          {lease.status === 2 && (
            <section className="block" aria-labelledby="moveout-heading">
              <div className="block-head">
                <h2 id="moveout-heading">Move-out</h2>
                <Countdown deadline={claimDeadline} now={data.now} prefix="Claim window" />
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Move-out started</span><span className="value">{lease.moveOutAt ? formatDateTime(lease.moveOutAt) : "—"}</span></div>
                <div className="ledger-row"><span className="label">Condition checklist</span><span className="value">{extra?.checklist && extra.checklist !== `0x${"0".repeat(64)}` ? `${extra.checklist.slice(0, 10)}…` : "Not recorded"}</span></div>
                <div className="ledger-row"><span className="label">Deductions proposed</span><span className="value">{proposalOpen && extra?.proposal ? formatTusd8(extra.proposal[0]) : "None yet"}</span></div>
              </div>
              {proposalOpen && extra?.proposal && (
                <div className="notice">
                  <p>The landlord proposed {formatTusd8(extra.proposal[0])} in deductions. The response window closes {formatDateTime(extra.proposal[2])}.</p>
                </div>
              )}
              <div className="row">
                <Link className="button" href={`/app/leases/${id}/moveout`}>
                  {role === "tenant" && proposalOpen ? "Review the proposal" : role === "landlord" ? "Manage move-out" : "Open move-out"}
                </Link>
                {canFinalizeSilent && (
                  <button className="button secondary" disabled={Boolean(busy)}
                    onClick={() => void run("Finalising the silent response…", () => finalizeSilent(leaseId, signer!))}>
                    Finalise after silence
                  </button>
                )}
                {canRelease && (
                  <button className="button secondary" disabled={Boolean(busy)}
                    onClick={() => void run("Returning the full reserve…", () => releaseIfLandlordSilent(leaseId, signer!))}>
                    Return the full reserve
                  </button>
                )}
              </div>
            </section>
          )}

          {lease.status === 3 && (
            <section className="block" aria-labelledby="dispute-heading">
              <div className="block-head">
                <h2 id="dispute-heading">Disputed amount</h2>
                {extra?.dispute && <Countdown deadline={extra.dispute[1]} now={data.now} prefix="Hard timeout" />}
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Held in dispute</span><span className="value">{formatTusd8(lease.contested)}</span></div>
                <div className="ledger-row"><span className="label">Tenant conceded</span><span className="value">{extra?.dispute ? formatTusd8(extra.dispute[0]) : "—"}</span></div>
                <div className="ledger-row"><span className="label">Proposed landlord share</span><span className="value">{extra?.dispute && extra.dispute[3] !== zeroAddress ? formatTusd8(extra.dispute[2]) : "None yet"}</span></div>
              </div>
              <p className="small muted">If nobody agrees by the hard timeout, the contested amount is split equally.</p>
              <div className="row">
                <Link className="button" href={`/app/leases/${id}/moveout`}>Resolve the dispute</Link>
                {canFinalizeTimeout && (
                  <button className="button secondary" disabled={Boolean(busy)}
                    onClick={() => void run("Applying the dispute timeout…", () => finalizeTimeout(leaseId, signer!))}>
                    Apply the timeout split
                  </button>
                )}
              </div>
            </section>
          )}

          <LeaseActivity key={id} id={id} revision={activityRevision} />
        </div>

        <aside className="rail">
          <section className="rail-card" aria-labelledby="details-heading">
            <h2 id="details-heading">Lease details</h2>
            <div className="ledger">
              <div className="ledger-row"><span className="label">{rentLabel}</span><span className="value">{formatTusd8(lease.rent)}</span></div>
              <div className="ledger-row"><span className="label">Reserve held</span><span className="value">{formatTusd8(lease.reserveHeld)}</span></div>
              <div className="ledger-row"><span className="label">Reserve target</span><span className="value">{formatTusd8(lease.reserveTarget)}</span></div>
              <div className="ledger-row"><span className="label">Periods</span><span className="value">{lease.numPeriods}</span></div>
              <div className="ledger-row"><span className="label">Period length</span><span className="value">{formatDuration(lease.period)}</span></div>
              <div className="ledger-row"><span className="label">Started</span><span className="value">{lease.start ? formatDate(lease.start) : "Not yet"}</span></div>
              <div className="ledger-row"><span className="label">Ends</span><span className="value">{end ? formatDate(end) : "—"}</span></div>
              <div className="ledger-row"><span className="label">Grace</span><span className="value">{formatDuration(lease.grace)}</span></div>
              <div className="ledger-row"><span className="label">Cure window</span><span className="value">{formatDuration(lease.cureWindow)}</span></div>
              <div className="ledger-row"><span className="label">Claim window</span><span className="value">{formatDuration(lease.claimWindow)}</span></div>
              <div className="ledger-row"><span className="label">Response window</span><span className="value">{formatDuration(lease.responseWindow)}</span></div>
              <div className="ledger-row"><span className="label">Dispute timeout</span><span className="value">{formatDuration(lease.hardTimeout)}</span></div>
              <div className="ledger-row"><span className="label">Payout</span><span className="value">{shortAddress(lease.payout)}</span></div>
            </div>
          </section>

          <section className="rail-card" aria-labelledby="documents-heading">
            <h2 id="documents-heading">Documents</h2>
            <div className="stack" style={{ gap: 6 }}>
              <span className="small muted">Terms hash on Aevum</span>
              <span className="mono tiny" style={{ overflowWrap: "anywhere" }}>{lease.termsHash}</span>
              <div className="row"><CopyButton value={lease.termsHash} label="Copy terms hash" /></div>
            </div>
            {documentState === "loading" && <p className="small muted">Checking the saved document…</p>}
            {documentState === "missing" && <p className="small muted">The plain-language document has not been saved yet. The on-chain terms hash is the source of truth.</p>}
            {documentState === "mismatch" && <div className="error-box" role="alert">The saved document does not match the on-chain terms hash. Do not rely on it.</div>}
            {visibleTerms && (
              <details>
                <summary className="small"><strong>Read the full terms</strong></summary>
                <div style={{ marginTop: 14 }}><TermsDocument terms={visibleTerms} verified /></div>
              </details>
            )}
          </section>

          {party && lease.status >= 2 && lease.status <= 4 && <LeaseEvidence leaseId={id} />}

          {canInvite && (
            <section id="invitation" tabIndex={-1} className="rail-card" aria-labelledby="invite-heading">
              <h2 id="invite-heading">Invitation</h2>
              {session.signedIn ? (
                <LeaseInvitation key={`${id}:${lease.landlord}:${lease.inviteSigner}`} leaseId={id} landlord={lease.landlord} inviteSigner={lease.inviteSigner} />
              ) : (
                <>
                  <p className="small muted">Sign in with the landlord wallet to copy the invitation saved in this browser.</p>
                  <div className="row"><button type="button" className="button secondary small" disabled={session.loading || session.signingIn} onClick={() => void session.signIn().catch(() => undefined)}>{session.signingIn ? "Signing in…" : session.loading ? "Checking sign-in…" : "Sign in"}</button></div>
                </>
              )}
            </section>
          )}

          {role === "landlord" && (
            <section className="rail-card" aria-labelledby="share-lease-heading">
              <h2 id="share-lease-heading">Share the lease page</h2>
              <p className="small muted">This link shares the public on-chain record. It doesn’t let anyone accept the lease or read the private agreement.</p>
              <div className="row"><CopyButton value={`${window.location.origin}/app/leases/${id}`} label="Copy lease page link" /></div>
            </section>
          )}

          {lease.status === 1 && role === "tenant" && (
            <section className="rail-card" aria-labelledby="record-heading">
              <h2 id="record-heading">Rent record</h2>
              <p className="small muted">Create a read-only link with the dates, on-time count and a verification link. It can be revoked.</p>
              {share ? (
                <>
                  <div className="field">
                    <label htmlFor="share-link">Share link</label>
                    <input id="share-link" className="mono small" readOnly value={`${window.location.origin}${share.path}`} onFocus={(event) => event.currentTarget.select()} />
                  </div>
                  <div className="row"><CopyButton value={`${window.location.origin}${share.path}`} label="Copy share link" /></div>
                  <p className="tiny muted">Expires {formatDateTime(Math.floor(share.expiresAt / 1000))}. Revoke it in Settings.</p>
                </>
              ) : (
                <button className="button secondary" onClick={() => void shareRecord()} disabled={Boolean(busy)}>
                  {busy ?? "Create share link"}
                </button>
              )}
            </section>
          )}

          <section className="rail-card">
            <span className="kicker">On Aevum Testnet</span>
            <p className="tiny muted">Test tokens only. No real money moves. This contract is not audited.</p>
            <span className="tiny muted">Lease RA-{id.padStart(4, "0")}</span>
          </section>
        </aside>
      </div>
    </div>
  );
}

function LeaseActivity({ id, revision }: { id: string; revision: number }) {
  const [feed, setFeed] = useState<{ events: FeedEvent[]; partial?: boolean } | null>(null);
  const [scope, setScope] = useState<"recent" | "full">("recent");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    async function load(showProgress: boolean) {
      if (inFlight) return;
      inFlight = true;
      if (showProgress) { setLoading(true); setError(false); }
      try {
        const result = await readActivity(id, scope);
        if (active) { setFeed(result); setError(false); }
      } catch { if (active) setError(true); }
      finally { inFlight = false; if (active) setLoading(false); }
    }
    void load(true);
    const timer = scope === "recent" ? setInterval(() => void load(false), 45_000) : null;
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [id, scope, revision, attempt]);

  return (
    <section className="block" aria-labelledby="activity-heading">
      <div className="block-head"><h2 id="activity-heading">Activity</h2><span className="small muted">Every row has a receipt.</span></div>
      {loading && <p className="small muted" role="status">{scope === "full" ? "Looking up older activity on Aevum…" : "Loading recent activity…"}</p>}
      {error && <div className="between"><p className="small muted">Activity couldn’t be refreshed. Lease details are still available above.</p><button type="button" className="button secondary small" onClick={() => setAttempt((value) => value + 1)}>Retry activity</button></div>}
      {feed?.events.length ? (
        <div className="event-list">
          {feed.events.map((event) => {
            const detail = describeEvent(event.name, event.args);
            return (
              <div className="event-row" key={`${event.txHash}-${event.logIndex}`}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="event-title">{EVENT_TITLES[event.name] ?? event.name}</span>
                  {detail && <span className="event-detail">{detail}</span>}
                  <Link href={`/app/receipts/${event.txHash}`}>View receipt</Link>
                </div>
                <span className="event-meta">Block #{event.block}</span>
              </div>
            );
          })}
        </div>
      ) : !loading && !error && <p className="small muted">{feed?.partial ? "No recent activity found." : "No activity yet."}</p>}
      {feed?.partial && scope === "recent" && <div className="between"><p className="small muted">Older activity may not be indexed yet.</p><button type="button" className="button secondary small" onClick={() => setScope("full")}>Load older activity</button></div>}
    </section>
  );
}
