import Link from "next/link";
import { aevumDeployment } from "@aevum-kit/aevum";
import { LeasePlan } from "@/components/lease-plan";
import { UiIcon } from "@/components/ui-icon";
import { demoEvidence } from "@/lib/demo-evidence";
import { demoScenario } from "@/lib/demo-story";
import { formatNaira, formatTusd8 } from "@/lib/format";
import { lagosExample } from "@/lib/lagos-example";

const vaultUrl = `https://explorer-test.qday.info/address/${aevumDeployment.vault.address}`;
const acceptance = demoEvidence.transactions[2];

const workflow = [
  { icon: "document", title: "Sign and move in", text: "One signature funds the reserve and pays the first month. The rent goes straight to the landlord." },
  { icon: "calendar", title: "Pay one month at a time", text: "Each payment has a receipt. If a month is missed, the landlord can claim from the reserve after the grace period." },
  { icon: "shield", title: "Settle the reserve", text: "Review any proposed deductions at move-out. If there’s a dispute, only the contested amount stays locked." },
] as const;

const questions = [
  ["Do I pay in naira or tUSD8?", "The Lagos prices are an illustration in naira. Lease payments, reserves and settlements on Aevum Testnet use tUSD8. Rentave does not convert or move naira."],
  ["Do I need a gas token?", "No. Both parties sign messages for lease actions, and the relayer pays the network fee on Aevum Testnet."],
  ["Where does the reserve live?", "In the lease vault, not the landlord’s wallet. A missed-rent claim can move exactly one month’s rent after the grace period, if the reserve can cover it."],
  ["What if the landlord goes silent at move-out?", "If the landlord starts move-out but does not propose deductions in time, anyone can release the reserve to the tenant. If a proposal goes unanswered, the contract’s response deadline applies."],
  ["Can the operator change the rules?", "No. The deployed contract has no admin key, upgrade path or pause switch."],
  ["What is the invite key?", "It is the private part of the invitation link. It is generated in the landlord’s browser and stays after the # in the link. Rentave does not send it to the server."],
] as const;

function LeaseShowcase() {
  return (
    <figure className="lease-showcase" aria-label="Illustrative Lagos lease priced in Nigerian naira">
      <LeasePlan className="showcase-plan" />
      <div className="showcase-frame">
        <div className="showcase-toolbar">
          <img src="/brand/rentave-mark.png" width="192" height="192" alt="" />
          <span>Lease room</span>
          <span className="showcase-reference">NGN</span>
        </div>
        <div className="showcase-body">
          <div className="showcase-title">
            <div>
              <p>{demoScenario.property}</p>
              <span>{demoScenario.landlord}, landlord <span aria-hidden="true">/</span> {demoScenario.tenant}, tenant</span>
            </div>
            <span className="status" data-tone="neutral">Example</span>
          </div>
          <div className="showcase-figures">
            <div className="showcase-rent">
              <span>Monthly rent</span>
              <strong>{formatNaira(lagosExample.rentNaira)}</strong>
              <small>Paid to Chidi</small>
            </div>
            <div className="showcase-reserve">
              <span>Reserve target <UiIcon name="lock" size={16} /></span>
              <strong>{formatNaira(lagosExample.reserveNaira)}</strong>
              <small>{lagosExample.reserveMonths} months of rent</small>
              <div className="showcase-fill" aria-hidden="true"><i /><i /></div>
            </div>
          </div>
          <p className="showcase-history-title"><strong>Payment history</strong><span>2 of 3 paid</span></p>
          <ol className="showcase-history">
            <li><i aria-hidden="true" /><strong>Period 1</strong><span>Paid</span></li>
            <li><i aria-hidden="true" /><strong>Period 2</strong><span>Paid</span></li>
            <li><i aria-hidden="true" /><strong>Period 3</strong><span>Upcoming</span></li>
          </ol>
        </div>
      </div>
      <figcaption>
        <span><i aria-hidden="true" /> Illustrative naira prices</span>
        <Link href="/app#try-demo">Explore in the app <UiIcon name="arrowUpRight" size={16} /></Link>
      </figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <div className="home-page">
      <section className="shell-wide landing-hero" aria-labelledby="home-heading">
        <div className="landing-hero-copy">
          <span className="network-label"><i aria-hidden="true" /> Built on Aevum Testnet</span>
          <h1 id="home-heading">Rent monthly.<br /> See what’s held.</h1>
          <p>Rent goes straight to the landlord. The reserve stays in a shared vault, with rules and receipts both sides can check.</p>
          <div className="landing-actions">
            <Link className="button gold" href="/app">Open the app <UiIcon name="arrowRight" /></Link>
            <Link className="button secondary" href="/docs"><UiIcon name="document" size={16} /> View docs</Link>
          </div>
          <small>Payments use test tUSD8, not naira. Not audited.</small>
        </div>
        <LeaseShowcase />
      </section>

      <div className="landing-proof">
        <div className="shell-wide landing-proof-inner">
          <p><UiIcon name="calendar" /><span><strong>Monthly payments</strong><small>Rent goes directly to the landlord</small></span></p>
          <p><UiIcon name="lock" /><span><strong>Protected reserve</strong><small>One to three months of rent, held by the vault</small></span></p>
          <p><UiIcon name="receipt" /><span><strong>Verifiable rental history</strong><small>An on-chain receipt for every lease action</small></span></p>
        </div>
      </div>

      <section className="shell-wide landing-section landing-problem" aria-labelledby="problem-heading">
        <h2 id="problem-heading">The cost of moving in shouldn’t be a year of rent.</h2>
        <div>
          <p className="landing-lede">Asking for rent up front ties up a tenant’s cash. Handing the reserve to either party makes it harder to track at move-out.</p>
          <p className="landing-lede">Rentave separates the two. Pay rent monthly; hold the reserve under rules both sides can see.</p>
        </div>
      </section>

      <section className="landing-section landing-workflow" id="how" aria-labelledby="how-heading">
        <div className="shell-wide">
          <div className="landing-section-head">
            <h2 id="how-heading">From move-in to move-out</h2>
            <p className="landing-lede">One agreement sets the rent, reserve and deadlines for the whole lease.</p>
          </div>
          <ol className="landing-steps">
            {workflow.map(({ icon, title, text }, i) => (
              <li key={title}>
                <div className="landing-step-head"><span className="landing-icon"><UiIcon name={icon} /></span><span>0{i + 1}</span></div>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="shell-wide landing-section" aria-labelledby="audience-heading">
        <div className="landing-section-head"><h2 id="audience-heading">One lease, two clear views</h2></div>
        <div className="landing-audiences">
          <article className="landing-audience" id="landlords">
            <span className="landing-icon"><UiIcon name="home" /></span>
            <p className="landing-overline">For landlords</p>
            <h3>See what’s paid and what’s due</h3>
            <p>Receive monthly rent at the payout address in the lease. Claim a missed month from the reserve after grace, and propose itemised deductions at move-out.</p>
            <Link className="text-action" href="/app/leases/new">Write a lease <UiIcon name="arrowRight" size={16} /></Link>
          </article>
          <article className="landing-audience" id="tenants">
            <span className="landing-icon"><UiIcon name="wallet" /></span>
            <p className="landing-overline">For tenants</p>
            <h3>Know where your reserve goes</h3>
            <p>Review the terms before you sign. See exactly what’s held, top up after a claim, and review any deductions before the reserve settles.</p>
            <Link className="text-action" href="/app/join">Open a lease invitation <UiIcon name="arrowRight" size={16} /></Link>
          </article>
        </div>
      </section>

      <section className="shell-wide landing-section landing-reserve" aria-labelledby="reserve-heading">
        <div className="landing-reserve-visual">
          <p>At move-in <span>Naira illustration</span></p>
          <strong className="landing-reserve-amount">{formatNaira(lagosExample.moveInNaira)}</strong>
          <div className="landing-money-track" aria-hidden="true"><i /><i /><i /></div>
          <div className="landing-money-key"><span><i />{formatNaira(lagosExample.reserveNaira)} reserve</span><span><i />{formatNaira(lagosExample.rentNaira)} first rent</span></div>
        </div>
        <div className="landing-section-head">
          <h2 id="reserve-heading">Rent and reserve take different paths</h2>
          <p className="landing-lede">Rent goes to the landlord. The reserve stays in the vault until the lease rules release it. On testnet, both amounts are paid in tUSD8.</p>
          <p>It’s a buffer against missed rent, not insurance. It cannot guarantee every unpaid month is recovered.</p>
          <Link className="text-action" href="/docs#rules">Read the vault rules <UiIcon name="arrowRight" size={16} /></Link>
        </div>
      </section>

      <section className="landing-section landing-evidence" aria-labelledby="evidence-heading">
        <div className="shell-wide landing-evidence-inner">
          <div className="landing-section-head">
            <h2 id="evidence-heading">A rental record both sides can verify</h2>
            <p className="landing-lede">Payments, reserve changes and settlement leave on-chain receipts. A hash lets you check the agreement hasn’t changed, not whether a damage claim is true.</p>
            <Link className="text-action" href="/app#try-demo">Try the lease walkthrough in the app <UiIcon name="arrowRight" size={16} /></Link>
          </div>
          <article className="landing-receipt">
            <div className="landing-receipt-top"><span className="landing-icon"><UiIcon name="receipt" /></span><span className="status" data-tone="paid">Confirmed on testnet</span></div>
            <h3>Lease accepted</h3>
            <p>Lease RA-0001 · Block {acceptance.block}</p>
            <dl>
              <div><dt>First rent</dt><dd>{formatTusd8(demoScenario.rentBaseUnits)}</dd></div>
              <div><dt>Reserve funded</dt><dd>{formatTusd8(demoScenario.reserveBaseUnits)}</dd></div>
            </dl>
            <Link className="text-action" href={`/app/receipts/${acceptance.hash}`}>Read the transaction receipt <UiIcon name="arrowUpRight" size={16} /></Link>
          </article>
        </div>
      </section>

      <section className="shell-wide landing-section landing-trust" aria-labelledby="trust-heading">
        <h2 id="trust-heading">The rules are public. So are the limits.</h2>
        <div className="landing-trust-points">
          <article><h3>Enforced by the vault</h3><p>Fixed amounts, one settlement per rent period, and explicit deadlines. No admin key, upgrade path or pause switch.</p></article>
          <article><h3>Testnet only</h3><p>Rentave is unaudited. The test tokens have no value. Don’t use it for a real tenancy.</p><Link className="text-action" href="/docs#limits">Read the limits <UiIcon name="arrowRight" size={16} /></Link></article>
          <article><h3>Check it yourself</h3><p>Inspect the vault, the deployment and the transaction history on Aevum Testnet.</p><a className="text-action" href={vaultUrl} target="_blank" rel="noreferrer">Open the explorer <UiIcon name="arrowUpRight" size={16} /></a></article>
        </div>
      </section>

      <section className="shell-wide landing-section landing-faq" aria-labelledby="faq-heading">
        <h2 id="faq-heading">Common questions</h2>
        <div className="faq">
          {questions.map(([question, answer]) => (
            <details className="faq-item" key={question}>
              <summary>{question}</summary>
              <p className="faq-body">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="shell-wide landing-closing" aria-labelledby="closing-heading">
        <LeasePlan className="closing-plan" />
        <div><h2 id="closing-heading">See a lease all the way through</h2><p>Follow Chidi and Amaka from the first payment to the final reserve split. No wallet needed.</p></div>
        <Link className="button gold" href="/app#try-demo">Open the app to try the demo <UiIcon name="arrowRight" /></Link>
      </section>
    </div>
  );
}
