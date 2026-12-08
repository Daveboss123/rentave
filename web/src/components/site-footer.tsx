import Link from "next/link";
import { aevumDeployment } from "@aevum-kit/aevum";

const explorer = "https://explorer-test.qday.info";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-grid">
        <div>
          <p className="wordmark" style={{ fontSize: "1.2rem", marginBottom: 8 }}>Rent Vault</p>
          <p>Rent and a refundable reserve, held to the same rules as the tenancy agreement.</p>
          <p style={{ marginTop: 10 }}>Testnet software. Not audited. Test tokens only.</p>
        </div>
        <div>
          <h4>Read</h4>
          <p><Link href="/docs">How it works</Link></p>
          <p><Link href="/demo">Recorded sample</Link></p>
          <p><Link href="/app">Open the app</Link></p>
        </div>
        <div>
          <h4>On Aevum</h4>
          <p>
            <a href={`${explorer}/address/${aevumDeployment.vault.address}`} target="_blank" rel="noreferrer">
              Lease vault
            </a>
          </p>
          <p>
            <a href={`${explorer}/address/${aevumDeployment.forwarder.address}`} target="_blank" rel="noreferrer">
              Forwarder
            </a>
          </p>
          <p className="mono tiny">Chain 44005 · tUSD8</p>
        </div>
      </div>
    </footer>
  );
}
