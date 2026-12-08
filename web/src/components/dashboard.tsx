"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { readChainTime, readLease, readLeaseIds, readPeriods, readTokenBalance, type Lease, type PeriodView } from "@/lib/chain";
import { formatDate, formatUsd, shortAddress } from "@/lib/format";
import { nextAction, roleOf, statusLabel, statusTone, type NextAction, type Role } from "@/lib/lease-view";
import { useSession } from "@/lib/session";
import { useWallet } from "@/lib/wallet";
import { StatusChip } from "./lease-parts";

type Row = { id: bigint; lease: Lease; periods: PeriodView[]; action: NextAction; role: Role };
type State = { loading: boolean; error: string | null; rows: Row[]; now: bigint; balance: bigint | null };

const roleLabel = (role: Role) => (role === "landlord" ? "Landlord" : role === "tenant" ? "Tenant" : "Observer");

function rank(row: Row) {
  if (row.action.tone === "late") return 0;
  if (row.action.tone === "due") return 1;
  if (row.action.tone === "accent") return 2;
  if (row.action.tone === "neutral") return 3;
  return row.lease.status === 1 ? 4 : 6;
}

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

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);

  if (!wallet.address) {
    return (
      <div className="shell app-page">
        <header className="page-head">
          <div><h1 className="page-title">Your leases</h1></div>
        </header>
        <div className="empty">
          <h2>Connect a wallet to see your leases.</h2>
          <p>Any standard browser wallet works on Aevum Testnet. Reading the chain is free, and tenants never need tQDAY for rent or the reserve.</p>
          <div className="row">
            <button className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>
              {wallet.busy ? "Connecting…" : "Connect wallet"}
            </button>
            <Link className="button secondary" href="/demo">See the recorded run</Link>
          </div>
          {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
        </div>
      </div>
    );
  }

  const rows = [...state.rows].sort((a, b) => rank(a) - rank(b) || a.lease.status - b.lease.status);
  const active = state.rows.filter((row) => row.lease.status === 1);
  const monthly = active.reduce((total, row) => total + BigInt(row.lease.rent), 0n);
  const held = active.reduce((total, row) => total + BigInt(row.lease.reserveHeld), 0n);
  const target = active.reduce((total, row) => total + BigInt(row.lease.reserveTarget), 0n);
  const nextDue = active
    .flatMap((row) => row.periods.filter((period) => period.state === "due" || period.state === "overdue" || period.state === "upcoming"))
    .sort((a, b) => Number(a.due - b.due))[0] ?? null;

  return (
    <div className="shell app-page">
      <header className="page-head">
        <div><h1 className="page-title">Your leases</h1></div>
        <div className="page-head-actions">
          <Link className="button secondary" href="/app/settings">Settings</Link>
          <Link className="button" href="/app/leases/new">New lease</Link>
        </div>
      </header>

      <div className="dash-meta">
        <span className="mono tiny">Wallet {shortAddress(wallet.address)}</span>
        <span className="mono tiny">Balance {state.balance !== null ? `${formatUsd(state.balance)} tUSD8` : "—"}</span>
        <span className="mono tiny">{state.now ? `Chain time ${formatDate(state.now)}` : "Reading Aevum…"}</span>
        <button className="button ghost small" onClick={() => void load()} disabled={state.loading}>
          {state.loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {session.address !== wallet.address && !session.loading && (
        <div className="notice" style={{ marginTop: "var(--space-4)" }}>
          <div className="between">
            <span>Sign in once to save lease documents and share a rent record. Reading the chain does not need a sign-in.</span>
            <button className="button secondary small" onClick={() => void session.signIn().catch(() => undefined)}>Sign in</button>
          </div>
        </div>
      )}
      {session.error && <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}>{session.error}</div>}
      {state.error && (
        <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}>
          <p>{state.error}</p>
          <button className="button secondary small" style={{ marginTop: 10 }} onClick={() => void load()}>Try again</button>
        </div>
      )}

      {!!active.length && (
        <div className="stat-strip" style={{ marginTop: "var(--space-5)" }}>
          <div className="stat"><span className="stat-label">Active leases</span><span className="stat-value">{active.length}</span></div>
          <div className="stat"><span className="stat-label">Monthly rent</span><span className="stat-value">{formatUsd(monthly)}</span></div>
          <div className="stat"><span className="stat-label">Reserve held</span><span className="stat-value">{formatUsd(held)}<span className="stat-sub"> of {formatUsd(target)}</span></span></div>
          <div className="stat"><span className="stat-label">Next rent</span><span className="stat-value">{nextDue ? formatDate(nextDue.due) : "None due"}</span></div>
        </div>
      )}

      {state.loading && !state.rows.length && (
        <div className="stack" aria-busy="true" aria-live="polite" style={{ marginTop: "var(--space-6)" }}>
          <span className="sr-only">Loading your leases…</span>
          {[0, 1, 2].map((key) => <div className="skeleton" key={key} style={{ height: 108 }} />)}
        </div>
      )}

      {!state.loading && !state.error && !state.rows.length && (
        <div className="empty" style={{ marginTop: "var(--space-6)" }}>
          <h2>No leases for this wallet yet.</h2>
          <p>A landlord can write one here. A tenant joins through the invitation link their landlord sends.</p>
          <div className="row">
            <Link className="button" href="/app/leases/new">Create a lease</Link>
            <Link className="button secondary" href="/demo">See a completed lease</Link>
          </div>
        </div>
      )}

      {!!rows.length && (
        <div className="queue" aria-label="Lease work queue">
          <div className="queue-head" aria-hidden="true"><span>Lease</span><span>Next action</span></div>
          {rows.map(({ id, lease, periods, action, role }) => {
            const paid = periods.filter((period) => period.state === "paid" || period.state === "covered").length;
            const settled = lease.status === 4 || lease.status === 5;
            return (
              <article className="queue-item" key={id.toString()}>
                <div className="queue-main">
                  <div className="queue-top">
                    <h2 className="queue-title"><Link href={`/app/leases/${id}`}>Lease RV-{id.toString().padStart(4, "0")}</Link></h2>
                    <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
                    <span className="badge">{roleLabel(role)}</span>
                  </div>
                  <p className="queue-action"><span className="queue-label">{action.label}</span>{action.title}</p>
                  <p className="queue-desc">{action.description}</p>
                  <p className="queue-meta mono">
                    <span>Rent {formatUsd(lease.rent)}</span>
                    <span>Reserve {formatUsd(lease.reserveHeld)} of {formatUsd(lease.reserveTarget)}</span>
                    <span>{paid} of {lease.numPeriods} paid</span>
                  </p>
                </div>
                <div className="queue-side">
                  <Link className={settled ? "button secondary" : "button"} href={action.href ?? `/app/leases/${id}`}>
                    {action.cta ?? "Open lease"}
                  </Link>
                  {action.href && <Link className="button ghost small" href={`/app/leases/${id}`}>View lease</Link>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
