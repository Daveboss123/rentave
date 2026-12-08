import { leaseVaultAbi, leaseVaultForwarderAbi } from "@aevum-kit/aevum";
import { BaseError, ContractFunctionRevertedError, decodeErrorResult, isHex, type Address, type Hash, type Hex } from "viem";
import { ApiError } from "./http";
import type { Services } from "./services";

const explanations: Record<string, string> = {
  LeaseNotFound: "That lease was not found.", WrongStatus: "This lease no longer allows that action.",
  NotLandlord: "Only the landlord can do this.", NotTenant: "Only the tenant can do this.",
  NotParty: "Only a party to this lease can do this.", NotOtherParty: "The other party must confirm the split.",
  TooEarly: "The required waiting period has not ended.", TooLate: "The window for this action has ended.",
  PeriodAlreadySettled: "Rent for this period has already been paid or covered.",
  AmountExceedsReserve: "That amount is larger than what's available.",
  AmountExceedsProposal: "That amount is larger than the proposal.",
  WindowNotElapsed: "The required waiting period has not ended.", NoDefault: "This lease does not meet the default rules.",
  InsufficientReserve: "The reserve cannot cover that rent.", BadNonce: "That payment authorization has already been used or cancelled.",
  BadInviteSignature: "This invitation could not be verified.", MissingItemsHash: "Deductions need itemized details.",
  ProposalAlreadyExists: "There is already a deduction proposal.", SplitDoesNotMatch: "The split no longer matches the proposal.",
};

export function contractIssue(error: unknown) {
  if (!(error instanceof BaseError)) return null;
  const cause = error.walk((item) => item instanceof ContractFunctionRevertedError);
  if (cause instanceof ContractFunctionRevertedError && cause.data?.errorName) return cause.data.errorName;
  const raw = error.walk((item) => typeof item === "object" && item !== null && "data" in item
    && typeof item.data === "string" && item.data !== "0x" && isHex(item.data));
  if (raw && typeof raw === "object" && "data" in raw && typeof raw.data === "string" && isHex(raw.data)) {
    try { return decodeErrorResult({ abi: [...leaseVaultAbi, ...leaseVaultForwarderAbi], data: raw.data }).errorName; }
    catch { return null; }
  }
  return null;
}

export function refused(error: unknown) {
  const issue = contractIssue(error);
  return new ApiError(issue === "LeaseNotFound" ? 404 : 409, issue || "CALL_REFUSED",
    issue && explanations[issue] || "The contract did not approve this action. Check the current lease and signature.");
}

export async function readLease(context: Pick<Services, "client" | "config">, id: bigint) {
  try { return await context.client.readContract({ address: context.config.vault, abi: leaseVaultAbi, functionName: "getLease", args: [id] }); }
  catch (error) { if (contractIssue(error) === "LeaseNotFound") throw refused(error); throw error; }
}

export type LeaseFacts = Awaited<ReturnType<typeof readLease>>;
export type Call = { to: Address; data: Hex; minimumGas?: bigint };
export type Submission = { hash: Hash; uncertain?: true };
