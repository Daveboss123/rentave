"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { aevumTestnet, links } from "@aevum-kit/aevum";
import { revokeShare } from "@/lib/api";
import { deployment, token } from "@/lib/chain";
import { formatDateTime, shortAddress } from "@/lib/format";
import { forgetShare, listLocalShares, type LocalShare } from "@/lib/shares";
import { useSession } from "@/lib/session";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { StatusChip } from "./lease-parts";
import { UiIcon } from "./ui-icon";

const contracts = [
  { name: "Lease vault", description: "Holds reserves and applies the lease rules.", address: deployment.vault.address, copy: "Copy vault address" },
  { name: "Trusted forwarder", description: "Submits signed lease actions on Aevum.", address: deployment.forwarder.address, copy: "Copy forwarder address" },
  { name: "tUSD8", description: "The test token for rent and reserves.", address: token, copy: "Copy token address" },
] as const;

export function Settings() {
  const wallet = useWallet();
  const session = useSession();
  const [shares, setShares] = useState<LocalShare[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { setShares(listLocalShares()); }, []);

  async function revoke(tokenValue: string) {
    setBusy(tokenValue);
    setError(null);
    setNotice(null);
    try {
      await revokeShare(tokenValue);
      forgetShare(tokenValue);
      setShares(listLocalShares());
      setNotice("The share link was revoked. It no longer opens the record.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The share link could not be revoked.");
    } finally { setBusy(null); }
  }

  function forget(tokenValue: string) {
    forgetShare(tokenValue);
    setShares(listLocalShares());
    setNotice("Removed from this browser. The link may still work until it expires or is revoked.");
  }

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">Settings</span>
          <h1 className="page-title">Your wallet, network and links.</h1>
        </div>
        <div className="page-head-actions">
          <Link className="button secondary small" href="/app">Back to leases</Link>
        </div>
      </header>

      {error && <div className="error-box" role="alert">{error}</div>}
      {notice && <div className="success-box" role="status">{notice}</div>}

      <div className="settings-grid">
        <div className="settings-column">
          <section className="step-block" aria-labelledby="wallet-heading">
            <div className="aside-head">
              <h2 id="wallet-heading">Wallet</h2>
              {wallet.address && (
                <StatusChip tone={wallet.chainId === 44005 ? "accent" : "due"}>
                  {wallet.chainId === 44005 ? "Aevum Testnet" : wallet.chainId ? `Chain ${wallet.chainId}` : "Unknown network"}
                </StatusChip>
              )}
            </div>
            {!wallet.available ? (
              <div className="notice">
                <p>No browser wallet was found. Install a wallet such as MetaMask, or open this site in a wallet browser.</p>
              </div>
            ) : wallet.address ? (
              <>
                <div className="ledger">
                  <div className="ledger-row"><span className="label">Address</span><span className="value mono">{shortAddress(wallet.address)}</span></div>
                  <div className="ledger-row"><span className="label">Full address</span><span className="value mono tiny">{wallet.address}</span></div>
                  <div className="ledger-row"><span className="label">Network</span><span className="value">{wallet.chainId === 44005 ? "Aevum Testnet" : wallet.chainId ? `Chain ${wallet.chainId}` : "Unknown"}</span></div>
                </div>
                <div className="row">
                  <CopyButton value={wallet.address} label="Copy address" />
                  {wallet.chainId !== 44005 && (
                    <button className="button" onClick={() => void wallet.switchToAevum().catch(() => undefined)}>Switch to Aevum</button>
                  )}
                  <button className="button secondary" disabled={wallet.busy} onClick={() => void wallet.switchAccount()}>{wallet.busy ? "Opening wallet…" : "Switch wallet"}</button>
                  <button className="button secondary" disabled={wallet.busy || session.signingIn} onClick={() => { wallet.disconnect(); if (session.address) void session.signOut(); }}>Disconnect wallet</button>
                </div>
                <div className="notice">
                  <p>Need test tokens? In the QDay Discord, run <span className="mono">/faucet {wallet.address}</span>. It gives 1 tQDAY and 5 tUSD8 once per account and address.</p>
                  <div className="row" style={{ marginTop: 8 }}><CopyButton value={`/faucet ${wallet.address}`} label="Copy faucet command" /></div>
                </div>
              </>
            ) : (
              <>
                <p className="lede">Connect the wallet you use for this lease. Reading the chain is free; the relayer pays gas for signed actions.</p>
                <div className="row">
                  <button className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>{wallet.busy ? "Connecting…" : "Connect wallet"}</button>
                </div>
              </>
            )}
            {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
          </section>

          <section className="step-block" aria-labelledby="session-heading">
            <div className="aside-head">
              <h2 id="session-heading">Sign-in session</h2>
              <StatusChip tone={session.signedIn ? "paid" : "neutral"}>
                {session.loading ? "Checking…" : session.signingIn ? "Signing in…" : session.signedIn ? "Signed in" : "No session for this wallet"}
              </StatusChip>
            </div>
            <p className="lede">
              A session lets the server save the encrypted lease document and create share links. It is a signed message, not a
              transaction, and it sends no money.
            </p>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Status</span><span className="value">{session.loading ? "Checking…" : session.address ? `Signed in as ${shortAddress(session.address)}` : "Not signed in"}</span></div>
            </div>
            <div className="wizard-foot">
              {(!session.address || (wallet.address && !session.signedIn)) && (
                <button className="button" disabled={!wallet.address || session.loading || session.signingIn} onClick={() => void session.signIn().catch(() => undefined)}>{session.signingIn ? "Signing in…" : "Sign in with this wallet"}</button>
              )}
              {session.address && <button className="button secondary" disabled={session.signingIn} onClick={() => void session.signOut()}>Sign out</button>}
              <span className="foot-hint">No transaction and no gas. The signature only proves the wallet to the server.</span>
            </div>
            {session.address && wallet.address && !session.signedIn && (
              <div className="notice warn"><p>The session belongs to a different wallet. Sign in with the connected wallet to replace it.</p></div>
            )}
            {session.error && <div className="error-box" role="alert">{session.error}</div>}
          </section>

          <section className="step-block" aria-labelledby="shares-heading">
            <div className="aside-head">
              <h2 id="shares-heading">Share links created in this browser</h2>
              <span className="serial" style={{ color: "var(--ink-3)" }}>Expire after 30 days</span>
            </div>
            <p className="lede">Only the tenant can revoke a rent record. Forgetting a link removes it from this browser but does not stop it working.</p>
            {!shares.length ? (
              <div className="empty"><p>No share links are remembered in this browser.</p></div>
            ) : (
              <div className="stack" style={{ gap: "var(--space-3)" }}>
                {shares.map((share) => (
                  <div className="panel-soft stack" style={{ gap: 8 }} key={share.token}>
                    <div className="between">
                      <span className="small"><strong>Lease RA-{share.leaseId.padStart(4, "0")}</strong></span>
                      <span className="tiny muted">Expires {formatDateTime(Math.floor(share.expiresAt / 1000))}</span>
                    </div>
                    <span className="mono tiny">{share.path}</span>
                    <div className="row">
                      <CopyButton value={`${window.location.origin}${share.path}`} label="Copy link" />
                      <button className="button secondary small" disabled={busy === share.token} onClick={() => void revoke(share.token)}>
                        {busy === share.token ? "Revoking…" : "Revoke"}
                      </button>
                      <button className="button ghost small" onClick={() => forget(share.token)}>Forget</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="settings-column" aria-label="Network and contracts">
          <section className="step-block" aria-labelledby="network-heading">
            <div className="aside-head">
              <h2 id="network-heading">Network</h2>
              <StatusChip tone="accent">Testnet</StatusChip>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Name</span><span className="value">{aevumTestnet.name}</span></div>
              <div className="ledger-row"><span className="label">Chain ID</span><span className="value mono">{aevumTestnet.id}</span></div>
              <div className="ledger-row"><span className="label">RPC</span><a className="value mono tiny" href={aevumTestnet.rpcUrls.default.http[0]} target="_blank" rel="noreferrer">rpc-test.qday.info</a></div>
              <div className="ledger-row"><span className="label">Explorer</span><a className="value tiny" href={links.explorer} target="_blank" rel="noreferrer">explorer-test.qday.info</a></div>
            </div>
            <p className="tiny muted">Test tokens only. No real money moves.</p>
          </section>

          <section className="step-block" aria-labelledby="contracts-heading">
            <h2 id="contracts-heading">Contracts</h2>
            <p className="small muted">Verify the addresses on the Aevum Testnet explorer.</p>
            <div className="settings-contracts">
              {contracts.map(({name, description, address, copy}) => (
                <article className="settings-contract" key={address}>
                  <div><h3>{name}</h3><p className="small muted">{description}</p></div>
                  <code className="mono tiny">{address}</code>
                  <div className="row">
                    <CopyButton value={address} label={copy} />
                    <a className="button ghost small" href={`${links.explorer}/address/${address}`} target="_blank" rel="noreferrer" aria-label={`${name} on the explorer`}>Explorer <UiIcon name="arrowUpRight" size={14} /></a>
                  </div>
                </article>
              ))}
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Deploy block</span><span className="value mono">{deployment.deployBlock.toString()}</span></div>
              <div className="ledger-row"><span className="label">Source commit</span><span className="value mono tiny">{deployment.sourceCommit?.slice(0, 12) ?? "See repository"}</span></div>
            </div>
          </section>

          <section className="step-block">
            <h2>About this build</h2>
            <p className="small muted">
              Rentave is testnet software for the Aevum Builder Challenge. It is not audited. There are no admin keys, no
              upgradeability and no pause switch. The terms are the source of truth and the vault only holds the reserve or a
              contested amount.
            </p>
            <Link className="small" href="/docs">Read how it works</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
