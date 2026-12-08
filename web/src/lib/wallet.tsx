"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createWalletClient, custom, type Address, type Hex, type TypedDataDefinition } from "viem";
import { aevumTestnet } from "@aevum-kit/aevum";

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
  disconnect(): void;
  switchToAevum(): Promise<void>;
  signMessage(message: string): Promise<Hex>;
  signTypedData(typedData: TypedDataDefinition): Promise<Hex>;
};

const Context = createContext<Wallet | null>(null);
const RPC = process.env.NEXT_PUBLIC_AEVUM_RPC_URL || aevumTestnet.rpcUrls.default.http[0];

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

  const refreshChain = useCallback(async (provider: Provider) => {
    const value = await provider.request({ method: "eth_chainId" });
    setChainId(Number.parseInt(String(value), 16));
  }, []);

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider) return;
    setAvailable(true);
    provider.request({ method: "eth_accounts" }).then((accounts) => {
      const first = Array.isArray(accounts) ? accounts[0] : null;
      if (typeof first === "string") setAddress(first as Address);
    }).catch(() => undefined);
    refreshChain(provider).catch(() => undefined);
    const onAccounts = (...args: unknown[]) => {
      const accounts = args[0];
      const first = Array.isArray(accounts) ? accounts[0] : null;
      setAddress(typeof first === "string" ? first as Address : null);
    };
    const onChain = (...args: unknown[]) => setChainId(Number.parseInt(String(args[0]), 16));
    provider.on?.("accountsChanged", onAccounts);
    provider.on?.("chainChanged", onChain);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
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
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      const first = Array.isArray(accounts) ? accounts[0] : null;
      if (typeof first !== "string") throw new Error("No account selected.");
      setAddress(first as Address);
      await refreshChain(provider);
      const current = await provider.request({ method: "eth_chainId" });
      if (Number.parseInt(String(current), 16) !== aevumTestnet.id) await switchToAevum();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }, [refreshChain, switchToAevum]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setError(null);
  }, []);

  const signMessage = useCallback(async (text: string) => {
    if (!window.ethereum || !address) throw new Error("Connect a wallet first.");
    return client(window.ethereum).signMessage({ account: address, message: text });
  }, [address]);

  const signTypedData = useCallback(async (typedData: TypedDataDefinition) => {
    if (!window.ethereum || !address) throw new Error("Connect a wallet first.");
    return client(window.ethereum).signTypedData({ account: address, ...typedData } as Parameters<ReturnType<typeof client>["signTypedData"]>[0]);
  }, [address]);

  const value = useMemo<Wallet>(() => ({ address, chainId, available, busy, error, connect, disconnect, switchToAevum, signMessage, signTypedData }),
    [address, chainId, available, busy, error, connect, disconnect, switchToAevum, signMessage, signTypedData]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWallet() {
  const value = useContext(Context);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
