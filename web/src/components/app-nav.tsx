"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { UiIcon, type IconName } from "./ui-icon";

const ITEMS: { href: string; label: string; icon: IconName; match: (path: string) => boolean }[] = [
  {
    href: "/app",
    label: "Leases",
    icon: "grid",
    match: (path: string) => path === "/app" || (path.startsWith("/app/leases/") && path !== "/app/leases/new") || path.startsWith("/app/receipts/"),
  },
  { href: "/app/leases/new", label: "New lease", icon: "plus", match: (path) => path === "/app/leases/new" },
  { href: "/app/settings", label: "Settings", icon: "settings", match: (path) => path === "/app/settings" },
];

export function AppNav() {
  const pathname = usePathname() ?? "/app";
  const session = useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try { await session.signOut(); }
    finally { setSigningOut(false); }
  }

  return (
    <aside className="workspace-sidebar">
      <nav className="workspace-nav" aria-label="Lease workspace">
        <p className="workspace-nav-label">Workspace</p>
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} data-active={active}>
              <UiIcon name={item.icon} /> {item.label}
            </Link>
          );
        })}
        <p className="workspace-nav-label workspace-resources">Resources</p>
         <Link href="/app/demo" className="workspace-demo-link" aria-current={pathname === "/app/demo" ? "page" : undefined} data-active={pathname === "/app/demo"}><UiIcon name="play" /> Try demo</Link>
        <span className="workspace-mobile-note" title="Aevum Testnet. Test tokens only.">Testnet</span>
      </nav>
      <div className="workspace-sidebar-bottom">
        {session.address && <button type="button" className="workspace-sign-out" onClick={() => void signOut()} disabled={signingOut || session.signingIn}>
          <UiIcon name="logOut" /> {signingOut ? "Signing out…" : "Sign out"}
        </button>}
        <div className="workspace-sidebar-foot"><i aria-hidden="true" /><div><strong>Aevum Testnet</strong><small>Test tokens only</small></div></div>
      </div>
    </aside>
  );
}
