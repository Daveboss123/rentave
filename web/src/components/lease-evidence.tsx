"use client";

import { useEffect, useState } from "react";
import { getEvidence } from "@/lib/api";
import { EVIDENCE_DAYS, evidenceAmount, evidenceDigest, evidenceFileProblem, evidenceTypes, type EvidenceManifest, type EvidenceRecord } from "@/lib/evidence";
import { formatIso, formatTusd8 } from "@/lib/format";
import { useSession } from "@/lib/session";
import { StatusChip } from "./lease-parts";
import { UiIcon } from "./ui-icon";

const labels = { checklist: "Condition checklist", deductions: "Deduction proposal", counter: "Tenant counter" };

export function EvidenceAttachments({ id, files, onChange, disabled }: { id: string; files: File[]; onChange(files: File[]): void; disabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="evidence-upload field">
      <label htmlFor={id}>Supporting files <span className="muted">(optional)</span></label>
      <span id={`${id}-help`} className="hint">Up to 3 JPEG, PNG, WebP or PDF files. 512 KiB each, 1 MiB total.</span>
      <input id={id} type="file" accept={evidenceTypes.join(",")} multiple disabled={disabled}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`} aria-invalid={Boolean(error)}
        onChange={(event) => {
          const selected = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!selected.length) return;
          const next = [...files, ...selected];
          const issue = evidenceFileProblem(next);
          setError(issue);
          if (!issue) onChange(next);
        }} />
      {error && <span id={`${id}-error`} className="error-text" role="alert">{error}</span>}
      {files.length > 0 && <ul className="evidence-file-list">
        {files.map((file, index) => (
          <li key={`${file.name}:${index}`}><span><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KiB</small></span>
            <button type="button" className="button ghost small" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={() => {
              onChange(files.filter((_, at) => at !== index)); setError(null);
            }}>Remove</button></li>
        ))}
      </ul>}
      <p className="hint">Only signed-in parties to this lease can download matching files. Test evidence is kept for {EVIDENCE_DAYS} days. Do not upload IDs or real tenant data.</p>
    </div>
  );
}

function ManifestSummary({ manifest }: { manifest: EvidenceManifest }) {
  if (manifest.kind === "checklist") {
    return <ul className="evidence-item-list">{manifest.entries.map(({ item, ok, note }, index) => <li key={`${item}:${index}`}><strong>{item}</strong><span>{ok ? "OK" : "Issue"}{note && ` · ${note}`}</span></li>)}</ul>;
  }
  return (
    <div className="stack">
      {manifest.kind === "deductions" && <ul className="evidence-item-list">{manifest.items.map(({ label, amountBaseUnits, note }, index) => (
        <li key={`${label}:${index}`}><strong>{label}</strong><span>{formatTusd8(amountBaseUnits)}{note && ` · ${note}`}</span></li>
      ))}</ul>}
      <p className="small"><strong>{manifest.kind === "counter" ? "Accepted by tenant" : "Total proposed"}:</strong> {formatTusd8(evidenceAmount(manifest)!)}</p>
      {manifest.note && <p className="small muted">{manifest.note}</p>}
    </div>
  );
}

export function LeaseEvidence({ leaseId, revision = 0 }: { leaseId: string; revision?: number }) {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState(0);
  const [view, setView] = useState<{ scope: string; records: EvidenceRecord[]; error?: string } | null>(null);
  const scope = session.signedIn ? `${leaseId}:${session.address}:${revision}:${request}` : null;
  const current = scope && view?.scope === scope ? view : null;

  useEffect(() => {
    if (!open || !scope) return;
    let active = true;
    getEvidence(leaseId).then(({ records }) => {
      if (!active) return;
      setView({ scope, records: records.map((record) => record.manifest && evidenceDigest(record.manifest).toLowerCase() !== record.hash.toLowerCase()
        ? { ...record, manifest: null, expiresAt: null } : record) });
    }).catch((cause) => {
      if (active) setView({ scope, records: [], error: cause instanceof Error ? cause.message : "Evidence could not be loaded." });
    });
    return () => { active = false; };
  }, [leaseId, open, scope]);

  return (
    <section id="moveout-evidence" className="rail-card evidence-room" aria-label="Shared move-out evidence">
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary><UiIcon name="document" /> <strong>Shared move-out evidence</strong></summary>
        <div className="stack evidence-room-body">
          <p className="small muted">Rentave checks that the saved record matches the fingerprint on Aevum. A match proves integrity, not that a damage claim is true.</p>
          {!session.signedIn ? (
            <div className="stack">
              <p className="small">Sign in with the wallet on this lease to view private files.</p>
              <div className="row"><button type="button" className="button secondary small" disabled={session.loading || session.signingIn} onClick={() => void session.signIn().catch(() => undefined)}>{session.signingIn ? "Signing in…" : "Sign in to view evidence"}</button></div>
              {session.error && <p className="error-box" role="alert">{session.error}</p>}
            </div>
          ) : !current ? <p className="small muted" role="status">Checking the on-chain evidence…</p> : current.error ? (
            <div className="stack"><p className="error-box" role="alert">{current.error}</p><div className="row"><button type="button" className="button secondary small" onClick={() => setRequest((value) => value + 1)}>Retry</button></div></div>
          ) : current.records.length ? current.records.map(({ kind, hash, manifest, expiresAt }) => (
            <article className="evidence-record stack" key={kind}>
              <div className="between"><h3>{labels[kind]}</h3><StatusChip tone={manifest ? "paid" : "neutral"}>{manifest ? "Hash matches" : "Hash only"}</StatusChip></div>
              <code className="hash">{hash}</code>
              {manifest ? (
                <>
                  <ManifestSummary manifest={manifest} />
                  <ul className="evidence-file-list">
                    {manifest.files.map((file, index) => <li key={`${file.sha256}:${index}`}><span><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KiB</small></span>
                      <a className="button secondary small" href={`/api/leases/${leaseId}/evidence?kind=${kind}&file=${index}`} aria-label={`Download ${file.name}`}>Download</a></li>)}
                  </ul>
                  {!manifest.files.length && <p className="tiny muted">No files were attached to this record.</p>}
                  <div className="row"><a className="button ghost small" href={`/api/leases/${leaseId}/evidence?kind=${kind}&manifest=1`}>Download manifest</a></div>
                  {expiresAt && <p className="tiny muted">Available until {formatIso(new Date(expiresAt).toISOString())}.</p>}
                </>
              ) : <p className="small muted">No matching shared files or manifest are available. Older records may only have the on-chain fingerprint.</p>}
            </article>
          )) : <p className="small muted">No evidence fingerprint has been recorded for this lease yet.</p>}
        </div>
      </details>
    </section>
  );
}
