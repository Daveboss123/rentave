import { leaseVaultAbi } from "@aevum-kit/aevum";
import { parseEventLogs, type Address, type TransactionReceipt } from "viem";
import { sameWalletAddress } from "./wallet-address";

type ExpectedPayment = { leaseId: bigint; tenant: Address; amount: bigint } & (
  | { kind: "accept"; reserve: bigint; payout: Address }
  | { kind: "rent"; period: number; payout: Address }
  | { kind: "top-up" }
);

export function checkPaymentReceipt(receipt: Pick<TransactionReceipt, "status" | "logs">, vault: Address, expected: ExpectedPayment) {
  if (receipt.status !== "success") throw new Error("Aevum reverted this payment. Check the receipt and wallet balance before trying again.");
  const logs = receipt.logs.filter((log) => sameWalletAddress(log.address, vault));
  if (expected.kind === "top-up") {
    const events = parseEventLogs({ abi: leaseVaultAbi, eventName: "ReserveToppedUp", logs });
    if (events.some(({ args }) => args.leaseId === expected.leaseId && sameWalletAddress(args.tenant, expected.tenant) && args.amount === expected.amount)) return;
  } else {
    const period = expected.kind === "accept" ? 0 : expected.period;
    const rentEvents = parseEventLogs({ abi: leaseVaultAbi, eventName: "RentPaid", logs });
    const rentMatched = rentEvents.some(({ args }) => args.leaseId === expected.leaseId && args.period === period
      && sameWalletAddress(args.tenant, expected.tenant) && sameWalletAddress(args.payout, expected.payout) && args.amount === expected.amount);
    if (rentMatched && expected.kind === "rent") return;
    if (rentMatched && expected.kind === "accept") {
      const accepted = parseEventLogs({ abi: leaseVaultAbi, eventName: "LeaseAccepted", logs });
      if (accepted.some(({ args }) => args.leaseId === expected.leaseId && sameWalletAddress(args.tenant, expected.tenant) && args.reserveHeld === expected.reserve)) return;
    }
  }
  throw new Error("This receipt did not contain the expected payment for this lease. Check the lease and transaction before trying again.");
}
