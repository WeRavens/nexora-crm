"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronDown, ChevronRight, LayoutGrid, List, Plus, Search, Trophy, User, XCircle } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency, weightedCents } from "@/lib/utils/currency";
import { cn } from "@/lib/utils";
import { LOST_REASONS } from "@/types";
import { useOrgConfig } from "@/components/providers/org-config";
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
  const { defaultCurrency } = useOrgConfig();
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pipelineId, setPipelineId] = useState("");
  const [q, setQ] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [closeFrom, setCloseFrom] = useState("");
  const [closeTo, setCloseTo] = useState("");
  const [stageFilter, setStageFilter] = useState<"active" | "all" | "closed">("active");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [collapsedStages, setCollapsedStages] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStageId, setDropStageId] = useState<string | null>(null);
  const [lostPrompt, setLostPrompt] = useState<{ dealId: string; stageId: string; dealTitle: string } | null>(null);
  const [lostReason, setLostReason] = useState<string>(LOST_REASONS[0]);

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

  const moveDeal = async (dealId: string, targetStageId: string, reason?: string | null) => {
    if (!board) return;
    const prev = board;
    const deal = board.deals.find((d) => d.id === dealId);
    const stage = board.stages.find((s) => s.id === targetStageId);
    if (!deal || !stage || deal.stageId === targetStageId) return;

    // Prompt for lost reason when transitioning an open/won deal into a lost stage
    if (stage.stageType === "lost" && reason === undefined) {
      setLostReason(LOST_REASONS[0]);
      setLostPrompt({ dealId, stageId: targetStageId, dealTitle: deal.title });
      return;
    }

    // Optimistic update
    const nextStatus = stage.stageType === "won" ? "won" : stage.stageType === "lost" ? "lost" : "open";
    const updatedDeals = board.deals.map((d) =>
      d.id === dealId ? { ...d, stageId: targetStageId, status: nextStatus } : d,
    );
    setBoard({ ...board, deals: updatedDeals });

    try {
      await apiFetch(`/api/deals/${dealId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stageId: targetStageId, lostReason: reason || null }),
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
          currency: defaultCurrency || "USD",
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

  const handleDrop = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    setDropStageId(null);
    const id = e.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    if (id) moveDeal(id, stageId);
  };

  const owners = Array.from(
    new Map(
      (board?.deals ?? [])
        .filter((d) => d.ownerId && d.ownerName)
        .map((d) => [d.ownerId!, d.ownerName!]),
    ).entries(),
  );

  const allStages = board?.stages ?? [];
  const allDeals = board?.deals ?? [];
  const activeCount = allDeals.filter((d) => d.status === "open").length;
  const closedCount = allDeals.filter((d) => d.status === "won" || d.status === "lost").length;

  const visibleStages = allStages.filter((s) => {
    if (stageFilter === "active") return s.stageType === "open";
    if (stageFilter === "closed") return s.stageType === "won" || s.stageType === "lost";
    return true;
  });

  const wonStage = allStages.find((s) => s.stageType === "won");
  const lostStage = allStages.find((s) => s.stageType === "lost");

  const boardGridClass =
    stageFilter === "closed"
      ? "grid grid-cols-1 md:grid-cols-2 gap-3"
      : stageFilter === "all"
        ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
        : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3";

  const toggleCollapse = (stageId: string) => {
    setCollapsedStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));
  };

  return (
    <div className={cn("space-y-4", draggingId && "pb-24")}>
      <PageHeader
        title="Sales Pipeline"
        description="Drag and drop deals between stages or switch to Grouped List view. Every move persists immediately."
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
            <p className="text-lg font-bold tabular-nums">{formatCurrency(board.summary.openValueCents, defaultCurrency)}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Weighted Forecast</p>
            <p className="text-lg font-bold tabular-nums text-[var(--primary)]">{formatCurrency(board.summary.weightedValueCents, defaultCurrency)}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-[var(--muted-fg)]">Closed Won Value</p>
            <p className="text-lg font-bold tabular-nums text-[var(--success)]">{formatCurrency(board.summary.wonValueCents, defaultCurrency)}</p>
          </Card>
        </div>
      )}

      {/* Stage scope & View toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
          {(
            [
              { key: "active", label: `Active (${activeCount})` },
              { key: "closed", label: `Closed (${closedCount})` },
              { key: "all", label: `All (${allDeals.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStageFilter(tab.key)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors tabular-nums",
                stageFilter === tab.key
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--muted-fg)] hover:text-[var(--fg)]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode("board")}
            aria-pressed={viewMode === "board"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
              viewMode === "board"
                ? "bg-[var(--surface-2)] text-[var(--fg)]"
                : "text-[var(--muted-fg)] hover:text-[var(--fg)]",
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
              viewMode === "list"
                ? "bg-[var(--surface-2)] text-[var(--fg)]"
                : "text-[var(--muted-fg)] hover:text-[var(--fg)]",
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden /> Grouped List
          </button>
        </div>
      </div>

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

      {/* Pipeline Content */}
      {loading && !board ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-80 w-full rounded-xl" />)}
        </div>
      ) : board && viewMode === "board" ? (
        <div className={boardGridClass}>
          {visibleStages.map((stage) => {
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
                onDrop={(e) => handleDrop(e, stage.id)}
                className={cn(
                  "min-w-0 rounded-xl border p-2.5 flex flex-col gap-2 min-h-[380px] transition-colors",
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
                        <Link href={`/deals/${deal.id}`} className="text-xs font-semibold text-[var(--fg)] hover:text-[var(--primary)] leading-snug break-words">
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
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--muted-fg)]">
                        <span className="inline-flex items-center gap-1 truncate min-w-0">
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
      ) : board && viewMode === "list" ? (
        <div className="space-y-3">
          {visibleStages.map((stage) => {
            const stageDeals = board.deals.filter((d) => d.stageId === stage.id);
            const totalCents = stageDeals.reduce((sum, d) => sum + d.amountCents, 0);
            const collapsed = !!collapsedStages[stage.id];
            const isOver = dropStageId === stage.id;
            return (
              <Card
                key={stage.id}
                data-stage-id={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropStageId(stage.id);
                }}
                onDragLeave={() => setDropStageId((cur) => (cur === stage.id ? null : cur))}
                onDrop={(e) => handleDrop(e, stage.id)}
                className={cn("overflow-hidden transition-colors", isOver && "border-[var(--primary)] bg-[var(--accent-soft)]/30")}
              >
                <button
                  type="button"
                  onClick={() => toggleCollapse(stage.id)}
                  className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-left transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {collapsed ? <ChevronRight className="h-4 w-4 text-[var(--muted-fg)] shrink-0" /> : <ChevronDown className="h-4 w-4 text-[var(--muted-fg)] shrink-0" />}
                    <span className="text-xs font-bold">{stage.name}</span>
                    <Badge tone={stage.stageType === "won" ? "success" : stage.stageType === "lost" ? "danger" : "neutral"}>
                      {stageDeals.length}
                    </Badge>
                  </div>
                  <span className="text-xs text-[var(--muted-fg)] tabular-nums">
                    {formatCurrency(totalCents, "USD", { compact: true })} · {stage.probability}%
                  </span>
                </button>
                {!collapsed && (
                  <div className="divide-y divide-[var(--border)]">
                    {stageDeals.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[var(--muted-fg)]">No deals in this stage. Drop a deal here to move it.</p>
                    ) : (
                      stageDeals.map((deal) => (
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
                            "px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--surface-2)]/40 cursor-grab active:cursor-grabbing",
                            draggingId === deal.id && "opacity-50",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <Link href={`/deals/${deal.id}`} className="text-xs font-semibold text-[var(--fg)] hover:text-[var(--primary)]">
                              {deal.title}
                            </Link>
                            <p className="text-[11px] text-[var(--muted-fg)] truncate">{deal.companyName || "No company"}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <div className="text-right tabular-nums">
                              <p className="font-bold">{formatCurrency(deal.amountCents, deal.currency, { compact: true })}</p>
                              <p className="text-[10px] text-[var(--muted-fg)]">
                                W: {formatCurrency(weightedCents(deal.amountCents, stage.probability), deal.currency, { compact: true })}
                              </p>
                            </div>
                            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[var(--muted-fg)] w-28 truncate">
                              <User className="h-3 w-3 shrink-0" /> {deal.ownerName || "Unassigned"}
                            </span>
                            {deal.expectedCloseDate && (
                              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[var(--muted-fg)] tabular-nums w-24">
                                <Calendar className="h-3 w-3 shrink-0" /> {deal.expectedCloseDate}
                              </span>
                            )}
                            <Select
                              aria-label={`Move ${deal.title} to stage`}
                              value={deal.stageId}
                              onChange={(e) => moveDeal(deal.id, e.target.value)}
                              className="h-7 text-[11px] w-36"
                            >
                              {board.stages.map((s) => (
                                <option key={s.id} value={s.id}>Move: {s.name}</option>
                              ))}
                            </Select>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : null}

      {/* Floating Won / Lost Drop Bar while dragging */}
      {draggingId && (wonStage || lostStage) && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-4 py-3 shadow-xl max-w-[92vw]">
          {wonStage && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDropStageId(wonStage.id);
              }}
              onDragLeave={() => setDropStageId((cur) => (cur === wonStage.id ? null : cur))}
              onDrop={(e) => handleDrop(e, wonStage.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 border-dashed px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap",
                dropStageId === wonStage.id
                  ? "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]"
                  : "border-[var(--success)]/50 text-[var(--success)]",
              )}
            >
              <Trophy className="h-4 w-4 shrink-0" aria-hidden />
              Drop to Mark Won
            </div>
          )}
          {lostStage && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDropStageId(lostStage.id);
              }}
              onDragLeave={() => setDropStageId((cur) => (cur === lostStage.id ? null : cur))}
              onDrop={(e) => handleDrop(e, lostStage.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 border-dashed px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap",
                dropStageId === lostStage.id
                  ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                  : "border-[var(--danger)]/50 text-[var(--danger)]",
              )}
            >
              <XCircle className="h-4 w-4 shrink-0" aria-hidden />
              Drop to Mark Lost
            </div>
          )}
        </div>
      )}

      <Modal open={!!lostPrompt} onClose={() => setLostPrompt(null)} title="Mark deal as Lost" description="Recording a lost reason powers your Win/Loss analytics.">
        {lostPrompt && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--muted-fg)]">Why was <strong>{lostPrompt.dealTitle}</strong> lost?</p>
            <Select value={lostReason} onChange={(e) => setLostReason(e.target.value)} aria-label="Lost reason">
              {LOST_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setLostPrompt(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  const p = lostPrompt;
                  setLostPrompt(null);
                  moveDeal(p.dealId, p.stageId, lostReason);
                }}
              >
                Confirm Lost
              </Button>
            </div>
          </div>
        )}
      </Modal>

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
