"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Address, Hash } from "viem";
import { readShare } from "@/lib/api";
import { deployment, publicClient, readChainTime, readEvents, readLease, readPeriods, type FeedEvent, type Lease, type PeriodView } from "@/lib/chain";
import { formatDate, formatDateTime, formatTusd8, shortAddress } from "@/lib/format";
import { ErrorBlock, LoadingBlock, PeriodRibbon, StatusChip } from "./lease-parts";

type SharedRecordData = {
  leaseId: string;
  expiresAt: number;
  lease: Lease;
  periods: PeriodView[];
  events: FeedEvent[];
  onTime: number;
  late: number;
  covered: number;
};

const EXPLORER = "https://explorer-test.qday.info";
const TITLES: Record<string, string> = {
  RentPaid: "Rent paid",
  RentClaimedFromReserve: "Missed rent covered by the reserve",
  ReserveToppedUp: "Reserve topped up",
  LeaseAccepted: "Lease accepted and funded",
  MoveOutStarted: "Move-out started",
  DeductionsProposed: "Deductions proposed",
  DeductionsDisputed: "Deductions countered",
  SplitProposed: "Split proposed",
  SplitAgreed: "Split agreed",
  SettlementFinalized: "Settlement finalised",
  ReserveReleased: "Reserve returned",
};

export function SharedRecord({ token }: { token: string }) {
  const [record, setRecord] = useState<SharedRecordData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!/^[0-9a-f]{64}$/.test(token)) {
      setError("That share link is not valid.");
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const share = await readShare(token);
        const id = BigInt(share.leaseId);
        const [{ now }, lease] = await Promise.all([readChainTime(), readLease(id)]);
        const [periods, events] = await Promise.all([
          readPeriods(id, lease, now),
          readEvents(share.leaseId).catch(() => []),
        ]);
        const paidEvents = events.filter((event) => event.name === "RentPaid");
        const blocks = [...new Set(paidEvents.map((event) => event.block))];
        const times = new Map<string, bigint>();
        await Promise.all(blocks.map(async (block) => {
          const value = await publicClient.getBlock({ blockNumber: BigInt(block) }).catch(() => null);
          if (value) times.set(block, value.timestamp);
        }));
        let onTime = 0;
        let late = 0;
        for (const event of paidEvents) {
          const period = Number(event.args.period);
          const view = periods[period];
          const at = times.get(event.block);
          if (!view || at === undefined) continue;
          if (at <= view.due + BigInt(lease.grace)) onTime += 1; else late += 1;
        }
        const covered = periods.filter((period) => period.state === "covered").length;
        if (!active) return;
        setRecord({ ...share, lease, periods, events, onTime, late, covered });
        setLoading(false);
      } catch {
        if (!active) return;
        setError("This share link is not active. It may have expired or been revoked by the tenant.");
        setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [token]);

  if (loading) return <LoadingBlock lines={6} />;
  if (error || !record) return <ErrorBlock message={error ?? "That share link is not active."} />;

  const { lease, periods, events, onTime, late, covered } = record;
  const paid = periods.filter((period) => period.state === "paid").length;
  const end = BigInt(lease.start) + BigInt(lease.period) * BigInt(lease.numPeriods);
  const reserveSettled = lease.status === 4 && BigInt(lease.reserveHeld) === 0n;

  return (
    <div className="stack-lg">
      <div className="between">
        <div className="stack" style={{ gap: 4 }}>
          <span className="serial">Shared rent record · RA-{record.leaseId.padStart(4, "0")}</span>
          <h1 style={{ fontSize: "clamp(2rem, 4.6vw, 3.3rem)" }}>A verified rent history.</h1>
        </div>
        <StatusChip tone={lease.status === 4 ? "paid" : "accent"}>{["Proposed", "Active", "Move-out", "Disputed", "Closed", "Cancelled"][lease.status]}</StatusChip>
      </div>

      <p className="lede">
        Read-only. Every figure below comes from the lease contract on Aevum Testnet. The tenant shared this link; it can be
        revoked at any time.
      </p>

      <div className="panel-soft split">
        <div className="stack" style={{ gap: 4 }}>
          <span className="small muted">Rent paid on time</span>
          <span className="mono" style={{ fontSize: "clamp(2rem, 4vw, 2.8rem)", letterSpacing: "-0.04em" }}>{onTime}</span>
          <span className="small muted">of {lease.numPeriods} periods</span>
        </div>
        <div className="ledger">
          <div className="ledger-row"><span className="label">Paid periods</span><span className="value">{paid}</span></div>
          <div className="ledger-row"><span className="label">Paid late</span><span className="value">{late}</span></div>
          <div className="ledger-row"><span className="label">Covered by reserve</span><span className="value">{covered}</span></div>
          <div className="ledger-row"><span className="label">Reserve settlement</span><span className="value">{reserveSettled ? "Settled" : "Not settled"}</span></div>
        </div>
      </div>

      <section className="stack" style={{ gap: 14 }} aria-labelledby="record-periods">
        <div className="between">
          <h2 id="record-periods" style={{ fontSize: "1.4rem" }}>Rent periods</h2>
          <span className="small muted">{formatDate(lease.start)} to {formatDate(end)}</span>
        </div>
        <PeriodRibbon periods={periods} />
        <div className="table-wrap">
          <table className="period-table">
            <thead><tr><th>Period</th><th>Due</th><th>State</th><th>Rent</th></tr></thead>
            <tbody>
              {periods.map((period) => (
                <tr key={period.period}>
                  <td>P{period.period + 1}</td>
                  <td>{period.due > 0n ? formatDate(period.due) : "When accepted"}</td>
                  <td><StatusChip tone={period.state === "paid" ? "paid" : period.state === "covered" ? "accent" : period.state === "overdue" ? "late" : "neutral"}>{period.state === "covered" ? "Covered by reserve" : period.state[0].toUpperCase() + period.state.slice(1)}</StatusChip></td>
                  <td className="money">{formatTusd8(lease.rent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stack" style={{ gap: 10 }} aria-labelledby="record-events">
        <h2 id="record-events" style={{ fontSize: "1.4rem" }}>Activity with receipts</h2>
        {!events.length ? (
          <div className="empty"><p>No activity has been recorded for this lease yet.</p></div>
        ) : (
          <div className="event-list">
            {events.map((event) => (
              <div className="event-row" key={`${event.txHash}-${event.logIndex}`}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="event-title">{TITLES[event.name] ?? event.name}</span>
                  <Link href={`/app/receipts/${event.txHash}`}>View receipt</Link>
                </div>
                <span className="event-meta">Block #{event.block}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="stack" style={{ gap: 8 }} aria-labelledby="record-verify">
        <h2 id="record-verify" style={{ fontSize: "1.4rem" }}>Verify it yourself</h2>
        <p className="small muted">The lease contract is public. These links open the same data on the Aevum Explorer.</p>
        <div className="ledger">
          <div className="ledger-row"><span className="label">Lease contract</span><a className="mono tiny" href={`${EXPLORER}/address/${deployment.vault.address}`} target="_blank" rel="noreferrer">{shortAddress(deployment.vault.address)}</a></div>
          <div className="ledger-row"><span className="label">Settlement token</span><a className="mono tiny" href={`${EXPLORER}/address/${deployment.token}`} target="_blank" rel="noreferrer">{shortAddress(deployment.token)}</a></div>
          <div className="ledger-row"><span className="label">Landlord</span><span className="mono tiny">{shortAddress(lease.landlord as Address)}</span></div>
          <div className="ledger-row"><span className="label">Tenant</span><span className="mono tiny">{shortAddress(lease.tenant as Address)}</span></div>
          <div className="ledger-row"><span className="label">Terms hash</span><span className="mono tiny" style={{ overflowWrap: "anywhere" }}>{lease.termsHash}</span></div>
        </div>
        <p className="tiny muted">Link expires {formatDateTime(Math.floor(record.expiresAt / 1000))}. Testnet software, not audited. Test tokens only; no real money moves.</p>
      </section>

      <Link className="button secondary" href="/">What is Rentave?</Link>
    </div>
  );
}
