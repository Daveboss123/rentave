"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Address } from "viem";
import { endSession, getSession, startSession } from "./api";
import { useWallet } from "./wallet";
import { sameWalletAddress } from "./wallet-address";

type Session = {
  address: Address | null;
  loading: boolean;
  signedIn: boolean;
  signingIn: boolean;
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
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revision = useRef(0);
  const pendingSignIn = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    const attempt = revision.current;
    try {
      const result = await getSession();
      if (attempt === revision.current) {
        setAddress(result.address);
        setError(null);
      }
    } catch {
      if (attempt === revision.current) setError("The sign-in service is unavailable. You can still read the lease.");
    } finally {
      if (attempt === revision.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const signIn = useCallback(async () => {
    const account = wallet.address;
    if (!account) throw new Error("Connect a wallet first.");
    if (pendingSignIn.current) return pendingSignIn.current;
    const attempt = ++revision.current;
    setLoading(false);
    setSigningIn(true);
    setError(null);
    const pending = (async () => {
      try {
        await startSession(account, wallet.signMessage);
        // A valid wallet signature is not enough if the browser blocked the session cookie.
        const result = await getSession();
        if (attempt === revision.current) setAddress(result.address);
        if (!sameWalletAddress(result.address, account)) {
          throw new Error("Rentave couldn’t keep your sign-in. Allow cookies for this site, then try again.");
        }
      } catch (cause) {
        if (attempt === revision.current) setError(cause instanceof Error ? cause.message : "Sign-in failed.");
        throw cause;
      } finally {
        pendingSignIn.current = null;
        setSigningIn(false);
      }
    })();
    pendingSignIn.current = pending;
    return pending;
  }, [wallet.address, wallet.signMessage]);

  const signOut = useCallback(async () => {
    const attempt = ++revision.current;
    setError(null);
    try {
      await endSession();
      if (attempt === revision.current) setAddress(null);
    } catch (cause) {
      if (attempt === revision.current) setError(cause instanceof Error ? cause.message : "Sign-out failed.");
    } finally {
      if (attempt === revision.current) setLoading(false);
    }
  }, []);

  const signedIn = sameWalletAddress(address, wallet.address);
  const value = useMemo(() => ({ address, loading, signedIn, signingIn, error, signIn, signOut, refresh }),
    [address, loading, signedIn, signingIn, error, signIn, signOut, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
