"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createWalletClient, custom, type Address, type Hex, type TypedDataDefinition } from "viem";
import { aevumTestnet } from "@aevum-kit/aevum";
import { sameWalletAddress } from "./wallet-address";

type Provider = {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, handler: (...args: unknown[]) => void): void;
  removeListener?(event: string, handler: (...args: unknown[]) => void): void;
};
declare global { interface Window { ethereum?: Provider } }

type Wallet = {
  address: Address | null;
  chainId: number | null;
  available: boolean;
  busy: boolean;
  error: string | null;
  connect(): Promise<void>;
  switchAccount(): Promise<void>;
  disconnect(): void;
  switchToAevum(): Promise<void>;
  signMessage(message: string): Promise<Hex>;
  signTypedData(typedData: TypedDataDefinition): Promise<Hex>;
};

const Context = createContext<Wallet | null>(null);
const RPC = process.env.NEXT_PUBLIC_AEVUM_RPC_URL || aevumTestnet.rpcUrls.default.http[0];
const DISCONNECTED = "rentave-wallet-disconnected";

function firstAccount(accounts: unknown): Address | null {
  const first = Array.isArray(accounts) ? accounts[0] : null;
  return typeof first === "string" && /^0x[0-9a-fA-F]{40}$/.test(first) ? first as Address : null;
}

function rememberDisconnect(value: boolean) {
  try {
    if (value) window.localStorage.setItem(DISCONNECTED, "1");
    else window.localStorage.removeItem(DISCONNECTED);
  } catch { /* A browser can disallow storage. */ }
}

function message(error: unknown) {
  if (typeof error === "object" && error && "code" in error && (error as { code?: number }).code === 4001) return "The wallet request was cancelled.";
  return "The wallet could not complete that request. Try again.";
}

function client(provider: Provider) {
  return createWalletClient({ chain: aevumTestnet, transport: custom(provider) });
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const disconnected = useRef(false);
  const accountRevision = useRef(0);

  const refreshChain = useCallback(async (provider: Provider) => {
    const value = await provider.request({ method: "eth_chainId" });
    const chain = Number.parseInt(String(value), 16);
    if (!disconnected.current) setChainId(Number.isFinite(chain) ? chain : null);
    return chain;
  }, []);

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider) return;
    setAvailable(true);
    let active = true;
    try { disconnected.current = window.localStorage.getItem(DISCONNECTED) === "1"; }
    catch { /* Keep the in-memory preference. */ }
    const syncAccount = () => {
      if (disconnected.current) return;
      const attempt = ++accountRevision.current;
      provider.request({ method: "eth_accounts" }).then((accounts) => {
        if (active && !disconnected.current && attempt === accountRevision.current) {
          const next = firstAccount(accounts);
          setAddress((current) => sameWalletAddress(current, next) ? current : next);
        }
      }).catch(() => undefined);
      refreshChain(provider).catch(() => undefined);
    };
    syncAccount();
    const onAccounts = (...args: unknown[]) => {
      if (disconnected.current) return;
      accountRevision.current++;
      const next = firstAccount(args[0]);
      setAddress((current) => sameWalletAddress(current, next) ? current : next);
      setError(null);
    };
    const onChain = (...args: unknown[]) => { if (!disconnected.current) setChainId(Number.parseInt(String(args[0]), 16)); };
    provider.on?.("accountsChanged", onAccounts);
    provider.on?.("chainChanged", onChain);
    window.addEventListener("focus", syncAccount);
    return () => {
      active = false;
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
      window.removeEventListener("focus", syncAccount);
    };
  }, [refreshChain]);

  const switchToAevum = useCallback(async () => {
    const provider = window.ethereum;
    if (!provider) throw new Error("No wallet found.");
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: `0x${aevumTestnet.id.toString(16)}` }] });
    } catch (error) {
      if ((error as { code?: number }).code !== 4902) throw error;
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: `0x${aevumTestnet.id.toString(16)}`,
          chainName: aevumTestnet.name,
          nativeCurrency: aevumTestnet.nativeCurrency,
          rpcUrls: [RPC],
          blockExplorerUrls: [aevumTestnet.blockExplorers?.default.url],
        }],
      });
    }
    await refreshChain(provider);
  }, [refreshChain]);

  const connect = useCallback(async () => {
    setError(null);
    const provider = window.ethereum;
    if (!provider) { setError("Install a browser wallet such as MetaMask, or open this page in a wallet browser."); return; }
    setBusy(true);
    try {
      const account = firstAccount(await provider.request({ method: "eth_requestAccounts" }));
      if (!account) throw new Error("No account selected.");
      accountRevision.current++;
      disconnected.current = false;
      rememberDisconnect(false);
      setAddress(account);
      if (await refreshChain(provider) !== aevumTestnet.id) await switchToAevum();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }, [refreshChain, switchToAevum]);

  const disconnect = useCallback(() => {
    disconnected.current = true;
    accountRevision.current++;
    rememberDisconnect(true);
    setAddress(null);
    setChainId(null);
    setError(null);
  }, []);

  const switchAccount = useCallback(async () => {
    const provider = window.ethereum;
    if (!provider) { setError("Open Rentave in a browser with your wallet installed."); return; }
    setBusy(true);
    setError(null);
    try {
      await provider.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
      const account = firstAccount(await provider.request({ method: "eth_accounts" }));
      if (!account || sameWalletAddress(account, address)) {
        setError("Select the account you want to use in your wallet, then return to Rentave.");
        return;
      }
      accountRevision.current++;
      disconnected.current = false;
      rememberDisconnect(false);
      setAddress(account);
      await refreshChain(provider);
    } catch (cause) {
      const code = (cause as { code?: number } | null)?.code;
      setError(code === 4001 ? "Account switch was cancelled." : "Open your wallet and select a different account, then return here.");
    } finally { setBusy(false); }
  }, [address, refreshChain]);

  const signMessage = useCallback(async (text: string) => {
    if (!window.ethereum || !address) throw new Error("Connect a wallet first.");
    return client(window.ethereum).signMessage({ account: address, message: text });
  }, [address]);

  const signTypedData = useCallback(async (typedData: TypedDataDefinition) => {
    if (!window.ethereum || !address) throw new Error("Connect a wallet first.");
    return client(window.ethereum).signTypedData({ account: address, ...typedData } as Parameters<ReturnType<typeof client>["signTypedData"]>[0]);
  }, [address]);

  const value = useMemo<Wallet>(() => ({ address, chainId, available, busy, error, connect, switchAccount, disconnect, switchToAevum, signMessage, signTypedData }),
    [address, chainId, available, busy, error, connect, switchAccount, disconnect, switchToAevum, signMessage, signTypedData]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWallet() {
  const value = useContext(Context);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
