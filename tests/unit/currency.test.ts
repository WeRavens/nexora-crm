import { describe, expect, it } from "vitest";
import { centsToInput, formatCurrency, parseCurrencyToCents, weightedCents } from "@/lib/utils/currency";

describe("currency utilities (integer cents)", () => {
  it("parses whole numbers, decimals, commas, and dollar signs without float drift", () => {
    expect(parseCurrencyToCents("1500")).toBe(150000);
    expect(parseCurrencyToCents("$1,234.56")).toBe(123456);
    expect(parseCurrencyToCents("19.99")).toBe(1999);
    expect(parseCurrencyToCents("0.1")).toBe(10);
    expect(parseCurrencyToCents("0")).toBe(0);
    expect(parseCurrencyToCents("12.345")).toBeNull();
    expect(parseCurrencyToCents("-50")).toBeNull();
    expect(parseCurrencyToCents("abc")).toBeNull();
  });

  it("formats currency and converts back to input", () => {
    expect(formatCurrency(123456, "USD")).toBe("$1,234.56");
    expect(formatCurrency(4800000, "USD", { compact: true })).toBe("$48K");
    expect(centsToInput(105)).toBe("1.05");
  });

  it("computes weighted pipeline values using integer rounding", () => {
    expect(weightedCents(10000, 75)).toBe(7500);
    expect(weightedCents(101, 50)).toBe(51); // round half up
    expect(weightedCents(500000, 0)).toBe(0);
    expect(weightedCents(500000, 100)).toBe(500000);
  });

  it("supports zero-decimal currencies such as IDR and JPY", () => {
    expect(parseCurrencyToCents("Rp 15000000")).toBe(1500000000);
    expect(formatCurrency(1500000000, "IDR")).toContain("15.000.000");
    expect(centsToInput(1500000000, "IDR")).toBe("15000000");
    expect(formatCurrency(500000, "JPY")).toBe("¥5,000");
  });
});
