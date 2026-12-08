"use client";

import type { ReactNode } from "react";
import type { Address, Hex } from "viem";
import type { PeriodView } from "@/lib/chain";
import { formatDate, formatTusd8, shortAddress } from "@/lib/format";

export function PeriodRibbon({ periods }: { periods: PeriodView[] }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="period-ribbon" role="list" aria-label="Rent periods">
        {periods.map((item) => (
          <div className="period-mark" data-state={item.state} role="listitem" key={item.period}
            aria-label={`Period ${item.period + 1}: ${item.state}, due ${formatDate(item.due)}`}>
            <div className="period-bar" />
            <div className="period-label">P{item.period + 1}</div>
          </div>
        ))}
      </div>
      <div className="ribbon-legend" aria-hidden="true">
        <span><i className="ribbon-key" style={{ background: "var(--paid)", borderColor: "var(--paid)" }} />Paid</span>
        <span><i className="ribbon-key" style={{ borderColor: "var(--accent)", background: "repeating-linear-gradient(135deg, var(--accent) 0 2px, transparent 2px 5px)" }} />Covered by reserve</span>
        <span><i className="ribbon-key" style={{ borderStyle: "dashed" }} />Upcoming</span>
        <span><i className="ribbon-key" style={{ borderColor: "var(--late)", borderWidth: 2 }} />Overdue</span>
      </div>
    </div>
  );
}

export function ReserveGauge({ held, target }: { held: bigint; target: bigint }) {
  const max = target > 0n ? Number(target) * 1.25 : 1;
  const fill = Math.min(100, Math.max(0, (Number(held) / max) * 100));
  const marker = Math.min(100, (Number(target) / max) * 100);
  return (
    <div className="reserve-gauge">
      <div className="reserve-track" role="img" aria-label={`Reserve ${formatTusd8(held)} held of ${formatTusd8(target)} target`}>
        <div className="reserve-fill" style={{ width: `${fill}%` }} />
        <div className="reserve-target" style={{ left: `${marker}%` }} />
      </div>
      <div className="reserve-meta">
        <span><span className="mono">{formatTusd8(held)}</span> held</span>
        <span><span className="mono">{formatTusd8(target)}</span> target</span>
      </div>
    </div>
  );
}

export function DocumentHeader({ id, landlord, tenant, start, termsHash, verified = false }: {
  id: string; landlord: Address; tenant?: Address; start?: bigint | number; termsHash: Hex; verified?: boolean;
}) {
  return (
    <div className="doc-header">
      <div className="between">
        <span className="serial">Lease RA-{id.padStart(4, "0")}</span>
        {verified && <span className="verified">Verified against the chain</span>}
      </div>
      <div className="parties">
        <div><span>Landlord</span>{shortAddress(landlord)}</div>
        <div><span>Tenant</span>{tenant && tenant !== "0x0000000000000000000000000000000000000000" ? shortAddress(tenant) : "Not accepted yet"}</div>
        <div><span>{start ? "Started" : "Terms hash"}</span>{start ? formatDate(start) : `${termsHash.slice(0, 10)}…${termsHash.slice(-6)}`}</div>
      </div>
    </div>
  );
}

export function ActionCard({ label, title, children, aside }: { label: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="action-card" aria-labelledby="next-action">
      <div className="between">
        <span className="action-label">{label}</span>
        {aside}
      </div>
      <h2 id="next-action">{title}</h2>
      <div className="stack" style={{ gap: 12 }}>{children}</div>
    </section>
  );
}

export function Countdown({ deadline, now, prefix }: { deadline: bigint | number; now: bigint | number; prefix?: string }) {
  const seconds = Number(deadline) - Number(now);
  const urgent = seconds > 0 && seconds < 3 * 86_400;
  const text = seconds <= 0 ? "closed" : seconds < 60 ? "less than a minute"
    : seconds < 3_600 ? `${Math.ceil(seconds / 60)} minutes`
    : seconds < 86_400 ? `${Math.ceil(seconds / 3_600)} hours`
    : `${Math.ceil(seconds / 86_400)} days`;
  return (
    <span className="countdown" data-urgent={urgent} title={new Date(Number(deadline) * 1000).toUTCString()}>
      {prefix ? `${prefix} ` : ""}{text}{seconds > 0 ? " left" : ""}
    </span>
  );
}

export function StatusChip({ tone, children }: { tone: "paid" | "due" | "late" | "accent" | "neutral"; children: ReactNode }) {
  return <span className="status" data-tone={tone}>{children}</span>;
}

export function LoadingBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="stack" aria-label="Loading" aria-busy="true">
      {Array.from({ length: lines }, (_, index) => <div className="skeleton" key={index} style={{ width: `${92 - index * 11}%` }} />)}
    </div>
  );
}

export function ErrorBlock({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <p>{message}</p>
      {retry && <button className="button secondary small" style={{ marginTop: 10 }} onClick={retry}>Try again</button>}
    </div>
  );
}
