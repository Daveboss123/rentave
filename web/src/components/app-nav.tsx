"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  {
    href: "/app",
    label: "Leases",
    match: (path: string) => path === "/app" || (path.startsWith("/app/leases/") && path !== "/app/leases/new") || path.startsWith("/app/receipts/"),
  },
  { href: "/app/leases/new", label: "New lease", match: (path: string) => path === "/app/leases/new" },
  { href: "/app/settings", label: "Settings", match: (path: string) => path === "/app/settings" },
];

export function AppNav() {
  const pathname = usePathname() ?? "/app";

  return (
    <nav className="app-nav" aria-label="Lease workspace">
      <div className="shell app-nav-inner">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} data-active={active}>
              {item.label}
            </Link>
          );
        })}
        <span className="app-nav-note">Aevum Testnet · 44005</span>
      </div>
    </nav>
  );
}
