"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRightCircle } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { SOURCE_LABELS, type LeadSource } from "@/types";
import { Badge, Button, Card, PageHeader, Skeleton, statusTone } from "@/components/ui";
import { QuickActivityCard } from "@/components/shared/quick-activity-card";
import { useToast } from "@/components/ui/toast";

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiFetch(`/api/leads/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load lead."));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const convert = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ dealId: string }>(`/api/leads/${id}/convert`, {
        method: "POST",
        body: JSON.stringify({ createCompany: true }),
      });
      toast("Lead converted to deal!", "success");
      load();
      window.location.href = `/deals/${res.dealId}`;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Conversion failed", "error");
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /></div>;

  const { lead, activities } = data;
  return (
    <div className="space-y-5">
      <Link href="/leads" className="inline-flex items-center gap-1 text-xs text-[var(--muted-fg)] hover:text-[var(--fg)]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to leads
      </Link>
      <PageHeader
        title={lead.title}
        description={`${lead.companyName || "No company"} · ${SOURCE_LABELS[lead.source as LeadSource] ?? lead.source}`}
        actions={
          lead.status === "converted" && lead.convertedDealId ? (
            <Link href={`/deals/${lead.convertedDealId}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--success)] px-3.5 py-2 text-xs font-semibold text-white">
              View converted deal
            </Link>
          ) : lead.status !== "unqualified" ? (
            <Button onClick={convert} loading={busy}>
              <ArrowRightCircle className="h-4 w-4" /> Convert lead
            </Button>
          ) : null
        }
      />

      <div className="grid sm:grid-cols-4 gap-3">
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Status</p><Badge tone={statusTone(lead.status)} className="mt-1">{lead.status}</Badge></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Lead Score</p><p className="text-xl font-bold tabular-nums mt-0.5">{lead.score}/100</p></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Estimated Value</p><p className="text-xl font-bold tabular-nums mt-0.5">{formatCurrency(lead.estimatedValueCents, lead.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Owner</p><p className="text-sm font-semibold mt-1">{lead.ownerName || "Unassigned"}</p></Card>
      </div>

      <Card className="p-5 text-xs space-y-2">
        <h2 className="text-sm font-semibold">Prospect Details</h2>
        <p>Contact: <span className="font-medium">{lead.contactName || "—"}</span></p>
        <p>Email: <span className="font-medium">{lead.contactEmail || "—"}</span></p>
        {lead.contactId && <p><Link href={`/contacts/${lead.contactId}`} className="text-[var(--primary)] hover:underline">View linked contact</Link></p>}
        {lead.companyId && <p><Link href={`/companies/${lead.companyId}`} className="text-[var(--primary)] hover:underline">View linked company</Link></p>}
      </Card>

      <QuickActivityCard leadId={id} onAdded={load} />

      <Card className="p-5">
        <h2 className="text-sm font-semibold mb-3">Activity History ({activities.length})</h2>
        {activities.length === 0 ? <p className="text-xs text-[var(--muted-fg)]">No activities logged.</p> : (
          <div className="divide-y divide-[var(--border)]">
            {activities.map((a: any) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium">{a.subject}</p>
                  <p className="text-[var(--muted-fg)] capitalize">{a.type} · {a.assigneeName || "Unassigned"}</p>
                </div>
                <Badge tone={statusTone(a.status)}>{a.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
