const digits = new Intl.NumberFormat("en-US");
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const tokenScale = 1_000_000n;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const moment = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function formatNaira(wholeNaira: bigint) {
  return naira.format(wholeNaira);
}

// Keep all six decimals when needed, including when the value is put back into an input.
function tokenDecimal(baseUnits: bigint, grouped: boolean) {
  const absolute = baseUnits < 0n ? -baseUnits : baseUnits;
  const whole = absolute / tokenScale;
  const fraction = (absolute % tokenScale).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${baseUnits < 0n ? "-" : ""}${grouped ? digits.format(whole) : whole}.${fraction}`;
}

export function formatTusd8(baseUnits: bigint | string) {
  return `${tokenDecimal(BigInt(baseUnits), true)} tUSD8`;
}

export function formatTusd8Input(baseUnits: bigint) {
  return tokenDecimal(baseUnits, false);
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
export function formatDuration(seconds: number) {
  if (!Number.isSafeInteger(seconds) || seconds < 0) return "—";
  if (!seconds) return "0 seconds";
  const parts: string[] = [];
  for (const [size, unit] of [[86_400, "day"], [3_600, "hour"], [60, "minute"], [1, "second"]] as const) {
    if (seconds < size) continue;
    const count = Math.floor(seconds / size);
    seconds %= size;
    parts.push(`${count} ${unit}${count === 1 ? "" : "s"}`);
  }
  return parts.join(" ");
}

/** Parse a tUSD8 amount into six-decimal base units without floating point. */
export function parseTusd8(value: string): bigint {
  const trimmed = value.trim().replace(/,/g, "");
  if (!/^\d{1,9}(?:\.\d{1,6})?$/.test(trimmed)) {
    throw new Error("Enter a tUSD8 amount like 0.10, with up to six decimals.");
  }
  const [whole, fraction = ""] = trimmed.split(".");
  return BigInt(whole) * tokenScale + BigInt(fraction.padEnd(6, "0"));
}

export function clampInt(value: string, minimum: number, maximum: number, label: string) {
  if (!/^\d{1,3}$/.test(value.trim())) throw new Error(`${label} must be a whole number.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new Error(`${label} must be between ${minimum} and ${maximum}.`);
  }
  return number;
}
