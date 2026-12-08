"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { payRent, topUpReserve } from "@/lib/actions";
import { readTokenBalance } from "@/lib/chain";
import { formatDate, formatDateTime, formatUsd, parseUsd } from "@/lib/format";
import { useLeaseData } from "@/lib/use-lease";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { ErrorBlock, LoadingBlock, StatusChip } from "./lease-parts";

export function PayRent({ id, period: periodParam, topup }: { id: string; period?: string; topup: boolean }) {
  const wallet = useWallet();
  const leaseId = /^[1-9]\d{0,17}$/.test(id) ? BigInt(id) : null;
  const { data, loading, error: loadError, reload } = useLeaseData(leaseId);
  const [period, setPeriod] = useState<number | null>(null);
  const [topUp, setTopUp] = useState("");
  const [balance, setBalance] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  const lease = data?.lease ?? null;
  const tenant = Boolean(lease && wallet.address && lease.tenant.toLowerCase() === wallet.address.toLowerCase());
  const signer = wallet.address ? { address: wallet.address, signTypedData: wallet.signTypedData } : null;
  const deficit = lease ? BigInt(lease.reserveTarget) - BigInt(lease.reserveHeld) : 0n;
  const unsettled = useMemo(() => (data?.periods ?? []).filter((item) => item.state !== "paid" && item.state !== "covered"), [data?.periods]);

  useEffect(() => {
    if (!data) return;
    if (topup) { setTopUp(formatUsd(BigInt(data.lease.reserveTarget) - BigInt(data.lease.reserveHeld)).replace("$", "").replace(/,/g, "")); return; }
    const fromQuery = periodParam && /^\d{1,2}$/.test(periodParam) ? Number(periodParam) : null;
    const candidate = fromQuery !== null && fromQuery >= 0 && fromQuery < data.lease.numPeriods ? fromQuery : unsettled[0]?.period ?? null;
    setPeriod(candidate);
  }, [data, periodParam, topup, unsettled]);

  useEffect(() => {
    if (!wallet.address) { setBalance(null); return; }
    readTokenBalance(wallet.address).then(setBalance).catch(() => setBalance(null));
  }, [wallet.address, data?.now]);

  const selected = period !== null ? data?.periods[period] : undefined;
  const parsedTopUp = useMemo(() => { try { return parseUsd(topUp); } catch { return null; } }, [topUp]);
  const amount = topup ? parsedTopUp : lease?.rent ?? null;
  const tooEarly = !topup && selected && selected.period > 0 && data
    ? data.now < selected.due - BigInt(lease!.period)
    : false;
  const short = amount !== null && balance !== null ? balance < amount : false;

  async function submit() {
    if (!leaseId || !signer || !amount) return;
    setError(null);
    try {
      if (wallet.chainId !== 44005) await wallet.switchToAevum();
      if (topup) {
        if (amount <= 0n || amount > deficit) throw new Error("Enter a top-up no larger than the reserve deficit.");
        setBusy("Sign the top-up. The relayer pays the network fee.");
        const action = await topUpReserve(leaseId, amount, signer);
        setReceipt(action.hash);
      } else {
        if (period === null) throw new Error("Choose a rent period.");
        setBusy("Sign the rent payment. The relayer pays the network fee.");
        const action = await payRent(leaseId, period, signer);
        setReceipt(action.hash);
      }
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The payment did not complete.");
    } finally {
      setBusy(null);
    }
  }

  if (!leaseId) return <ErrorBlock message="That lease number is not valid." />;
  if (loading && !data) return <LoadingBlock lines={5} />;
  if (loadError || !lease || !data) return <ErrorBlock message={loadError ?? "That lease could not be read."} retry={() => void reload()} />;

  if (!wallet.address) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Pay rent · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">Connect the tenant wallet.</h1>
          </div>
        </header>
        <p className="lede">Rent is paid by the tenant&apos;s signature. You do not need a gas token.</p>
        <div className="row">
          <button className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>{wallet.busy ? "Connecting…" : "Connect wallet"}</button>
          <Link className="button ghost" href={`/app/leases/${id}`}>Back to the lease</Link>
        </div>
        {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Pay rent · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">Only the tenant can pay this rent.</h1>
          </div>
        </header>
        <p className="lede">This wallet is not the tenant on the lease. Open the lease room to see the current state.</p>
        <div className="row">
          <Link className="button" href={`/app/leases/${id}`}>Open the lease room</Link>
        </div>
      </div>
    );
  }

  if (receipt) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Payment confirmed</span>
            <h1 className="page-title">{topup ? "Reserve topped up." : "Rent paid."}</h1>
          </div>
          <div className="page-head-actions"><span className="status" data-tone="paid">Confirmed</span></div>
        </header>
        <div className="success-box" role="status">
          <p>{topup ? "The reserve is closer to its target." : "The landlord received this month's rent. The vault kept nothing."}</p>
        </div>
        <div className="row">
          <Link className="button" href={`/app/receipts/${receipt}`}>View the receipt</Link>
          <Link className="button secondary" href={`/app/leases/${id}`}>Back to the lease</Link>
        </div>
      </div>
    );
  }

  if (topup && deficit === 0n) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Reserve · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">The reserve is already full.</h1>
          </div>
        </header>
        <p className="lede">There is nothing to top up. The reserve holds {formatUsd(lease.reserveHeld)} of {formatUsd(lease.reserveTarget)}.</p>
        <div className="row">
          <Link className="button" href={`/app/leases/${id}`}>Back to the lease</Link>
        </div>
      </div>
    );
  }

  if (!topup && !unsettled.length) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Pay rent · RA-{id.padStart(4, "0")}</span>
            <h1 className="page-title">Every period is settled.</h1>
          </div>
        </header>
        <p className="lede">There is no rent left to pay on this lease.</p>
        <div className="row">
          <Link className="button" href={`/app/leases/${id}`}>Back to the lease</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">{topup ? "Top up reserve" : "Pay rent"} · RA-{id.padStart(4, "0")}</span>
          <h1 className="page-title">{topup ? "Restore the reserve." : "Pay this month's rent."}</h1>
        </div>
        <div className="page-head-actions">
          <StatusChip tone={topup ? "accent" : "due"}>{topup ? "Reserve" : "Rent"}</StatusChip>
          <Link className="button secondary small" href={`/app/leases/${id}`}>Lease room</Link>
        </div>
      </header>

      <div className="wizard">
        <div className="wizard-form">
          {!topup && (
            <section className="step-block" aria-labelledby="period-heading">
              <h2 id="period-heading">Which period?</h2>
              <div className="field">
                <label htmlFor="period">Rent period</label>
                <select id="period" value={period ?? ""} onChange={(event) => setPeriod(Number(event.target.value))}>
                  {unsettled.map((item) => (
                    <option key={item.period} value={item.period}>
                      Period {item.period + 1} · due {formatDate(item.due)} · {item.state}
                    </option>
                  ))}
                </select>
                {selected && <span className="hint">Due {formatDateTime(selected.due)}. {selected.state === "overdue" ? "This period is past its grace period." : selected.state === "due" ? "This period is due now." : "You can pay this period early."}</span>}
              </div>
            </section>
          )}

          {topup && (
            <section className="step-block" aria-labelledby="topup-heading">
              <h2 id="topup-heading">Top-up amount</h2>
              <div className="field">
                <label htmlFor="topup">Amount in tUSD8</label>
                <input id="topup" inputMode="decimal" value={topUp} onChange={(event) => setTopUp(event.target.value)} />
                <span className="hint">The deficit is {formatUsd(deficit)}. Any amount up to that is accepted.</span>
              </div>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Reserve held</span><span className="value">{formatUsd(lease.reserveHeld)}</span></div>
                <div className="ledger-row"><span className="label">Reserve target</span><span className="value">{formatUsd(lease.reserveTarget)}</span></div>
              </div>
            </section>
          )}

          <section className="action-card">
            <div className="between">
              <span className="action-label">One signature</span>
              <span className="aside-total">{amount !== null ? formatUsd(amount) : "—"}</span>
            </div>
            <h2>{topup ? "You are about to top up the reserve" : "You are about to pay rent"}</h2>
            {topup ? (
              <p>
                <strong>You are about to move {amount !== null ? formatUsd(amount) : "this amount"} into the reserve held by the vault.</strong>{" "}
                This is not rent. It stays in the vault until the lease closes, then returns to you after any agreed deductions.
              </p>
            ) : (
              <p>
                <strong>You are about to pay {amount !== null ? formatUsd(amount) : "this month's rent"} from your wallet.</strong>{" "}
                The landlord receives it in the same transaction. The vault keeps nothing.
              </p>
            )}
            {balance !== null && <p className="small muted">Your tUSD8 balance is {formatUsd(balance)}.</p>}
            {short && (
              <div className="notice warn">
                <p>This wallet does not have enough test dollars. Ask for test tokens with <span className="mono">/faucet {wallet.address}</span> in the QDay Discord, then refresh.</p>
                <div className="row" style={{ marginTop: 8 }}><CopyButton value={`/faucet ${wallet.address}`} label="Copy faucet command" /></div>
              </div>
            )}
            {tooEarly && <div className="notice warn"><p>This period cannot be paid yet. The previous period is not due.</p></div>}
            <button className="button" onClick={() => void submit()} disabled={Boolean(busy) || short || tooEarly || amount === null || amount <= 0n}>
              {busy ?? (topup ? `Top up ${amount !== null ? formatUsd(amount) : ""}` : `Pay ${amount !== null ? formatUsd(amount) : ""}`)}
            </button>
            {busy && <p className="small muted" role="status">{busy}</p>}
            {error && <div className="error-box" role="alert">{error}</div>}
          </section>

          <p className="tiny muted">Testnet software, not audited. Test tokens only; no real money moves.</p>
        </div>

        <aside className="wizard-aside" aria-label="What happens next">
          <span className="serial">What happens next</span>
          <ol className="rail-steps">
            <li><span className="n">1</span><span>Your wallet asks for one signature. No gas token is needed.</span></li>
            <li><span className="n">2</span><span>The relayer submits the payment. The exact amount is checked against the lease first.</span></li>
            <li><span className="n">3</span><span>{topup ? "The reserve is updated and the cure deadline clears when it reaches the target." : "The period is marked paid and the landlord receives the rent immediately."}</span></li>
          </ol>
          <hr className="rule" />
          <div className="ledger">
            <div className="ledger-row"><span className="label">Landlord</span><span className="value">{lease.payout.slice(0, 6)}…{lease.payout.slice(-4)}</span></div>
            <div className="ledger-row"><span className="label">Reserve held</span><span className="value">{formatUsd(lease.reserveHeld)}</span></div>
            <div className="ledger-row"><span className="label">Reserve target</span><span className="value">{formatUsd(lease.reserveTarget)}</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
