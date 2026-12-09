import assert from "node:assert/strict";
import { test } from "node:test";
import { leaseVaultAbi } from "@aevum-kit/aevum";
import { encodeAbiParameters, encodeEventTopics, type Address, type Hex, type TransactionReceipt } from "viem";
import { checkPaymentReceipt } from "../src/lib/payment-receipts";

const vault: Address = `0x${"a".repeat(40)}`;
const tenant: Address = `0x${"b".repeat(40)}`;
const payout: Address = `0x${"c".repeat(40)}`;
const hash: Hex = `0x${"1".repeat(64)}`;
const expected = { kind: "rent" as const, leaseId: 12n, tenant, payout, amount: 100_000n, period: 1 };
const rentLog: TransactionReceipt["logs"][number] = {
  address: vault, data: encodeAbiParameters([{ type: "address" }, { type: "uint128" }], [payout, expected.amount]),
  topics: encodeEventTopics({ abi: leaseVaultAbi, eventName: "RentPaid", args: { leaseId: 12n, tenant, period: 1 } }) as TransactionReceipt["logs"][number]["topics"],
  blockNumber: 10n, blockHash: hash, transactionHash: hash, transactionIndex: 0, logIndex: 0, removed: false,
};

test("payment success requires a successful receipt with the correct vault, lease, period and amount", () => {
  const receipt = { status: "success" as const, logs: [rentLog] };
  assert.doesNotThrow(() => checkPaymentReceipt(receipt, vault, expected));
  assert.throws(() => checkPaymentReceipt({ ...receipt, status: "reverted" }, vault, expected), /reverted/);
  assert.throws(() => checkPaymentReceipt(receipt, payout, expected), /expected payment/);
  assert.throws(() => checkPaymentReceipt(receipt, vault, { ...expected, amount: expected.amount + 1n }), /expected payment/);
  assert.throws(() => checkPaymentReceipt(receipt, vault, { ...expected, period: 2 }), /expected payment/);
  assert.throws(() => checkPaymentReceipt(receipt, vault, { ...expected, leaseId: 13n }), /expected payment/);
});
