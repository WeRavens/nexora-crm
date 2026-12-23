import { weightedCents } from "@/lib/utils/currency";

export interface DealMetricInput {
  amountCents: number;
  status: "open" | "won" | "lost";
  probability: number;
  createdAt: string;
  closedAt: string | null;
}

export interface LeadMetricInput {
  status: "new" | "contacted" | "qualified" | "unqualified" | "converted";
}

export interface KpiSummary {
  totalRevenueCents: number; // Won deals ONLY
  weightedPipelineCents: number; // Open deals weighted by stage probability
  openPipelineCents: number; // Unweighted open deals
  totalDeals: number;
  activeDeals: number;
  wonDeals: number;
  lostDeals: number;
  totalLeads: number;
  convertedLeads: number;
  conversionRatePct: number; // convertedLeads / totalLeads * 100
  winRatePct: number; // wonDeals / (wonDeals + lostDeals) * 100
  avgDealValueCents: number; // average amountCents of won deals
  avgSalesCycleDays: number; // mean days (closedAt - createdAt) of won deals
}

export function computeKpis(deals: DealMetricInput[], leads: LeadMetricInput[]): KpiSummary {
  let totalRevenueCents = 0;
  let weightedPipelineCents = 0;
  let openPipelineCents = 0;
  let activeDeals = 0;
  let wonDeals = 0;
  let lostDeals = 0;
  let cycleDaysSum = 0;
  let cycleCount = 0;

  for (const d of deals) {
    if (d.status === "won") {
      wonDeals++;
      totalRevenueCents += d.amountCents;
      if (d.closedAt) {
        const diff = (new Date(d.closedAt).getTime() - new Date(d.createdAt).getTime()) / 86400_000;
        if (diff >= 0 && Number.isFinite(diff)) {
          cycleDaysSum += diff;
          cycleCount++;
        }
      }
    } else if (d.status === "lost") {
      lostDeals++;
    } else {
      activeDeals++;
      openPipelineCents += d.amountCents;
      weightedPipelineCents += weightedCents(d.amountCents, d.probability);
    }
  }

  const totalLeads = leads.length;
  const convertedLeads = leads.filter((l) => l.status === "converted").length;
  const closedTotal = wonDeals + lostDeals;

  return {
    totalRevenueCents,
    weightedPipelineCents,
    openPipelineCents,
    totalDeals: deals.length,
    activeDeals,
    wonDeals,
    lostDeals,
    totalLeads,
    convertedLeads,
    conversionRatePct: totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0,
    winRatePct: closedTotal > 0 ? Math.round((wonDeals / closedTotal) * 1000) / 10 : 0,
    avgDealValueCents: wonDeals > 0 ? Math.round(totalRevenueCents / wonDeals) : 0,
    avgSalesCycleDays: cycleCount > 0 ? Math.round((cycleDaysSum / cycleCount) * 10) / 10 : 0,
  };
}
