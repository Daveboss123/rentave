import Link from "next/link";
import { aevumDeployment } from "@aevum-kit/aevum";
import { BrandLogo } from "./brand-logo";

const explorer = "https://explorer-test.qday.info";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell-wide">
        <div className="footer-grid">
          <div className="footer-brand">
            <BrandLogo wordmark />
            <p>Monthly rent. Protected reserves. Verifiable rental history.</p>
            <p className="footer-status">Built on Aevum Testnet</p>
          </div>

          <div className="footer-col">
            <p className="footer-heading">Product</p>
            <Link href="/#how">How it works</Link>
            <Link href="/#landlords">For landlords</Link>
            <Link href="/#tenants">For tenants</Link>
            <Link href="/app">Open the app</Link>
            <Link href="/app#try-demo">Try the demo in the app</Link>
          </div>

          <div className="footer-col">
            <p className="footer-heading">Resources</p>
            <Link href="/docs">Read the rules</Link>
            <Link href="/docs#rules">The vault rules</Link>
            <Link href="/docs#limits">Honest limits</Link>
            <Link href="/docs#faq">Questions</Link>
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
          Unaudited software for the Aevum Builder Challenge. Test tokens have no value. The reserve is not insurance
          or a regulated tenancy-deposit scheme. Not legal or financial advice.
        </p>

        <div className="footer-bottom">
          <span>Rentave © 2026</span>
          <a href="https://github.com/Daveboss123/rentave" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>

      </div>
    </footer>
  );
}
