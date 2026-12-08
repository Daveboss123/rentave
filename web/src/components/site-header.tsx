import Link from "next/link";
import { WalletButton } from "./wallet-button";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell">
        <Link className="wordmark" href="/">
          Rent Vault <span>RV</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          <Link href="/docs">How it works</Link>
          <Link href="/demo">Demo</Link>
          <Link href="/app">Open app</Link>
          <span className="testnet-badge" title="Test tokens only. No real money moves.">
            Testnet
          </span>
          <WalletButton compact />
        </nav>
      </div>
    </header>
  );
}
