"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency, weightedCents } from "@/lib/utils/currency";
import { cn } from "@/lib/utils";
import { LOST_REASONS } from "@/types";
import { Badge, Button, Card, Modal, PageHeader, Select, Skeleton, statusTone } from "@/components/ui";
import { QuickActivityCard } from "@/components/shared/quick-activity-card";
import { useToast } from "@/components/ui/toast";

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [lostPrompt, setLostPrompt] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState<string>(LOST_REASONS[0]);

  const load = useCallback(() => {
    apiFetch(`/api/deals/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load deal."));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const moveStage = async (stageId: string, reason?: string) => {
    const target = data?.stages?.find((s: any) => s.id === stageId);
    if (target?.stageType === "lost" && reason === undefined) {
      setLostReason(LOST_REASONS[0]);
      setLostPrompt(stageId);
      return;
    }
    setMoving(true);
    try {
      await apiFetch(`/api/deals/${id}/stage`, { method: "PATCH", body: JSON.stringify({ stageId, lostReason: reason ?? null }) });
      toast("Deal stage updated", "success");
      load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to move stage", "error");
    } finally {
      setMoving(false);
    }
  };

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /></div>;

  const { deal, stages, activities } = data;
  return (
    <div className="space-y-5">
      <Link href="/deals" className="inline-flex items-center gap-1 text-xs text-[var(--muted-fg)] hover:text-[var(--fg)]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to deals
      </Link>
      <PageHeader
        title={deal.title}
        description={`${deal.pipelineName} · ${deal.companyName || "No company"}`}
        actions={<Badge tone={statusTone(deal.status)}>{deal.status.toUpperCase()}</Badge>}
      />

      {/* Interactive stage progress bar */}
      <Card className="p-3">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
          {stages.map((s: any) => {
            const active = s.id === deal.stageId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={moving || active}
                onClick={() => moveStage(s.id)}
                className={cn(
                  "rounded-lg px-2.5 py-2 text-xs font-medium transition-colors border",
                  active
                    ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                    : "bg-[var(--surface-2)] text-[var(--fg)] border-transparent hover:border-[var(--primary)]/50",
                )}
              >
                {s.name}
                <span className={cn("block text-[10px]", active ? "text-white/80" : "text-[var(--muted-fg)]")}>
                  {s.probability}%
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid sm:grid-cols-4 gap-3">
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Deal Value</p><p className="text-xl font-bold tabular-nums mt-0.5">{formatCurrency(deal.amountCents, deal.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Weighted Forecast</p><p className="text-xl font-bold tabular-nums mt-0.5">{formatCurrency(weightedCents(deal.amountCents, deal.probability), deal.currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Expected Close</p><p className="text-sm font-semibold mt-1">{deal.expectedCloseDate || "Not set"}</p></Card>
        <Card className="p-4"><p className="text-xs text-[var(--muted-fg)]">Owner</p><p className="text-sm font-semibold mt-1">{deal.ownerName || "Unassigned"}</p></Card>
      </div>

      <Card className="p-5 text-xs space-y-2">
        <h2 className="text-sm font-semibold">Associations</h2>
        <p>Company: {deal.companyId ? <Link href={`/companies/${deal.companyId}`} className="text-[var(--primary)] hover:underline">{deal.companyName}</Link> : "—"}</p>
        <p>Contact: {deal.contactId ? <Link href={`/contacts/${deal.contactId}`} className="text-[var(--primary)] hover:underline">{deal.contactName}</Link> : "—"}</p>
        {deal.leadId && <p>Source Lead: <Link href={`/leads/${deal.leadId}`} className="text-[var(--primary)] hover:underline">View original lead</Link></p>}
        {deal.lostReason && <p>Lost Reason: <Badge tone="danger">{deal.lostReason}</Badge></p>}
        {deal.tags && <p>Tags: <span className="font-medium">{deal.tags}</span></p>}
        {deal.description && <p className="text-[var(--muted-fg)] pt-2 border-t border-[var(--border)]">{deal.description}</p>}
      </Card>

      <QuickActivityCard dealId={id} companyId={deal.companyId ?? undefined} contactId={deal.contactId ?? undefined} onAdded={load} />

      <Card className="p-5">
        <h2 className="text-sm font-semibold mb-3">Activity Timeline ({activities.length})</h2>
        {activities.length === 0 ? <p className="text-xs text-[var(--muted-fg)]">No activities logged yet.</p> : (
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

      <Modal open={!!lostPrompt} onClose={() => setLostPrompt(null)} title="Mark deal as Lost">
        <div className="space-y-3">
          <Select value={lostReason} onChange={(e) => setLostReason(e.target.value)} aria-label="Lost reason">
            {LOST_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setLostPrompt(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => { const s = lostPrompt!; setLostPrompt(null); moveStage(s, lostReason); }}>Confirm Lost</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
