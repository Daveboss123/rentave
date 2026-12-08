const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const moment = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function formatUsd(baseUnits: bigint | string | number) {
  return usd.format(Number(baseUnits) / 1_000_000);
}
export function formatUsdPlain(baseUnits: bigint | string | number) {
  return (Number(baseUnits) / 1_000_000).toFixed(2);
}
export function formatDate(seconds: bigint | number | string) {
  return day.format(new Date(Number(seconds) * 1000));
}
export function formatDateTime(seconds: bigint | number | string) {
  return `${moment.format(new Date(Number(seconds) * 1000))} UTC`;
}
export function formatIso(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : `${moment.format(date)} UTC`;
}
export function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
export function timeLeft(deadline: bigint | number, now: bigint | number) {
  const seconds = Number(deadline) - Number(now);
  if (seconds <= 0) return "closed";
  if (seconds < 60) return "less than a minute left";
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} minutes left`;
  if (seconds < 86_400) return `${Math.ceil(seconds / 3600)} hours left`;
  return `${Math.ceil(seconds / 86_400)} days left`;
}
export function days(seconds: number) {
  return seconds / 86_400;
}

/** Parse a dollar amount into six-decimal base units without floating point. */
export function parseUsd(value: string): bigint {
  const trimmed = value.trim().replace(/,/g, "");
  if (!/^\d{1,9}(?:\.\d{1,6})?$/.test(trimmed)) {
    throw new Error("Enter an amount like 1200 or 1200.50, with up to six decimals.");
  }
  const [whole, fraction = ""] = trimmed.split(".");
  return BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
}

export function clampInt(value: string, minimum: number, maximum: number, label: string) {
  if (!/^\d{1,3}$/.test(value.trim())) throw new Error(`${label} must be a whole number.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new Error(`${label} must be between ${minimum} and ${maximum}.`);
  }
  return number;
}
