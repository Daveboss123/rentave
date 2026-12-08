import Link from "next/link";
import { aevumDeployment, TUSD8_ADDRESS } from "@aevum-kit/aevum";

const explorer = "https://explorer-test.qday.info";

export const metadata = { title: "How it works" };

export default function DocsPage() {
  return (
    <div className="shell">
      <header className="section" style={{ paddingBottom: 24 }}>
        <div className="section-head">
          <span className="serial">How Rent Vault works</span>
          <h1 style={{ fontSize: "clamp(2.4rem, 6vw, 4.6rem)" }}>A tenancy agreement with a reserve account inside it.</h1>
          <p className="lede">
            Rent Vault is a small, non-upgradeable contract on Aevum Testnet. It holds a refundable reserve, forwards
            each month&apos;s rent to the landlord, and gives both sides timed steps when a lease ends.
          </p>
        </div>
      </header>

      <div className="split">
        <aside className="aside-note" aria-label="On this page">
          <span className="serial">Contents</span>
          <p><a href="#rules">The vault rules</a></p>
          <p><a href="#moveout">Move-out and disputes</a></p>
          <p><a href="#limits">Honest limits</a></p>
          <p><a href="#contracts">Contracts and source</a></p>
          <p><a href="#faq">Questions</a></p>
        </aside>

        <div className="stack-lg">
          <section id="rules" className="stack" style={{ gap: 14 }}>
            <h2>The vault rules</h2>
            <p className="muted">These are the rules the contract enforces, not a policy that an operator can change.</p>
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

          <section id="moveout" className="stack" style={{ gap: 14 }}>
            <h2>Move-out and disputes</h2>
            <p className="muted">
              The landlord starts move-out and proposes itemised deductions against the reserve. The tenant can accept,
              or counter with a lower amount. If the tenant counters, the uncontested part is released immediately and
              only the difference stays in the vault.
            </p>
            <p className="muted">
              If the tenant stays silent past the response window, the proposal becomes final. If the landlord stays
              silent after move-out, the tenant can release the reserve. If the two sides still disagree after the hard
              timeout, the disputed amount is split equally. Every one of these steps is permissionless: the keeper is
              a convenience, not a gatekeeper.
            </p>
          </section>

          <section id="limits" className="stack" style={{ gap: 14 }}>
            <h2>Honest limits</h2>
            <div className="notice warn">
              <p><strong>Not audited.</strong> This is testnet software written for a builder challenge. Do not use it with real money.</p>
            </div>
            <ul className="stack" style={{ gap: 8, paddingLeft: 20 }}>
              <li>The token is tUSD8 on Aevum Testnet. Test tokens only; no real money moves.</li>
              <li>The contract has no admin key, no upgrade path and no pause switch. A bug cannot be patched in place.</li>
              <li>Tokens sent directly to the vault by mistake are not recoverable. There is deliberately no rescue function.</li>
              <li>At natural expiry the landlord must start move-out. The tenant cannot start that clock alone.</li>
              <li>The demo replays a recorded live lease. It is not a fresh on-chain lease each time you open the page.</li>
              <li>Explorer source verification was not attempted. The exact source commit and addresses are published instead.</li>
            </ul>
          </section>

          <section id="contracts" className="stack" style={{ gap: 14 }}>
            <h2>Contracts and source</h2>
            <div className="table-wrap">
              <table className="plain">
                <thead><tr><th>Contract</th><th>Address</th><th>Deployed at block</th></tr></thead>
                <tbody>
                  <tr><td>LeaseVault</td><td className="mono"><a href={`${explorer}/address/${aevumDeployment.vault.address}`} target="_blank" rel="noreferrer">{aevumDeployment.vault.address}</a></td><td className="money">{String(aevumDeployment.deployBlock)}</td></tr>
                  <tr><td>ERC2771Forwarder</td><td className="mono"><a href={`${explorer}/address/${aevumDeployment.forwarder.address}`} target="_blank" rel="noreferrer">{aevumDeployment.forwarder.address}</a></td><td className="money">5105126</td></tr>
                  <tr><td>tUSD8</td><td className="mono"><a href={`${explorer}/address/${TUSD8_ADDRESS}`} target="_blank" rel="noreferrer">{TUSD8_ADDRESS}</a></td><td className="money">Token</td></tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              Chain 44005. Solidity 0.8.24, Shanghai EVM, OpenZeppelin Contracts 5.1.0. Source is in the repository under
              <span className="mono"> contracts/</span>. The on-chain evidence file records the exact deployed commit and
              every lifecycle receipt.
            </p>
          </section>

          <section id="faq" className="stack" style={{ gap: 14 }}>
            <h2>Questions</h2>
            <details>
              <summary><strong>Do I need gas?</strong></summary>
              <p className="muted" style={{ marginTop: 8 }}>No. The tenant signs a payment authorisation or an action request. The relayer pays the network fee. The landlord does the same for their actions.</p>
            </details>
            <details>
              <summary><strong>Where does the reserve live?</strong></summary>
              <p className="muted" style={{ marginTop: 8 }}>In the LeaseVault contract, not in a wallet. The lease page shows the exact amount held and the target. A closed lease holds zero.</p>
            </details>
            <details>
              <summary><strong>What happens if the landlord does not return the reserve?</strong></summary>
              <p className="muted" style={{ marginTop: 8 }}>The tenant can release the reserve if the landlord stays silent after move-out. If there is a dispute, the hard timeout splits the disputed amount equally.</p>
            </details>
            <details>
              <summary><strong>Can the operator change the rules?</strong></summary>
              <p className="muted" style={{ marginTop: 8 }}>No. There is no owner, proxy or pause function. A new version would need a new deployment and a new lease.</p>
            </details>
            <details>
              <summary><strong>What is the invite key?</strong></summary>
              <p className="muted" style={{ marginTop: 8 }}>A private key created for one invitation. It stays in the URL fragment, never reaches the server, and signs a claim that is bound to the tenant&apos;s address.</p>
            </details>
          </section>

          <div className="row">
            <Link className="button" href="/app">Open the app</Link>
            <Link className="button secondary" href="/demo">See the recorded run</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
