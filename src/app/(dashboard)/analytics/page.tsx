"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { useOrgConfig } from "@/components/providers/org-config";
import { Button, Card, PageHeader, Select, Skeleton } from "@/components/ui";

export default function AnalyticsPage() {
  const { defaultCurrency } = useOrgConfig();
  const [range, setRange] = useState("all");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    apiFetch(`/api/analytics/reports?range=${range}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load reports."));
  }, [range]);

  const downloadCsv = (type: "deals" | "leads" | "reps") => {
    window.location.href = `/api/analytics/export?type=${type}&range=${range}`;
  };

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;
  const curr = data?.currency || defaultCurrency || "USD";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        description="Executive performance reports, conversion metrics, and formula-safe CSV exports."
        actions={
          <>
            <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-36" aria-label="Report date range">
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="12m">Last 12 months</option>
              <option value="all">All time</option>
            </Select>
            <Button variant="outline" size="sm" onClick={() => downloadCsv("deals")}>
              <Download className="h-3.5 w-3.5" /> Deals CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadCsv("leads")}>
              <Download className="h-3.5 w-3.5" /> Leads CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadCsv("reps")}>
              <Download className="h-3.5 w-3.5" /> Team CSV
            </Button>
          </>
        }
      />

      {!data ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4">
              <p className="text-xs text-[var(--muted-fg)]">Closed Won Revenue</p>
              <p className="text-xl font-bold tabular-nums mt-1">{formatCurrency(data.kpis.totalRevenueCents, curr)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[var(--muted-fg)]">Win Rate</p>
              <p className="text-xl font-bold tabular-nums mt-1">{data.kpis.winRatePct}%</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[var(--muted-fg)]">Average Deal Value</p>
              <p className="text-xl font-bold tabular-nums mt-1">{formatCurrency(data.kpis.avgDealValueCents, curr)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[var(--muted-fg)]">Avg Sales Cycle</p>
              <p className="text-xl font-bold tabular-nums mt-1">{data.kpis.avgSalesCycleDays} days</p>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Revenue by Month</h2>
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height={256}>
                  <BarChart data={data.revenueOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--chart-axis)" }} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--chart-axis)" }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(v: any) => [`$${Number(v).toLocaleString()}`, "Revenue"]} />
                    <Bar dataKey="revenue" name="Won Revenue" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Lead Source Performance</h2>
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height={256}>
                  <BarChart data={data.leadsBySource}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="source" tick={{ fontSize: 10, fill: "var(--chart-axis)" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--chart-axis)" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="count" name="Total Leads" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="converted" name="Converted" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Sales Representative Performance</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[var(--muted-fg)]">
                    <th className="py-2 pr-4">Representative</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4 text-right">Won Deals</th>
                    <th className="py-2 pr-4 text-right">Open Deals</th>
                    <th className="py-2 text-right">Won Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.repPerformance.map((r: any) => (
                    <tr key={r.userId}>
                      <td className="py-2.5 pr-4 font-semibold">{r.name}</td>
                      <td className="py-2.5 pr-4 capitalize text-[var(--muted-fg)]">{r.role.replace("_", " ")}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{r.wonDeals}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{r.openDeals}</td>
                      <td className="py-2.5 text-right tabular-nums font-semibold">{formatCurrency(r.revenueCents, curr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {data.lostReasons?.length > 0 && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold mb-3">Lost Deal Reasons</h2>
              <div className="divide-y divide-[var(--border)]">
                {data.lostReasons.map((lr: any) => (
                  <div key={lr.reason} className="py-2 flex items-center justify-between text-xs gap-3">
                    <span className="font-medium">{lr.reason}</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-[var(--muted-fg)]">{lr.count} deal(s)</span>
                      <span className="font-semibold text-[var(--danger)]">{formatCurrency(lr.valueCents, curr)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5 text-xs space-y-1.5 text-[var(--muted-fg)]">
            <h2 className="text-sm font-semibold text-[var(--fg)] mb-2">KPI Calculation Methodology</h2>
            <p><strong>Total Revenue:</strong> Sum of integer cents across deals with <code>status = &apos;won&apos;</code> only. Open deals are never counted as revenue.</p>
            <p><strong>Weighted Pipeline Value:</strong> Sum of <code>round(amount_cents × stage.probability / 100)</code> for open deals.</p>
            <p><strong>Lead Conversion Rate:</strong> <code>(converted leads / total leads) × 100</code>.</p>
            <p><strong>Win Rate:</strong> <code>(won deals / (won deals + lost deals)) × 100</code>.</p>
            <p><strong>Average Deal Value:</strong> Mean <code>amount_cents</code> of closed won deals.</p>
            <p><strong>Average Sales Cycle:</strong> Mean days between <code>created_at</code> and <code>closed_at</code> across won deals.</p>
          </Card>
        </>
      )}
    </div>
  );
}
