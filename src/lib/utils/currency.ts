/** All money is integer minor units (cents). Never use floats for arithmetic. */

export function formatCurrency(cents: number, currency = "USD", opts: { compact?: boolean } = {}): string {
  const major = cents / 100; // display only
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: opts.compact ? "compact" : "standard",
    maximumFractionDigits: opts.compact ? 1 : 2,
    minimumFractionDigits: opts.compact ? 0 : 2,
  }).format(major);
}

/** Parse "1,234.56" / "1234" into integer cents without float drift. Returns null if invalid. */
export function parseCurrencyToCents(input: string | number): number | null {
  const raw = String(input).trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function centsToInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

/** Weighted forecast value: round-half-up of amount * probability%. Integer math only. */
export function weightedCents(amountCents: number, probabilityPct: number): number {
  return Math.floor((amountCents * probabilityPct + 50) / 100);
}
