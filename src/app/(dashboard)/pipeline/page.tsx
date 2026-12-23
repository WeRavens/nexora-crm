"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Plus, Search, User } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency, weightedCents } from "@/lib/utils/currency";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, Input, Label, Modal, PageHeader, Select, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface BoardStage {
  id: string;
  name: string;
  position: number;
  probability: number;
  stageType: "open" | "won" | "lost";
}

interface BoardDeal {
  id: string;
  title: string;
  amountCents: number;
  currency: string;
  status: string;
  expectedCloseDate: string | null;
  stageId: string;
  companyName: string | null;
  ownerId: string | null;
  ownerName: string | null;
}

interface BoardData {
  pipelines: Array<{ id: string; name: string; isDefault: boolean }>;
  activePipeline: { id: string; name: string } | null;
  stages: BoardStage[];
  deals: BoardDeal[];
  summary: { openCount: number; openValueCents: number; weightedValueCents: number; wonValueCents: number };
}

export default function PipelinePage() {
  const { toast } = useToast();
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pipelineId, setPipelineId] = useState("");
  const [q, setQ] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [closeFrom, setCloseFrom] = useState("");
  const [closeTo, setCloseTo] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStageId, setDropStageId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newDeal, setNewDeal] = useState({ title: "", amount: "0", stageId: "", expectedCloseDate: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ view: "board" });
      if (pipelineId) qs.set("pipelineId", pipelineId);
      if (q.trim()) qs.set("q", q.trim());
      if (ownerFilter) qs.set("ownerId", ownerFilter);
      if (closeFrom) qs.set("closeFrom", closeFrom);
      if (closeTo) qs.set("closeTo", closeTo);
      const data = await apiFetch<BoardData>(`/api/deals?${qs}`);
      setBoard(data);
    } catch (e: any) {
      toast(e.message || "Failed to load pipeline", "error");
    } finally {
      setLoading(false);
    }
  }, [pipelineId, q, ownerFilter, closeFrom, closeTo, toast]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const moveDeal = async (dealId: string, targetStageId: string) => {
    if (!board) return;
    const prev = board;
    const deal = board.deals.find((d) => d.id === dealId);
    const stage = board.stages.find((s) => s.id === targetStageId);
    if (!deal || !stage || deal.stageId === targetStageId) return;

    // Optimistic update
    const nextStatus = stage.stageType === "won" ? "won" : stage.stageType === "lost" ? "lost" : "open";
    const updatedDeals = board.deals.map((d) =>
      d.id === dealId ? { ...d, stageId: targetStageId, status: nextStatus } : d,
    );
    setBoard({ ...board, deals: updatedDeals });

    try {
      await apiFetch(`/api/deals/${dealId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stageId: targetStageId }),
      });
      toast(`Moved "${deal.title}" to ${stage.name}`, "success");
      load();
    } catch (err) {
      setBoard(prev);
      toast(err instanceof ApiError ? err.message : "Could not move deal", "error");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!board?.activePipeline) return;
    setSaving(true);
    try {
      await apiFetch("/api/deals", {
        method: "POST",
        body: JSON.stringify({
          title: newDeal.title,
          amount: newDeal.amount,
          currency: "USD",
          pipelineId: board.activePipeline.id,
          stageId: newDeal.stageId || board.stages[0]?.id,
          expectedCloseDate: newDeal.expectedCloseDate || null,
        }),
      });
      setCreateOpen(false);
      setNewDeal({ title: "", amount: "0", stageId: "", expectedCloseDate: "" });
      toast("Deal added to pipeline", "success");
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to create deal", "error");
    } finally {
      setSaving(false);
    }
  };

  const owners = Array.from(
    new Map(
      (board?.deals ?? [])
        .filter((d) => d.ownerId && d.ownerName)
        .map((d) => [d.ownerId!, d.ownerName!]),
    ).entries(),
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales Pipeline"
        description="Drag and drop deals between stages. Every move persists immediately."
        actions={
          <Button
            onClick={() => {
              setNewDeal({ title: "", amount: "0", stageId: board?.stages[0]?.id ?? "", expectedCloseDate: "" });
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> New deal
          </Button>
        }
      />

      {/* Pipeline summary strip */}
      {board && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Open Deals</p>
            <p className="text-lg font-bold tabular-nums">{board.summary.openCount}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Open Pipeline Value</p>
            <p className="text-lg font-bold tabular-nums">{formatCurrency(board.summary.openValueCents)}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Weighted Forecast</p>
            <p className="text-lg font-bold tabular-nums text-[var(--primary)]">{formatCurrency(board.summary.weightedValueCents)}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Closed Won Value</p>
            <p className="text-lg font-bold tabular-nums text-[var(--success)]">{formatCurrency(board.summary.wonValueCents)}</p>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {board && board.pipelines.length > 1 && (
          <Select value={pipelineId || board.activePipeline?.id || ""} onChange={(e) => setPipelineId(e.target.value)} className="w-44" aria-label="Select pipeline">
            {board.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input placeholder="Search deals..." value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
        </div>
        <Select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="w-44" aria-label="Filter by owner">
          <option value="">All owners</option>
          {owners.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Select>
        <Input type="date" value={closeFrom} onChange={(e) => setCloseFrom(e.target.value)} className="w-40" aria-label="Expected close from" title="Expected close from" />
        <Input type="date" value={closeTo} onChange={(e) => setCloseTo(e.target.value)} className="w-40" aria-label="Expected close to" title="Expected close to" />
        {(q || ownerFilter || closeFrom || closeTo) && (
          <Button variant="ghost" size="sm" onClick={() => { setQ(""); setOwnerFilter(""); setCloseFrom(""); setCloseTo(""); }}>
            Clear
          </Button>
        )}
      </div>

      {/* Kanban Board */}
      {loading && !board ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-80 w-full rounded-xl" />)}
        </div>
      ) : board ? (
        <div className="flex gap-3 overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0">
          {board.stages.map((stage) => {
            const stageDeals = board.deals.filter((d) => d.stageId === stage.id);
            const totalCents = stageDeals.reduce((sum, d) => sum + d.amountCents, 0);
            const isOver = dropStageId === stage.id;
            return (
              <div
                key={stage.id}
                data-stage-id={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropStageId(stage.id);
                }}
                onDragLeave={() => setDropStageId((cur) => (cur === stage.id ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropStageId(null);
                  const id = e.dataTransfer.getData("text/plain") || draggingId;
                  setDraggingId(null);
                  if (id) moveDeal(id, stage.id);
                }}
                className={cn(
                  "flex-shrink-0 w-72 rounded-xl border p-2.5 flex flex-col gap-2 min-h-[420px] transition-colors",
                  isOver
                    ? "border-[var(--primary)] bg-[var(--accent-soft)]/50"
                    : "border-[var(--border)] bg-[var(--surface-2)]/60",
                )}
              >
                <div className="px-1.5 py-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-xs font-bold truncate">{stage.name}</h2>
                      <Badge tone={stage.stageType === "won" ? "success" : stage.stageType === "lost" ? "danger" : "neutral"}>
                        {stageDeals.length}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--muted-fg)] tabular-nums mt-0.5">
                      {formatCurrency(totalCents, "USD", { compact: true })} · {stage.probability}%
                    </p>
                  </div>
                </div>

                <div className="space-y-2 flex-1">
                  {stageDeals.map((deal) => (
                    <div
                      key={deal.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(deal.id);
                        e.dataTransfer.setData("text/plain", deal.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDropStageId(null);
                      }}
                      className={cn(
                        "rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2 cursor-grab active:cursor-grabbing transition-opacity",
                        draggingId === deal.id && "opacity-50",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/deals/${deal.id}`} className="text-xs font-semibold text-[var(--fg)] hover:text-[var(--primary)] leading-snug">
                          {deal.title}
                        </Link>
                      </div>
                      {deal.companyName && <p className="text-[11px] text-[var(--muted-fg)] truncate">{deal.companyName}</p>}
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--border)]">
                        <span className="font-bold tabular-nums">{formatCurrency(deal.amountCents, deal.currency, { compact: true })}</span>
                        <span className="text-[10px] text-[var(--muted-fg)] tabular-nums">
                          W: {formatCurrency(weightedCents(deal.amountCents, stage.probability), deal.currency, { compact: true })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--muted-fg)]">
                        <span className="inline-flex items-center gap-1 truncate">
                          <User className="h-3 w-3 shrink-0" /> {deal.ownerName || "Unassigned"}
                        </span>
                        {deal.expectedCloseDate && (
                          <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                            <Calendar className="h-3 w-3" /> {deal.expectedCloseDate}
                          </span>
                        )}
                      </div>
                      {/* Accessible keyboard / mobile stage move control */}
                      <Select
                        aria-label={`Move ${deal.title} to stage`}
                        value={deal.stageId}
                        onChange={(e) => moveDeal(deal.id, e.target.value)}
                        className="h-7 text-[11px]"
                      >
                        {board.stages.map((s) => (
                          <option key={s.id} value={s.id}>Move: {s.name}</option>
                        ))}
                      </Select>
                    </div>
                  ))}
                  {stageDeals.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[var(--border)] p-4 text-center text-[11px] text-[var(--muted-fg)]">
                      Drop a deal here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add deal to pipeline">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <Label htmlFor="kb-title">Deal title *</Label>
            <Input id="kb-title" required value={newDeal.title} onChange={(e) => setNewDeal({ ...newDeal, title: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="kb-amt">Amount (USD) *</Label>
              <Input id="kb-amt" required value={newDeal.amount} onChange={(e) => setNewDeal({ ...newDeal, amount: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="kb-close">Expected close</Label>
              <Input id="kb-close" type="date" value={newDeal.expectedCloseDate} onChange={(e) => setNewDeal({ ...newDeal, expectedCloseDate: e.target.value })} />
            </div>
          </div>
          <div>
            <Label htmlFor="kb-stage">Stage</Label>
            <Select id="kb-stage" value={newDeal.stageId} onChange={(e) => setNewDeal({ ...newDeal, stageId: e.target.value })}>
              {board?.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create deal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
