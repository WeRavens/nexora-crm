"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, Plus, Search, Pencil, Trash2, Kanban } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, ApiError } from "@/lib/api/client";
import { centsToInput, formatCurrency } from "@/lib/utils/currency";
import { Badge, Button, ConfirmDialog, EmptyState, FieldError, Input, Label, Modal, PageHeader, Select, Textarea, statusTone } from "@/components/ui";
import { DataTable } from "@/components/shared/data-table";
import { useToast } from "@/components/ui/toast";

interface Deal {
  id: string;
  title: string;
  description: string | null;
  amountCents: number;
  currency: string;
  status: string;
  expectedCloseDate: string | null;
  pipelineId: string;
  stageId: string;
  stageName: string;
  probability: number;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  ownerId: string | null;
  ownerName: string | null;
}

interface Pipeline {
  id: string;
  name: string;
  stages: Array<{ id: string; name: string; probability: number; stageType: string }>;
}

export default function DealsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Deal[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [contacts, setContacts] = useState<Array<{ id: string; firstName: string; lastName: string }>>([]);
  const [members, setMembers] = useState<Array<{ userId: string; fullName: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);
  const [form, setForm] = useState({ title: "", description: "", amount: "0", currency: "USD", pipelineId: "", stageId: "", companyId: "", contactId: "", ownerId: "", expectedCloseDate: "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Deal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15", sort, dir });
      if (q.trim()) qs.set("q", q.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (ownerFilter) qs.set("ownerId", ownerFilter);
      const res = await apiFetch<{ items: Deal[]; total: number }>(`/api/deals?${qs}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      toast(e.message || "Failed to load deals", "error");
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, ownerFilter, sort, dir, toast]);

  useEffect(() => {
    Promise.all([
      apiFetch<Pipeline[]>("/api/pipelines"),
      apiFetch<{ items: Array<{ id: string; name: string }> }>("/api/companies?pageSize=100"),
      apiFetch<{ items: Array<{ id: string; firstName: string; lastName: string }> }>("/api/contacts?pageSize=100"),
      apiFetch<Array<{ userId: string; fullName: string }>>("/api/organizations/members"),
    ])
      .then(([p, co, ct, m]) => {
        setPipelines(p);
        setCompanies(co.items);
        setContacts(ct.items);
        setMembers(m);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const activePipe = pipelines.find((p) => p.id === form.pipelineId) ?? pipelines[0];

  const openCreate = () => {
    const p = pipelines[0];
    setEditing(null);
    setForm({
      title: "",
      description: "",
      amount: "0",
      currency: "USD",
      pipelineId: p?.id ?? "",
      stageId: p?.stages[0]?.id ?? "",
      companyId: "",
      contactId: "",
      ownerId: "",
      expectedCloseDate: "",
    });
    setFields({});
    setModalOpen(true);
  };

  const openEdit = (d: Deal) => {
    setEditing(d);
    setForm({
      title: d.title,
      description: d.description ?? "",
      amount: centsToInput(d.amountCents),
      currency: d.currency,
      pipelineId: d.pipelineId,
      stageId: d.stageId,
      companyId: d.companyId ?? "",
      contactId: d.contactId ?? "",
      ownerId: d.ownerId ?? "",
      expectedCloseDate: d.expectedCloseDate ?? "",
    });
    setFields({});
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    try {
      const payload = {
        ...form,
        companyId: form.companyId || null,
        contactId: form.contactId || null,
        ownerId: form.ownerId || null,
        expectedCloseDate: form.expectedCloseDate || null,
      };
      if (editing) {
        await apiFetch(`/api/deals/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast("Deal updated", "success");
      } else {
        await apiFetch("/api/deals", { method: "POST", body: JSON.stringify(payload) });
        toast("Deal created", "success");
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

  const confirmDelete = async () => {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/deals/${delTarget.id}`, { method: "DELETE" });
      toast("Deal deleted", "success");
      setDelTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete deal", "error");
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<Deal>[] = [
    {
      header: "Deal",
      meta: { sortKey: "title" },
      cell: ({ row }) => (
        <div>
          <Link href={`/deals/${row.original.id}`} className="font-semibold text-[var(--primary)] hover:underline">
            {row.original.title}
          </Link>
          <p className="text-[11px] text-[var(--muted-fg)]">{row.original.companyName || "No company"}</p>
        </div>
      ),
    },
    { header: "Stage", cell: ({ row }) => <Badge tone={statusTone(row.original.status)}>{row.original.stageName}</Badge> },
    {
      header: "Amount",
      meta: { sortKey: "amount" },
      cell: ({ row }) => <span className="tabular-nums font-semibold">{formatCurrency(row.original.amountCents, row.original.currency)}</span>,
    },
    { header: "Close Date", meta: { sortKey: "expectedCloseDate" }, cell: ({ row }) => row.original.expectedCloseDate || "—" },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => <Badge tone={statusTone(row.original.status)}>{row.original.status}</Badge> },
    { header: "Owner", cell: ({ row }) => row.original.ownerName || "Unassigned" },
    {
      header: "",
      id: "actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" aria-label={`Edit ${row.original.title}`} onClick={() => openEdit(row.original)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Delete ${row.original.title}`} onClick={() => setDelTarget(row.original)}>
            <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Deals"
        description="Track every revenue opportunity across your sales pipeline."
        actions={
          <>
            <Link href="/pipeline" className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)]">
              <Kanban className="h-3.5 w-3.5" />
              Kanban board
            </Link>
            <Button onClick={openCreate}><Plus className="h-4 w-4" />New deal</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)]" aria-hidden />
          <Input placeholder="Search deals..." value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} className="pl-8" />
        </div>
        <Select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="w-36" aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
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
            icon={<Briefcase className="h-5 w-5" />}
            title="No deals yet"
            description="Create a deal or convert a qualified lead to populate your pipeline."
            action={<Button onClick={openCreate}><Plus className="h-4 w-4" />New deal</Button>}
          />
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit deal" : "New deal"}>
        <form onSubmit={save} className="space-y-3">
          <div>
            <Label htmlFor="dl-title">Deal title *</Label>
            <Input id="dl-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <FieldError message={fields.title} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dl-amount">Amount (USD) *</Label>
              <Input id="dl-amount" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <FieldError message={fields.amount} />
            </div>
            <div>
              <Label htmlFor="dl-close">Expected close date</Label>
              <Input id="dl-close" type="date" value={form.expectedCloseDate} onChange={(e) => setForm({ ...form, expectedCloseDate: e.target.value })} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dl-pipe">Pipeline</Label>
              <Select
                id="dl-pipe"
                value={form.pipelineId}
                onChange={(e) => {
                  const p = pipelines.find((x) => x.id === e.target.value);
                  setForm({ ...form, pipelineId: e.target.value, stageId: p?.stages[0]?.id ?? "" });
                }}
              >
                {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="dl-stage">Stage</Label>
              <Select id="dl-stage" value={form.stageId} onChange={(e) => setForm({ ...form, stageId: e.target.value })}>
                {activePipe?.stages.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.probability}%)</option>)}
              </Select>
              <FieldError message={fields.stageId} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dl-co">Company</Label>
              <Select id="dl-co" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="">No company</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="dl-ct">Contact</Label>
              <Select id="dl-ct" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
                <option value="">No contact</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="dl-owner">Owner</Label>
            <Select id="dl-owner" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
              <option value="">Default (me)</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="dl-desc">Description</Label>
            <Textarea id="dl-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Create deal"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete deal"
        description={`Permanently delete "${delTarget?.title}"?`}
      />
    </div>
  );
}
