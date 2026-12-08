"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "./brand-logo";
import { UiIcon } from "./ui-icon";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#landlords", label: "For landlords" },
  { href: "/#tenants", label: "For tenants" },
  { href: "/demo", label: "Demo" },
  { href: "/docs", label: "Docs" },
];

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === pathname;
  if (pathname === "/app" || pathname.startsWith("/app/")) return null;

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        setMenuPath(null);
        event.currentTarget.querySelector<HTMLButtonElement>(".menu-toggle")?.focus();
      }
    }}>
      <div className="shell-wide header-inner" onClick={(event) => {
        if (open && event.target instanceof Element && event.target.closest("a")) setMenuPath(null);
      }}>
        <BrandLogo />
        <nav className="site-nav" aria-label="Main">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>{link.label}</Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link className="button small nav-open" href="/app">Open app <UiIcon name="arrowUpRight" size={16} /></Link>
          <button
            className="menu-toggle"
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setMenuPath(open ? null : pathname)}
          >
            <UiIcon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>

      <nav className="mobile-menu" id="mobile-menu" aria-label="Main menu" hidden={!open}>
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} onClick={() => setMenuPath(null)}>{link.label}</Link>
        ))}
        <div className="mobile-menu-foot"><span className="testnet-badge">Aevum Testnet</span> Test tokens only</div>
      </nav>
    </header>
  );
}
