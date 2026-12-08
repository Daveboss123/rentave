import type { Address, Hash, Hex } from "viem";
import { publicClient } from "./chain";

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
  const body = await response.json().catch(() => ({})) as { error?: { code?: string; message?: string } } & T;
  if (!response.ok) throw new ApiError(body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "That request could not be completed.", response.status);
  return body as T;
}

export async function getSession() {
  return request<{ address: Address | null }>("/api/auth/session");
}
export async function startSession(address: Address, sign: (message: string) => Promise<Hex>) {
  const challenge = await request<{ challengeId: string; message: string; origin?: string }>(`/api/auth/nonce?address=${address}`);
  if (challenge.origin && typeof window !== "undefined" && challenge.origin !== window.location.origin) {
    throw new ApiError("BAD_ORIGIN", `Open ${challenge.origin} to sign in.`, 403);
  }
  const signature = await sign(challenge.message);
  return request<{ address: Address }>("/api/auth/verify", { method: "POST", body: JSON.stringify({ challengeId: challenge.challengeId, signature }) });
}
export async function endSession() { return request<{ address: null }>("/api/auth/session", { method: "DELETE" }); }

export async function saveDocument(leaseId: string, canonicalJson: string, inviteEnvelope?: { iv: Hex; ciphertext: Hex }) {
  return request<{ termsHash: Hash }>(`/api/leases/${leaseId}/document`, {
    method: "PUT", body: JSON.stringify({ canonicalJson, ...(inviteEnvelope ? { inviteEnvelope } : {}) }),
  });
}
export async function getDocument(leaseId: string) {
  return request<{ canonicalJson: string; termsHash: Hash }>(`/api/leases/${leaseId}/document`);
}
export async function getInviteEnvelope(leaseId: string) {
  return request<{ termsHash: Hash; iv: Hex; ciphertext: Hex }>(`/api/leases/${leaseId}/invite-envelope`);
}

type ForwardRequest = { from: Address; to: Address; value: string; gas: string; deadline: string; data: Hex };
export async function relayPayment(data: Hex) {
  return request<{ hash: Hash; uncertain: boolean }>("/api/relay", { method: "POST", body: JSON.stringify({ kind: "payment", data }) });
}
export async function relayForward(forward: ForwardRequest, signature: Hex) {
  return request<{ hash: Hash; uncertain: boolean }>("/api/relay", { method: "POST", body: JSON.stringify({ kind: "forward", request: forward, signature }) });
}

export async function waitForReceipt(hash: Hash) {
  return publicClient.waitForTransactionReceipt({ hash, timeout: 90_000, pollingInterval: 2_000 });
}

export async function createShare(leaseId: string) {
  return request<{ token: string; path: string; expiresAt: number }>("/api/record/share", { method: "POST", body: JSON.stringify({ leaseId }) });
}
export async function revokeShare(token: string) {
  return request<{ revoked: true }>("/api/record/share", { method: "DELETE", body: JSON.stringify({ token }) });
}
export async function readShare(token: string) {
  return request<{ leaseId: string; expiresAt: number }>(`/api/record/share?token=${token}`);
}
