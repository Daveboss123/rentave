"use client";

import { useEffect, useMemo, useState } from "react";
import {
  invitationPath, keyFromInvitationLink, keyFromLeaseFragment, readInviteBackup, saveInviteBackup, type InviteBackupScope,
} from "@/lib/invite-backup";
import { CopyButton } from "./copy-button";
import { QrCode } from "./qr-code";

export function LeaseInvitation({ leaseId, landlord, inviteSigner }: InviteBackupScope) {
  const scope = useMemo(() => ({ leaseId, landlord, inviteSigner }), [leaseId, landlord, inviteSigner]);
  const [link, setLink] = useState<{ url: string; saved: boolean } | null>(null);
  const [checking, setChecking] = useState(true);
  const [previousLink, setPreviousLink] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const fragmentKey = keyFromLeaseFragment(window.location.hash, scope);
      const key = fragmentKey ?? await readInviteBackup(scope);
      const saved = fragmentKey ? await saveInviteBackup(scope, fragmentKey) : Boolean(key);
      if (!active) return;
      if (key) setLink({ url: window.location.origin + invitationPath(leaseId, key), saved });
      setChecking(false);
    })();
    return () => { active = false; };
  }, [leaseId, scope]);

  async function restore() {
    const key = keyFromInvitationLink(previousLink, scope);
    if (!key) { setError("Paste the original invitation for this lease, including the part after #."); return; }
    setChecking(true);
    setError(null);
    const saved = await saveInviteBackup(scope, key);
    setLink({ url: window.location.origin + invitationPath(leaseId, key), saved });
    setPreviousLink("");
    setChecking(false);
  }

  return (
    <>
      {link ? (
        <>
          <p className="small muted">{link.saved ? "You can copy this invitation again from this browser until the tenant accepts." : "This browser couldn’t save a backup. Copy and keep the full invitation."}</p>
          <div className="row"><CopyButton value={link.url} label="Copy invitation" /></div>
          <details className="faq-item">
            <summary className="small">Show link and QR code</summary>
            <div className="faq-body stack">
              <div className="field">
                <label htmlFor="room-invite">Private invitation link</label>
                <input id="room-invite" className="mono small" readOnly value={link.url} onFocus={(event) => event.currentTarget.select()} />
              </div>
              <div style={{ justifySelf: "center" }}><QrCode value={link.url} size={180} /></div>
            </div>
          </details>
          <p className="tiny muted">Anyone with this link can accept the lease. Share it only with your intended tenant.</p>
        </>
      ) : checking ? (
        <p className="small muted" role="status">Looking for an invitation saved in this browser…</p>
      ) : (
        <>
          <p className="small muted">No backup was found here. Try the browser where you created the lease, or restore the original link from your history or messages.</p>
          <details className="faq-item">
            <summary className="small">Restore from an existing link</summary>
            <form className="stack faq-body" onSubmit={(event) => { event.preventDefault(); void restore(); }}>
              <div className="field">
                <label htmlFor="restore-invite">Full invitation link</label>
                <input id="restore-invite" type="password" autoComplete="off" value={previousLink} onChange={(event) => setPreviousLink(event.target.value)} />
              </div>
              {error && <p className="error-box" role="alert">{error}</p>}
              <div className="row"><button type="submit" className="button secondary small" disabled={!previousLink.trim()}>Restore invitation</button></div>
            </form>
          </details>
          <p className="tiny muted">If neither the original link nor a backup exists, cancel this unaccepted lease and create a new one. Rentave can’t reconstruct the key.</p>
        </>
      )}
    </>
  );
}
