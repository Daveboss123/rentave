"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import { readChainTime, readLease, readLeaseIds, readPeriods, readTokenBalance, type Lease, type PeriodView } from "@/lib/chain";
import { formatDate, formatTusd8, shortAddress } from "@/lib/format";
import { nextAction, roleOf, statusLabel, statusTone, type NextAction, type Role } from "@/lib/lease-view";
import { chainErrorMessage } from "@/lib/use-lease";
import { useSession } from "@/lib/session";
import { useWallet } from "@/lib/wallet";
import { LeasePlan } from "./lease-plan";
import { StatusChip } from "./lease-parts";
import { UiIcon } from "./ui-icon";

type Row = { id: bigint; lease: Lease; periods: PeriodView[]; action: NextAction; role: Role };
type State = { loading: boolean; error: string | null; rows: Row[]; now: bigint; balance: bigint | null };

function rank(row: Row) {
  if (row.action.tone === "late") return 0;
  if (row.action.tone === "due") return 1;
  if (row.action.tone === "accent") return 2;
  if (row.action.tone === "neutral") return 3;
  return row.lease.status === 1 ? 4 : 6;
}

export function Dashboard() {
  const wallet = useWallet();
  if (!wallet.address) {
    return (
      <div className="shell app-page dashboard">
        <header className="dashboard-heading">
          <div>
            <h1>Get started with Rentave</h1>
            <p>Set up a lease as a landlord or open one as a tenant.</p>
          </div>
        </header>

        <TryDemoEntry />

        <div className="dashboard-roles">
          <section className="dashboard-role" aria-labelledby="landlord-entry">
            <span className="dashboard-icon"><UiIcon name="home" /></span>
            <h2 id="landlord-entry">I’m a landlord</h2>
            <p>Set the rent and reserve, then send your tenant a private invitation.</p>
            <Link className="button" href="/app/leases/new">Create a lease <UiIcon name="arrowRight" size={16} /></Link>
          </section>
          <section className="dashboard-role" data-party="tenant" aria-labelledby="tenant-entry">
            <span className="dashboard-icon"><UiIcon name="document" /></span>
            <h2 id="tenant-entry">I’m a tenant</h2>
            <p>Open your landlord’s invitation to check the terms and what’s due before you sign.</p>
            <Link className="button secondary" href="/app/join">Open an invitation <UiIcon name="arrowRight" size={16} /></Link>
          </section>
        </div>

        <section className="dashboard-resume" aria-labelledby="connect-heading">
          <div>
            <h2 id="connect-heading">Already have a lease?</h2>
            <p>Connect the wallet you used to see your leases as a landlord or tenant.</p>
          </div>
          <button type="button" className="button secondary" onClick={() => void wallet.connect()} disabled={wallet.busy}>
            <UiIcon name="wallet" size={16} /> {wallet.busy ? "Connecting…" : "Connect wallet"}
          </button>
          {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
        </section>
      </div>
    );
  }
  return <ConnectedDashboard key={wallet.address.toLowerCase()} address={wallet.address} />;
}

function ConnectedDashboard({ address }: { address: Address }) {
  const session = useSession();
  const [state, setState] = useState<State>({ loading: true, error: null, rows: [], now: 0n, balance: null });
  const [showCancelled, setShowCancelled] = useState(false);
  const inFlight = useRef(false);
  const balanceRequest = useRef(0);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setState((current) => ({ ...current, loading: true, error: null }));
    const balanceAttempt = ++balanceRequest.current;
    void readTokenBalance(address).then((balance) => {
      if (balanceAttempt === balanceRequest.current) setState((current) => ({ ...current, balance }));
    }).catch(() => undefined);
    try {
      const [{ now }, ids] = await Promise.all([readChainTime(), readLeaseIds(address)]);
      const rows = await Promise.all(ids.map(async (id) => {
        const lease = await readLease(id);
        const periods = await readPeriods(id, lease, now);
        const role = roleOf(lease, address);
        return { id, lease, periods, role, action: nextAction(lease, id, role, periods, now) };
      }));
      setState((current) => ({ ...current, loading: false, error: null, rows, now }));
    } catch (cause) {
      setState((current) => ({ ...current, loading: false, error: chainErrorMessage(cause) }));
    } finally { inFlight.current = false; }
  }, [address]);

  useEffect(() => {
    const refresh = () => void load();
    refresh();
    const timer = setInterval(refresh, 25_000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [load]);

  const cancelledCount = state.rows.filter((row) => row.lease.status === 5).length;
  const rows = state.rows.filter((row) => showCancelled || row.lease.status !== 5)
    .sort((a, b) => rank(a) - rank(b) || a.lease.status - b.lease.status);
  const active = state.rows.filter((row) => row.lease.status === 1);
  const monthly = active.reduce((total, row) => total + BigInt(row.lease.rent), 0n);
  const held = active.reduce((total, row) => total + BigInt(row.lease.reserveHeld), 0n);
  const target = active.reduce((total, row) => total + BigInt(row.lease.reserveTarget), 0n);
  const nextDue = active
    .flatMap((row) => row.periods.filter((period) => period.state === "due" || period.state === "overdue" || period.state === "upcoming"))
    .sort((a, b) => Number(a.due - b.due))[0] ?? null;
  const initialLoad = !state.rows.length && (state.loading || (!state.now && !state.error));

  return (
    <div className="shell app-page dashboard">
      <DashboardHeading />

      <div className="dash-meta">
        <span><UiIcon name="wallet" size={16} /> <span className="mono">{shortAddress(address)}</span></span>
        <span>Balance <strong>{state.balance !== null ? formatTusd8(state.balance) : "—"}</strong></span>
        <span>{state.now ? `Chain time ${formatDate(state.now)}` : state.error ? "Chain unavailable" : "Reading Aevum…"}</span>
        <button className="button secondary small" onClick={() => void load()} disabled={state.loading}>
          <UiIcon name="refresh" size={16} /> {state.loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {!session.signedIn && !session.loading && (
        <div className="notice dashboard-session">
          <UiIcon name="lock" />
          <p><strong>Sign in to save documents</strong> You can view leases without signing in. This sign-in does not move funds. <Link href="/docs#wallet-signing">What you’ll sign</Link>.</p>
          <button className="button secondary small" disabled={session.signingIn} onClick={() => void session.signIn().catch(() => undefined)}>{session.signingIn ? "Signing in…" : "Sign in"}</button>
        </div>
      )}
      {session.error && <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}>{session.error}</div>}
      {state.error && (
        <div className="error-box" role="alert" style={{ marginTop: "var(--space-4)" }}>
          <p>{state.error}</p>
          <button className="button secondary small" style={{ marginTop: 10 }} onClick={() => void load()}>Try again</button>
        </div>
      )}

      {!initialLoad && !state.error && (
        <div className="stat-strip dashboard-stats" aria-label="Active lease totals">
          <div className="stat"><span className="stat-label">Active leases</span><span className="stat-value">{active.length}</span></div>
          <div className="stat"><span className="stat-label">Monthly rent</span><span className="stat-value">{formatTusd8(monthly)}</span></div>
          <div className="stat"><span className="stat-label">Reserve held</span><span className="stat-value">{formatTusd8(held)}</span><span className="stat-sub">Target: {formatTusd8(target)}</span></div>
          <div className="stat"><span className="stat-label">Next rent</span><span className="stat-value">{nextDue ? formatDate(nextDue.due) : "None due"}</span></div>
        </div>
      )}

      {initialLoad && (
        <div className="dashboard-loading" role="status">
          <span>Reading your leases from Aevum…</span>
          <div className="skeleton" aria-hidden="true" />
          <div className="skeleton" aria-hidden="true" />
        </div>
      )}

      {!initialLoad && !state.error && !state.rows.length && (
        <section className="dashboard-empty" aria-labelledby="empty-heading">
          <span className="dashboard-icon"><UiIcon name="document" /></span>
          <h2 id="empty-heading">No leases for this wallet yet</h2>
          <p>Create a lease as a landlord, or open the invitation your landlord sent you.</p>
          <Link className="button secondary" href="/app/join">Open an invitation <UiIcon name="arrowRight" size={16} /></Link>
        </section>
      )}

      {!!state.rows.length && (
        <section className="queue" aria-labelledby="queue-heading">
          <div className="queue-panel-title">
            <div><h2 id="queue-heading">Lease activity</h2><span>{rows.length} {rows.length === 1 ? "lease" : "leases"} shown</span></div>
            {cancelledCount > 0 && <button className="button secondary small" type="button" aria-controls="lease-queue-rows" onClick={() => setShowCancelled((value) => !value)}>{showCancelled ? "Hide cancelled" : `Show cancelled (${cancelledCount})`}</button>}
          </div>
          <div id="lease-queue-rows">
            {rows.length ? <div className="queue-head" aria-hidden="true"><span>Lease</span><span>Next action</span></div> : <p className="queue-empty small muted">Only cancelled leases remain. Show them to view their on-chain records.</p>}
            {rows.map(({ id, lease, periods, action, role }) => {
            const paid = periods.filter((period) => period.state === "paid" || period.state === "covered").length;
            const settled = lease.status === 4 || lease.status === 5;
            return (
              <article className="queue-item" key={id.toString()}>
                <div className="queue-main">
                  <div className="queue-top">
                    <h3 className="queue-title"><Link href={`/app/leases/${id}`}>Lease RA-{id.toString().padStart(4, "0")}</Link></h3>
                    <StatusChip tone={statusTone(lease)}>{statusLabel(lease)}</StatusChip>
                    <span className="badge">{role === "observer" ? "Observer" : `You’re the ${role}`}</span>
                  </div>
                  <p className="queue-action"><span className="queue-label">{action.label}</span>{action.title}</p>
                  <p className="queue-desc">{action.description}</p>
                  <p className="queue-meta mono">
                     <span>Rent {formatTusd8(lease.rent)}</span>
                     <span>Reserve {formatTusd8(lease.reserveHeld)} of {formatTusd8(lease.reserveTarget)}</span>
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
        </section>
      )}

      <TryDemoEntry />
    </div>
  );
}

function DashboardHeading() {
  return (
    <header className="dashboard-heading">
      <div>
        <h1>Your leases</h1>
        <p>Each lease shows whether you’re its landlord or tenant. One wallet can be both on different leases.</p>
      </div>
      <nav className="dashboard-entry-actions" aria-label="Start a lease">
        <Link className="button secondary" href="/app/join">Open an invitation</Link>
        <Link className="button gold" href="/app/leases/new"><UiIcon name="plus" size={16} /> New lease</Link>
      </nav>
    </header>
  );
}

function TryDemoEntry() {
  return (
    <section className="dashboard-demo" id="try-demo" aria-labelledby="try-demo-heading">
      <LeasePlan className="dashboard-plan" />
      <div className="dashboard-demo-content">
        <h2 id="try-demo-heading">Try both sides of a lease</h2>
        <p>Follow real Testnet transactions from first rent to move-out. About a minute, no wallet needed.</p>
      </div>
      <Link className="button gold" href="/app/demo">Try demo <UiIcon name="arrowRight" size={16} /></Link>
    </section>
  );
}
