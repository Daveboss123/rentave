"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Address } from "viem";
import { endSession, getSession, startSession } from "./api";
import { useWallet } from "./wallet";

type Session = {
  address: Address | null;
  loading: boolean;
  error: string | null;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
};

const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  const [address, setAddress] = useState<Address | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await getSession();
      setAddress(result.address);
      setError(null);
    } catch { setError("The sign-in service is unavailable. You can still read the lease."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const signIn = useCallback(async () => {
    if (!wallet.address) throw new Error("Connect a wallet first.");
    setError(null);
    try { const result = await startSession(wallet.address, wallet.signMessage); setAddress(result.address); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed."); throw cause; }
  }, [wallet.address, wallet.signMessage]);

  const signOut = useCallback(async () => {
    try { await endSession(); } finally { setAddress(null); }
  }, []);

  const value = useMemo(() => ({ address, loading, error, signIn, signOut, refresh }), [address, loading, error, signIn, signOut, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
