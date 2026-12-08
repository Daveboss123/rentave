"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Hash } from "viem";
import { readReceipt } from "@/lib/chain";
import { formatDateTime, formatTusd8, shortAddress } from "@/lib/format";
import { CopyButton } from "./copy-button";
import { ErrorBlock, LoadingBlock, StatusChip } from "./lease-parts";

type Loaded = Awaited<ReturnType<typeof readReceipt>>;

const TITLES: Record<string, string> = {
  LeaseCreated: "Lease created",
  LeaseCancelled: "Lease cancelled",
  LeaseAccepted: "Lease accepted and funded",
  RentPaid: "Rent paid",
  RentClaimedFromReserve: "Rent claimed from the reserve",
  ReserveToppedUp: "Reserve topped up",
  DefaultTerminated: "Lease ended for default",
  MoveOutStarted: "Move-out started",
  DeductionsProposed: "Deductions proposed",
  DeductionsDisputed: "Deductions countered",
  SplitProposed: "Split proposed",
  SplitAgreed: "Split agreed",
  SettlementFinalized: "Settlement finalised",
  ReserveReleased: "Reserve returned",
  Transfer: "Token transfer",
  Approval: "Token approval",
};

const LABELS: Record<string, string> = {
  leaseId: "Lease",
  period: "Period",
  landlord: "Landlord",
  tenant: "Tenant",
  payout: "Paid to",
  inviteSigner: "Invited by",
  sponsor: "Invited by",
  rent: "Monthly rent",
  reserveTarget: "Reserve target",
  reserveHeld: "Reserve held",
  termsHash: "Terms fingerprint",
  amount: "Amount",
  value: "Amount",
  start: "Starts",
  moveOutAt: "Move-out started",
  checklistHash: "Checklist fingerprint",
  respondBy: "Respond by",
  itemsHash: "Items fingerprint",
  cureDeadline: "Top-up deadline",
  landlordPaid: "Landlord received",
  tenantReturned: "Tenant returned",
  contested: "Held in dispute",
  counterItemsHash: "Counter fingerprint",
  hardDeadline: "Dispute deadline",
  proposer: "Proposed by",
  landlordShare: "Landlord share",
  tenantShare: "Tenant share",
  confirmedBy: "Confirmed by",
  resolution: "Resolution",
  from: "From",
  to: "To",
};

const MONEY = new Set([
  "rent", "reserveTarget", "reserveHeld", "amount", "value", "landlordPaid", "tenantReturned",
  "contested", "landlordShare", "tenantShare", "concededAmount", "tenantConceded",
]);
const TIME = new Set(["start", "moveOutAt", "respondBy", "cureDeadline", "hardDeadline"]);
const ADDRESS = new Set(["landlord", "tenant", "payout", "inviteSigner", "sponsor", "proposer", "confirmedBy", "from", "to"]);
const HASH = new Set(["termsHash", "itemsHash", "checklistHash", "counterItemsHash"]);
const RESOLUTIONS = ["No deductions", "Accepted", "Tenant silent", "Agreed split", "Dispute timeout", "Landlord silent"];

function eventName(event: { eventName?: string }) {
  return event.eventName ?? "Event";
}

function shortHash(value: string) {
  return value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-6)}` : value;
}

function readable(key: string, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const numeric = typeof value === "bigint" ? value
    : typeof value === "number" ? BigInt(value)
    : typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : null;
  if (key === "leaseId" && numeric !== null) return `RA-${numeric.toString().padStart(4, "0")}`;
  if (key === "period" && numeric !== null) return `Period ${Number(numeric) + 1}`;
  if (MONEY.has(key) && numeric !== null) return formatTusd8(numeric);
  if (TIME.has(key) && numeric !== null) return formatDateTime(numeric);
  if (typeof value !== "string") return String(value);
  if (value === "0x0000000000000000000000000000000000000000") return "None yet";
  if (ADDRESS.has(key)) return shortAddress(value as `0x${string}`);
  if (HASH.has(key)) return shortHash(value);
  if (key === "resolution") return RESOLUTIONS[Number(value)] ?? String(value);
  return value;
}

export function ReceiptView({ hash }: { hash: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
      setError("That transaction hash is not valid.");
      setLoading(false);
      return;
    }
    readReceipt(hash as Hash).then((value) => {
      if (active) { setLoaded(value); setLoading(false); }
    }).catch(() => {
      if (active) { setError("That receipt could not be read from Aevum. Check the hash and try again."); setLoading(false); }
    });
    return () => { active = false; };
  }, [hash]);

  if (loading) {
    return (
      <div className="stack-lg" aria-busy="true">
        <header className="page-head">
          <div>
            <span className="serial">Receipt</span>
            <h1 className="page-title">Reading the transaction…</h1>
          </div>
        </header>
        <span className="sr-only">Reading the transaction…</span>
        <LoadingBlock lines={6} />
      </div>
    );
  }

  if (error || !loaded) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Receipt</span>
            <h1 className="page-title">This receipt cannot be shown.</h1>
          </div>
          <div className="page-head-actions">
            <Link className="button secondary small" href="/app">All leases</Link>
          </div>
        </header>
        <ErrorBlock message={error ?? "That receipt could not be read."} />
        <p className="lede">Open the receipt from the lease room, or paste a full transaction hash into the address bar.</p>
      </div>
    );
  }

  const { receipt, transaction, block, events } = loaded;
  const success = receipt.status === "success";
  const explorer = `https://explorer-test.qday.info/tx/${receipt.transactionHash}`;
  const lead = events.length ? TITLES[eventName(events[0])] ?? eventName(events[0]) : success ? "Network transaction" : "Reverted transaction";

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">Receipt · Aevum Testnet</span>
          <h1 className="page-title">{success ? "This transaction succeeded." : "This transaction failed."}</h1>
        </div>
        <div className="page-head-actions">
          <StatusChip tone={success ? "paid" : "late"}>{success ? "Confirmed" : "Reverted"}</StatusChip>
          <Link className="button secondary small" href="/app">All leases</Link>
        </div>
      </header>

      <div className="receipt-layout">
        <section className="receipt-sheet" aria-labelledby="sheet-heading">
          <div className="receipt-sheet-head">
            <div className="stack" style={{ gap: 2 }}>
              <span className="serial" id="sheet-heading">Transaction receipt</span>
              <span className="receipt-sheet-title">{lead}</span>
            </div>
            <span className={success ? "stamp" : "stamp reverted"}>{success ? "Confirmed" : "Reverted"}</span>
          </div>

          <div className="receipt">
            <div className="receipt-row"><span>Transaction</span><span className="mono tiny">{receipt.transactionHash}</span></div>
            <div className="receipt-row"><span>Block</span><span className="mono">#{receipt.blockNumber.toString()} · {formatDateTime(block.timestamp)}</span></div>
            <div className="receipt-row"><span>From</span><span className="mono">{shortAddress(transaction.from)}</span></div>
            <div className="receipt-row"><span>To</span><span className="mono">{transaction.to ? shortAddress(transaction.to) : "Contract creation"}</span></div>
            <div className="receipt-row"><span>Type</span><span>{transaction.type === "legacy" ? "Legacy (type 0)" : transaction.type}</span></div>
            <div className="receipt-row"><span>Gas used</span><span className="mono">{receipt.gasUsed.toString()}</span></div>
            <div className="receipt-row"><span>Status</span><span>{success ? "Success" : "Reverted"}</span></div>
          </div>

          <p className="tiny muted">Testnet software, not audited. Test tokens only; no real money moved.</p>
        </section>

        <section className="receipt-events" aria-labelledby="events-heading">
          <h2 id="events-heading">What moved</h2>
          {!events.length ? (
            <div className="empty"><p>No lease or token events were emitted by this transaction.</p></div>
          ) : (
            <div className="stack" style={{ gap: "var(--space-4)" }}>
              {events.map((event, index) => {
                const name = eventName(event);
                const args = "args" in event && event.args && typeof event.args === "object" ? event.args as Record<string, unknown> : {};
                const rows = Object.entries(args)
                  .map(([key, value]) => [LABELS[key] ?? key, readable(key, value)] as const)
                  .filter(([, value]) => value !== null && value !== "");
                return (
                  <article className="event-card" key={index}>
                    <div className="event-head">
                      <span className="event-title">{TITLES[name] ?? name}</span>
                      <span className="event-meta">{name}</span>
                    </div>
                    {rows.length > 0 ? (
                      <div className="ledger">
                        {rows.map(([label, value]) => (
                          <div className="ledger-row" key={label}><span className="label">{label}</span><span className="value">{value}</span></div>
                        ))}
                      </div>
                    ) : (
                      <p className="small muted">No parameters were recorded.</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="wizard-foot">
        <a className="button" href={explorer} target="_blank" rel="noreferrer">Open in the Aevum Explorer</a>
        <CopyButton value={receipt.transactionHash} label="Copy transaction hash" />
        <button className="button secondary" type="button" onClick={() => window.print()}>Print this receipt</button>
        <Link className="button ghost" href="/app">Back to leases</Link>
      </div>
    </div>
  );
}
