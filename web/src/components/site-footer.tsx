import Link from "next/link";
import { aevumDeployment } from "@aevum-kit/aevum";

const explorer = "https://explorer-test.qday.info";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-grid">
          <div className="footer-brand">
            <p className="wordmark" style={{ color: "var(--ink-inverse)", fontSize: "1.3rem" }}>Rentave</p>
            <p>
              Monthly rent. Protected reserves. Verifiable rental history. The reserve is a predefined buffer against a
              missed month, not insurance, and it sits in a contract with no admin key, no upgrade path and no pause switch.
            </p>
            <p className="footer-status">Built on Aevum Testnet · test tokens only</p>
          </div>

          <div className="footer-col">
            <p className="footer-heading">Product</p>
            <Link href="/#how">How it works</Link>
            <Link href="/#landlords">For landlords</Link>
            <Link href="/#tenants">For tenants</Link>
            <Link href="/app">Open the app</Link>
            <Link href="/demo">Recorded demo</Link>
          </div>

          <div className="footer-col">
            <p className="footer-heading">Resources</p>
            <Link href="/docs">Read the rules</Link>
            <Link href="/docs#rules">The vault rules</Link>
            <Link href="/docs#limits">Honest limits</Link>
            <Link href="/docs#questions">Questions</Link>
            <Link href="/docs#contracts">Contracts and source</Link>
          </div>

          <div className="footer-col">
            <p className="footer-heading">Contracts</p>
            <a href={`${explorer}/address/${aevumDeployment.vault.address}`} target="_blank" rel="noreferrer">Lease vault</a>
            <a href={`${explorer}/address/${aevumDeployment.forwarder.address}`} target="_blank" rel="noreferrer">ERC-2771 forwarder</a>
            <a href={`${explorer}/token/${aevumDeployment.token}`} target="_blank" rel="noreferrer">tUSD8 token</a>
            <p className="mono tiny" style={{ marginTop: 8 }}>Chain 44005</p>
          </div>
        </div>

        <p className="footer-legal">
          Unaudited testnet software. Not legal or financial advice. Test tokens have no value. Rentave is built
          for the Aevum Builder Challenge; it is not a regulated tenancy-deposit scheme. The on-chain terms hash and
          the contract are the source of truth.
        </p>

        <div className="footer-bottom">
          <span>Rentave · Aevum Testnet · 2026</span>
          <span>Solidity 0.8.24 · Shanghai EVM · OpenZeppelin 5.1.0</span>
        </div>

        <p className="footer-wordmark" aria-hidden="true">Rentave</p>
      </div>
    </footer>
  );
}
