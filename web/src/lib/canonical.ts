import { keccak256, toHex } from "viem";

function scalarString(value: string) {
  // JCS does not repair isolated UTF-16 surrogates or normalize Unicode.
  for (let i = 0; i < value.length; i++) {
    const unit = value.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error("Invalid Unicode");
    } else if (unit >= 0xdc00 && unit <= 0xdfff) throw new Error("Invalid Unicode");
  }
  return JSON.stringify(value);
}

/** RFC 8785 for plain JSON values. Amounts should be represented as decimal strings. */
export function canonicalJson(value: unknown, depth = 0): string {
  if (depth > 24) throw new Error("JSON is nested too deeply");
  if (value === null) return "null";
  if (typeof value === "string") return scalarString(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) {
    const elements: string[] = [];
    for (const entry of value) elements.push(canonicalJson(entry, depth + 1));
    return `[${elements.join(",")}]`;
  }
  if (typeof value === "object" && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${scalarString(key)}:${canonicalJson(record[key], depth + 1)}`).join(",")}}`;
  }
  throw new Error("Expected plain JSON");
}

export function termsDigest(canonical: string) { return keccak256(toHex(canonical)); }
