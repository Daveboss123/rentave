"use client";

import { useEffect, useRef } from "react";
import { useWallet } from "@/lib/wallet";
import { useSession } from "@/lib/session";
import { shortAddress } from "@/lib/format";
import { UiIcon } from "./ui-icon";

export function WalletButton({ compact = false, disabled = false }: { compact?: boolean; disabled?: boolean }) {
  const wallet = useWallet();
  const session = useSession();
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const element = disclosure.current;
      if (element?.open && event.target instanceof Node && !element.contains(event.target)) element.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  if (!wallet.address) {
    return (
      <button type="button" className={`button ${compact ? "small secondary wallet-control" : ""}`} onClick={() => void wallet.connect()} disabled={disabled || wallet.busy}>
        {compact && <UiIcon name="wallet" size={16} />}
        {wallet.busy ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  return (
    <details className="wallet-menu" ref={disclosure} onKeyDown={(event) => {
      if (event.key === "Escape" && disclosure.current?.open) {
        disclosure.current.open = false;
        trigger.current?.focus();
      }
    }}>
      <summary className="wallet-identity" ref={trigger} aria-label={`Wallet options for ${shortAddress(wallet.address)}`}>
        <span className="wallet-dot" data-network={wallet.chainId === 44005 ? "aevum" : "other"} aria-hidden="true" />
        <span className="mono tiny">{shortAddress(wallet.address)}</span>
        <UiIcon name="chevronDown" size={14} />
      </summary>
      <div className="wallet-popover">
        <div className="wallet-popover-heading"><small>Connected wallet</small><span className="mono small">{shortAddress(wallet.address)}</span></div>
        <button type="button" onClick={() => void wallet.switchAccount()} disabled={disabled || wallet.busy}>
          <UiIcon name="refresh" size={16} /> {wallet.busy ? "Opening wallet…" : "Switch wallet"}
        </button>
        {wallet.chainId !== 44005 && <button type="button" onClick={() => void wallet.switchToAevum().catch(() => undefined)} disabled={disabled || wallet.busy}><UiIcon name="layers" size={16} /> Switch to Aevum</button>}
        {session.address && <button type="button" onClick={() => void session.signOut()} disabled={disabled || session.signingIn}><UiIcon name="logOut" size={16} /> Sign out</button>}
        <button type="button" onClick={() => { wallet.disconnect(); if (session.address) void session.signOut(); }} disabled={disabled || wallet.busy || session.signingIn}>
          <UiIcon name="wallet" size={16} /> Disconnect wallet
        </button>
        {wallet.error && <p className="small muted" role="status">{wallet.error}</p>}
      </div>
    </details>
  );
}
