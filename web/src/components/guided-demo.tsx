"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { demoEvidence } from "@/lib/demo-evidence";
import { demoGuide, initialGuideState } from "@/lib/demo-guide";
import { demoScenario } from "@/lib/demo-story";
import { formatTusd8 } from "@/lib/format";
import { UiIcon } from "./ui-icon";

export function GuidedDemo() {
  const [completed, setCompleted] = useState(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef(false);
  const step = demoGuide[completed];
  const last = demoGuide[completed - 1];
  const recorded = last?.after ?? initialGuideState;
  const leaseNumber = `RA-${demoEvidence.leaseId.padStart(4, "0")}`;

  useEffect(() => {
    if (focusNext.current) {
      focusNext.current = false;
      stepHeading.current?.focus();
    }
  }, [completed]);

  function show(next: number) {
    if (next < 0 || next > demoGuide.length || next === completed) return;
    focusNext.current = true;
    setCompleted(next);
  }

  return (
    <div className="shell app-page guide">
      <header className="guide-header">
        <Link className="text-action" href="/app"><UiIcon name="arrowLeft" size={16} /> Back to the live app</Link>
        <h1>A real lease from both sides</h1>
        <p>Step through recorded landlord and tenant actions on Aevum Testnet. Each step shows real receipts. No wallet or new transactions.</p>
      </header>

      <div className="guide-grid">
        <section className="block guide-step" aria-labelledby="guide-step-heading">
          <div className="guide-progress">
            <div>
              {step ? (
                <p className="guide-party" data-party={step.role}>
                  <UiIcon name={step.role === "landlord" ? "home" : "document"} size={16} />
                  <strong>{demoScenario[step.role]}</strong> <span>{step.role === "landlord" ? "Landlord" : "Tenant"}</span>
                </p>
              ) : <p className="guide-party"><UiIcon name="check" size={16} /> <strong>Walkthrough complete</strong></p>}
              <span>{step ? `Step ${completed + 1} of ${demoGuide.length}` : `${demoGuide.length} of ${demoGuide.length} complete`}</span>
            </div>
            <progress max={demoGuide.length} value={completed} aria-label="Recorded steps shown" />
          </div>

          <h2 id="guide-step-heading" tabIndex={-1} ref={stepHeading}>{step?.title ?? "The lease is closed"}</h2>
          <p>{step?.prompt ?? "Rent went to the landlord, the reserve covered one missed payment, and both parties settled the remaining reserve at move-out."}</p>
          <div className="guide-actions">
            {step ? (
              <button type="button" className="button gold" onClick={() => show(completed + 1)}>{step.action} <UiIcon name="arrowRight" size={16} /></button>
            ) : (
              <Link className="button gold" href="/demo">View all {demoEvidence.transactions.length} recorded transactions <UiIcon name="arrowRight" size={16} /></Link>
            )}
            {completed > 0 && <button type="button" className="button secondary" onClick={() => show(completed - 1)}>Previous step</button>}
            {completed > 0 && <button type="button" className="button ghost" onClick={() => show(0)}>Start over</button>}
          </div>

          {last && (
            <div className="guide-result">
              <strong><UiIcon name="check" size={16} /> {step ? "What just happened" : "Final settlement"}</strong>
              <p>{last.result}</p>
              {last.receipts.length === 1 ? (
                <Link className="text-action" href={`/app/receipts/${last.receipts[0].hash}`} target="_blank" rel="noreferrer">
                  View receipt <UiIcon name="arrowUpRight" size={16} /><span className="sr-only"> (opens in a new tab)</span>
                </Link>
              ) : (
                <details>
                  <summary>View {last.receipts.length} receipts</summary>
                  <ul>{last.receipts.map((receipt) => (
                    <li key={receipt.hash}><Link href={`/app/receipts/${receipt.hash}`} target="_blank" rel="noreferrer">
                      {receipt.step}<span className="sr-only"> (opens in a new tab)</span>
                    </Link></li>
                  ))}</ul>
                </details>
              )}
            </div>
          )}
        </section>

        <aside className="block guide-record" aria-labelledby="guide-record-heading">
          <p className="small muted">Recorded lease {leaseNumber}</p>
          <h2 id="guide-record-heading">Where the tokens went</h2>
          <dl>
            <div><dt>Lease status</dt><dd>{recorded.status}</dd></div>
            <div><dt>Received by {demoScenario.landlord}</dt><dd>{formatTusd8(recorded.landlordReceived)}</dd></div>
            <div><dt>Held by the vault</dt><dd>{formatTusd8(recorded.vaultHeld)}</dd></div>
            <div><dt>Returned to {demoScenario.tenant}</dt><dd>{formatTusd8(recorded.tenantReturned)}</dd></div>
          </dl>
          <p className="small muted">Test tUSD8 only. The walkthrough uses the recorded amounts, not a live wallet balance.</p>
        </aside>
      </div>
    </div>
  );
}
