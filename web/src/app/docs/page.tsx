import Link from "next/link";
import { aevumDeployment, TUSD8_ADDRESS } from "@aevum-kit/aevum";

const explorer = "https://explorer-test.qday.info";

export const metadata = { title: "How it works" };

const CONTRACTS = [
  { name: "LeaseVault", address: aevumDeployment.vault.address, foot: `Deployed at block ${String(aevumDeployment.deployBlock)}` },
  { name: "ERC2771Forwarder", address: aevumDeployment.forwarder.address, foot: "Deployed at block 5105126" },
  { name: "tUSD8", address: TUSD8_ADDRESS, foot: "Test token, 6 decimals" },
];

export default function DocsPage() {
  return (
    <div className="shell docs-page">
      <header className="page-head docs-heading">
        <div>
          <span className="serial">Rentave documentation</span>
          <h1 className="page-title">How Rentave works</h1>
        </div>
        <div className="page-head-actions">
          <Link className="button secondary small" href="/app#try-demo">Try demo in the app</Link>
          <Link className="button small" href="/app">Open the app</Link>
        </div>
      </header>

      <p className="lede">
        Rentave is a small, non-upgradeable contract on Aevum Testnet. It holds a refundable reserve, forwards
        each month&apos;s rent to the landlord, and gives both sides timed steps when a lease ends.
      </p>

      <div className="stat-strip" aria-label="At a glance">
        <div className="stat">
          <span className="stat-label">Rent</span>
          <strong>Never held</strong>
          <span className="tiny muted">Forwarded in the same transaction</span>
        </div>
        <div className="stat">
          <span className="stat-label">Reserve</span>
          <strong>1× to 3× rent</strong>
          <span className="tiny muted">Held by the contract; protection, not insurance</span>
        </div>
        <div className="stat">
          <span className="stat-label">Lease actions</span>
          <strong>Paid by the relayer</strong>
          <span className="tiny muted">Parties sign, they do not send gas</span>
        </div>
        <div className="stat">
          <span className="stat-label">Admin keys</span>
          <strong>None</strong>
          <span className="tiny muted">No owner, proxy or pause switch</span>
        </div>
      </div>

      <div className="docs-layout">
        <nav className="docs-nav" aria-label="On this page">
          <span className="serial">Contents</span>
          <a href="#rules">The vault rules</a>
          <a href="#moveout">Move-out and disputes</a>
          <a href="#limits">Honest limits</a>
          <a href="#contracts">Contracts and source</a>
          <a href="#faq">Questions</a>
        </nav>

        <div className="docs-body">
          <section id="rules" className="docs-section" aria-labelledby="rules-heading">
            <div className="docs-section-head">
              <span className="serial">01 · Rules</span>
              <h2 id="rules-heading">The vault rules</h2>
            </div>
            <p className="lede">
              These are the rules the contract enforces, not a policy that an operator can change.
            </p>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Rent never sits in the vault</span><span className="value">Forwarded in the same transaction</span></div>
              <div className="ledger-row"><span className="label">A period settles once</span><span className="value">Paid, or covered from reserve</span></div>
              <div className="ledger-row"><span className="label">The reserve has a target</span><span className="value">1× to 3× monthly rent</span></div>
              <div className="ledger-row"><span className="label">Missed rent waits for grace</span><span className="value">Then the landlord may claim</span></div>
              <div className="ledger-row"><span className="label">A claim starts a cure window</span><span className="value">The tenant may top up</span></div>
              <div className="ledger-row"><span className="label">Deductions are itemised</span><span className="value">A hash commits to the list</span></div>
              <div className="ledger-row"><span className="label">Silence has a deadline</span><span className="value">Then anyone may finalise</span></div>
              <div className="ledger-row"><span className="label">A closed lease holds zero</span><span className="value">No residual balance</span></div>
            </div>
            <p className="small muted">
              Every action that moves money names an exact amount. The relay checks that amount against live lease
              state before it submits anything. It never relays an arbitrary transfer.
            </p>
          </section>

          <section id="moveout" className="docs-section" aria-labelledby="moveout-heading">
            <div className="docs-section-head">
              <span className="serial">02 · Ending a lease</span>
              <h2 id="moveout-heading">Move-out and disputes</h2>
            </div>
            <p className="lede">
              The landlord starts move-out and proposes itemised deductions against the reserve. The tenant can accept,
              or counter with a lower amount. If the tenant counters, the uncontested part is released immediately and
              only the difference stays in the vault.
            </p>
            <p className="lede">
              If the tenant stays silent past the response window, the proposal becomes final. If the landlord stays
              silent after move-out, the tenant can release the reserve. If the two sides still disagree after the hard
              timeout, the disputed amount is split equally. Every one of these steps is permissionless: the keeper is
              a convenience, not a gatekeeper.
            </p>
          </section>

          <section id="limits" className="docs-section" aria-labelledby="limits-heading">
            <div className="docs-section-head">
              <span className="serial">03 · What it is not</span>
              <h2 id="limits-heading">Honest limits</h2>
            </div>
            <div className="notice warn">
              <p><strong>Not audited.</strong> This is testnet software written for a builder challenge. Do not use it with real money.</p>
            </div>
            <div id="wallet-signing" className="stack">
              <h3>What wallet sign-in does</h3>
              <p className="small muted">Sign-in asks for a message that proves you control the connected wallet. It names this site and Aevum Testnet (44005). It does not send a transaction, approve a token, or move funds. Paying test tUSD8 requires a separate signature for the specific amount.</p>
               <p className="small muted">Rentave never asks for your recovery phrase or wallet private key. If your wallet displays a security warning, cancel the request. You can <Link href="/app#try-demo">try the guided demo without a wallet</Link>.</p>
            </div>
            <ul className="docs-list">
              <li>Rent, reserves and settlements use tUSD8 on Aevum Testnet. Naira prices on the homepage are illustrative; Rentave does not convert currencies or transfer naira.</li>
              <li>The reserve is a predefined buffer against a missed month, not insurance; it cannot guarantee every unpaid month is recovered.</li>
              <li>Signed-in lease parties can download supporting files when they match the on-chain record. Test evidence expires after 90 days. A matching hash proves integrity, not that the damage happened. Do not upload real tenant data.</li>
              <li>The contract has no admin key, no upgrade path and no pause switch. A bug cannot be patched in place.</li>
              <li>Tokens sent directly to the vault by mistake are not recoverable. There is deliberately no rescue function.</li>
              <li>At natural expiry the landlord must start move-out. The tenant cannot start that clock alone.</li>
              <li>The demo replays a recorded live lease. It is not a fresh on-chain lease each time you open the page.</li>
              <li>Explorer source verification was not attempted. The exact source commit and addresses are published instead.</li>
            </ul>
          </section>

          <section id="contracts" className="docs-section" aria-labelledby="contracts-heading">
            <div className="docs-section-head">
              <span className="serial">04 · On chain</span>
              <h2 id="contracts-heading">Contracts and source</h2>
            </div>
            <div className="docs-contracts">
              {CONTRACTS.map((contract) => (
                <div className="docs-contract" key={contract.name}>
                  <div className="docs-contract-head">
                    <strong>{contract.name}</strong>
                    <a className="tiny" href={`${explorer}/address/${contract.address}`} target="_blank" rel="noreferrer">View in explorer</a>
                  </div>
                  <span className="mono tiny">{contract.address}</span>
                  <span className="tiny muted">{contract.foot}</span>
                </div>
              ))}
            </div>
            <p className="small muted">
              Chain 44005. Solidity 0.8.24, Shanghai EVM, OpenZeppelin Contracts 5.1.0. Source is in the repository under
              <span className="mono"> contracts/</span>. The on-chain evidence file records the exact deployed commit and
              every lifecycle receipt.
            </p>
          </section>

          <section id="faq" className="docs-section" aria-labelledby="faq-heading">
            <div className="docs-section-head">
              <span className="serial">05 · Questions</span>
              <h2 id="faq-heading">Questions</h2>
            </div>
            <div className="faq">
              <details className="faq-item">
                <summary>Do I need gas?</summary>
                <div className="faq-body">No. The tenant signs a payment authorisation or an action request. The relayer pays the network fee. The landlord does the same for their actions.</div>
              </details>
              <details className="faq-item">
                <summary>Where does the reserve live?</summary>
                <div className="faq-body">In the LeaseVault contract, not in a wallet. The lease page shows the exact amount held and the target. A closed lease holds zero.</div>
              </details>
              <details className="faq-item">
                <summary>What happens if the landlord does not return the reserve?</summary>
                <div className="faq-body">The tenant can release the reserve if the landlord stays silent after move-out. If there is a dispute, the hard timeout splits the disputed amount equally.</div>
              </details>
              <details className="faq-item">
                <summary>Can the operator change the rules?</summary>
                <div className="faq-body">No. There is no owner, proxy or pause function. A new version would need a new deployment and a new lease.</div>
              </details>
              <details className="faq-item">
                <summary>What is the invite key?</summary>
                <div className="faq-body">A key for one invitation. It travels after the # in the link and never reaches the server. A signed-in landlord can copy an unused invite again from the same browser. A normal lease page link can’t be used to claim the lease.</div>
              </details>
            </div>
          </section>

          <div className="wizard-foot">
            <Link className="button" href="/app">Open the app</Link>
            <Link className="button secondary" href="/app#try-demo">Try the lease walkthrough</Link>
            <span className="foot-hint">Testnet software, not audited. Test tokens only.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
