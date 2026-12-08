import { aevumDeployment } from "@aevum-kit/aevum";
import type { Address, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sameWalletAddress } from "./wallet-address";

export type InviteBackupScope = { leaseId: string; landlord: Address; inviteSigner: Address };

type Backup = { wrappingKey: CryptoKey; iv: ArrayBuffer; ciphertext: ArrayBuffer };
const storeName = "invitations";
const encoder = new TextEncoder();

function backupId(scope: InviteBackupScope) {
  const { chainId, vault } = aevumDeployment;
  return `${chainId}:${vault.address.toLowerCase()}:${scope.leaseId}:${scope.landlord.toLowerCase()}:${scope.inviteSigner.toLowerCase()}`;
}

export function verifiedInviteKey(value: string | null, inviteSigner: Address): Hex | null {
  if (!value || !/^0x[0-9a-fA-F]{64}$/.test(value)) return null;
  try {
    const key = value as Hex;
    return sameWalletAddress(privateKeyToAccount(key).address, inviteSigner) ? key : null;
  } catch { return null; }
}

export function keyFromLeaseFragment(fragment: string, scope: InviteBackupScope) {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  return params.get("lease") === scope.leaseId ? verifiedInviteKey(params.get("key"), scope.inviteSigner) : null;
}

export function keyFromInvitationLink(value: string, scope: InviteBackupScope) {
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    if (url.pathname === `/invite/${scope.leaseId}`) return verifiedInviteKey(url.hash.slice(1), scope.inviteSigner);
    if (url.pathname === `/app/leases/${scope.leaseId}` || url.pathname === "/app/leases/new") {
      return keyFromLeaseFragment(url.hash, scope);
    }
    return null;
  } catch { return null; }
}

export function invitationPath(leaseId: string, key: Hex) { return `/invite/${leaseId}#${key}`; }

async function inStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("rentave-invite-backups", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

function encryption(id: string, iv: ArrayBuffer): AesGcmParams {
  return { name: "AES-GCM", iv, additionalData: encoder.encode(id) };
}

export async function saveInviteBackup(scope: InviteBackupScope, inviteKey: Hex): Promise<boolean> {
  if (!verifiedInviteKey(inviteKey, scope.inviteSigner)) return false;
  const id = backupId(scope);
  try {
    // Persist ciphertext and a non-exportable browser key, never the invitation in plaintext.
    const wrappingKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12)).buffer;
    const ciphertext = await crypto.subtle.encrypt(encryption(id, iv), wrappingKey, encoder.encode(inviteKey));
    await inStore("readwrite", (store) => store.put({ wrappingKey, iv, ciphertext } satisfies Backup, id));
    return true;
  } catch { return false; }
}

export async function readInviteBackup(scope: InviteBackupScope): Promise<Hex | null> {
  const id = backupId(scope);
  try {
    const backup: Backup | undefined = await inStore("readonly", (store) => store.get(id));
    if (!backup) return null;
    const plaintext = await crypto.subtle.decrypt(encryption(id, backup.iv), backup.wrappingKey, backup.ciphertext);
    return verifiedInviteKey(new TextDecoder().decode(plaintext), scope.inviteSigner);
  } catch { return null; }
}

export async function forgetInviteBackup(scope: InviteBackupScope) {
  try { await inStore("readwrite", (store) => store.delete(backupId(scope))); }
  catch { /* Storage can be unavailable. A used or cancelled invitation cannot be reused. */ }
}
