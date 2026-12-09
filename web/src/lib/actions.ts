import {
  authorizationWindow, forwardRequestTypedData, inviteClaimTypedData, leaseVaultAbi, leaseVaultForwarderAbi,
  receiveTypedData, TUSD8_ADDRESS,
} from "@aevum-kit/aevum";
import {
  encodeFunctionData, parseEventLogs, parseSignature, toHex, zeroAddress, type Address, type Hex,
  type TransactionReceipt, type TypedDataDefinition,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { relayForward, relayPayment, waitForReceipt } from "./api";
import { deployment, publicClient, readLease } from "./chain";
import { checkPaymentReceipt } from "./payment-receipts";
import { termsHash, type LeaseTerms } from "./terms";

export type Signer = { address: Address; signTypedData(typedData: TypedDataDefinition): Promise<Hex> };
export type ChainAction = { hash: Hex; label: string; receipt: TransactionReceipt };

const salt = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
function receiveFor(chainId: number, token: Address, message: Parameters<typeof receiveTypedData>[2]) {
  return receiveTypedData(chainId, token, message) as unknown as TypedDataDefinition;
}
function split(signature: Hex) {
  const parsed = parseSignature(signature);
  return { v: Number(parsed.v ?? (parsed.yParity === 0 ? 27n : 28n)), r: parsed.r, s: parsed.s };
}

export async function acceptLease(leaseId: bigint, tenant: Address, inviteSignature: Hex | null, signer: Signer): Promise<ChainAction> {
  const lease = await readLease(leaseId);
  const paymentSalt = salt();
  const nonce = await publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "acceptNonce", args: [leaseId, paymentSalt] });
  const value = BigInt(lease.reserveTarget) + BigInt(lease.rent);
  const window = authorizationWindow();
  const signature = await signer.signTypedData(receiveFor(44005, TUSD8_ADDRESS, {
    from: tenant, to: deployment.vault.address, value, validAfter: window.validAfter, validBefore: window.validBefore, nonce,
  }));
  const { v, r, s } = split(signature);
  const data = encodeFunctionData({ abi: leaseVaultAbi, functionName: "acceptLease", args: [
    leaseId, tenant, inviteSignature ?? "0x", paymentSalt, window.validAfter, window.validBefore, v, r, s,
  ] });
  const result = await relayPayment(data);
  const receipt = await waitForReceipt(result.hash);
  checkPaymentReceipt(receipt, deployment.vault.address, { kind: "accept", leaseId, tenant,
    payout: lease.payout, amount: lease.rent, reserve: lease.reserveTarget });
  return { hash: receipt.transactionHash, label: "Lease accepted and funded", receipt };
}

export async function payRent(leaseId: bigint, period: number, signer: Signer): Promise<ChainAction> {
  const lease = await readLease(leaseId);
  const paymentSalt = salt();
  const nonce = await publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "rentNonce", args: [leaseId, period, paymentSalt] });
  const window = authorizationWindow();
  const signature = await signer.signTypedData(receiveFor(44005, TUSD8_ADDRESS, {
    from: lease.tenant, to: deployment.vault.address, value: BigInt(lease.rent), validAfter: window.validAfter, validBefore: window.validBefore, nonce,
  }));
  const { v, r, s } = split(signature);
  const data = encodeFunctionData({ abi: leaseVaultAbi, functionName: "payRent", args: [
    leaseId, period, paymentSalt, window.validAfter, window.validBefore, v, r, s,
  ] });
  const result = await relayPayment(data);
  const receipt = await waitForReceipt(result.hash);
  checkPaymentReceipt(receipt, deployment.vault.address, { kind: "rent", leaseId, tenant: lease.tenant,
    payout: lease.payout, period, amount: lease.rent });
  return { hash: receipt.transactionHash, label: "Rent paid", receipt };
}

export async function topUpReserve(leaseId: bigint, amount: bigint, signer: Signer): Promise<ChainAction> {
  const lease = await readLease(leaseId);
  const paymentSalt = salt();
  const nonce = await publicClient.readContract({ address: deployment.vault.address, abi: leaseVaultAbi, functionName: "topUpNonce", args: [leaseId, amount, paymentSalt] });
  const window = authorizationWindow();
  const signature = await signer.signTypedData(receiveFor(44005, TUSD8_ADDRESS, {
    from: lease.tenant, to: deployment.vault.address, value: amount, validAfter: window.validAfter, validBefore: window.validBefore, nonce,
  }));
  const { v, r, s } = split(signature);
  const data = encodeFunctionData({ abi: leaseVaultAbi, functionName: "topUpReserve", args: [
    leaseId, amount, paymentSalt, window.validAfter, window.validBefore, v, r, s,
  ] });
  const result = await relayPayment(data);
  const receipt = await waitForReceipt(result.hash);
  checkPaymentReceipt(receipt, deployment.vault.address, { kind: "top-up", leaseId, tenant: signer.address, amount });
  return { hash: receipt.transactionHash, label: "Reserve topped up", receipt };
}

async function submitForwardAction(data: Hex, signer: Signer, gas: bigint, onPhase?: (phase: "signing" | "submitting") => void) {
  const nonce = await publicClient.readContract({ address: deployment.forwarder.address, abi: leaseVaultForwarderAbi, functionName: "nonces", args: [signer.address] });
  const deadline = Math.floor(Date.now() / 1000) + 30 * 60;
  const request = { from: signer.address, to: deployment.vault.address, gas, nonce, deadline, data };
  onPhase?.("signing");
  const signature = await signer.signTypedData(forwardRequestTypedData(44005, deployment.forwarder.address, request));
  onPhase?.("submitting");
  return relayForward({
    from: signer.address, to: deployment.vault.address, value: "0", gas: String(gas), deadline: String(deadline), data,
  }, signature);
}

export async function forwardAction(data: Hex, signer: Signer, gas = 700_000n): Promise<ChainAction> {
  const result = await submitForwardAction(data, signer, gas);
  const receipt = await waitForReceipt(result.hash);
  if (receipt.status !== "success") throw new Error("Aevum did not execute the action. Check the lease before trying again.");
  return { hash: receipt.transactionHash, label: "Action confirmed", receipt };
}

export async function createLease(terms: LeaseTerms, inviteSigner: Address, signer: Signer): Promise<ChainAction & { leaseId: bigint }> {
  const params = {
    tenant: zeroAddress, inviteSigner, payout: signer.address,
    rent: BigInt(terms.money.rentBaseUnits), reserveTarget: BigInt(terms.money.reserveBaseUnits),
    period: terms.money.periodSeconds, numPeriods: terms.money.periods, grace: terms.money.graceSeconds,
    cureWindow: terms.money.cureSeconds, claimWindow: terms.money.claimSeconds,
    responseWindow: terms.money.responseSeconds, hardTimeout: terms.money.hardTimeoutSeconds,
    termsHash: termsHash(terms),
  };
  const data = encodeFunctionData({ abi: leaseVaultAbi, functionName: "createLease", args: [params] });
  const action = await forwardAction(data, signer, 900_000n);
  const events = parseEventLogs({ abi: leaseVaultAbi, eventName: "LeaseCreated",
    logs: action.receipt.logs.filter((log) => log.address.toLowerCase() === deployment.vault.address.toLowerCase()) });
  const mine = events.filter((event) => event.transactionHash === action.hash && event.args.landlord?.toLowerCase() === signer.address.toLowerCase());
  if (!mine.length || mine[0].args.leaseId === undefined) throw new Error("The lease was confirmed but its number could not be read.");
  return { ...action, leaseId: mine[0].args.leaseId };
}

export async function inviteSignature(leaseId: bigint, tenant: Address, inviteKey: Hex) {
  return privateKeyToAccount(inviteKey).signTypedData(inviteClaimTypedData(44005, deployment.vault.address, leaseId, tenant));
}

export function submitLeaseCancellation(leaseId: bigint, signer: Signer, onPhase: (phase: "signing" | "submitting") => void) {
  const data = encodeFunctionData({ abi: leaseVaultAbi, functionName: "cancelLease", args: [leaseId] });
  return submitForwardAction(data, signer, 700_000n, onPhase);
}

export async function confirmLeaseCancellation(leaseId: bigint, hash: Hex) {
  const receipt = await waitForReceipt(hash);
  const events = parseEventLogs({ abi: leaseVaultAbi, eventName: "LeaseCancelled",
    logs: receipt.logs.filter((log) => log.address.toLowerCase() === deployment.vault.address.toLowerCase()) });
  const cancelled = receipt.status === "success" && events.some((event) => event.args.leaseId === leaseId);
  return { hash: receipt.transactionHash, cancelled };
}
export async function claimMissedRent(leaseId: bigint, period: number, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "claimMissedRent", args: [leaseId, period] }), signer);
}
export async function terminateForDefault(leaseId: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "terminateForDefault", args: [leaseId] }), signer);
}
export async function startMoveOut(leaseId: bigint, checklistHash: Hex, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "startMoveOut", args: [leaseId, checklistHash] }), signer);
}
export async function proposeDeductions(leaseId: bigint, amount: bigint, itemsHash: Hex, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "proposeDeductions", args: [leaseId, amount, itemsHash] }), signer);
}
export async function acceptDeductions(leaseId: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "acceptDeductions", args: [leaseId] }), signer);
}
export async function counterDeductions(leaseId: bigint, conceded: bigint, itemsHash: Hex, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "counterDeductions", args: [leaseId, conceded, itemsHash] }), signer);
}
export async function proposeSplit(leaseId: bigint, landlordShare: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "proposeSplit", args: [leaseId, landlordShare] }), signer);
}
export async function confirmSplit(leaseId: bigint, landlordShare: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "confirmSplit", args: [leaseId, landlordShare] }), signer);
}
export async function finalizeSilent(leaseId: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "finalizeSilent", args: [leaseId] }), signer);
}
export async function finalizeTimeout(leaseId: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "finalizeTimeout", args: [leaseId] }), signer);
}
export async function releaseIfLandlordSilent(leaseId: bigint, signer: Signer) {
  return forwardAction(encodeFunctionData({ abi: leaseVaultAbi, functionName: "releaseIfLandlordSilent", args: [leaseId] }), signer);
}
