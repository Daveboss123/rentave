"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readChainTime, readEvents, readLease, readPeriods, type FeedEvent, type Lease, type PeriodView } from "./chain";

export type LeaseData = {
  lease: Lease;
  periods: PeriodView[];
  events: FeedEvent[];
  now: bigint;
};

export function chainErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes("LeaseNotFound")) return "That lease was not found on Aevum Testnet.";
  if (/fetch|network|timeout|timed out/i.test(text)) return "Aevum did not answer. Check your connection and try again.";
  return "The lease could not be read from Aevum. Try again.";
}

export function useLeaseData(id: bigint | null, options: { events?: boolean } = {}) {
  const [data, setData] = useState<LeaseData | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(async (quiet = false) => {
    if (id === null) { setLoading(false); setData(null); return; }
    if (!quiet) setLoading(true);
    try {
      const [{ now }, lease] = await Promise.all([readChainTime(), readLease(id)]);
      const periods = await readPeriods(id, lease, now);
      let events: FeedEvent[] = [];
      if (options.events !== false) {
        events = await readEvents(String(id)).catch(() => []);
      }
      if (!alive.current) return;
      setData({ lease, periods, events, now });
      setError(null);
    } catch (cause) {
      if (!alive.current) return;
      setError(chainErrorMessage(cause));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [id, options.events]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
  }, [load]);

  useEffect(() => {
    if (id === null) return;
    const timer = setInterval(() => void load(true), 20_000);
    return () => clearInterval(timer);
  }, [id, load]);

  return { data, loading, error, reload: () => load() };
}
