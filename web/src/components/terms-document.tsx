import type { LeaseTerms } from "@/lib/terms";
import { formatUsd } from "@/lib/format";
import { canonicalTerms, termsSummary } from "@/lib/terms";

export function TermsDocument({ terms, verified = false, draft = false }: { terms: LeaseTerms; verified?: boolean; draft?: boolean }) {
  const summary = termsSummary(terms);
  const months = terms.money.periods;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="doc-header">
        <div className="between">
          <span className="serial">{draft ? "Draft tenancy summary · RV-NEW" : `Tenancy summary · ${terms.parties.inviteSigner ? "invitation" : "lease"}`}</span>
          {verified ? <span className="verified">Verified against the chain</span> : <span className="serial">{draft ? "Not yet on-chain" : "On-chain terms"}</span>}
        </div>
        <div className="parties">
          <div><span>Property</span>{terms.property.address}{terms.property.unit ? `, ${terms.property.unit}` : ""}</div>
          <div><span>Term</span>{months} {months === 1 ? "month" : "months"}, 30-day periods</div>
          <div><span>Landlord</span>{terms.parties.landlord}</div>
        </div>
      </div>
      <div className="ledger">
        <div className="ledger-row"><span className="label">Monthly rent</span><span className="value">{formatUsd(summary.rent)}</span></div>
        <div className="ledger-row"><span className="label">Reserve held by the vault</span><span className="value">{formatUsd(summary.reserve)}</span></div>
        <div className="ledger-row"><span className="label">Tenant pays at move-in</span><span className="value">{formatUsd(summary.dueNow)}</span></div>
        <div className="ledger-row"><span className="label">Rent over the full term</span><span className="value">{formatUsd(summary.totalRent)}</span></div>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <h3>Property and rules</h3>
        {terms.property.description && <p className="small muted">{terms.property.description}</p>}
        <p className="small muted"><strong>Included:</strong> {terms.property.included || "Not listed."}</p>
        <p className="small muted"><strong>House rules:</strong> {terms.property.rules || "Not listed."}</p>
      </div>
      <div className="ledger">
        <div className="ledger-row"><span className="label">Grace after a due date</span><span className="value">{terms.money.graceSeconds / 86_400} days</span></div>
        <div className="ledger-row"><span className="label">Top-up window after a reserve claim</span><span className="value">{terms.money.cureSeconds / 86_400} days</span></div>
        <div className="ledger-row"><span className="label">Landlord claim window at move-out</span><span className="value">{terms.money.claimSeconds / 86_400} days</span></div>
        <div className="ledger-row"><span className="label">Tenant response window</span><span className="value">{terms.money.responseSeconds / 86_400} days</span></div>
        <div className="ledger-row"><span className="label">Dispute timeout, then an equal split</span><span className="value">{terms.money.hardTimeoutSeconds / 86_400} days</span></div>
      </div>
      <details>
        <summary className="small"><strong>The exact document that is hashed</strong></summary>
        <pre className="mono tiny" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 10 }}>{canonicalTerms(terms)}</pre>
      </details>
    </div>
  );
}
