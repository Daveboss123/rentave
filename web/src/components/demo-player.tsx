"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { demoEvidence } from "@/lib/demo-evidence";
import { demoScenario, demoStages, demoSteps } from "@/lib/demo-story";
import { formatIso, formatNaira, formatTusd8, shortAddress } from "@/lib/format";
import { lagosExample } from "@/lib/lagos-example";
import { StatusChip } from "./lease-parts";
import { LeasePlan } from "./lease-plan";
import { UiIcon } from "./ui-icon";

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

  const finished = shown >= steps.length;
  const current = demoSteps[shown - 1];
  const stageIndex = current ? demoStages.indexOf(current.stage) + 1 : 1;
  const next = shown < steps.length ? demoSteps[shown] : null;
  const nextStep = shown < steps.length ? steps[shown] : null;
  const settlement = demoEvidence.settlement;
  const landlord = BigInt(settlement.landlordTusd8BaseUnits);
  const tenant = BigInt(settlement.tenantTusd8BaseUnits);

  const rentPaid = demoScenario.rentBaseUnits * BigInt(demoScenario.periods);

  return (
    <div className="demo-stack">
      <header className="demo-hero">
        <LeasePlan className="demo-plan" />
        <div>
          <span className="network-label"><i aria-hidden="true" /> Demo mode · Test tokens only</span>
          <h1>A Lagos lease, start to finish</h1>
          <p>Follow Chidi and Amaka from their first rent payment to the final reserve split. Every step links to an Aevum Testnet transaction.</p>
        </div>
        <div className="demo-hero-actions">
          <a className="button gold" href="#replay-heading"><UiIcon name="play" size={16} /> Go to replay</a>
          <p>Recorded lease RA-0001 · 7 Dec 2026</p>
        </div>
      </header>

      <section className="demo-scenario" aria-label="Recorded lease at a glance">
        <div className="stat-strip">
          <div className="stat"><span className="stat-label">Landlord</span><strong>{demoScenario.landlord}</strong><span className="small muted">Sets up the lease</span></div>
          <div className="stat"><span className="stat-label">Tenant</span><strong>{demoScenario.tenant}</strong><span className="small muted">Pays rent and funds the reserve</span></div>
          <div className="stat"><span className="stat-label">Property</span><strong>Two-bedroom apartment</strong><span className="small muted">Lagos, Nigeria</span></div>
          <div className="stat"><span className="stat-label">Testnet rent per period</span><strong>{formatTusd8(demoScenario.rentBaseUnits)}</strong><span className="small muted">{formatTusd8(demoScenario.reserveBaseUnits)} reserve</span></div>
        </div>
      </section>

      <div className="wizard demo-layout">
        <div className="wizard-form">
          <section className="step-block demo-panel" aria-labelledby="replay-heading">
            <div className="aside-head">
              <h2 id="replay-heading">Lease replay</h2>
              <span className="serial">Step {shown} of {steps.length}</span>
            </div>
            <p className="small muted">The {formatNaira(lagosExample.rentNaira)} monthly example is illustrative. This read-only replay used small tUSD8 amounts over three two-minute periods, not a naira conversion.</p>
            <div className="row demo-controls">
              <button className="button gold" onClick={() => { if (finished) setShown(1); setPlaying((value) => !value); }}>
                <UiIcon name={playing ? "pause" : "play"} size={16} /> {playing ? "Pause" : finished ? "Play again" : "Play the recording"}
              </button>
              <button className="button secondary" onClick={() => { setPlaying(false); setShown(steps.length); }}>Show every step</button>
              <button className="button ghost" onClick={() => { setPlaying(false); setShown(1); }}>Restart</button>
            </div>
            <progress className="demo-progress" aria-label="Recorded steps shown" max={steps.length} value={shown} />
            <div className="ledger demo-actors">
              <div className="ledger-row"><span className="label">Scenario stage</span><span className="value">{current?.stage} ({stageIndex} of {demoStages.length})</span></div>
              <div className="ledger-row"><span className="label">Just acted</span><span className="value">{current?.actor}</span></div>
              <div className="ledger-row">
                <span className="label">Who acts next</span>
                <span className="value">{next ? `${next.actor}: ${nextStep?.step}` : "Nobody. The lease is closed."}</span>
              </div>
            </div>
            <ol className="demo-steps" aria-live="polite">
              {steps.slice(0, shown).map((step, index) => (
                <li className="demo-step" key={step.hash}>
                  <span className="demo-no">{String(index + 1).padStart(2, "0")}</span>
                  <div className="demo-body">
                    <div className="demo-title-row">
                      <span className="demo-title">{step.step}</span>
                    </div>
                    <span className="tiny muted">
                      {demoSteps[index]?.stage} · {demoSteps[index]?.actor} · Block {step.block} · Sent by {shortAddress(step.sender)}
                    </span>
                    <p className="small">{demoSteps[index]?.enforced}</p>
                    <div className="row">
                      <Link className="text-action" href={`/app/receipts/${step.hash}`}>Read receipt <UiIcon name="arrowRight" size={14} /></Link>
                      <a className="text-action" href={`${EXPLORER}/tx/${step.hash}`} target="_blank" rel="noreferrer">Explorer <UiIcon name="arrowUpRight" size={14} /></a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {!finished && <p className="tiny muted">Play the recording to advance through the steps, or show them all at once.</p>}
          </section>

          <section className="step-block demo-panel" aria-labelledby="refusals-heading">
            <h2 id="refusals-heading">What the contract refused</h2>
            <p className="lede">Each refusal was simulated against the live vault at the recorded block. Nothing failing was broadcast.</p>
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

        <aside className="wizard-aside">
          <section className="stack demo-panel" aria-labelledby="settlement-heading">
            <div className="aside-head">
              <h2 id="settlement-heading">Final settlement</h2>
              <StatusChip tone="paid">Closed</StatusChip>
            </div>
            <div className="demo-split">
              <div><span>Chidi received</span><strong>{formatTusd8(landlord)}</strong></div>
              <div><span>Amaka kept</span><strong>{formatTusd8(tenant)}</strong></div>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Reserve left in vault</span><span className="value">{formatTusd8(settlement.reserveHeldBaseUnits)}</span></div>
              <div className="ledger-row"><span className="label">Contested left</span><span className="value">{formatTusd8(settlement.contestedBaseUnits)}</span></div>
              <div className="ledger-row"><span className="label">Gas paid by parties</span><span className="value">0</span></div>
            </div>
            <p className="small muted">The tenant and landlord paid no gas. The relayer submitted every lease action.</p>
            <p className="small muted">
              Chidi received {formatTusd8(rentPaid)} in rent, including the period covered by the reserve, plus {formatTusd8(landlord - rentPaid)} in agreed deductions.
            </p>
          </section>

          <section className="stack demo-panel" aria-labelledby="recorded-heading">
            <div className="aside-head">
              <h2 id="recorded-heading">Recorded details</h2>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Network</span><span className="value">Aevum Testnet, 44005</span></div>
              <div className="ledger-row"><span className="label">Started</span><span className="value">{formatIso(demoEvidence.startedAt)}</span></div>
              <div className="ledger-row"><span className="label">Finished</span><span className="value">{formatIso(demoEvidence.finishedAt)}</span></div>
              <div className="ledger-row"><span className="label">Deployment commit</span><span className="value mono tiny">{demoEvidence.deploymentCommit.slice(0, 12)}</span></div>
            </div>
            <Link className="button secondary small" href="/app/leases/1">Open testnet lease #1 <UiIcon name="arrowUpRight" size={16} /></Link>
            <p className="tiny muted">Lease #1 is closed on Aevum. It is read-only now.</p>
          </section>
        </aside>
      </div>

      <section className="step-block demo-panel" aria-labelledby="matters-heading">
        <h2 id="matters-heading">Why this matters</h2>
        <div className="demo-rules">
          <div className="stack" style={{ gap: 6 }}>
            <h3>The reserve is not the landlord&apos;s money</h3>
            <p className="small muted">It sits in the vault. A missed month moves exactly one month&apos;s rent to the landlord, after grace, and opens a cure window.</p>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <h3>Deductions need a proposal and a response</h3>
            <p className="small muted">The landlord proposes an itemised amount. The tenant accepts or counters. Only the contested difference is locked; the rest moves immediately.</p>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <h3>What this does not prove</h3>
            <p className="small muted">The hash proves the itemised list has not changed; it does not prove the damage happened. The reserve is protection against a missed month, not insurance, and the contract cannot verify a photograph.</p>
          </div>
        </div>
      </section>

      <section className="step-block demo-panel" aria-labelledby="recovery-heading">
        <h2 id="recovery-heading">Run it yourself</h2>
        <p className="lede">
          This recording is read-only. To repeat the lifecycle live, create a new lease with short test periods, open the
          invitation in a second wallet, and approve each step. The relayer pays gas; both parties only sign. If a demo
          lease has already been used or you run out of test tokens, create a fresh lease rather than reusing the old one.
        </p>
        <div className="row">
          <Link className="button" href="/app/leases/new">Create a test lease</Link>
          <a className="button secondary" href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">Get test tUSD8</a>
          <Link className="button ghost" href="/docs">Read the rules</Link>
        </div>
        <p className="tiny muted">
          Skip ahead only reveals steps that already happened on chain. It never changes the blockchain clock or pretends a
          transaction is pending. The recorded run above is the fallback if the live network is unavailable.
        </p>
      </section>

    </div>
  );
}
