"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { demoEvidence } from "@/lib/demo-evidence";
import { formatIso, formatUsd, shortAddress } from "@/lib/format";
import { StatusChip } from "./lease-parts";

const EXPLORER = "https://explorer-test.qday.info";

export function DemoPlayer() {
  const steps = demoEvidence.transactions;
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (shown >= steps.length) { setPlaying(false); return; }
    const timer = setTimeout(() => setShown((value) => Math.min(steps.length, value + 1)), 1_400);
    return () => clearTimeout(timer);
  }, [playing, shown, steps.length]);

  const progress = Math.round((shown / steps.length) * 100);
  const finished = shown >= steps.length;
  const settlement = demoEvidence.settlement;
  const landlord = BigInt(settlement.landlordTusd8BaseUnits);
  const tenant = BigInt(settlement.tenantTusd8BaseUnits);

  const totalMoved = useMemo(() => landlord + tenant, [landlord, tenant]);

  return (
    <div className="stack-lg">
      <div className="between">
        <div className="stack" style={{ gap: 4 }}>
          <span className="serial">Recorded demo · Lease RV-0001</span>
          <h1 style={{ fontSize: "clamp(2.1rem, 5vw, 3.5rem)" }}>One lease, from move-in to a closed reserve.</h1>
        </div>
        <div className="row">
          <StatusChip tone="accent">Recorded</StatusChip>
          <StatusChip tone="paid">Closed</StatusChip>
        </div>
      </div>

      <div className="notice warn">
        <p><strong>This is a recording, not a live lease.</strong> The steps below happened on Aevum Testnet in a completed sample lease. The replay is compressed to about one second per step. Test tokens only; no real money moves.</p>
      </div>

      <div className="split">
        <div className="stack-lg">
          <section className="panel-soft stack" style={{ gap: 12 }} aria-labelledby="replay-heading">
            <div className="between">
              <h2 id="replay-heading" style={{ fontSize: "1.35rem" }}>The recorded sequence</h2>
              <span className="small muted">Step {shown} of {steps.length}</span>
            </div>
            <div className="reserve-gauge" aria-hidden="true">
              <div className="reserve-track"><div className="reserve-fill" style={{ width: `${progress}%` }} /></div>
            </div>
            <div className="row">
              <button className="button" onClick={() => { if (finished) setShown(1); setPlaying((value) => !value); }}>
                {playing ? "Pause" : finished ? "Play again" : "Play the recording"}
              </button>
              <button className="button secondary" onClick={() => { setPlaying(false); setShown(steps.length); }}>Show every step</button>
              <button className="button ghost" onClick={() => { setPlaying(false); setShown(1); }}>Restart</button>
            </div>
            <ol className="steps" aria-live="polite">
              {steps.slice(0, shown).map((step, index) => (
                <li className="step" key={step.hash} style={{ display: "grid", gridTemplateColumns: "2.2rem 1fr", gap: 12, alignItems: "start" }}>
                  <span className="serial">{String(index + 1).padStart(2, "0")}</span>
                  <div className="stack" style={{ gap: 4 }}>
                    <span className="small"><strong>{step.step}</strong></span>
                    <span className="tiny muted">Block #{step.block} · submitted by {shortAddress(step.sender)}</span>
                    <div className="row">
                      <a className="small" href={`${EXPLORER}/tx/${step.hash}`} target="_blank" rel="noreferrer">Receipt</a>
                      <Link className="small" href={`/app/receipts/${step.hash}`}>Read it here</Link>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {!finished && <p className="tiny muted">Next step appears automatically. The real lease used two-minute periods; this replay does not.</p>}
          </section>

          <section className="stack" style={{ gap: 12 }} aria-labelledby="refusals-heading">
            <h2 id="refusals-heading" style={{ fontSize: "1.35rem" }}>What the contract refused</h2>
            <p className="small muted">Each refusal was simulated against the live vault at the recorded block. Nothing failing was broadcast.</p>
            <div className="table-wrap">
              <table className="period-table">
                <thead><tr><th>Attempt</th><th>Refusal</th><th>Block</th></tr></thead>
                <tbody>
                  {demoEvidence.refusals.map((refusal) => (
                    <tr key={`${refusal.attempt}-${refusal.block}`}>
                      <td>{refusal.attempt}</td>
                      <td className="mono tiny">{refusal.reason}</td>
                      <td className="mono">#{refusal.block}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="stack-lg">
          <section className="stack" style={{ gap: 10 }} aria-labelledby="settlement-heading">
            <h2 id="settlement-heading" style={{ fontSize: "1.25rem" }}>Final settlement</h2>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Lease status</span><span className="value">{settlement.status}</span></div>
              <div className="ledger-row"><span className="label">Landlord received</span><span className="value">{formatUsd(landlord)}</span></div>
              <div className="ledger-row"><span className="label">Tenant kept</span><span className="value">{formatUsd(tenant)}</span></div>
              <div className="ledger-row"><span className="label">Reserve left in vault</span><span className="value">{formatUsd(BigInt(settlement.reserveHeldBaseUnits))}</span></div>
              <div className="ledger-row"><span className="label">Contested left</span><span className="value">{formatUsd(BigInt(settlement.contestedBaseUnits))}</span></div>
              <div className="ledger-row"><span className="label">Gas paid by parties</span><span className="value">0</span></div>
            </div>
            <p className="small muted">The tenant and landlord paid no gas. The relayer submitted every lease action.</p>
            <p className="small muted">Of {formatUsd(totalMoved)} in test dollars, the landlord received {formatUsd(landlord)}: 0.30 in rent including one reserve claim, and 0.05 in deductions. The tenant kept {formatUsd(tenant)}.</p>
          </section>

          <section className="stack" style={{ gap: 8 }} aria-labelledby="recorded-heading">
            <h2 id="recorded-heading" style={{ fontSize: "1.25rem" }}>Recorded details</h2>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Network</span><span className="value">Aevum Testnet, 44005</span></div>
              <div className="ledger-row"><span className="label">Started</span><span className="value">{formatIso(demoEvidence.startedAt)}</span></div>
              <div className="ledger-row"><span className="label">Finished</span><span className="value">{formatIso(demoEvidence.finishedAt)}</span></div>
              <div className="ledger-row"><span className="label">Deployment commit</span><span className="value mono tiny">{demoEvidence.deploymentCommit.slice(0, 12)}</span></div>
            </div>
            <Link className="button secondary small" href="/app/leases/1">Open the real lease #1</Link>
            <p className="tiny muted">Lease #1 is closed on Aevum. It is read-only now.</p>
          </section>
        </aside>
      </div>

      <section className="stack" style={{ gap: 10 }}>
        <h2 style={{ fontSize: "1.4rem" }}>Why this matters</h2>
        <div className="split">
          <div className="stack" style={{ gap: 6 }}>
            <h3>The reserve is not the landlord&apos;s money</h3>
            <p className="small muted">It sits in the vault. A missed month moves exactly one month&apos;s rent to the landlord, after grace, and opens a cure window.</p>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <h3>Deductions need a proposal and a response</h3>
            <p className="small muted">The landlord proposes an itemised amount. The tenant accepts or counters. Only the contested difference is locked; the rest moves immediately.</p>
          </div>
        </div>
      </section>

      <div className="row">
        <Link className="button" href="/app/leases/new">Write a live lease</Link>
        <Link className="button secondary" href="/docs">How it works</Link>
      </div>
    </div>
  );
}
