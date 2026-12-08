"use client";

import { useWallet } from "@/lib/wallet";
import { shortAddress } from "@/lib/format";
import { UiIcon } from "./ui-icon";

export function WalletButton({ compact = false }: { compact?: boolean }) {
  const wallet = useWallet();
  if (!wallet.address) {
    return (
      <button className={`button ${compact ? "small secondary wallet-control" : ""}`} onClick={() => void wallet.connect()} disabled={wallet.busy}>
        {compact && <UiIcon name="wallet" size={16} />}
        {wallet.busy ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  if (wallet.chainId !== 44005) {
    return (
      <button className={`button ${compact ? "small wallet-control" : ""}`} onClick={() => void wallet.switchToAevum().catch(() => undefined)}>
        Switch to Aevum
      </button>
    );
  }
  return (
    <span className={compact ? "wallet-identity" : "row"}>
      {compact && <span className="wallet-dot" aria-hidden="true" />}
      <span className="mono tiny" title={wallet.address}>{shortAddress(wallet.address)}</span>
      {!compact && <button className="button ghost small" onClick={wallet.disconnect}>Disconnect</button>}
    </span>
  );
}
