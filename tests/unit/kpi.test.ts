import { describe, expect, it } from "vitest";
import { computeKpis } from "@/features/analytics/kpi";

describe("computeKpis", () => {
  it("separates won revenue from open weighted pipeline value", () => {
    const kpis = computeKpis(
      [
        { amountCents: 100000, status: "won", probability: 100, createdAt: "2026-01-01T00:00:00Z", closedAt: "2026-01-11T00:00:00Z" },
        { amountCents: 200000, status: "won", probability: 100, createdAt: "2026-01-01T00:00:00Z", closedAt: "2026-01-21T00:00:00Z" },
        { amountCents: 500000, status: "lost", probability: 0, createdAt: "2026-01-01T00:00:00Z", closedAt: "2026-01-15T00:00:00Z" },
        { amountCents: 400000, status: "open", probability: 50, createdAt: "2026-01-10T00:00:00Z", closedAt: null },
        { amountCents: 100000, status: "open", probability: 10, createdAt: "2026-01-12T00:00:00Z", closedAt: null },
      ],
      [{ status: "converted" }, { status: "qualified" }, { status: "new" }, { status: "converted" }],
    );

    expect(kpis.totalRevenueCents).toBe(300000); // won ONLY
    expect(kpis.openPipelineCents).toBe(500000);
    expect(kpis.weightedPipelineCents).toBe(210000); // 200k + 10k
    expect(kpis.totalDeals).toBe(5);
    expect(kpis.activeDeals).toBe(2);
    expect(kpis.wonDeals).toBe(2);
    expect(kpis.lostDeals).toBe(1);
    expect(kpis.avgDealValueCents).toBe(150000);
    expect(kpis.winRatePct).toBe(66.7);
    expect(kpis.conversionRatePct).toBe(50);
    expect(kpis.avgSalesCycleDays).toBe(15);
  });

  it("handles empty datasets cleanly without NaN", () => {
    const kpis = computeKpis([], []);
    expect(kpis.totalRevenueCents).toBe(0);
    expect(kpis.conversionRatePct).toBe(0);
    expect(kpis.winRatePct).toBe(0);
    expect(kpis.avgDealValueCents).toBe(0);
    expect(kpis.avgSalesCycleDays).toBe(0);
  });
});
