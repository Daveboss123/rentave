"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Hash } from "viem";
import { readReceipt } from "@/lib/chain";
import { formatDateTime, formatUsd, shortAddress } from "@/lib/format";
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

function eventName(event: { eventName?: string }) {
  return event.eventName ?? "Event";
}

function argText(value: unknown): string | null {
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "yes" : "no";
  return null;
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

  if (loading) return <LoadingBlock lines={6} />;
  if (error || !loaded) return <ErrorBlock message={error ?? "That receipt could not be read."} />;

  const { receipt, transaction, block, events } = loaded;
  const success = receipt.status === "success";
  const explorer = `https://explorer-test.qday.info/tx/${receipt.transactionHash}`;

  return (
    <div className="stack-lg">
      <div className="between">
        <div className="stack" style={{ gap: 4 }}>
          <span className="serial">Receipt</span>
          <h1 style={{ fontSize: "clamp(2rem, 4.5vw, 3.2rem)" }}>{success ? "This transaction succeeded." : "This transaction failed."}</h1>
        </div>
        <StatusChip tone={success ? "paid" : "late"}>{success ? "Confirmed" : "Reverted"}</StatusChip>
      </div>

      <div className="receipt">
        <div className="receipt-row"><span>Transaction</span><span className="mono tiny" style={{ overflowWrap: "anywhere" }}>{receipt.transactionHash}</span></div>
        <div className="receipt-row"><span>Block</span><span className="mono">#{receipt.blockNumber.toString()} · {formatDateTime(block.timestamp)}</span></div>
        <div className="receipt-row"><span>From</span><span className="mono">{shortAddress(transaction.from)}</span></div>
        <div className="receipt-row"><span>To</span><span className="mono">{transaction.to ? shortAddress(transaction.to) : "Contract creation"}</span></div>
        <div className="receipt-row"><span>Type</span><span>{transaction.type === "legacy" ? "Legacy (type 0)" : transaction.type}</span></div>
        <div className="receipt-row"><span>Gas used</span><span className="mono">{receipt.gasUsed.toString()}</span></div>
        <div className="receipt-row"><span>Status</span><span>{success ? "Success" : "Reverted"}</span></div>
      </div>

      <section className="stack" style={{ gap: 10 }} aria-labelledby="events-heading">
        <h2 id="events-heading" style={{ fontSize: "1.35rem" }}>What moved</h2>
        {!events.length ? (
          <div className="empty"><p>No lease or token events were emitted by this transaction.</p></div>
        ) : (
          <div className="event-list">
            {events.map((event, index) => {
              const name = eventName(event);
              const args = "args" in event && event.args && typeof event.args === "object" ? event.args as Record<string, unknown> : {};
              const rows = Object.entries(args).map(([key, value]) => [key, argText(value)] as const).filter(([, value]) => value !== null);
              return (
                <div className="event-row" key={index}>
                  <div className="stack" style={{ gap: 4 }}>
                    <span className="event-title">{TITLES[name] ?? name}</span>
                    {rows.length > 0 && (
                      <div className="stack tiny" style={{ gap: 2 }}>
                        {rows.map(([key, value]) => (
                          <span key={key} className="muted"><span className="mono">{key}</span>: {key.toLowerCase().includes("amount") && /^\d+$/.test(value!) ? formatUsd(value!) : value}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="event-meta">{name}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="row">
        <a className="button secondary" href={explorer} target="_blank" rel="noreferrer">Open in the Aevum Explorer</a>
        <CopyButton value={receipt.transactionHash} label="Copy transaction hash" />
        <button className="button secondary" type="button" onClick={() => window.print()}>Print this receipt</button>
        <Link className="button secondary" href="/app">Back to leases</Link>
      </div>
      <p className="tiny muted">Testnet software, not audited. Test tokens only; no real money moves.</p>
    </div>
  );
}
