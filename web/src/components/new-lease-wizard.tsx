"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Address, Hex } from "viem";
import { cancelLease, createLease } from "@/lib/actions";
import { getInviteEnvelope, saveDocument } from "@/lib/api";
import { readLease } from "@/lib/chain";
import { formatTusd8, parseTusd8 } from "@/lib/format";
import { useSession } from "@/lib/session";
import { buildTerms, canonicalTerms, decryptDocument, encryptDocument, newInviteKey, parseTerms, termsHash, TERM_DEFAULTS, type TermsInput } from "@/lib/terms";
import { useWallet } from "@/lib/wallet";
import { CopyButton } from "./copy-button";
import { QrCode } from "./qr-code";
import { TermsDocument } from "./terms-document";

const DRAFT_KEY = "rentave-new-lease-draft";
const STEPS = ["Property", "Money", "Rules", "Review"] as const;

function stepProblem(step: number, form: TermsInput): string | null {
  try {
    if (step === 1) {
      if (!form.address.trim()) return "Add the property address or area.";
      if (form.address.trim().length > 200) return "Keep the property address under 200 characters.";
      if (form.unit.trim().length > 60) return "Keep the unit under 60 characters.";
      if (form.description.trim().length > 600) return "Keep the description under 600 characters.";
      if (form.included.trim().length > 600) return "Keep the included items under 600 characters.";
      if (form.rules.trim().length > 1_200) return "Keep the house rules under 1,200 characters.";
    }
    if (step === 2) {
      const rent = parseTusd8(form.rent);
      if (rent <= 0n) return "Enter a monthly rent greater than zero.";
      const months = Number(form.months);
      if (!Number.isInteger(months) || months < 1 || months > 36) return "Choose between 1 and 36 months.";
      const reserve = Number(form.reserveMonths);
      if (![1, 2, 3].includes(reserve)) return "Choose a reserve of one, two or three months.";
    }
    if (step === 3) {
      const grace = Number(form.graceDays);
      if (!Number.isInteger(grace) || grace < 0 || grace > 30) return "Grace must be between 0 and 30 days.";
      for (const [key, label, maximum] of [["cureDays", "Cure window", 60], ["claimDays", "Claim window", 60], ["responseDays", "Response window", 60], ["hardTimeoutDays", "Dispute timeout", 90]] as const) {
        const value = Number(form[key]);
        if (!Number.isInteger(value) || value < 1 || value > maximum) return `${label} must be between 1 and ${maximum} days.`;
      }
    }
  } catch (error) {
    return error instanceof Error ? error.message : "Check the values on this step.";
  }
  return null;
}

export function NewLeaseWizard() {
  const wallet = useWallet();
  const session = useSession();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<TermsInput>(TERM_DEFAULTS);
  const [advanced, setAdvanced] = useState(false);
  const [invite, setInvite] = useState<{ key: Hex; address: Address } | null>(null);
  const [created, setCreated] = useState<{ leaseId: bigint; link: string; txHash: Hex | null; termsHash: Hex; key: Hex } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setInvite(newInviteKey());
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft: unknown = JSON.parse(raw);
        if (draft && typeof draft === "object") setForm((current) => ({ ...current, ...(draft as Partial<TermsInput>) }));
      }
    } catch { /* A draft is optional. */ }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(form)); } catch { /* Storage is optional. */ }
  }, [form, hydrated]);

  // Recover the share step when the invite key is still in the URL fragment after a reload.
  useEffect(() => {
    if (!invite) return;
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const rawId = params.get("lease");
    const rawKey = params.get("key");
    if (!rawId || !/^[1-9]\d{0,17}$/.test(rawId) || !rawKey || !/^0x[0-9a-fA-F]{64}$/.test(rawKey)) return;
    let active = true;
    void (async () => {
      try {
        const id = BigInt(rawId);
        const lease = await readLease(id);
        const envelope = await getInviteEnvelope(rawId);
        const canonical = await decryptDocument(envelope.iv, envelope.ciphertext, rawKey as Hex);
        const terms = parseTerms(canonical);
        if (termsHash(terms) !== lease.termsHash) throw new Error("The recovered document does not match the lease.");
        if (!active) return;
        setCreated({ leaseId: id, link: `${window.location.origin}/invite/${rawId}#${rawKey}`, txHash: null, termsHash: lease.termsHash, key: rawKey as Hex });
        setStep(4);
      } catch { /* Fall back to the form. */ }
    })();
    return () => { active = false; };
  }, [invite]);

  const terms = useMemo(() => {
    if (!wallet.address || !invite) return null;
    try { return buildTerms(form, wallet.address, { inviteSigner: invite.address }); }
    catch { return null; }
  }, [form, invite, wallet.address]);

  const amounts = useMemo(() => {
    try {
      const rent = parseTusd8(form.rent);
      const reserve = rent * BigInt(form.reserveMonths || "0");
      return { rent, reserve, dueNow: rent + reserve, total: rent * BigInt(Number(form.months) || 0) };
    } catch { return null; }
  }, [form.rent, form.reserveMonths, form.months]);

  const problem = step < 4 ? stepProblem(step, form) : null;

  function update(key: keyof TermsInput, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function next() {
    const issue = stepProblem(step, form);
    if (issue) { setError(issue); return; }
    setError(null);
    setStep((current) => Math.min(4, current + 1));
  }

  async function create() {
    if (!wallet.address) { setError("Connect the landlord wallet first."); return; }
    if (!invite || !terms) { setError("Check the lease values before creating it."); return; }
    setError(null);
    setNotice(null);
    try {
      if (wallet.chainId !== 44005) await wallet.switchToAevum();
      if (session.address !== wallet.address) await session.signIn();
      const signer = { address: wallet.address, signTypedData: wallet.signTypedData };
      setBusy("Creating the lease on Aevum. Confirm the signature in your wallet.");
      const action = await createLease(terms, invite.address, signer);
      setBusy("Saving the encrypted terms document…");
      const canonical = canonicalTerms(terms);
      const envelope = await encryptDocument(canonical, invite.key);
      await saveDocument(String(action.leaseId), canonical, envelope);
      const lease = await readLease(action.leaseId);
      if (lease.termsHash.toLowerCase() !== termsHash(terms).toLowerCase()) {
        throw new Error("The lease was created, but its terms hash did not match. Do not share this invitation.");
      }
      const link = `${window.location.origin}/invite/${action.leaseId}#${invite.key}`;
      window.history.replaceState(null, "", `/app/leases/new#lease=${action.leaseId}&key=${invite.key}`);
      try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* Storage is optional. */ }
      setCreated({ leaseId: action.leaseId, link, txHash: action.hash, termsHash: lease.termsHash, key: invite.key });
      setStep(4);
      setNotice("Lease created. Copy the invitation link now; it is the only copy of the key.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lease could not be created.");
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    if (!created || !wallet.address) return;
    if (!window.confirm("Cancel this unaccepted lease? The invitation will stop working.")) return;
    setBusy("Cancelling the lease…");
    setError(null);
    try {
      const signer = { address: wallet.address, signTypedData: wallet.signTypedData };
      await cancelLease(created.leaseId, signer);
      setCreated(null);
      setNotice("The lease was cancelled. No money moved.");
      window.history.replaceState(null, "", "/app/leases/new");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lease could not be cancelled.");
    } finally { setBusy(null); }
  }

  if (created) {
    return (
      <div className="stack-lg">
        <header className="page-head">
          <div>
            <span className="serial">Lease RA-{created.leaseId.toString().padStart(4, "0")} · proposed</span>
            <h1 className="page-title">Send this link to your tenant.</h1>
          </div>
          <div className="page-head-actions">
            <span className="status" data-tone="accent">Waiting for the tenant</span>
            <Link className="button secondary small" href="/app">All leases</Link>
          </div>
        </header>

        {notice && <div className="success-box" role="status">{notice}</div>}
        {error && <div className="error-box" role="alert">{error}</div>}

        <div className="wizard">
          <div className="wizard-form">
            <div className="invite-card">
              <div className="stack" style={{ gap: 4 }}>
                <span className="serial">Invitation key</span>
                <p className="small muted">The link carries the key that unlocks the lease document. It is the only copy.</p>
              </div>
              <div className="field">
                <label htmlFor="invite-link">Invitation link</label>
                <div className="invite-link-row">
                  <input id="invite-link" className="mono small" readOnly value={created.link} onFocus={(event) => event.currentTarget.select()} />
                  <CopyButton value={created.link} label="Copy link" />
                </div>
                <span className="hint">The part after the # stays in the browser. It is never sent to the server or written to a log.</span>
              </div>
              <div className="row">
                <Link className="button secondary small" href={created.link.replace(window.location.origin, "")}>Open the invitation</Link>
                <Link className="button small" href={`/app/leases/${created.leaseId}#lease=${created.leaseId}&key=${created.key}`}>Open the lease room</Link>
              </div>
            </div>

            <div className="notice warn">
              <p>Anyone with this link can claim the lease as their own tenant. Share it only with the person you mean to rent to.</p>
            </div>
            <div className="notice">
              <p>If you lose this link, cancel the lease and create a new one. The key cannot be recovered.</p>
            </div>

            <div className="wizard-foot">
              <button className="button ghost small" onClick={() => void cancel()} disabled={Boolean(busy)}>
                {busy ?? "Cancel this unaccepted lease"}
              </button>
              <span className="foot-hint">No money has moved. A tenant must accept before anything is paid.</span>
            </div>
          </div>

          <aside className="wizard-aside" aria-label="Invitation details">
            <div className="panel-soft" style={{ display: "grid", justifyItems: "center", gap: 12, padding: "var(--space-4)" }}>
              <QrCode value={created.link} />
              <p className="small muted" style={{ textAlign: "center" }}>Scan to open the invitation on a phone.</p>
            </div>
            <div className="ledger">
              <div className="ledger-row"><span className="label">Lease</span><span className="value">RA-{created.leaseId.toString().padStart(4, "0")}</span></div>
              <div className="ledger-row"><span className="label">State</span><span className="value">Proposed</span></div>
              <div className="ledger-row"><span className="label">Terms hash</span><span className="value">{created.termsHash.slice(0, 10)}…</span></div>
              {created.txHash && <div className="ledger-row"><span className="label">Transaction</span><span className="value">{created.txHash.slice(0, 10)}…</span></div>}
            </div>
            <p className="tiny muted">Terms are anchored on Aevum Testnet. The plain-language document travels encrypted with the invitation.</p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="serial">New lease · draft</span>
          <h1 className="page-title">Write the agreement, then invite the tenant.</h1>
        </div>
        <div className="page-head-actions">
          <Link className="button secondary small" href="/app">All leases</Link>
        </div>
      </header>

      <nav aria-label="New lease steps">
        <ol className="stepper">
          {STEPS.map((label, index) => {
            const number = index + 1;
            return (
              <li key={label}>
                <button
                  type="button"
                  className="stepper-step"
                  data-active={step === number}
                  data-done={number < step}
                  aria-current={step === number ? "step" : undefined}
                  onClick={() => { if (number < step) setStep(number); }}
                  disabled={number > step}
                >
                  <span className="stepper-no">{String(number).padStart(2, "0")}</span>
                  <span className="stepper-label">{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {!wallet.address && (
        <div className="notice">
          <div className="between">
            <span>Connect the landlord wallet to create a lease. You can fill in the terms first.</span>
            <button className="button secondary small" onClick={() => void wallet.connect()} disabled={wallet.busy}>{wallet.busy ? "Connecting…" : "Connect wallet"}</button>
          </div>
        </div>
      )}
      {wallet.address && session.address !== wallet.address && !session.loading && (
        <div className="notice">
          <div className="between">
            <span>Sign in once so the encrypted terms document can be saved. This signature sends no money.</span>
            <button className="button secondary small" onClick={() => void session.signIn().catch(() => undefined)}>Sign in</button>
          </div>
        </div>
      )}
      {wallet.error && <div className="error-box" role="alert">{wallet.error}</div>}
      {session.error && <div className="error-box" role="alert">{session.error}</div>}

      <div className="wizard">
        <div className="wizard-form">
          {step === 1 && (
            <section className="step-block" aria-labelledby="property-heading">
              <h2 id="property-heading">Property</h2>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="address">Address or area</label>
                  <input id="address" value={form.address} onChange={(event) => update("address", event.target.value)} placeholder="12 Alder Walk, Bristol" autoComplete="street-address" />
                </div>
                <div className="field">
                  <label htmlFor="unit">Unit <span className="muted">(optional)</span></label>
                  <input id="unit" value={form.unit} onChange={(event) => update("unit", event.target.value)} placeholder="Flat 2" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="description">Short description</label>
                <textarea id="description" value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="One-bedroom flat with a south-facing balcony." />
              </div>
              <div className="field">
                <label htmlFor="included">What is included</label>
                <textarea id="included" value={form.included} onChange={(event) => update("included", event.target.value)} placeholder="Furniture, white goods, building maintenance." />
              </div>
              <div className="field">
                <label htmlFor="rules">House rules</label>
                <textarea id="rules" value={form.rules} onChange={(event) => update("rules", event.target.value)} placeholder="No smoking indoors. Quiet after 22:00. One small pet with written agreement." />
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="step-block" aria-labelledby="money-heading">
              <h2 id="money-heading">Money</h2>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="rent">Monthly rent in tUSD8</label>
                  <input id="rent" inputMode="decimal" value={form.rent} onChange={(event) => update("rent", event.target.value)} placeholder="0.10" aria-describedby="rent-hint" />
                  <span id="rent-hint" className="hint">Enter test tokens, not naira. Use up to six decimals.</span>
                </div>
                <div className="field">
                  <label htmlFor="months">Number of months</label>
                  <input id="months" inputMode="numeric" value={form.months} onChange={(event) => update("months", event.target.value)} />
                  <span className="hint">Between 1 and 36 months. Each month is 30 days.</span>
                </div>
              </div>
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="field-label" style={{ marginBottom: 8 }}>Reserve</legend>
                <div className="choice-row" role="radiogroup" aria-label="Reserve">
                  {[1, 2, 3].map((months) => (
                    <label key={months} className="choice">
                      <input type="radio" name="reserve" value={months} checked={form.reserveMonths === String(months)}
                        onChange={() => update("reserveMonths", String(months))} />
                      <span>{months}× rent{months === 2 ? " (default)" : ""}</span>
                    </label>
                  ))}
                </div>
                <span className="hint">The reserve is held by the vault, not the landlord. It is returned when the lease closes.</span>
              </fieldset>
              {amounts && amounts.rent > 0n && (
                <div className="panel-soft" style={{ display: "grid", gap: 6 }}>
                  <span className="serial">Tenant pays on acceptance</span>
                  <span className="aside-total">{formatTusd8(amounts.dueNow)}</span>
                  <p className="small muted">Reserve {formatTusd8(amounts.reserve)} plus the first month {formatTusd8(amounts.rent)}, then {formatTusd8(amounts.rent)} each month.</p>
                  <p className="small muted">Over {form.months} months the rent totals {formatTusd8(amounts.total)}. The reserve comes back at move-out after any agreed deductions.</p>
                </div>
              )}
            </section>
          )}

          {step === 3 && (
            <section className="step-block" aria-labelledby="rules-heading">
              <h2 id="rules-heading">Rules</h2>
              <p className="lede">The defaults follow the standard tenancy terms. Change them only if you need to.</p>
              <div className="ledger">
                <div className="ledger-row"><span className="label">Due date rhythm</span><span className="value">Every 30 days</span></div>
                <div className="ledger-row"><span className="label">Grace after a due date</span><span className="value">{form.graceDays} days</span></div>
                <div className="ledger-row"><span className="label">Top-up window after a reserve claim</span><span className="value">{form.cureDays} days</span></div>
                <div className="ledger-row"><span className="label">Landlord claim window at move-out</span><span className="value">{form.claimDays} days</span></div>
                <div className="ledger-row"><span className="label">Tenant response window</span><span className="value">{form.responseDays} days</span></div>
                <div className="ledger-row"><span className="label">Dispute timeout</span><span className="value">{form.hardTimeoutDays} days</span></div>
              </div>
              <button type="button" className="button secondary small" onClick={() => setAdvanced((value) => !value)} aria-expanded={advanced}>
                {advanced ? "Hide advanced rules" : "Adjust rules"}
              </button>
              {advanced && (
                <div className="stack" style={{ gap: 14 }}>
                  <div className="field-row">
                    <div className="field"><label htmlFor="grace">Grace days</label><input id="grace" inputMode="numeric" value={form.graceDays} onChange={(event) => update("graceDays", event.target.value)} /><span className="hint">0 to 30 days, and no longer than a period.</span></div>
                    <div className="field"><label htmlFor="cure">Cure window days</label><input id="cure" inputMode="numeric" value={form.cureDays} onChange={(event) => update("cureDays", event.target.value)} /><span className="hint">1 to 60 days.</span></div>
                  </div>
                  <div className="field-row">
                    <div className="field"><label htmlFor="claim">Claim window days</label><input id="claim" inputMode="numeric" value={form.claimDays} onChange={(event) => update("claimDays", event.target.value)} /><span className="hint">1 to 60 days.</span></div>
                    <div className="field"><label htmlFor="response">Response window days</label><input id="response" inputMode="numeric" value={form.responseDays} onChange={(event) => update("responseDays", event.target.value)} /><span className="hint">1 to 60 days.</span></div>
                  </div>
                  <div className="field"><label htmlFor="timeout">Dispute timeout days</label><input id="timeout" inputMode="numeric" value={form.hardTimeoutDays} onChange={(event) => update("hardTimeoutDays", event.target.value)} /><span className="hint">1 to 90 days. After this, the disputed amount is split equally.</span></div>
                </div>
              )}
            </section>
          )}

          {step === 4 && (
            <section className="step-block" aria-labelledby="review-heading">
              <h2 id="review-heading">Review</h2>
              {terms ? <TermsDocument terms={terms} draft /> : (
                <div className="empty"><p>Connect the landlord wallet to preview the document.</p></div>
              )}
              <div className="notice">
                <p><strong>You are about to create a lease in Proposed state.</strong> No money moves until a tenant accepts the invitation. The landlord can cancel an unaccepted lease at any time.</p>
              </div>
              <div className="wizard-foot">
                <button className="button" onClick={() => void create()} disabled={Boolean(busy) || !terms || !wallet.address}>
                  {busy ?? "Create lease and get the invitation link"}
                </button>
                <button className="button secondary" onClick={() => setStep(3)} disabled={Boolean(busy)}>Back</button>
                <span className="foot-hint">Signing creates the lease on Aevum. Nothing is paid until the tenant accepts.</span>
              </div>
              {busy && <p className="small muted" role="status">{busy}</p>}
            </section>
          )}

          {error && <div className="error-box" role="alert">{error}</div>}

          {step < 4 && (
            <div className="wizard-foot">
              <button className="button" onClick={next}>Continue</button>
              {step > 1 && <button className="button secondary" onClick={() => setStep(step - 1)}>Back</button>}
              {problem && <span className="foot-hint">{problem}</span>}
            </div>
          )}
        </div>

        <aside className="wizard-aside" aria-label="Agreement summary">
          <div className="aside-head">
            <span className="serial">Agreement summary</span>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <span className="small muted">Tenant pays on acceptance</span>
            <span className="aside-total">{amounts ? formatTusd8(amounts.dueNow) : "—"}</span>
            <span className="small muted">Reserve {amounts ? formatTusd8(amounts.reserve) : "—"} + first month {amounts ? formatTusd8(amounts.rent) : "—"}</span>
          </div>
          <hr className="rule" />
          <div className="ledger">
            <div className="ledger-row"><span className="label">Then each month</span><span className="value">{amounts ? formatTusd8(amounts.rent) : "—"}</span></div>
            <div className="ledger-row"><span className="label">Lease length</span><span className="value">{form.months || "—"} months</span></div>
            <div className="ledger-row"><span className="label">Reserve</span><span className="value">{form.reserveMonths}× rent</span></div>
            <div className="ledger-row"><span className="label">Starts</span><span className="value">When accepted</span></div>
          </div>
          <p className="tiny muted">A draft saved in this browser. The invitation key is created only when you create the lease.</p>
          <p className="tiny muted">Testnet only; no real money moves.</p>
        </aside>
      </div>
    </div>
  );
}
