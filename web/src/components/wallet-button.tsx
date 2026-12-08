"use client";

import { useWallet } from "@/lib/wallet";
import { shortAddress } from "@/lib/format";

export function WalletButton({ compact = false }: { compact?: boolean }) {
  const wallet = useWallet();
  if (!wallet.address) {
    return (
      <button className={`button ${compact ? "small secondary" : ""}`} onClick={() => void wallet.connect()} disabled={wallet.busy}>
        {wallet.busy ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  if (wallet.chainId !== 44005) {
    return (
      <button className={`button ${compact ? "small" : ""}`} onClick={() => void wallet.switchToAevum().catch(() => undefined)}>
        Switch to Aevum
      </button>
    );
  }
  return (
    <span className="row" style={{ gap: 8 }}>
      <span className="mono tiny" title={wallet.address}>{shortAddress(wallet.address)}</span>
      {!compact && <button className="button ghost small" onClick={wallet.disconnect}>Disconnect</button>}
    </span>
  );
}
