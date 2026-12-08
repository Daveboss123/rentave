import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { BrandLogo } from "@/components/brand-logo";
import { UiIcon } from "@/components/ui-icon";
import { WalletButton } from "@/components/wallet-button";

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <div className="workspace-brand"><BrandLogo href="/app" /></div>
      <header className="workspace-header">
        <Link className="workspace-home" href="/"><UiIcon name="arrowLeft" size={16} /> Back to home</Link>
        <div className="workspace-header-actions">
          <span className="testnet-badge" title="Test tokens only. No real money moves.">Aevum Testnet</span>
          <WalletButton compact />
        </div>
      </header>
      <AppNav />
      <div className="workspace-main" id="workspace-content" tabIndex={-1}>{children}</div>
    </div>
  );
}
