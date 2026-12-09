"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readChainTime, readLease, readPeriods, type Lease, type PeriodView } from "./chain";

export type LeaseData = {
  lease: Lease;
  periods: PeriodView[];
  now: bigint;
};

export function chainErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes("LeaseNotFound")) return "That lease was not found on Aevum Testnet.";
  if (/fetch|network|timeout|timed out/i.test(text)) return "Aevum did not answer. Check your connection and try again.";
  return "The lease could not be read from Aevum. Try again.";
}

export function useLeaseData(id: bigint | null) {
  const [snapshot, setSnapshot] = useState<{ id: bigint; data: LeaseData } | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(null);
  const revision = useRef(0);
  const pending = useRef<bigint | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (quiet && pending.current === id) return;
    const attempt = ++revision.current;
    if (id === null) { setLoading(false); setSnapshot(null); return; }
    pending.current = id;
    if (!quiet) setLoading(true);
    try {
      const [{ now }, lease] = await Promise.all([readChainTime(), readLease(id)]);
      const periods = await readPeriods(id, lease, now);
      if (attempt !== revision.current) return;
      setSnapshot({ id, data: { lease, periods, now } });
      setError(null);
    } catch (cause) {
      if (attempt !== revision.current) return;
      setError(chainErrorMessage(cause));
    } finally {
      if (attempt === revision.current) { pending.current = null; setLoading(false); }
    }
  }, [id]);

  useEffect(() => {
    void load();
    return () => { revision.current++; pending.current = null; };
  }, [load]);

  useEffect(() => {
    if (id === null) return;
    const timer = setInterval(() => void load(true), 20_000);
    return () => clearInterval(timer);
  }, [id, load]);

  return { data: snapshot?.id === id ? snapshot.data : null, loading, error, reload: load };
}
