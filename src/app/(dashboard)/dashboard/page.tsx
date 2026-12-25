"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { useOrgConfig } from "@/components/providers/org-config";
import { Badge, Card, PageHeader, Select, Skeleton, statusTone } from "@/components/ui";

const COLORS = ["#2563EB", "#0EA5E9", "#16A34A", "#D97706", "#7C3AED", "#DC2626", "#64748B"];

export default function DashboardPage() {
  const { defaultCurrency } = useOrgConfig();
  const [range, setRange] = useState("all");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    apiFetch(`/api/analytics/dashboard?range=${range}`)
      .then(setData)
      .catch((e) => setError(e.message || "Failed to load dashboard"));
  }, [range]);

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;

  const k = data?.kpis;
  const curr = data?.currency || defaultCurrency || "USD";
  const leadSourceTotal = data?.leadsBySource.reduce((total: number, source: any) => total + source.count, 0) ?? 0;
  const kpiCards = k
    ? [
        { label: "Total Revenue (Won)", value: formatCurrency(k.totalRevenueCents, curr, { compact: true }), sub: `${k.wonDeals} won deals` },
        { label: "Weighted Pipeline", value: formatCurrency(k.weightedPipelineCents, curr, { compact: true }), sub: `${formatCurrency(k.openPipelineCents, curr, { compact: true })} open` },
        { label: "Active Deals", value: String(k.activeDeals), sub: `${k.totalDeals} total deals` },
        { label: "Total Leads", value: String(k.totalLeads), sub: `${k.convertedLeads} converted` },
        { label: "Conversion Rate", value: `${k.conversionRatePct}%`, sub: "Leads → Deals" },
        { label: "Average Deal Value", value: formatCurrency(k.avgDealValueCents, curr, { compact: true }), sub: `Win rate ${k.winRatePct}%` },
      ]
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Executive Overview"
        description="Real-time metrics computed directly from your organization database."
        actions={
          <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-36" aria-label="Date range">
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="12m">Last 12 months</option>
            <option value="all">All time</option>
          </Select>
        }
      />

      {!data ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {kpiCards.map((c) => (
              <Card key={c.label} className="p-4">
                <p className="text-[11px] font-medium text-[var(--muted-fg)] truncate">{c.label}</p>
                <p className="text-xl font-bold tabular-nums mt-1 tracking-tight">{c.value}</p>
                <p className="text-[11px] text-[var(--muted-fg)] mt-0.5 tabular-nums">{c.sub}</p>
              </Card>
            ))}
          </div>

          {/* Primary charts */}
          <div className="grid lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Revenue Over Time (Won Deals)</h2>
              <div className="h-64 w-full min-w-0">
                {data.revenueOverTime.length === 0 ? (
                  <p className="text-xs text-[var(--muted-fg)] h-full flex items-center justify-center">No closed deals in this range.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={256}>
                    <AreaChart data={data.revenueOverTime}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--chart-axis)" }} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--chart-axis)" }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(v: any) => [`$${Number(v).toLocaleString()}`, "Revenue"]} />
                      <Area type="monotone" dataKey="revenue" stroke="#2563EB" fill="#2563EB" fillOpacity={0.15} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card className="lg:col-span-5 p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Deals by Stage</h2>
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height={256}>
                  <BarChart data={data.dealsByStage}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="stage" tick={{ fontSize: 10, fill: "var(--chart-axis)" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--chart-axis)" }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Deals" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Leads by Source</h2>
              <div className="h-56 w-full min-w-0">
                {data.leadsBySource.length === 0 ? (
                  <p className="text-xs text-[var(--muted-fg)] h-full flex items-center justify-center">No leads in this range.</p>
                ) : (
                  <div className="h-full flex items-center gap-2">
                    <div className="h-36 w-[45%] min-w-[120px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={data.leadsBySource} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={42} outerRadius={62} paddingAngle={2} stroke="none">
                            {data.leadsBySource.map((_: any, i: number) => (
                              <Cell key={i} fill={COLORS[i % COLORS.length]} />
                            ))}
                          </Pie>
                          <text x="50%" y="47%" textAnchor="middle" className="fill-[var(--fg)] text-lg font-bold">{leadSourceTotal}</text>
                          <text x="50%" y="61%" textAnchor="middle" className="fill-[var(--muted-fg)] text-[10px]">LEADS</text>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="min-w-0 flex-1 space-y-1.5 text-[11px]" aria-label="Lead source breakdown">
                      {data.leadsBySource.map((source: any, i: number) => (
                        <li key={source.source} className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-[var(--muted-fg)]">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                            <span className="truncate capitalize">{source.source}</span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">{source.count} <span className="font-normal text-[var(--muted-fg)]">{Math.round((source.count / leadSourceTotal) * 100)}%</span></span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>

            <Card className="p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Won vs. Lost Deals</h2>
              <div className="h-56 w-full min-w-0">
                {data.revenueOverTime.length === 0 ? (
                  <p className="text-xs text-[var(--muted-fg)] h-full flex items-center justify-center">No closed deals yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={224}>
                    <BarChart data={data.revenueOverTime}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--chart-axis)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--chart-axis)" }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="won" name="Won" fill="#16A34A" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="lost" name="Lost" fill="#DC2626" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card className="p-4 min-w-0">
              <h2 className="text-sm font-semibold mb-3">Sales Performance by Member</h2>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height={224}>
                  <BarChart data={data.repPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--chart-axis)" }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                    <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 10, fill: "var(--chart-axis)" }} />
                    <Tooltip formatter={(v: any) => [`$${Number(v).toLocaleString()}`, "Won Revenue"]} />
                    <Bar dataKey="revenue" fill="#0EA5E9" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Lower widgets */}
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-4 min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold">Recent Deals</h2>
                <Link href="/deals" className="text-xs text-[var(--primary)] hover:underline">View all</Link>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {data.recentDeals.map((d: any) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <Link href={`/deals/${d.id}`} className="font-medium text-[var(--fg)] hover:text-[var(--primary)] truncate block">
                        {d.title}
                      </Link>
                      <span className="text-[11px] text-[var(--muted-fg)]">{d.stageName}</span>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0">{formatCurrency(d.amountCents, d.currency, { compact: true })}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4 min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold">Upcoming Tasks</h2>
                <Link href="/activities" className="text-xs text-[var(--primary)] hover:underline">View all</Link>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {data.upcomingTasks.length === 0 ? (
                  <p className="text-xs text-[var(--muted-fg)] py-4">No scheduled tasks.</p>
                ) : (
                  data.upcomingTasks.map((t: any) => (
                    <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{t.subject}</p>
                        <span className="text-[11px] text-[var(--muted-fg)]">{t.assigneeName || "Unassigned"}</span>
                      </div>
                      <Badge tone={statusTone(t.priority)}>{t.priority}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-4 min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold">Recent Activities</h2>
                <Link href="/activities" className="text-xs text-[var(--primary)] hover:underline">View all</Link>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {data.recentActivities.map((a: any) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{a.subject}</p>
                      <span className="text-[11px] text-[var(--muted-fg)] capitalize">{a.type} · {a.assigneeName || "Unassigned"}</span>
                    </div>
                    <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
