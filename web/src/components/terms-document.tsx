import type { LeaseTerms } from "@/lib/terms";
import { formatDuration, formatTusd8 } from "@/lib/format";
import { canonicalTerms, termsSummary } from "@/lib/terms";

export function TermsDocument({ terms, verified = false, draft = false }: { terms: LeaseTerms; verified?: boolean; draft?: boolean }) {
  const summary = termsSummary(terms);
  const months = terms.money.periods;
  return (
    <article className="doc-sheet">
      <div className="doc-header">
        <div className="between">
          <span className="serial">{draft ? "Draft tenancy summary · RA-NEW" : `Tenancy summary · ${terms.parties.inviteSigner ? "invitation" : "lease"}`}</span>
          {verified ? <span className="verified">Verified against the chain</span> : <span className="serial">{draft ? "Not yet on-chain" : "On-chain terms"}</span>}
        </div>
        <div className="parties">
          <div><span>Property</span>{terms.property.address}{terms.property.unit ? `, ${terms.property.unit}` : ""}</div>
          <div><span>Term</span>{months} {months === 1 ? "month" : "months"}, 30-day periods</div>
          <div><span>Landlord</span>{terms.parties.landlord}</div>
        </div>
      </div>

      <section className="doc-block">
        <h2>Money</h2>
        <div className="ledger">
          <div className="ledger-row"><span className="label">Monthly rent</span><span className="value">{formatTusd8(summary.rent)}</span></div>
          <div className="ledger-row"><span className="label">Reserve held by the vault</span><span className="value">{formatTusd8(summary.reserve)}</span></div>
          <div className="ledger-row"><span className="label">Tenant pays at move-in</span><span className="value">{formatTusd8(summary.dueNow)}</span></div>
          <div className="ledger-row"><span className="label">Rent over the full term</span><span className="value">{formatTusd8(summary.totalRent)}</span></div>
        </div>
      </section>

      <section className="doc-block">
        <h2>Property and rules</h2>
        {terms.property.description && <p className="small muted">{terms.property.description}</p>}
        <p className="small muted"><strong>Included:</strong> {terms.property.included || "Not listed."}</p>
        <p className="small muted"><strong>House rules:</strong> {terms.property.rules || "Not listed."}</p>
      </section>

      <section className="doc-block">
        <h2>Timing</h2>
        <div className="ledger">
          <div className="ledger-row"><span className="label">Grace after a due date</span><span className="value">{formatDuration(terms.money.graceSeconds)}</span></div>
          <div className="ledger-row"><span className="label">Top-up window after a reserve claim</span><span className="value">{formatDuration(terms.money.cureSeconds)}</span></div>
          <div className="ledger-row"><span className="label">Landlord claim window at move-out</span><span className="value">{formatDuration(terms.money.claimSeconds)}</span></div>
          <div className="ledger-row"><span className="label">Tenant response window</span><span className="value">{formatDuration(terms.money.responseSeconds)}</span></div>
          <div className="ledger-row"><span className="label">Dispute timeout, then an equal split</span><span className="value">{formatDuration(terms.money.hardTimeoutSeconds)}</span></div>
        </div>
      </section>

      <details className="faq-item">
        <summary>The exact document that is hashed</summary>
        <div className="faq-body">
          <pre className="mono tiny" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{canonicalTerms(terms)}</pre>
        </div>
      </details>
    </article>
  );
}
