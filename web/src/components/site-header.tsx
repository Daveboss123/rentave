"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { WalletButton } from "./wallet-button";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#landlords", label: "For landlords" },
  { href: "/#tenants", label: "For tenants" },
  { href: "/demo", label: "Recorded demo" },
];

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const appRoute = pathname === "/app" || pathname.startsWith("/app/");
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="wordmark" href={appRoute ? "/app" : "/"} onClick={() => setOpen(false)}>
          Rent Vault <span>RV</span>
        </Link>

        <nav className="site-nav" aria-label="Main">
          {appRoute ? (
            <Link href="/docs">Docs</Link>
          ) : (
            <>
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href}>{link.label}</Link>
              ))}
              <Link href="/docs">Docs</Link>
            </>
          )}
        </nav>

        <div className="header-actions">
          <span className="testnet-badge" title="Test tokens only. No real money moves.">
            Testnet
          </span>
          {!appRoute && <Link className="button secondary small nav-open" href="/app">Open app</Link>}
          <WalletButton compact />
          <button
            className="menu-toggle"
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      {open && (
        <div className="mobile-menu" id="mobile-menu">
          {appRoute ? (
            <Link href="/docs" onClick={() => setOpen(false)}>Docs</Link>
          ) : (
            <>
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>
              ))}
              <Link href="/docs" onClick={() => setOpen(false)}>Docs</Link>
              <Link href="/app" onClick={() => setOpen(false)}>Open app</Link>
            </>
          )}
          <div className="mobile-menu-foot">
            <span className="testnet-badge" title="Test tokens only. No real money moves.">Testnet</span>
            <span className="tiny muted">Test tokens only. No real money moves.</span>
          </div>
        </div>
      )}
    </header>
  );
}
