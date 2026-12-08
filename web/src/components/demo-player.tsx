"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { demoEvidence } from "@/lib/demo-evidence";
import { demoScenario, demoStages, demoSteps } from "@/lib/demo-story";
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
  const current = demoSteps[shown - 1];
  const stageIndex = current ? demoStages.indexOf(current.stage) + 1 : 1;
  const next = shown < steps.length ? demoSteps[shown] : null;
  const nextStep = shown < steps.length ? steps[shown] : null;
  const settlement = demoEvidence.settlement;
  const landlord = BigInt(settlement.landlordTusd8BaseUnits);
  const tenant = BigInt(settlement.tenantTusd8BaseUnits);

  const totalMoved = useMemo(() => landlord + tenant, [landlord, tenant]);

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">Recorded verified run · Lease RA-0001</span>
          <h1 className="page-title">Chidi and Amaka: one lease, from move-in to a closed reserve.</h1>
        </div>
        <div className="page-head-actions">
          <StatusChip tone="accent">Demo mode</StatusChip>
          <StatusChip tone="paid">Closed</StatusChip>
        </div>
      </header>

      <div className="notice warn">
        <p><strong>DEMO MODE · TEST TOKENS ONLY.</strong> This is a recorded verified run, not a live lease. Every step below is a real transaction that happened on Aevum Testnet; the replay compresses about an hour of testnet time into a few seconds. Test tokens have no value and no real money moves.</p>
      </div>

      <section className="step-block" aria-labelledby="scenario-heading">
        <div className="aside-head">
          <h2 id="scenario-heading">The scenario</h2>
          <span className="serial">Recorded 7 Dec 2026</span>
        </div>
        <div className="stat-strip">
          <div className="stat"><span className="stat-label">Landlord</span><strong>{demoScenario.landlord}</strong><span className="tiny muted">Creates the lease and claims a missed month</span></div>
          <div className="stat"><span className="stat-label">Tenant</span><strong>{demoScenario.tenant}</strong><span className="tiny muted">Accepts, pays monthly, tops up the reserve</span></div>
          <div className="stat"><span className="stat-label">Property</span><strong>Lagos</strong><span className="tiny muted">{demoScenario.property}</span></div>
          <div className="stat"><span className="stat-label">Rent / reserve</span><strong>{demoScenario.rent}</strong><span className="tiny muted">Reserve {demoScenario.reserve}</span></div>
        </div>
        <p className="small muted">
          {demoScenario.periods} of {demoScenario.clock}. The amounts are deliberately tiny so the whole lifecycle can run on test tokens.
        </p>
      </section>

      <div className="wizard">
        <div className="wizard-form">
          <section className="step-block" aria-labelledby="replay-heading">
            <div className="aside-head">
              <h2 id="replay-heading">The recorded sequence</h2>
              <span className="serial">Step {shown} of {steps.length}</span>
            </div>
            <div className="reserve-gauge" aria-hidden="true">
              <div className="reserve-track"><div className="reserve-fill" style={{ width: `${progress}%` }} /></div>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Scenario stage</span><span className="value">{current?.stage} ({stageIndex} of {demoStages.length})</span></div>
              <div className="ledger-row"><span className="label">Just acted</span><span className="value">{current?.actor}</span></div>
              <div className="ledger-row">
                <span className="label">Who acts next</span>
                <span className="value">{next ? `${next.actor}: ${nextStep?.step}` : "Nobody. The lease is closed."}</span>
              </div>
            </div>
            <div className="row">
              <button className="button" onClick={() => { if (finished) setShown(1); setPlaying((value) => !value); }}>
                {playing ? "Pause" : finished ? "Play again" : "Play the recording"}
              </button>
              <button className="button secondary" onClick={() => { setPlaying(false); setShown(steps.length); }}>Show every step</button>
              <button className="button ghost" onClick={() => { setPlaying(false); setShown(1); }}>Restart</button>
            </div>

            <ol className="demo-steps" aria-live="polite">
              {steps.slice(0, shown).map((step, index) => (
                <li className="demo-step" key={step.hash}>
                  <span className="demo-no">{String(index + 1).padStart(2, "0")}</span>
                  <div className="demo-body">
                    <div className="demo-title-row">
                      <span className="demo-title">{step.step}</span>
                      <span className="status" data-tone="paid">Recorded</span>
                    </div>
                    <span className="tiny muted">
                      {demoSteps[index]?.stage} · {demoSteps[index]?.actor} · block #{step.block} · relayer {shortAddress(step.sender)}
                    </span>
                    <p className="small" style={{ margin: "6px 0" }}>{demoSteps[index]?.enforced}</p>
                    <div className="row">
                      <a className="small" href={`${EXPLORER}/tx/${step.hash}`} target="_blank" rel="noreferrer">Explorer receipt</a>
                      <Link className="small" href={`/app/receipts/${step.hash}`}>Read it here</Link>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {!finished && <p className="tiny muted">Next step appears automatically. The real lease used two-minute periods; this replay does not.</p>}
          </section>

          <section className="step-block" aria-labelledby="refusals-heading">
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
          <section className="stack" style={{ gap: 10 }} aria-labelledby="settlement-heading">
            <div className="aside-head">
              <h2 id="settlement-heading">Final settlement</h2>
              <StatusChip tone="paid">Closed</StatusChip>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Lease status</span><span className="value">{settlement.status}</span></div>
              <div className="ledger-row"><span className="label">Landlord received</span><span className="value">{formatUsd(landlord)}</span></div>
              <div className="ledger-row"><span className="label">Tenant kept</span><span className="value">{formatUsd(tenant)}</span></div>
              <div className="ledger-row"><span className="label">Reserve left in vault</span><span className="value">{formatUsd(BigInt(settlement.reserveHeldBaseUnits))}</span></div>
              <div className="ledger-row"><span className="label">Contested left</span><span className="value">{formatUsd(BigInt(settlement.contestedBaseUnits))}</span></div>
              <div className="ledger-row"><span className="label">Gas paid by parties</span><span className="value">0</span></div>
            </div>
            <p className="small muted">The tenant and landlord paid no gas. The relayer submitted every lease action.</p>
            <p className="small muted">
              Of {formatUsd(totalMoved)} in test dollars, Chidi received {formatUsd(landlord)}: $0.30 rent, including
              the month covered by the reserve, plus $0.05 in agreed deductions. Amaka kept {formatUsd(tenant)}. The vault
              holds nothing for this lease.
            </p>
          </section>

          <section className="stack" style={{ gap: 8 }} aria-labelledby="recorded-heading">
            <div className="aside-head">
              <h2 id="recorded-heading">Recorded details</h2>
            </div>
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

      <section className="step-block" aria-labelledby="matters-heading">
        <h2 id="matters-heading">Why this matters</h2>
        <div className="evidence-grid">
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

      <section className="step-block" aria-labelledby="recovery-heading">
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

      <div className="wizard-foot">
        <Link className="button" href="/app/leases/new">Write a live lease</Link>
        <Link className="button secondary" href="/docs">How it works</Link>
      </div>
    </div>
  );
}
