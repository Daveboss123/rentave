"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Hex } from "viem";
import { acceptLease, inviteSignature } from "@/lib/actions";
import { getInviteEnvelope } from "@/lib/api";
import { readLease, readTokenBalance, type Lease } from "@/lib/chain";
import { chainErrorMessage } from "@/lib/use-lease";
import { formatTusd8, shortAddress } from "@/lib/format";
import { decryptDocument, parseTerms, termsHash, termsSummary, type LeaseTerms } from "@/lib/terms";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { LoadingBlock } from "./lease-parts";
import { TermsDocument } from "./terms-document";
import { WalletButton } from "./wallet-button";

type Phase = "loading" | "ready" | "settled" | "error";

export function InviteAccept({ id }: { id: string }) {
  const router = useRouter();
  const wallet = useWallet();
  const leaseId = /^[1-9]\d{0,17}$/.test(id) ? BigInt(id) : null;
  const [phase, setPhase] = useState<Phase>("loading");
  const [key, setKey] = useState<Hex | null>(null);
  const [lease, setLease] = useState<Lease | null>(null);
  const [terms, setTerms] = useState<LeaseTerms | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [funds, setFunds] = useState<{ account: string; balance: bigint | null } | null>(null);
  const [balanceRefresh, setBalanceRefresh] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Hex | null>(null);

  useEffect(() => {
    const raw = window.location.hash.replace(/^#/, "");
    const inviteKey = /^0x[0-9a-fA-F]{64}$/.test(raw) ? raw as Hex : null;
    setKey(inviteKey);
    if (!leaseId) { setError("That lease number is not valid."); setPhase("error"); return; }
    if (!inviteKey) {
      setError("This invitation link is incomplete. Ask the landlord for the full link, including the part after the #.");
      setPhase("error");
      return;
    }
    let active = true;
    void (async () => {
      try {
        const record = await readLease(leaseId);
        if (!active) return;
        setLease(record);
        if (record.status !== 0) { setPhase("settled"); return; }
        const envelope = await getInviteEnvelope(id);
        const canonical = await decryptDocument(envelope.iv, envelope.ciphertext, inviteKey);
        const parsed = parseTerms(canonical);
        if (termsHash(parsed).toLowerCase() !== record.termsHash.toLowerCase()) {
          throw new Error("The document does not match the terms recorded on Aevum. Do not accept this lease.");
        }
        if (!active) return;
        setTerms(parsed);
        setPhase("ready");
      } catch (cause) {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "The invitation could not be opened.");
        setPhase("error");
      }
    })();
    return () => { active = false; };
  }, [id, leaseId]);

  useEffect(() => {
    const account = wallet.address;
    if (!account || wallet.chainId !== 44005) return;
    let active = true;
    readTokenBalance(account)
      .then((balance) => { if (active) setFunds({ account, balance }); })
      .catch(() => { if (active) setFunds({ account, balance: null }); });
    return () => { active = false; };
  }, [wallet.address, wallet.chainId, balanceRefresh]);

  const summary = terms ? termsSummary(terms) : null;
  const currentFunds = funds?.account === wallet.address ? funds : null;
  const balance = currentFunds?.balance ?? null;
  const short = balance !== null && summary !== null ? balance < summary.dueNow : false;

  function refreshBalance() {
    setFunds(null);
    setBalanceRefresh((count) => count + 1);
  }

  async function accept() {
    if (!leaseId || !terms || !key || !wallet.address || balance === null || short || wallet.busy) return;
    setError(null);
    try {
      if (wallet.chainId !== 44005) await wallet.switchToAevum();
      const signer = { address: wallet.address, signTypedData: wallet.signTypedData };
      setBusy("Sign the invitation claim. This proves the link belongs to this wallet.");
      const claim = await inviteSignature(leaseId, wallet.address, key);
      setBusy("Sign one payment for the reserve and the first month.");
      const action = await acceptLease(leaseId, wallet.address, claim, signer);
      setDone(action.hash);
      router.push(`/app/leases/${id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lease could not be accepted.");
    } finally {
      setBusy(null);
    }
  }

  if (phase === "loading") {
    return (
      <div className="stack-lg" aria-busy="true" aria-live="polite">
        <header className="page-head">
          <div>
            <span className="serial">Invitation</span>
            <h1 className="page-title">Opening the agreement…</h1>
          </div>
        </header>
        <span className="sr-only">Opening the invitation…</span>
        <LoadingBlock lines={5} />
      </div>
    );
  }

  if (phase === "error" || !lease) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Invitation</span>
            <h1 className="page-title">This invitation cannot be opened.</h1>
          </div>
          <div className="page-head-actions">
            <Link className="button secondary small" href="/app">Open the app</Link>
          </div>
        </header>
        <div className="error-box" role="alert">{error ?? "The invitation could not be opened."}</div>
        <p className="lede">Ask the landlord to send the full invitation link again. The key after the # is needed to unlock the terms.</p>
        <div className="row">
          <Link className="button secondary" href="/app">Open the app</Link>
          <Link className="button ghost" href="/docs">How it works</Link>
        </div>
      </div>
    );
  }

  if (phase === "settled") {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Lease RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">This invitation has already been used.</h1>
          </div>
        </header>
        <p className="lede">The lease is no longer waiting for a tenant. Open the lease room to see its current state.</p>
        <div className="row">
          <Link className="button" href={`/app/leases/${id}`}>Open the lease room</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">Invitation from {shortAddress(lease.landlord)} · Lease RA-{id.padStart(4, "0")}</span>
          <h1 className="page-title">Review the agreement, then move in.</h1>
        </div>
        <div className="page-head-actions">
          <span className="verified">Verified against the chain</span>
        </div>
      </header>

      <div className="wizard invite-layout">
        <div className="wizard-form">
          {terms && <TermsDocument terms={terms} verified />}

          <details className="faq-item">
            <summary>How the reserve works</summary>
            <div className="faq-body stack" style={{ gap: 8 }}>
              <p>The reserve is held by the lease contract, not by the landlord. It is not rent, not insurance and not a guarantee that every unpaid month is recovered.</p>
              <p>If you miss a month, the landlord may claim exactly one month from the reserve after the grace period. You can top it up during the cure window.</p>
              <p>At move-out the landlord proposes itemised deductions. You can accept or counter. Silence from the landlord returns the reserve to you; silence from you accepts the proposal. A dispute locks only the contested amount.</p>
              <p>If the two sides still disagree after the dispute timeout, the contested amount is split equally.</p>
            </div>
          </details>

          <p className="tiny muted">
            Testnet software, not audited. Test tokens only; no real money moves. The invitation key stays in this link and is
            never sent to the server.
          </p>
        </div>

        <aside className="invite-side" aria-label="Acceptance">
          <div className="aside-head">
            <span className="serial">Due on acceptance</span>
            <span className="status" data-tone="accent">Waiting for you</span>
          </div>
          {summary && (
            <>
              <div className="stack" style={{ gap: 4 }}>
                <span className="aside-total">{formatTusd8(summary.dueNow)}</span>
                <span className="small muted">Reserve {formatTusd8(summary.reserve)} plus the first month {formatTusd8(summary.rent)}, which goes to the landlord.</span>
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Then each month</span><span className="value">{formatTusd8(summary.rent)}</span></div>
                <div className="ledger-row"><span className="label">Lease length</span><span className="value">{terms?.money.periods} months</span></div>
                <div className="ledger-row"><span className="label">Reserve returns</span><span className="value">At move-out</span></div>
              </div>
            </>
          )}

          <section className="action-card">
            <span className="action-label">One signature to move in</span>
            <h2>Accept and fund this lease</h2>
            {wallet.address && <div className="between"><span className="small muted">Paying from</span><WalletButton compact disabled={Boolean(busy)} /></div>}
            {!wallet.address ? (
              <>
                <p>Connect the wallet you want to rent with. You do not need a gas token; the relayer pays the network fee.</p>
                <button className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>{wallet.busy ? "Connecting…" : "Connect wallet"}</button>
                {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
              </>
            ) : wallet.chainId !== 44005 ? (
              <>
                <p>Switch this wallet to Aevum Testnet to continue.</p>
                <button className="button" onClick={() => void wallet.switchToAevum().catch(() => undefined)}>Switch to Aevum</button>
              </>
            ) : (
              <>
                <p>
                  <strong>You pay {summary ? formatTusd8(summary.dueNow) : "the amount above"} now:</strong>{" "}
                  {summary ? `${formatTusd8(summary.reserve)} to the reserve` : "the reserve"} held by the vault, and{" "}
                  {summary ? `${formatTusd8(summary.rent)} in rent` : "rent"} for the first month, which goes straight to the landlord.
                </p>
                <div className="between">
                  <span className="small muted" role="status">{balance !== null ? `Wallet balance: ${formatTusd8(balance)}`
                    : currentFunds ? "Balance unavailable" : "Checking wallet balance…"}</span>
                  <button className="button ghost small" type="button" onClick={refreshBalance} disabled={!currentFunds || Boolean(busy)}>Refresh balance</button>
                </div>
                {short && (
                  <div className="notice warn">
                    <p>This wallet needs <strong>{formatTusd8(summary!.dueNow - balance!)}</strong> more. Switch to a funded wallet, or get test tokens with <span className="mono">/faucet {wallet.address}</span> in the QDay Discord and refresh the balance.</p>
                    <div className="row" style={{ marginTop: 8 }}><CopyButton value={`/faucet ${wallet.address}`} label="Copy faucet command" /></div>
                  </div>
                )}
                <button className="button" onClick={() => void accept()} disabled={Boolean(busy) || wallet.busy || balance === null || short}>
                  {busy ?? "Accept and fund"}
                </button>
                {busy && <p className="small muted" role="status">{busy}</p>}
                {error && <div className="error-box" role="alert">{error}</div>}
                {done && <div className="success-box" role="status">Accepted. <Link href={`/app/receipts/${done}`}>View the receipt</Link>.</div>}
              </>
            )}
            {wallet.error && wallet.address && <div className="error-box" role="alert">{wallet.error}</div>}
          </section>
        </aside>
      </div>
    </div>
  );
}
