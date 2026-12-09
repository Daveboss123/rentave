"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { tenantInvitationPath } from "@/lib/invitation-link";
import { UiIcon } from "./ui-icon";

export function JoinLease() {
  const router = useRouter();
  const invitation = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);

  return (
    <div className="shell app-page join-lease stack-lg">
      <header className="dashboard-heading">
        <div>
          <h1>Open a lease invitation</h1>
          <p>For tenants. Review the rent, reserve and agreement before you decide to sign.</p>
        </div>
      </header>
      <form className="block stack join-form" onSubmit={(event) => {
        event.preventDefault();
        const input = invitation.current;
        if (!input) return;
        const path = tenantInvitationPath(input.value, window.location.origin);
        if (!path) { setError(true); input.focus(); return; }
        input.value = "";
        router.push(path);
      }}>
        <div className="field">
          <label htmlFor="tenant-invite-link">Invitation link</label>
          <input id="tenant-invite-link" ref={invitation} type="text" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false}
            required aria-invalid={error} aria-describedby={error ? "tenant-invite-help tenant-invite-error" : "tenant-invite-help"}
            onChange={() => { if (error) setError(false); }} />
          <p className="small muted" id="tenant-invite-help">Paste the full link from your landlord, including the part after #. Keep the link private.</p>
        </div>
        {error && <p className="error-box" id="tenant-invite-error" role="alert">Use a complete invitation link for this Rentave site. You can also open the original link directly.</p>}
        <button type="submit" className="button gold">Review the agreement <UiIcon name="arrowRight" size={16} /></button>
      </form>
      <Link className="text-action" href="/app"><UiIcon name="arrowLeft" size={16} /> Back to the app</Link>
    </div>
  );
}
