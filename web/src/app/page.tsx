import Link from "next/link";
import { formatUsd } from "@/lib/format";

const sample = { rent: 100_000_000n, reserve: 200_000_000n, dueNow: 300_000_000n };

export default function Home() {
  return (
    <>
      <div className="shell">
        <section className="hero">
          <div className="stack-lg">
            <div className="stack" style={{ gap: 14 }}>
              <span className="serial">Aevum Testnet · recorded sample</span>
              <h1>Rent and a refundable reserve, held to the same rules as the agreement.</h1>
              <p className="lede">
                One signature to move in. Rent goes straight to the landlord each month. The reserve stays in a
                contract both sides can see, and comes back when the lease closes.
              </p>
            </div>
            <div className="hero-actions">
              <Link className="button" href="/demo">See the recorded run</Link>
              <Link className="button secondary" href="/app">Open the app</Link>
              <span className="small muted">No gas token needed for tenants.</span>
            </div>
          </div>

          <aside className="hero-doc" aria-label="Sample lease summary">
            <div className="between">
              <span className="serial">Sample lease · RV-0042</span>
              <span className="stamp">Sample</span>
            </div>
            <div className="stack" style={{ gap: 4 }}>
              <span className="small muted">Due at move-in</span>
              <span className="big-money">{formatUsd(sample.dueNow)}</span>
              <span className="small muted">Reserve {formatUsd(sample.reserve)} + first month {formatUsd(sample.rent)}</span>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Monthly rent</span><span className="value">{formatUsd(sample.rent)}</span></div>
              <div className="ledger-row"><span className="label">Reserve</span><span className="value">{formatUsd(sample.reserve)}</span></div>
              <div className="ledger-row"><span className="label">Lease length</span><span className="value">3 months</span></div>
            </div>
            <div className="period-ribbon" aria-label="Sample payment periods">
              <div className="period-mark" data-state="paid"><div className="period-bar" /><div className="period-label">P1</div></div>
              <div className="period-mark" data-state="paid"><div className="period-bar" /><div className="period-label">P2</div></div>
              <div className="period-mark" data-state="upcoming"><div className="period-bar" /><div className="period-label">P3</div></div>
            </div>
            <p className="tiny muted">A sample, not a live lease. Open the demo for the recorded Aevum run.</p>
          </aside>
        </section>

        <section className="steps" aria-label="How Rent Vault works">
          <div className="step">
            <span className="step-no">01</span>
            <h3>Sign once to move in</h3>
            <p>The tenant authorises the reserve and first month together. The landlord is paid immediately; the reserve stays in the vault.</p>
          </div>
          <div className="step">
            <span className="step-no">02</span>
            <h3>Pay rent each month</h3>
            <p>One signature sends exactly one month to the landlord. Nothing is held back, and a missed month can be claimed from the reserve after the grace period.</p>
          </div>
          <div className="step">
            <span className="step-no">03</span>
            <h3>Get the reserve back</h3>
            <p>At move-out the landlord proposes itemised deductions. The tenant accepts or counters. Silence follows the same timed rules for both sides.</p>
          </div>
        </section>

        <section className="section split">
          <div className="section-head">
            <span className="serial">The vault rules</span>
            <h2>A short agreement, enforced in code.</h2>
            <p className="lede">The contract is deliberately small. It holds only the reserve and a disputed amount. It has no admin key, no upgrade path and no pause switch.</p>
          </div>
          <div className="ledger" aria-label="Vault rules">
            <div className="ledger-row"><span className="label">Rent is never held</span><span className="value">Tenant → landlord</span></div>
            <div className="ledger-row"><span className="label">The reserve is held</span><span className="value">1–3 months</span></div>
            <div className="ledger-row"><span className="label">Every period settles once</span><span className="value">Paid or covered</span></div>
            <div className="ledger-row"><span className="label">Move-out is itemised</span><span className="value">Accept or counter</span></div>
            <div className="ledger-row"><span className="label">Timed windows are equal</span><span className="value">Landlord and tenant</span></div>
            <div className="ledger-row"><span className="label">A closed lease holds zero</span><span className="value">Always</span></div>
          </div>
        </section>

        <section className="section">
          <div className="panel-soft split">
            <div className="stack" style={{ gap: 10 }}>
              <span className="serial">See the real thing</span>
              <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>A real lease, recorded on Aevum.</h2>
              <p className="muted">The demo replays lease RV-0001: funded, two rents paid, a missed month covered, then an itemised move-out and a split. Every receipt links to the explorer.</p>
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Link className="button" href="/demo">Open the recorded run</Link>
              <Link className="button secondary" href="/docs">Read the rules</Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
