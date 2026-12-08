import Link from "next/link";
import { aevumDeployment } from "@aevum-kit/aevum";
import { formatUsd } from "@/lib/format";
import { PeriodRibbon, ReserveGauge } from "@/components/lease-parts";

const sample = {
  rent: 1_200_000_000n,
  reserve: 2_400_000_000n,
  dueNow: 3_600_000_000n,
  held: 2_400_000_000n,
  target: 2_400_000_000n,
};

const samplePeriods = [
  { period: 0, state: "paid" as const, due: 1_767_225_600n },
  { period: 1, state: "paid" as const, due: 1_769_817_600n },
  { period: 2, state: "due" as const, due: 1_772_409_600n },
  { period: 3, state: "upcoming" as const, due: 1_775_001_600n },
  { period: 4, state: "upcoming" as const, due: 1_777_593_600n },
  { period: 5, state: "upcoming" as const, due: 1_780_185_600n },
];

const explorer = "https://explorer-test.qday.info";

export default function Home() {
  return (
    <>
      <div className="shell">
        <section className="hero">
          <div className="hero-copy">
            <span className="kicker">Monthly rent · Protected reserves · Verifiable rental history</span>
            <h1>Rent and the deposit, held to the same rules you signed.</h1>
            <p className="lede">
              One signature to move in. Rent goes straight to the landlord each month. The reserve stays in a
              contract both sides can see, and comes back when the lease closes.
            </p>
            <div className="hero-actions">
              <Link className="button" href="/demo">See the recorded run</Link>
              <Link className="button secondary" href="#how">How it works</Link>
              <span className="small muted">No gas token needed for tenants.</span>
            </div>
          </div>

          <aside className="hero-doc" aria-label="Sample lease room">
            <div className="preview-top">
              <div>
                <span className="preview-label">Sample lease · RA-0042</span>
                <p className="preview-title">Two-bedroom apartment, Lagos</p>
              </div>
              <span className="badge">Sample</span>
            </div>

            <div className="preview-amount">
              <span className="preview-label">Due at move-in</span>
              <span className="big-money">{formatUsd(sample.dueNow)}</span>
              <span className="small muted">
                Reserve {formatUsd(sample.reserve)} + first month {formatUsd(sample.rent)}
              </span>
            </div>

            <div className="preview-rows">
              <div className="preview-row"><span>Monthly rent</span><span>{formatUsd(sample.rent)}</span></div>
              <div className="preview-row"><span>Reserve (2× rent)</span><span>{formatUsd(sample.reserve)}</span></div>
              <div className="preview-row"><span>Lease length</span><span>6 months</span></div>
            </div>

            <div className="stack" style={{ gap: "var(--space-3)" }}>
              <PeriodRibbon periods={samplePeriods} />
              <ReserveGauge held={sample.held} target={sample.target} />
            </div>

            <p className="preview-foot">
              A sample, not a live lease. Open the demo for the recorded Aevum run. Test tokens only; no real money
              moves.
            </p>
          </aside>
        </section>

        <section className="section" aria-labelledby="problem-heading">
          <div className="section-head">
            <span className="kicker">The problem</span>
            <h2 id="problem-heading">Two costs that fall on the tenant at the worst moment.</h2>
          </div>
          <div className="problem">
            <p className="problem-line">
              A year of rent up front.
              <span>
                Tenants are asked to find a lump sum before they can move. Most cannot, so they borrow at a bad rate
                or walk away from the home.
              </span>
            </p>
            <p className="problem-line">
              Deposits that quietly vanish.
              <span>
                The money sits with a landlord or an agent. When the lease ends, the tenant has little proof of what
                was held and little leverage to get it back.
              </span>
            </p>
          </div>
        </section>

        <section className="section" id="how" aria-labelledby="how-heading">
          <div className="section-head">
            <span className="kicker">How it works</span>
            <h2 id="how-heading">Sign once. Pay monthly. Get the reserve back.</h2>
            <p className="lede">
              The tenant authorises the reserve and the first month together. After that, each month is one signature.
              At the end, the reserve is itemised and settled under rules both sides can read.
            </p>
          </div>

          <div className="how-grid">
            <article className="how-card">
              <span className="how-num">01</span>
              <h3>Sign once to move in</h3>
              <p>The reserve and the first month are authorised in one action. The landlord is paid immediately.</p>
              <div className="how-fragment" aria-hidden="true">
                <div className="mini-row"><span>Reserve</span><strong>{formatUsd(sample.reserve)}</strong></div>
                <div className="mini-row"><span>First month</span><strong>{formatUsd(sample.rent)}</strong></div>
                <div className="mini-row"><span>Total</span><strong>{formatUsd(sample.dueNow)}</strong></div>
              </div>
            </article>

            <article className="how-card">
              <span className="how-num">02</span>
              <h3>Pay rent each month</h3>
              <p>One signature sends exactly one month to the landlord. Nothing is held back in between.</p>
              <div className="how-fragment" aria-hidden="true">
                <div className="mini-row"><span>Period 3 · due 1 Mar</span><strong>{formatUsd(sample.rent)}</strong></div>
                <div className="mini-bar"><i style={{ width: "50%" }} /></div>
                <div className="mini-row"><span>Paid</span><strong>2 of 6</strong></div>
              </div>
            </article>

            <article className="how-card">
              <span className="how-num">03</span>
              <h3>Get the reserve back</h3>
              <p>At move-out the landlord proposes itemised deductions. The tenant accepts or counters.</p>
              <div className="how-fragment" aria-hidden="true">
                <div className="mini-row"><span>Proposed deductions</span><strong>$0.00</strong></div>
                <div className="mini-row"><span>Returned to tenant</span><strong>{formatUsd(sample.reserve)}</strong></div>
                <span className="stamp" style={{ justifySelf: "start" }}>Returned</span>
              </div>
            </article>
          </div>
        </section>

        <section className="section" id="landlords" aria-labelledby="landlords-heading">
          <div className="section-head">
            <span className="kicker">For landlords</span>
            <h2 id="landlords-heading">Rent arrives on time. The reserve is not yours to hold.</h2>
            <p className="lede">
              The landlord is paid each month by the tenant, and can claim a missed month from the reserve after the
              grace period. The reserve itself stays in the vault, not in a personal account.
            </p>
          </div>
          <div className="audience-grid">
            <div className="audience-card">
              <h3>What the lease gives you</h3>
              <ul>
                <li>A tenant who is funded before the lease starts.</li>
                <li>Monthly rent paid directly, with a receipt for every period.</li>
                <li>A reserve you can claim from after grace, capped at one month.</li>
                <li>A move-out flow with itemised deductions and a response window.</li>
              </ul>
              <div className="row">
                <Link className="button" href="/app">Write a lease</Link>
                <Link className="button secondary" href="/docs#rules">Read the rules</Link>
              </div>
            </div>
            <div className="audience-card dark" id="tenants">
              <h3>For tenants: move in without a lump sum you do not have.</h3>
              <ul>
                <li>Authorise the reserve and first month in one signature.</li>
                <li>Pay monthly; the reserve is not rent and is not spent.</li>
                <li>Top the reserve back up if a month is claimed, within the cure window.</li>
                <li>Accept or counter the itemised move-out before anything is released.</li>
              </ul>
              <div className="row">
                <Link className="button on-dark" href="/demo">See the recorded run</Link>
                <Link className="button on-dark secondary" href="/docs#limits">Honest limits</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="reserve-heading">
          <div className="section-head">
            <span className="kicker">The reserve, explained</span>
            <h2 id="reserve-heading">Held in the vault, spent only under the rules.</h2>
            <p className="lede">
              The reserve is a fixed target of one to three months&apos; rent. It is not the landlord&apos;s money while
              the lease is open. Every move out of it is a named action with a deadline.
            </p>
          </div>

          <div className="reserve-panel">
            <div className="panel-left">
              <div className="between">
                <span className="preview-label">Reserve held</span>
                <span className="preview-chip">Target reached</span>
              </div>
              <ReserveGauge held={sample.held} target={sample.target} />
              <PeriodRibbon periods={samplePeriods} />
              <p className="small muted">
                Paid periods fill in green. A covered period is striped: the reserve paid that month and the tenant
                can top it back up during the cure window.
              </p>
            </div>
            <div className="panel-right">
              <div className="rule-list">
                <div className="rule-row"><span>Rent is never held</span><span>Tenant → landlord</span></div>
                <div className="rule-row"><span>The reserve is held</span><span>1–3 months</span></div>
                <div className="rule-row"><span>A missed month</span><span>One month, after grace</span></div>
                <div className="rule-row"><span>A claim opens</span><span>A cure window</span></div>
                <div className="rule-row"><span>Move-out</span><span>Itemised, accept or counter</span></div>
                <div className="rule-row"><span>A closed lease</span><span>Holds zero</span></div>
              </div>
              <p className="small muted">
                The contract has no admin key, no upgrade path and no pause switch. If the two sides disagree, the
                contested amount is the only money that stays locked.
              </p>
              <p className="small muted">
                The reserve is protection against a missed month, not insurance. It does not guarantee that every unpaid
                month can be recovered, and it is not a substitute for tenancy law.
              </p>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="evidence-heading">
          <div className="section-head">
            <span className="kicker">Receipts and evidence</span>
            <h2 id="evidence-heading">Every action leaves a receipt you can check.</h2>
          </div>
          <div className="evidence-grid">
            <div className="receipt-card">
              <div className="between">
                <span className="preview-label">Receipt · lease RA-0001</span>
                <span className="stamp">Verified</span>
              </div>
              <div className="receipt">
                <div className="receipt-row"><span>Lease accepted and funded</span><strong>{formatUsd(sample.dueNow)}</strong></div>
                <div className="receipt-row"><span>Rent paid · period 1</span><strong>{formatUsd(sample.rent)}</strong></div>
                <div className="receipt-row"><span>Rent paid · period 2</span><strong>{formatUsd(sample.rent)}</strong></div>
                <div className="receipt-row"><span>Reserve returned</span><strong>{formatUsd(sample.reserve)}</strong></div>
                <div className="receipt-row"><span>Status</span><strong>Confirmed</strong></div>
              </div>
              <div className="row">
                <span className="verified-badge">Verified against the chain</span>
                <span className="tiny muted">Sample receipt. The recorded demo links to real Aevum receipts.</span>
              </div>
            </div>

            <div className="evidence-points">
              <div className="evidence-point">
                <strong>One receipt per action</strong>
                <span>Accept, pay, top up, claim, propose, counter and settle each produce a receipt with the exact amount.</span>
              </div>
              <div className="evidence-point">
                <strong>The terms hash is on-chain</strong>
                <span>The plain-language agreement is hashed and written to the vault, so the document can be checked against the lease.</span>
              </div>
              <div className="evidence-point">
                <strong>Receipts link to the explorer</strong>
                <span>Every transaction has a hash, a block and a public link. Nothing is a screenshot of a number.</span>
              </div>
              <Link className="button secondary" href="/demo" style={{ justifySelf: "start" }}>Open the recorded demo</Link>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="trust-heading">
          <div className="section-head">
            <span className="kicker">Trust and honesty</span>
            <h2 id="trust-heading">What is enforced, and what is not.</h2>
          </div>
          <div className="trust-grid">
            <div className="trust-item">
              <h3>Enforced on-chain</h3>
              <p>Exact amounts, one settlement per period, timed windows and a closed lease that holds zero. No admin key, no upgrade path, no pause switch.</p>
            </div>
            <div className="trust-item">
              <h3>Testnet only</h3>
              <p>This is unaudited testnet software. Test tokens have no value and no real money moves. Do not use it for a real tenancy.</p>
            </div>
            <div className="trust-item">
              <h3>Open to inspect</h3>
              <p>
                The lease vault and forwarder are published with their deploy blocks.{" "}
                <a href={`${explorer}/address/${aevumDeployment.vault.address}`} target="_blank" rel="noreferrer">Open the vault on the explorer</a>.
              </p>
            </div>
          </div>
          <div className="row" style={{ marginTop: "var(--space-6)" }}>
            <Link className="button" href="/docs">Read the rules</Link>
            <Link className="button secondary" href={`${explorer}/address/${aevumDeployment.vault.address}`} target="_blank" rel="noreferrer">
              View the contract
            </Link>
            <span className="small muted">Chain 44005 · tUSD8 · Shanghai EVM</span>
          </div>
        </section>

        <section className="section" aria-labelledby="faq-heading">
          <div className="section-head">
            <span className="kicker">Questions</span>
            <h2 id="faq-heading">The short answers.</h2>
          </div>
          <div className="faq">
            <details className="faq-item">
              <summary>Do I need a gas token?</summary>
              <p className="faq-body">
                No. The tenant signs a message and the relayer submits it, so the tenant needs no tQDAY for rent or the
                reserve. The relayer pays gas on the testnet.
              </p>
            </details>
            <details className="faq-item">
              <summary>Where does the reserve live?</summary>
              <p className="faq-body">
                In the lease vault contract, not in the landlord&apos;s wallet. The landlord cannot withdraw it directly.
                A missed month can move exactly one month&apos;s rent to the landlord after the grace period.
              </p>
            </details>
            <details className="faq-item">
              <summary>What if the landlord goes silent at move-out?</summary>
              <p className="faq-body">
                After the claim window, the tenant can release the full reserve. If a proposal is open and nobody
                responds, the timed rules let anyone finalise it. The keeper is a convenience, not a gatekeeper.
              </p>
            </details>
            <details className="faq-item">
              <summary>Can the operator change the rules?</summary>
              <p className="faq-body">
                No. There is no admin key, no upgrade path and no pause switch. The deployed contract is the rules. A
                change would need a separately deployed and separately versioned contract.
              </p>
            </details>
            <details className="faq-item">
              <summary>What is the invite key?</summary>
              <p className="faq-body">
                The key is generated in the landlord&apos;s browser and kept in the link after the #. It is never sent to
                the server. It unlocks the plain-language document and the claim, and it is not stored anywhere.
              </p>
            </details>
          </div>
        </section>
      </div>

      <section className="closing" aria-labelledby="closing-heading">
        <div className="shell">
          <span className="kicker">Recorded sample · Aevum Testnet</span>
          <h2 id="closing-heading">See one lease, from move-in to a closed reserve.</h2>
          <p>
            The recorded demo replays a funded lease, two paid months, a missed month covered by the reserve, an
            itemised move-out and a split. Every step links to a real testnet receipt.
          </p>
          <div className="row">
            <Link className="button on-dark" href="/demo">Open the recorded demo</Link>
            <Link className="button on-dark secondary" href="/docs">Read the rules</Link>
          </div>
        </div>
      </section>
    </>
  );
}
