"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Address, Hex } from "viem";
import { createLease } from "@/lib/actions";
import { ApiError, getInviteEnvelope, saveDocument } from "@/lib/api";
import { readLease } from "@/lib/chain";
import { formatTusd8, parseTusd8 } from "@/lib/format";
import { forgetInviteBackup, invitationPath, keyFromLeaseFragment, readInviteBackup, saveInviteBackup } from "@/lib/invite-backup";
import { useSession } from "@/lib/session";
import { buildTerms, canonicalTerms, decryptDocument, encryptDocument, newInviteKey, parseTerms, termsHash, TERM_DEFAULTS, type TermsInput } from "@/lib/terms";
import { useWallet } from "@/lib/wallet";
import { sameWalletAddress } from "@/lib/wallet-address";
import { CopyButton } from "./copy-button";
import { CancelLeaseControl } from "./cancel-lease-control";
import { QrCode } from "./qr-code";
import { TermsDocument } from "./terms-document";
import { UiIcon } from "./ui-icon";

const DRAFT_KEY = "rentave-new-lease-draft";
const STEPS = ["Property", "Money", "Rules", "Review"] as const;
type CreatedLease = {
  leaseId: bigint; landlord: Address; inviteSigner: Address; key: Hex;
  txHash: Hex | null; termsHash: Hex; backedUp: boolean;
};
type PendingAgreement = { record: CreatedLease; canonical: string };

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
  const [created, setCreated] = useState<CreatedLease | null>(null);
  const [pending, setPending] = useState<PendingAgreement | null>(null);
  const [recordedId, setRecordedId] = useState<string | null>(null);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelReceipt, setCancelReceipt] = useState<Hex | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setInvite(newInviteKey());
    const previous = new URLSearchParams(window.location.hash.slice(1)).get("lease");
    if (previous && /^[1-9]\d{0,17}$/.test(previous)) setRecordedId(previous);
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

  // Reopen the share step from this browser's backup, or an older room link's fragment.
  useEffect(() => {
    const account = wallet.address;
    if (!account || !session.signedIn || !recordedId || !hydrated || pending || created) return;
    const fragment = window.location.hash;
    const rawId = recordedId;
    let active = true;
    setError(null);
    void (async () => {
      try {
        const id = BigInt(rawId);
        const lease = await readLease(id);
        if (!sameWalletAddress(lease.landlord, account)) throw new Error("Connect the landlord wallet that created this lease.");
        if (lease.status !== 0) throw new Error("This lease is no longer waiting for a tenant. Open the lease room to see its status.");
        const scope = { leaseId: rawId, landlord: lease.landlord, inviteSigner: lease.inviteSigner };
        const fragmentKey = keyFromLeaseFragment(fragment, scope);
        const key = fragmentKey ?? await readInviteBackup(scope);
        if (!key) throw new Error("This browser no longer has the invitation key. Check the original browser or open the lease room.");
        const backedUp = fragmentKey ? await saveInviteBackup(scope, fragmentKey) : true;
        if (!active) return;
        if (backedUp && fragmentKey) window.history.replaceState(null, "", `/app/leases/new#lease=${rawId}`);
        const record: CreatedLease = {
          leaseId: id, landlord: lease.landlord, inviteSigner: lease.inviteSigner, backedUp,
          txHash: null, termsHash: lease.termsHash, key,
        };
        try {
          const envelope = await getInviteEnvelope(rawId);
          const canonical = await decryptDocument(envelope.iv, envelope.ciphertext, key);
          if (termsHash(parseTerms(canonical)).toLowerCase() !== lease.termsHash.toLowerCase()) throw new Error("The saved agreement does not match the lease.");
          if (active) setCreated(record);
        } catch (cause) {
          if (!(cause instanceof ApiError) || cause.status !== 404) throw cause;
          // A confirmed lease can outlive a failed document write. Only retry the exact original draft.
          const candidate = [account, lease.landlord, lease.landlord.toLowerCase() as Address].map((address) => {
            try { return buildTerms(form, address, { inviteSigner: lease.inviteSigner }); } catch { return null; }
          }).find((value) => value && termsHash(value).toLowerCase() === lease.termsHash.toLowerCase());
          if (!candidate) throw new Error("The original draft is not available in this browser. Open the lease room before creating a replacement.");
          if (active) setPending({ record, canonical: canonicalTerms(candidate) });
        }
        if (!active) return;
        setStep(4);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not reopen the recorded lease.");
      }
    })();
    return () => { active = false; };
  }, [wallet.address, session.signedIn, recordedId, hydrated, pending, created, form, recoveryAttempt]);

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
  const createBlocked = !wallet.address ? "Connect the landlord wallet to create the lease."
    : !invite ? "Preparing your private invitation…"
    : !terms ? "Check the lease details before creating it."
    : session.loading ? "Checking your sign-in…"
    : session.signingIn ? "Finish signing in with your wallet."
    : null;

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

  async function saveRecordedAgreement(agreement: PendingAgreement, suppliedEnvelope?: { iv: Hex; ciphertext: Hex }) {
    const { record, canonical } = agreement;
    setBusy("Saving the agreement for the recorded lease…");
    setError(null);
    try {
      const envelope = suppliedEnvelope ?? await encryptDocument(canonical, record.key);
      const persist = () => saveDocument(record.leaseId.toString(), canonical, envelope);
      let saved;
      try { saved = await persist(); }
      catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 401) throw cause;
        await session.signIn();
        saved = await persist();
      }
      if (saved.termsHash.toLowerCase() !== record.termsHash.toLowerCase()) throw new Error("The saved terms hash did not match the recorded lease.");
      try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* Storage is optional. */ }
      setCreated(record);
      setPending(null);
      setNotice("Lease created. Send the private invitation to your intended tenant.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the agreement. The lease is already recorded; retry the save below.");
    } finally { setBusy(null); }
  }

  async function create() {
    if (!wallet.address) { setError("Connect the landlord wallet first."); return; }
    if (!invite || !terms) { setError("Check the lease values before creating it."); return; }
    if (busy || recordedId) return;
    setError(null);
    setNotice(null);
    setCancelReceipt(null);
    setBusy("Preparing your lease…");
    try {
      if (wallet.chainId !== 44005) await wallet.switchToAevum();
      if (!session.signedIn) {
        setBusy("Sign in with the landlord wallet. No funds move.");
        await session.signIn();
      }
      const canonical = canonicalTerms(terms);
      const envelope = await encryptDocument(canonical, invite.key);
      const signer = { address: wallet.address, signTypedData: wallet.signTypedData };
      setBusy("Creating the lease on Aevum. Confirm the signature in your wallet.");
      const action = await createLease(terms, invite.address, signer);
      const leaseId = action.leaseId.toString();
      const scope = { leaseId, landlord: wallet.address, inviteSigner: invite.address };
      setBusy("Backing up the private invitation…");
      const backedUp = await saveInviteBackup(scope, invite.key);
      window.history.replaceState(null, "", `/app/leases/new#lease=${leaseId}${backedUp ? "" : `&key=${invite.key}`}`);
      const agreement: PendingAgreement = { canonical, record: { leaseId: action.leaseId, landlord: scope.landlord, inviteSigner: scope.inviteSigner,
        txHash: action.hash, termsHash: termsHash(terms), key: invite.key, backedUp } };
      setPending(agreement);
      setRecordedId(leaseId);
      await saveRecordedAgreement(agreement, envelope);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lease could not be created.");
    } finally {
      setBusy(null);
    }
  }

  if (recordedId && !created) {
    const canSave = pending && sameWalletAddress(pending.record.landlord, wallet.address);
    return (
      <div className="stack-lg">
        <header className="page-head"><div><span className="serial">Lease RA-{recordedId.padStart(4, "0")}</span><h1 className="page-title">Finish the recorded lease</h1></div></header>
        <section className="action-card">
          <h2>Save the agreement before sharing the invitation</h2>
          <p>Use the original landlord wallet. Saving the verified draft will not send another lease-creation transaction.</p>
          {(error || session.error || wallet.error) && <p className="error-box" role="alert">{error ?? session.error ?? wallet.error}</p>}
          {busy && <p className="small muted" role="status">{busy}</p>}
          {!wallet.address ? <button type="button" className="button" onClick={() => void wallet.connect()} disabled={wallet.busy}>Connect the landlord wallet</button>
            : !session.signedIn ? <button type="button" className="button" onClick={() => void session.signIn().catch(() => undefined)} disabled={session.loading || session.signingIn || Boolean(busy)}>Sign in as landlord</button>
              : canSave ? <button type="button" className="button" onClick={() => void saveRecordedAgreement(pending)} disabled={Boolean(busy)}>Retry saving agreement</button>
                : error ? <button type="button" className="button secondary" onClick={() => setRecoveryAttempt((value) => value + 1)}>Check the recorded lease again</button>
                  : <p className="small muted" role="status">Checking the agreement and browser backup…</p>}
          <div className="row"><Link className="button secondary small" href={`/app/leases/${recordedId}`}>Open the lease room</Link></div>
        </section>
      </div>
    );
  }

  if (created && wallet.address && session.signedIn && sameWalletAddress(created.landlord, wallet.address)) {
    const invitePath = invitationPath(created.leaseId.toString(), created.key);
    const link = window.location.origin + invitePath;
    const roomPath = `/app/leases/${created.leaseId}${created.backedUp ? "" : `#lease=${created.leaseId}&key=${created.key}`}`;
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
                 <p className="small muted">{created.backedUp
                   ? "An encrypted backup is saved in this browser. Open the lease room with the landlord wallet to copy it again."
                   : "This browser couldn’t save a backup. Copy and keep the full invitation link."}</p>
              </div>
              <div className="field">
                <label htmlFor="invite-link">Invitation link</label>
                <div className="invite-link-row">
                  <input id="invite-link" className="mono small" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
                  <CopyButton value={link} label="Copy invitation" />
                </div>
                <span className="hint">The part after the # stays in the browser. It is never sent to the server or written to a log.</span>
              </div>
              <div className="row">
                <Link className="button secondary small" href={invitePath}>Open the invitation</Link>
                <Link className="button small" href={roomPath}>Open the lease room</Link>
              </div>
            </div>

            <div className="notice warn">
              <p>Anyone with this link can claim the lease as their own tenant. Share it only with the person you mean to rent to.</p>
            </div>

            <div className="wizard-foot">
              <CancelLeaseControl leaseId={created.leaseId} signer={{ address: wallet.address, signTypedData: wallet.signTypedData }} disabled={Boolean(busy)} small onConfirmed={(hash) => {
                void forgetInviteBackup({ leaseId: created.leaseId.toString(), landlord: created.landlord, inviteSigner: created.inviteSigner });
                setCreated(null);
                setRecordedId(null);
                setNotice(null);
                setCancelReceipt(hash);
                setStep(1);
                window.history.replaceState(null, "", "/app/leases/new");
              }} />
              <span className="foot-hint">No money has moved. A tenant must accept before anything is paid.</span>
            </div>
          </div>

          <aside className="wizard-aside" aria-label="Invitation details">
            <div className="panel-soft" style={{ display: "grid", justifyItems: "center", gap: 12, padding: "var(--space-4)" }}>
              <QrCode value={link} />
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

      {cancelReceipt && <div className="success-box" role="status">Cancellation confirmed. No money moved. <Link href={`/app/receipts/${cancelReceipt}`}>View receipt</Link></div>}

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
      {wallet.address && !session.signedIn && !session.loading && (
        <div className="notice">
          <div className="between">
            <span>Sign in to save the agreement and prepare the private invitation. No funds move.</span>
            <button className="button secondary small" disabled={session.signingIn || Boolean(busy)} onClick={() => void session.signIn().catch(() => undefined)}>{session.signingIn ? "Signing in…" : "Sign in"}</button>
          </div>
        </div>
      )}
      {session.signedIn && <p className="wizard-session-ready small" role="status"><UiIcon name="check" size={16} /> Signed in. Ready to save the agreement.</p>}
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
                <div className="choice-row">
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
                <div className="empty"><p>{wallet.address ? "Check the lease details to preview the agreement." : "Connect the landlord wallet to preview the agreement."}</p></div>
              )}
              <div className="notice">
                <p><strong>You are about to create a lease in Proposed state.</strong> No money moves until a tenant accepts the invitation. The landlord can cancel an unaccepted lease at any time.</p>
              </div>
              <div className="wizard-foot">
                <button className="button" onClick={() => void create()} disabled={Boolean(busy || createBlocked)} aria-describedby="create-lease-hint">
                  {busy ?? "Create lease and get the invitation link"}
                </button>
                <button className="button secondary" onClick={() => setStep(3)} disabled={Boolean(busy)}>Back</button>
                <span id="create-lease-hint" className="foot-hint">{createBlocked ?? "Signing creates the lease on Aevum. Nothing is paid until the tenant accepts."}</span>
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
          <p className="tiny muted">Your draft stays in this browser. Once the lease is created, you can copy its private invitation from the lease room.</p>
          <p className="tiny muted">Testnet only; no real money moves.</p>
        </aside>
      </div>
    </div>
  );
}
