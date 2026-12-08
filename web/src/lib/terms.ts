import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { hexToBytes, keccak256, toHex, type Address, type Hex } from "viem";
import { canonicalJson } from "./canonical";
import { clampInt, parseTusd8 } from "./format";

export type LeaseTerms = {
  version: "1";
  label: "Live" | "Sample";
  property: { address: string; unit: string; description: string; included: string; rules: string };
  money: {
    rentBaseUnits: string; reserveBaseUnits: string; periods: number; periodSeconds: number;
    graceSeconds: number; cureSeconds: number; claimSeconds: number; responseSeconds: number; hardTimeoutSeconds: number;
  };
  parties: { landlord: Address; tenant?: Address; inviteSigner?: Address };
};

export type TermsInput = {
  address: string; unit: string; description: string; included: string; rules: string;
  rent: string; months: string; reserveMonths: string; graceDays: string; cureDays: string;
  claimDays: string; responseDays: string; hardTimeoutDays: string;
};

export const PERIOD_SECONDS = 30 * 86_400;
export const TERM_DEFAULTS: TermsInput = {
  address: "", unit: "", description: "", included: "", rules: "",
  rent: "", months: "12", reserveMonths: "2", graceDays: "5", cureDays: "14",
  claimDays: "14", responseDays: "14", hardTimeoutDays: "30",
};

function text(value: string, label: string, maximum: number) {
  const trimmed = value.trim();
  if (trimmed.length > maximum) throw new Error(`${label} is too long. Keep it under ${maximum} characters.`);
  return trimmed;
}

/** Build the exact object that is hashed into the lease. Keep this deterministic. */
export function buildTerms(input: TermsInput, landlord: Address, party: { tenant?: Address; inviteSigner?: Address }): LeaseTerms {
  const rent = parseTusd8(input.rent);
  if (rent <= 0n) throw new Error("Enter a monthly rent greater than zero.");
  const months = clampInt(input.months, 1, 36, "Lease length");
  const reserveMonths = clampInt(input.reserveMonths, 1, 3, "Reserve");
  const graceDays = clampInt(input.graceDays, 0, 30, "Grace period");
  const cureDays = clampInt(input.cureDays, 1, 60, "Cure window");
  const claimDays = clampInt(input.claimDays, 1, 60, "Claim window");
  const responseDays = clampInt(input.responseDays, 1, 60, "Response window");
  const hardTimeoutDays = clampInt(input.hardTimeoutDays, 1, 90, "Dispute timeout");
  const address = text(input.address, "Property address", 200);
  if (!address) throw new Error("Add the property address or area.");
  if (!party.tenant && !party.inviteSigner) throw new Error("An invitation is required.");
  if (party.tenant && party.inviteSigner) throw new Error("Choose a tenant or an invitation, not both.");
  return {
    version: "1",
    label: "Live",
    property: {
      address,
      unit: text(input.unit, "Unit", 60),
      description: text(input.description, "Description", 600),
      included: text(input.included, "Included items", 600),
      rules: text(input.rules, "House rules", 1_200),
    },
    money: {
      rentBaseUnits: String(rent),
      reserveBaseUnits: String(rent * BigInt(reserveMonths)),
      periods: months,
      periodSeconds: PERIOD_SECONDS,
      graceSeconds: graceDays * 86_400,
      cureSeconds: cureDays * 86_400,
      claimSeconds: claimDays * 86_400,
      responseSeconds: responseDays * 86_400,
      hardTimeoutSeconds: hardTimeoutDays * 86_400,
    },
    parties: { landlord, ...(party.tenant ? { tenant: party.tenant } : {}), ...(party.inviteSigner ? { inviteSigner: party.inviteSigner } : {}) },
  };
}

export function canonicalTerms(terms: LeaseTerms) { return canonicalJson(terms); }
export function termsHash(terms: LeaseTerms) { return keccak256(toHex(canonicalTerms(terms))); }

export function newInviteKey() {
  const key = generatePrivateKey();
  return { key, address: privateKeyToAccount(key).address };
}

async function documentKey(inviteKey: Hex) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`rentave-document:${inviteKey.toLowerCase()}`));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptDocument(canonical: string, inviteKey: Hex) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await documentKey(inviteKey), new TextEncoder().encode(canonical));
  return { iv: toHex(iv), ciphertext: toHex(new Uint8Array(encrypted)) };
}

export async function decryptDocument(iv: Hex, ciphertext: Hex, inviteKey: Hex) {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(hexToBytes(iv)) },
    await documentKey(inviteKey),
    new Uint8Array(hexToBytes(ciphertext)),
  );
  return new TextDecoder().decode(decrypted);
}

export function parseTerms(canonical: string): LeaseTerms {
  const value = JSON.parse(canonical) as LeaseTerms;
  if (value.version !== "1" || !value.property || !value.money || !value.parties
    || typeof value.money.rentBaseUnits !== "string" || typeof value.money.reserveBaseUnits !== "string") {
    throw new Error("The lease document is not in the expected form.");
  }
  return value;
}

export function termsSummary(terms: LeaseTerms) {
  const rent = BigInt(terms.money.rentBaseUnits);
  const reserve = BigInt(terms.money.reserveBaseUnits);
  return {
    rent,
    reserve,
    periods: terms.money.periods,
    dueNow: rent + reserve,
    totalRent: rent * BigInt(terms.money.periods),
  };
}
