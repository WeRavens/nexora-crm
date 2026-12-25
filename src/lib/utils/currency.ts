/** All money is integer minor units (cents). Never use floats for arithmetic. */

const ZERO_DECIMAL = new Set(["IDR", "JPY", "KRW", "VND"]);

export function formatCurrency(cents: number, currency = "USD", opts: { compact?: boolean } = {}): string {
  const code = currency.toUpperCase();
  const major = cents / 100; // display only
  const zeroDec = ZERO_DECIMAL.has(code);
  const locale = code === "IDR" ? "id-ID" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    notation: opts.compact ? "compact" : "standard",
    maximumFractionDigits: opts.compact ? 1 : zeroDec ? 0 : 2,
    minimumFractionDigits: opts.compact || zeroDec ? 0 : 2,
  }).format(major);
}

/** Parse "1,234.56" / "1234" / "Rp 15.000.000" into integer cents without float drift. Returns null if invalid. */
export function parseCurrencyToCents(input: string | number): number | null {
  const raw = String(input).trim().replace(/[Rp$,\s]/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function centsToInput(cents: number, currency = "USD"): string {
  const whole = Math.floor(cents / 100);
  if (ZERO_DECIMAL.has(currency.toUpperCase()) && cents % 100 === 0) {
    return String(whole);
  }
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

/** Weighted forecast value: round-half-up of amount * probability%. Integer math only. */
export function weightedCents(amountCents: number, probabilityPct: number): number {
  return Math.floor((amountCents * probabilityPct + 50) / 100);
}
