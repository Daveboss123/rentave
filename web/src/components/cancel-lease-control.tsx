"use client";

import { useRef, useState } from "react";
import type { Hash } from "viem";
import { links } from "@aevum-kit/aevum";
import { confirmLeaseCancellation, submitLeaseCancellation, type Signer } from "@/lib/actions";
import { UiIcon } from "./ui-icon";

type Phase = "idle" | "preparing" | "signing" | "submitting" | "pending" | "unconfirmed";
const labels = { idle: "", preparing: "Preparing cancellation…", signing: "Confirm in your wallet…",
  submitting: "Submitting to Aevum…", pending: "Waiting for Aevum…", unconfirmed: "Confirmation not available yet" };

export function CancelLeaseControl({ leaseId, signer, disabled, small, onConfirmed }: {
  leaseId: bigint; signer: Signer | null; disabled?: boolean; small?: boolean; onConfirmed(hash: Hash): void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [submission, setSubmission] = useState<{ hash: Hash; uncertain: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const working = useRef(false);

  async function confirm(hash: Hash) {
    setPhase("pending");
    try {
      const result = await confirmLeaseCancellation(leaseId, hash);
      if (!result.cancelled) {
        setError("This transaction did not cancel the lease. Refresh the lease before trying again.");
        setSubmission(null);
        setPhase("idle");
        return;
      }
      onConfirmed(result.hash);
    } catch {
      // The relay already returned a hash. Recheck it, but never submit again automatically.
      setPhase("unconfirmed");
    }
  }

  async function cancel() {
    if (!signer || disabled || working.current || submission) return;
    if (!window.confirm("Cancel this unaccepted lease? The invitation will stop working.")) return;
    working.current = true;
    setError(null);
    setPhase("preparing");
    try {
      const submitted = await submitLeaseCancellation(leaseId, signer, setPhase);
      setSubmission(submitted);
      await confirm(submitted.hash);
    } catch (cause) {
      setPhase("idle");
      setError(cause instanceof Error ? cause.message : "Cancellation could not be submitted. Check the lease before retrying.");
    } finally { working.current = false; }
  }

  return (
    <div className="cancel-control">
      {submission ? (
        <div className="stack">
          <p className="small muted" role="status">{phase === "unconfirmed" ? "No confirmation yet. Check this transaction before sending another request."
            : submission.uncertain ? "Checking whether Aevum received the cancellation…" : "Cancellation submitted. Waiting for Aevum to confirm it."}</p>
          <div className="row">
            <a className="button secondary small" href={`${links.explorer}/tx/${submission.hash}`} target="_blank" rel="noreferrer">Track transaction <UiIcon name="arrowUpRight" size={14} /></a>
            {phase === "unconfirmed" && <button type="button" className="button ghost small" onClick={() => void confirm(submission.hash)}>Check confirmation</button>}
          </div>
        </div>
      ) : (
        <button type="button" className={`button secondary${small ? " small" : ""}`} onClick={() => void cancel()} disabled={disabled || !signer || phase !== "idle"} aria-live="polite">
          {phase === "idle" ? "Cancel lease" : labels[phase]}
        </button>
      )}
      {error && <div className="error-box" role="alert">{error}</div>}
    </div>
  );
}
