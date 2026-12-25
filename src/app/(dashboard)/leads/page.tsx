"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus, Plus, Search, Pencil, Trash2, ArrowRightCircle, Upload } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, ApiError } from "@/lib/api/client";
import { centsToInput, formatCurrency } from "@/lib/utils/currency";
import { LEAD_SOURCES, SOURCE_LABELS, type LeadSource } from "@/types";
import { Badge, Button, ConfirmDialog, EmptyState, FieldError, Input, Label, Modal, PageHeader, Select, statusTone } from "@/components/ui";
import { DataTable } from "@/components/shared/data-table";
import { CsvImportModal } from "@/components/shared/csv-import-modal";
import { useToast } from "@/components/ui/toast";

interface Lead {
  id: string;
  title: string;
  contactName: string | null;
  contactEmail: string | null;
  companyName: string | null;
  source: LeadSource;
  status: string;
  score: number;
  estimatedValueCents: number;
  currency: string;
  ownerId: string | null;
  ownerName: string | null;
  convertedDealId: string | null;
}

const emptyForm = {
  title: "",
  contactName: "",
  contactEmail: "",
  companyName: "",
  source: "website",
  status: "new",
  score: 50,
  estimatedValue: "0",
  currency: "USD",
  ownerId: "",
};

export default function LeadsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Lead[]>([]);
  const [members, setMembers] = useState<Array<{ userId: string; fullName: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [convertTarget, setConvertTarget] = useState<Lead | null>(null);
  const [convertTitle, setConvertTitle] = useState("");
  const [convertAmount, setConvertAmount] = useState("");
  const [converting, setConverting] = useState(false);

  const [delTarget, setDelTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15", sort, dir });
      if (q.trim()) qs.set("q", q.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (sourceFilter) qs.set("source", sourceFilter);
      if (ownerFilter) qs.set("ownerId", ownerFilter);
      const res = await apiFetch<{ items: Lead[]; total: number }>(`/api/leads?${qs}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      toast(e.message || "Failed to load leads", "error");
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, sourceFilter, ownerFilter, sort, dir, toast]);

  useEffect(() => {
    apiFetch<Array<{ userId: string; fullName: string }>>("/api/organizations/members")
      .then(setMembers)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFields({});
    setModalOpen(true);
  };

  const openEdit = (l: Lead) => {
    setEditing(l);
    setForm({
      title: l.title,
      contactName: l.contactName ?? "",
      contactEmail: l.contactEmail ?? "",
      companyName: l.companyName ?? "",
      source: l.source,
      status: l.status,
      score: l.score,
      estimatedValue: centsToInput(l.estimatedValueCents),
      currency: l.currency,
      ownerId: l.ownerId ?? "",
    });
    setFields({});
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    try {
      const payload = { ...form, contactEmail: form.contactEmail || null, ownerId: form.ownerId || null, score: Number(form.score) };
      if (editing) {
        await apiFetch(`/api/leads/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast("Lead updated", "success");
      } else {
        await apiFetch("/api/leads", { method: "POST", body: JSON.stringify(payload) });
        toast("Lead created", "success");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields ?? {});
        toast(err.message, "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const openConvert = (l: Lead) => {
    setConvertTarget(l);
    setConvertTitle(l.title);
    setConvertAmount(centsToInput(l.estimatedValueCents));
  };

  const doConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await apiFetch<{ dealId: string; alreadyConverted: boolean }>(`/api/leads/${convertTarget.id}/convert`, {
        method: "POST",
        body: JSON.stringify({ createCompany: true, dealTitle: convertTitle, amount: convertAmount }),
      });
      toast(res.alreadyConverted ? "Lead was already converted" : "Lead converted into Contact, Company & Deal!", "success");
      setConvertTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Conversion failed", "error");
    } finally {
      setConverting(false);
    }
  };

  const confirmDelete = async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/leads/${delTarget.id}`, { method: "DELETE" });
      toast("Lead deleted", "success");
      setDelTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete lead", "error");
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<Lead>[] = [
    {
      header: "Lead",
      meta: { sortKey: "title" },
      cell: ({ row }) => (
        <div>
          <Link href={`/leads/${row.original.id}`} className="font-semibold text-[var(--primary)] hover:underline">
            {row.original.title}
          </Link>
          <p className="text-[11px] text-[var(--muted-fg)]">
            {[row.original.contactName, row.original.companyName].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
      ),
    },
    { header: "Source", cell: ({ row }) => SOURCE_LABELS[row.original.source] ?? row.original.source },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => <Badge tone={statusTone(row.original.status)}>{row.original.status}</Badge> },
    { header: "Score", meta: { sortKey: "score" }, cell: ({ row }) => <span className="tabular-nums font-medium">{row.original.score}</span> },
    {
      header: "Est. Value",
      meta: { sortKey: "value" },
      cell: ({ row }) => <span className="tabular-nums font-medium">{formatCurrency(row.original.estimatedValueCents, row.original.currency)}</span>,
    },
    { header: "Owner", cell: ({ row }) => row.original.ownerName || "Unassigned" },
    {
      header: "",
      id: "actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          {row.original.status !== "converted" && row.original.status !== "unqualified" && (
            <Button variant="outline" size="sm" onClick={() => openConvert(row.original)}>
              <ArrowRightCircle className="h-3.5 w-3.5 text-[var(--success)]" />
              Convert
            </Button>
          )}
          {row.original.status !== "converted" && (
            <>
              <Button variant="ghost" size="icon" aria-label={`Edit ${row.original.title}`} onClick={() => openEdit(row.original)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${row.original.title}`} onClick={() => setDelTarget(row.original)}>
                <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Leads"
        description="Track inbound and outbound prospects, qualify them, and convert into deals."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4" />Import CSV</Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4" />New lead</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input placeholder="Search leads..." value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} className="pl-8" />
        </div>
        <Select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="w-40" aria-label="Filter by status">
          <option value="">All statuses</option>
          {["new", "contacted", "qualified", "unqualified", "converted"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
        <Select value={sourceFilter} onChange={(e) => { setPage(1); setSourceFilter(e.target.value); }} className="w-40" aria-label="Filter by source">
          <option value="">All sources</option>
          {LEAD_SOURCES.map((s) => (
            <option key={s} value={s}>{SOURCE_LABELS[s]}</option>
          ))}
        </Select>
        <Select value={ownerFilter} onChange={(e) => { setPage(1); setOwnerFilter(e.target.value); }} className="w-44" aria-label="Filter by owner">
          <option value="">All owners</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
        </Select>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        page={page}
        pageSize={15}
        total={total}
        onPageChange={setPage}
        sort={sort}
        dir={dir}
        onSortChange={(f) => {
          if (sort === f) setDir((d) => (d === "asc" ? "desc" : "asc"));
          else { setSort(f); setDir("desc"); }
        }}
        emptyState={
          <EmptyState
            icon={<UserPlus className="h-5 w-5" />}
            title="No leads found"
            description="Add a new lead or adjust your filters."
            action={<Button onClick={openCreate}><Plus className="h-4 w-4" />New lead</Button>}
          />
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit lead" : "New lead"}>
        <form onSubmit={save} className="space-y-3">
          <div>
            <Label htmlFor="ld-title">Lead title *</Label>
            <Input id="ld-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <FieldError message={fields.title} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ld-cname">Contact name</Label>
              <Input id="ld-cname" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="ld-cemail">Contact email</Label>
              <Input id="ld-cemail" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
              <FieldError message={fields.contactEmail} />
            </div>
          </div>
          <div>
            <Label htmlFor="ld-comp">Company name</Label>
            <Input id="ld-comp" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ld-source">Source</Label>
              <Select id="ld-source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                {LEAD_SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ld-status">Status</Label>
              <Select id="ld-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {["new", "contacted", "qualified", "unqualified"].map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ld-score">Score (0–100)</Label>
              <Input id="ld-score" type="number" min={0} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: Number(e.target.value) })} />
            </div>
            <div>
              <Label htmlFor="ld-val">Estimated value (USD)</Label>
              <Input id="ld-val" value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })} />
              <FieldError message={fields.estimatedValue} />
            </div>
          </div>
          <div>
            <Label htmlFor="ld-owner">Owner</Label>
            <Select id="ld-owner" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
              <option value="">Default (me)</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Create lead"}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!convertTarget}
        onClose={() => setConvertTarget(null)}
        title="Convert lead"
        description="Atomically creates or reuses the company and contact, then opens a new deal in your default pipeline."
      >
        <form onSubmit={doConvert} className="space-y-3">
          <div>
            <Label htmlFor="cv-title">Deal title *</Label>
            <Input id="cv-title" required value={convertTitle} onChange={(e) => setConvertTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="cv-amount">Deal value (USD) *</Label>
            <Input id="cv-amount" required value={convertAmount} onChange={(e) => setConvertAmount(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConvertTarget(null)}>Cancel</Button>
            <Button type="submit" loading={converting}>Convert lead</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete lead"
        description={`Delete "${delTarget?.title}"? Converted leads are preserved for history.`}
      />
      <CsvImportModal open={importOpen} onClose={() => setImportOpen(false)} entity="leads" onImported={load} />
    </div>
  );
}
