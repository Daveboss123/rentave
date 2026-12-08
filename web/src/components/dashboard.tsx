"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { readChainTime, readLease, readLeaseIds, readPeriods, readTokenBalance, type Lease, type PeriodView } from "@/lib/chain";
import { formatDate, formatUsd, shortAddress } from "@/lib/format";
import { nextAction, roleOf, statusLabel, statusTone, type NextAction, type Role } from "@/lib/lease-view";
import { useSession } from "@/lib/session";
import { useWallet } from "@/lib/wallet";
import { LoadingBlock, StatusChip } from "./lease-parts";

type Row = { id: bigint; lease: Lease; periods: PeriodView[]; action: NextAction; role: Role };
type State = { loading: boolean; error: string | null; rows: Row[]; now: bigint; balance: bigint | null };

export function Dashboard() {
  const wallet = useWallet();
  const session = useSession();
  const [state, setState] = useState<State>({ loading: false, error: null, rows: [], now: 0n, balance: null });

  const load = useCallback(async () => {
    if (!wallet.address) { setState({ loading: false, error: null, rows: [], now: 0n, balance: null }); return; }
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const [{ now }, balance, ids] = await Promise.all([readChainTime(), readTokenBalance(wallet.address), readLeaseIds(wallet.address)]);
      const rows = await Promise.all(ids.map(async (id) => {
        const lease = await readLease(id);
        const periods = await readPeriods(id, lease, now);
        const role = roleOf(lease, wallet.address);
        return { id, lease, periods, role, action: nextAction(lease, id, role, periods, now) };
      }));
      setState({ loading: false, error: null, rows, now, balance });
    } catch (cause) {
      setState((current) => ({ ...current, loading: false, error: cause instanceof Error ? cause.message : "The leases could not be loaded." }));
    }
  }, [wallet.address]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!wallet.address) return;
    const timer = setInterval(() => void load(), 25_000);
    return () => clearInterval(timer);
  }, [load, wallet.address]);

  if (!wallet.address) {
    return (
      <div className="empty">
        <h2>Connect a wallet to see your leases.</h2>
        <p className="muted">Use a standard browser wallet on Aevum Testnet. Tenants do not need tQDAY for rent or deposits.</p>
        <div className="row">
          <button className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>{wallet.busy ? "Connecting…" : "Connect wallet"}</button>
          <Link className="button secondary" href="/demo">See the recorded run</Link>
        </div>
        {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <div className="between">
        <div className="stack" style={{ gap: 4 }}>
          <span className="serial">Wallet {shortAddress(wallet.address)}</span>
          <h1 style={{ fontSize: "clamp(2.1rem, 4.5vw, 3.4rem)" }}>Your leases</h1>
        </div>
        <div className="row">
          <Link className="button" href="/app/leases/new">New lease</Link>
          <Link className="button secondary" href="/app/settings">Settings</Link>
          <button className="button secondary" onClick={() => void load()} disabled={state.loading}>{state.loading ? "Refreshing…" : "Refresh"}</button>
        </div>
      </div>

      <div className="between small muted">
        <span>Testnet wallet · {state.balance !== null ? `${formatUsd(state.balance)} tUSD8` : "balance loading"}</span>
        <span>{state.now ? `Chain time ${formatDate(state.now)}` : "Reading Aevum…"}</span>
      </div>

      {session.address !== wallet.address && !session.loading && (
        <div className="notice">
          <div className="between">
            <span>Sign in once to save lease documents and share a rent record. Reading the chain does not need a sign-in.</span>
            <button className="button secondary small" onClick={() => void session.signIn().catch(() => undefined)}>Sign in</button>
          </div>
        </div>
      )}
      {session.error && <div className="error-box" role="alert">{session.error}</div>}
      {state.error && <div className="error-box" role="alert"><p>{state.error}</p><button className="button secondary small" style={{ marginTop: 10 }} onClick={() => void load()}>Try again</button></div>}
      {state.loading && !state.rows.length && <LoadingBlock lines={4} />}

      {!state.loading && !state.error && !state.rows.length && (
        <div className="empty">
          <h2>No leases for this wallet yet.</h2>
          <p className="muted">A landlord can create one here. A tenant joins through an invitation link from their landlord.</p>
          <div className="row">
            <Link className="button" href="/app/leases/new">Create a lease</Link>
            <Link className="button secondary" href="/demo">See a completed lease</Link>
          </div>
        </div>
      )}

      {!!state.rows.length && (
        <div className="lease-list">
          {state.rows.map(({ id, lease, action, role }) => (
            <div className="lease-row" key={id.toString()}>
              <div className="stack" style={{ gap: 6 }}>
                <div className="row" style={{ gap: 10 }}>
                  <Link href={`/app/leases/${id}`}><h3>Lease RV-{id.toString().padStart(4, "0")}</h3></Link>
                  <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
                  <span className="small muted">{role === "landlord" ? "Landlord" : role === "tenant" ? "Tenant" : "Observer"}</span>
                </div>
                <p>{action.title} · {action.description}</p>
                <p className="mono tiny">Rent {formatUsd(lease.rent)} · reserve {formatUsd(lease.reserveHeld)} of {formatUsd(lease.reserveTarget)}</p>
              </div>
              <div className="stack" style={{ justifyItems: "end", gap: 8 }}>
                <StatusChip tone={action.tone}>{action.label}</StatusChip>
                {action.href && <Link className="button small" href={action.href}>{action.cta ?? "Open"}</Link>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
