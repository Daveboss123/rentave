import { receiveTypedData } from "@aevum-kit/aevum";
import {
  decodeFunctionData, encodeFunctionData, getAddress, isAddress, recoverAddress, recoverTypedDataAddress,
  serializeSignature, zeroAddress, type Address, type Hex,
} from "viem";
import { z } from "zod";
import { leaseVaultAbi, leaseVaultForwarderAbi } from "@aevum-kit/aevum";
import { readLease, refused, type LeaseFacts } from "./chain";
import { amountMatches, isForwardedFunction, isPaymentFunction } from "../lib/relay-policy";
import { ApiError, checkOrigin, clientBucket, json, readJson, requireApi } from "./http";
import { validate } from "./shape";
import type { Services } from "./services";
import { sendLegacy } from "./tx";
import { requireDeductionEvidence } from "./evidence";

const callData = z.string().regex(/^0x(?:[0-9a-fA-F]{2}){1,8192}$/).transform((value) => value as Hex);
const forwardRequest = z.strictObject({
  from: z.string().refine((value) => isAddress(value)).transform((value) => getAddress(value)),
  to: z.string().refine((value) => isAddress(value)).transform((value) => getAddress(value)),
  value: z.string().regex(/^(0|[1-9]\d{0,77})$/).transform((value) => BigInt(value)),
  gas: z.string().regex(/^(0|[1-9]\d{0,77})$/).transform((value) => BigInt(value)),
  deadline: z.string().regex(/^(0|[1-9]\d{0,15})$/).transform((value) => Number(value))
    .refine((value) => value <= 281_474_976_710_655),
  data: callData,
});
const payload = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("payment"), data: callData }),
  z.strictObject({ kind: z.literal("forward"), request: forwardRequest,
    signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/).transform((value) => value as Hex) }),
]);

const STATUS = { proposed: 0, active: 1, ending: 2, disputed: 3, closed: 4, cancelled: 5 } as const;
const DAY = 24 * 60 * 60_000;

function address(value: unknown, label: string): Address {
  requireApi(typeof value === "string" && isAddress(value), 400, "BAD_CALLDATA", `${label} is invalid.`);
  return getAddress(value);
}
function amount(value: unknown) {
  return typeof value === "bigint" ? value : BigInt(value as number | string);
}
function future(value: bigint, now: bigint, label: string) {
  requireApi(value > now, 409, "AUTHORIZATION_EXPIRED", `${label} has expired. Sign again.`);
}
function signerOf(args: readonly unknown[], offset: number) {
  return serializeSignature({ r: args[offset + 1] as Hex, s: args[offset + 2] as Hex, v: BigInt(args[offset] as number) });
}

async function checkPayment(context: Services, id: bigint, lease: LeaseFacts, args: readonly unknown[], now: bigint) {
  const tenant = address(args[1], "Tenant");
  requireApi(lease.status === STATUS.proposed, 409, "WRONG_STATUS", "This lease is no longer waiting to be accepted.");
  requireApi(tenant !== zeroAddress, 400, "BAD_CALLDATA", "A tenant address is required.");
  if (lease.inviteSigner === zeroAddress) {
    requireApi(tenant === lease.tenant, 403, "NOT_TENANT", "This lease was created for a different tenant.");
  } else {
    const digest = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "inviteClaimDigest", args: [id, tenant] });
    const recovered = await recoverAddress({ hash: digest, signature: args[2] as Hex }).catch(() => null);
    requireApi(recovered && getAddress(recovered) === getAddress(lease.inviteSigner), 403, "BAD_INVITE", "This invitation could not be verified.");
  }
  const expected = BigInt(lease.reserveTarget) + BigInt(lease.rent);
  const nonce = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
    functionName: "acceptNonce", args: [id, args[3] as Hex] });
  return { tenant, expected, nonce };
}

async function validatePayment(context: Services, data: Hex, now: bigint) {
  const decoded = decodeFunctionData({ abi: leaseVaultAbi, data });
  requireApi(isPaymentFunction(decoded.functionName), 400, "NOT_ALLOWED", "That function is not relayed.");
  const args = (decoded.args ?? []) as readonly unknown[];
  const id = amount(args[0]);
  const lease = await readLease(context, id);
  let tenant: Address;
  let expected: bigint;
  let nonce: Hex;
  if (decoded.functionName === "acceptLease") {
    ({ tenant, expected, nonce } = await checkPayment(context, id, lease, args, now));
  } else {
    requireApi(lease.status === STATUS.active, 409, "WRONG_STATUS", "This lease is not active.");
    tenant = lease.tenant;
    if (decoded.functionName === "payRent") {
      const period = Number(args[1]);
      requireApi(Number.isInteger(period) && period > 0 && period < lease.numPeriods, 400, "BAD_PERIOD", "That rent period does not exist.");
      const state = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
        functionName: "periodState", args: [id, period] });
      requireApi(state <= 2, 409, "PERIOD_SETTLED", "That rent period is already paid or covered.");
      expected = BigInt(lease.rent);
      nonce = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
        functionName: "rentNonce", args: [id, period, args[2] as Hex] });
    } else {
      expected = amount(args[1]);
      requireApi(amountMatches("topUpReserve", lease, expected), 409, "AMOUNT_MISMATCH", "That top-up is larger than the reserve deficit.");
      nonce = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
        functionName: "topUpNonce", args: [id, expected, args[2] as Hex] });
    }
  }
  const validAfter = amount(args[decoded.functionName === "acceptLease" ? 4 : 3]);
  const validBefore = amount(args[decoded.functionName === "acceptLease" ? 5 : 4]);
  requireApi(validAfter <= now + 60n, 409, "AUTHORIZATION_NOT_YET_VALID", "That authorization is not valid yet.");
  future(validBefore, now, "That payment authorization");
  const signature = signerOf(args, decoded.functionName === "acceptLease" ? 6 : 5);
  const recovered = await recoverTypedDataAddress({
    ...receiveTypedData(context.config.chain.id, context.config.token,
      { from: tenant, to: context.config.vault, value: expected, validAfter, validBefore, nonce }),
    signature,
  }).catch(() => null);
  requireApi(recovered && getAddress(recovered) === getAddress(tenant), 403, "WRONG_SIGNER", "The payment was not signed by the tenant.");
  return { from: tenant, leaseId: id, to: context.config.vault, data };
}

async function validateForward(context: Services, request: z.infer<typeof forwardRequest>, now: bigint) {
  requireApi(request.to === context.config.vault, 400, "BAD_TARGET", "Only actions on the lease vault can be relayed.");
  requireApi(request.value === 0n, 400, "BAD_VALUE", "Forwarded actions cannot send value.");
  requireApi(request.gas <= 2_000_000n, 400, "BAD_GAS", "That gas limit is too large.");
  requireApi(BigInt(request.deadline) > now, 409, "REQUEST_EXPIRED", "That request has expired. Sign again.");
  const decoded = decodeFunctionData({ abi: leaseVaultAbi, data: request.data });
  requireApi(isForwardedFunction(decoded.functionName), 400, "NOT_ALLOWED", "That function is not relayed.");
  const args = (decoded.args ?? []) as readonly unknown[];
  const name = decoded.functionName;
  if (name === "createLease") {
    const p = args[0] as Record<string, unknown>;
    requireApi(p && typeof p === "object", 400, "BAD_CALLDATA", "Lease terms are missing.");
    requireApi(address(p.payout, "Payout") !== zeroAddress && address(p.payout, "Payout") !== context.config.vault,
      400, "BAD_CALLDATA", "Choose a valid payout address.");
    requireApi(p.termsHash !== `0x${"0".repeat(64)}`, 400, "BAD_CALLDATA", "The terms hash is required.");
    requireApi((address(p.tenant, "Tenant") === zeroAddress) !== (address(p.inviteSigner, "Invite signer") === zeroAddress),
      400, "BAD_CALLDATA", "Choose either a tenant or an invitation signer.");
    return { from: request.from, leaseId: 0n, to: context.config.forwarder, data: request.data, request };
  }
  const id = amount(args[0]);
  const lease = await readLease(context, id);
  const party = request.from === lease.landlord || request.from === lease.tenant;
  if (name === "cancelLease") {
    requireApi(lease.status === STATUS.proposed && request.from === lease.landlord, 403, "NOT_LANDLORD", "Only the landlord can cancel this lease.");
  } else if (name === "claimMissedRent") {
    requireApi(lease.status === STATUS.active && request.from === lease.landlord, 409, "WRONG_STATUS", "Only the landlord can claim a missed rent on an active lease.");
    const period = Number(args[1]);
    requireApi(period > 0 && period < lease.numPeriods, 400, "BAD_PERIOD", "That rent period does not exist.");
    const state = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "periodState", args: [id, period] });
    requireApi(state <= 2, 409, "PERIOD_SETTLED", "That rent period is already settled.");
    requireApi(BigInt(lease.reserveHeld) >= BigInt(lease.rent), 409, "INSUFFICIENT_RESERVE", "The reserve cannot cover that rent.");
  } else if (name === "terminateForDefault") {
    requireApi(lease.status === STATUS.active && request.from === lease.landlord, 409, "WRONG_STATUS", "Only the landlord can end an active lease for default.");
  } else if (name === "startMoveOut") {
    requireApi(lease.status === STATUS.active || lease.status === STATUS.ending, 409, "WRONG_STATUS", "Move-out cannot start yet.");
    requireApi(request.from === lease.landlord, 403, "NOT_LANDLORD", "Only the landlord can start move-out.");
  } else if (name === "proposeDeductions") {
    requireApi(lease.status === STATUS.ending && request.from === lease.landlord, 409, "WRONG_STATUS", "Only the landlord can propose deductions during move-out.");
    const proposed = amount(args[1]);
    requireApi(proposed <= BigInt(lease.reserveHeld), 409, "AMOUNT_MISMATCH", "That deduction is larger than the reserve.");
    if (proposed > 0n) {
      requireApi(args[2] !== `0x${"0".repeat(64)}`, 400, "MISSING_ITEMS", "Deductions need itemized details.");
      await requireDeductionEvidence(context, id, request.from, args[2] as Hex, proposed);
    }
  } else if (name === "acceptDeductions") {
    requireApi(lease.status === STATUS.ending && request.from === lease.tenant, 409, "WRONG_STATUS", "Only the tenant can accept deductions.");
  } else if (name === "counterDeductions") {
    requireApi(lease.status === STATUS.ending && request.from === lease.tenant, 409, "WRONG_STATUS", "Only the tenant can counter deductions.");
    const proposal = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "proposals", args: [id] });
    requireApi(amount(args[1]) <= proposal[0], 409, "AMOUNT_MISMATCH", "That counter is larger than the proposal.");
  } else if (name === "proposeSplit") {
    requireApi(lease.status === STATUS.disputed && party, 409, "WRONG_STATUS", "Only a party can propose a split during a dispute.");
    requireApi(amount(args[1]) <= BigInt(lease.contested), 409, "AMOUNT_MISMATCH", "That split is larger than the disputed amount.");
  } else if (name === "confirmSplit") {
    requireApi(lease.status === STATUS.disputed && party, 409, "WRONG_STATUS", "Only a party can confirm a split.");
    const dispute = await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi,
      functionName: "disputes", args: [id] });
    requireApi(dispute[3] !== zeroAddress && getAddress(dispute[3]) !== request.from,
      409, "NOT_OTHER_PARTY", "The other party must confirm the split.");
    requireApi(amount(args[1]) === dispute[2], 409, "SPLIT_MISMATCH", "The split no longer matches the proposal.");
  } else if (name === "finalizeSilent") {
    requireApi(lease.status === STATUS.ending, 409, "WRONG_STATUS", "This lease is not waiting on a deduction response.");
  } else if (name === "finalizeTimeout") {
    requireApi(lease.status === STATUS.disputed, 409, "WRONG_STATUS", "This lease is not in a dispute timeout.");
  } else if (name === "releaseIfLandlordSilent") {
    requireApi(lease.status === STATUS.ending, 409, "WRONG_STATUS", "This lease is not in move-out.");
  }
  return { from: request.from, leaseId: id, to: context.config.forwarder, data: request.data, request };
}

export async function relay(request: Request, context: Services) {
  checkOrigin(request, context.config.origin, true);
  const input = validate(payload, await readJson(request, 65_536));
  let checked: Awaited<ReturnType<typeof validatePayment>> | Awaited<ReturnType<typeof validateForward>>;
  if (input.kind === "payment") {
    const { timestamp } = await context.client.getBlock({ blockTag: "latest" });
    checked = await validatePayment(context, input.data, timestamp);
  } else {
    const [block, verified] = await Promise.all([
      context.client.getBlock({ blockTag: "latest" }),
      context.client.readContract({ address: context.config.forwarder, abi: leaseVaultForwarderAbi,
        functionName: "verify", args: [{ ...input.request, signature: input.signature }] }).catch(() => false),
    ]);
    requireApi(verified, 403, "BAD_SIGNATURE", "This action signature is not valid for the current nonce.");
    checked = await validateForward(context, input.request, block.timestamp);
    // Simulate the vault with the real signer so custom errors are precise, not a forwarder FailedCall.
    await context.client.call({ account: checked.from, to: context.config.vault, data: input.request.data }).catch((error) => {
      throw refused(error);
    });
    checked = { ...checked, data: encodeFunctionData({ abi: leaseVaultForwarderAbi, functionName: "execute",
      args: [{ ...input.request, signature: input.signature }] }) };
  }
  const perIp = clientBucket(request, context.config.trustedHeader);
  const minute = Math.floor(Date.now() / 60_000);
  const day = new Date().toISOString().slice(0, 10);
  const accepted = await context.controls.reserve([
    { key: `relay:ip:${perIp}:${minute}`, units: 1, maximum: 20, ttlMs: 120_000 },
    { key: `relay:addr:${checked.from}:${minute}`, units: 1, maximum: 12, ttlMs: 120_000 },
    { key: `relay:lease:${checked.leaseId}:${minute}`, units: 1, maximum: 20, ttlMs: 120_000 },
    { key: `relay:addr:${checked.from}:${day}`, units: 1, maximum: 100, ttlMs: DAY },
    { key: `relay:global:${day}`, units: 1, maximum: 2_000, ttlMs: DAY },
  ]);
  requireApi(accepted, 429, "RATE_LIMITED", "Too many relayed actions. Please wait a moment.");
  let result;
  try {
    result = await sendLegacy(context, checked.to, checked.data, input.kind === "payment" ? {} : {
      // The forwarder needs the signature inside the submitted tuple.
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw refused(error);
  }
  return json({ hash: result.hash, uncertain: result.uncertain, status: result.uncertain ? "check" : "submitted" }, result.uncertain ? 202 : 200);
}
