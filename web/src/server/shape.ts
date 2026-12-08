import { getAddress, isAddress, type Hex } from "viem";
import { z } from "zod";
import { ApiError } from "./http";

export const address = z.string().refine((value) => isAddress(value)).transform((value) => getAddress(value));
export const uint = z.string().regex(/^(0|[1-9]\d{0,77})$/)
  .transform((value) => BigInt(value)).refine((value) => value < (1n << 256n));
export const leaseId = uint.refine((value) => value > 0n);
export const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex);
export const signature = z.string().regex(/^0x[0-9a-fA-F]{130}$/).transform((value) => value as Hex);

export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(400, "BAD_INPUT", "Some request fields are missing or invalid.");
  return result.data;
}
