"use client";

import React, { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/types";
import { Badge, Button, Card, Input, Label, Modal, PageHeader, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export default function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"profile" | "org" | "pipelines" | "audit">("profile");
  const [me, setMe] = useState<{ user: { fullName: string; email: string }; activeOrganization: { id: string; name: string; role: Role } } | null>(null);
  const [fullName, setFullName] = useState("");
  const [orgForm, setOrgForm] = useState({ name: "", industry: "", website: "" });
  const [confirmDeleteName, setConfirmDeleteName] = useState("");
  const [pipelines, setPipelines] = useState<any[]>([]);
  const [newPipeOpen, setNewPipeOpen] = useState(false);
  const [newPipeName, setNewPipeName] = useState("");
  const [editStage, setEditStage] = useState<{ pipelineId: string; id: string; name: string; probability: number } | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/auth/me").then((r) => {
      setMe(r);
      setFullName(r.user.fullName);
    });
  }, []);

  useEffect(() => {
    if (!me) return;
    const role = me.activeOrganization.role;
    if (tab === "org" && (role === "owner" || role === "admin")) {
      apiFetch("/api/organizations/current").then((o) =>
        setOrgForm({ name: o.name ?? "", industry: o.industry ?? "", website: o.website ?? "" }),
      );
    }
    if (tab === "pipelines" && (role === "owner" || role === "admin")) {
      apiFetch("/api/pipelines").then(setPipelines);
    }
    if (tab === "audit" && (role === "owner" || role === "admin")) {
      apiFetch("/api/audit-logs?pageSize=30").then((r) => setAuditLogs(r.items));
    }
  }, [tab, me]);

  if (!me) return <Skeleton className="h-64 w-full" />;
  const role = me.activeOrganization.role;
  const isAdmin = role === "owner" || role === "admin";

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify({ fullName, avatarUrl: null }) });
      toast("Profile updated", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/organizations/current", { method: "PATCH", body: JSON.stringify(orgForm) });
      toast("Organization updated", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update organization", "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteOrg = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/organizations/current", {
        method: "DELETE",
        body: JSON.stringify({ confirmName: confirmDeleteName }),
      });
      toast("Organization deleted", "success");
      window.location.href = "/onboarding";
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete organization", "error");
    } finally {
      setSaving(false);
    }
  };

  const createPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPipeName.trim()) return;
    setSaving(true);
    try {
      await apiFetch("/api/pipelines", { method: "POST", body: JSON.stringify({ name: newPipeName.trim() }) });
      setNewPipeOpen(false);
      setNewPipeName("");
      setPipelines(await apiFetch("/api/pipelines"));
      toast("Pipeline created", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to create pipeline", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStage) return;
    setSaving(true);
    try {
      await apiFetch(`/api/pipelines/${editStage.pipelineId}/stages/${editStage.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editStage.name.trim(), probability: Number(editStage.probability) }),
      });
      setEditStage(null);
      setPipelines(await apiFetch("/api/pipelines"));
      toast("Stage updated", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update stage", "error");
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ key: typeof tab; label: string; show: boolean }> = [
    { key: "profile", label: "Profile", show: true },
    { key: "org", label: "Organization", show: isAdmin },
    { key: "pipelines", label: "Pipelines", show: isAdmin },
    { key: "audit", label: "Audit Log", show: isAdmin },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Manage your profile, workspace configuration, and audit trail." />

      <div className="flex flex-wrap gap-1 border-b border-[var(--border)]">
        {tabs.filter((t) => t.show).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "px-3.5 py-2 text-xs font-medium border-b-2 transition-colors",
              tab === t.key
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted-fg)] hover:text-[var(--fg)]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <Card className="p-5 max-w-xl">
          <form onSubmit={saveProfile} className="space-y-4">
            <div>
              <Label htmlFor="pf-name">Full name</Label>
              <Input id="pf-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label>Email</Label>
              <Input disabled value={me.user.email} />
            </div>
            <div>
              <Label>Workspace role</Label>
              <Badge tone="primary">{ROLE_LABELS[role]}</Badge>
              <p className="text-[11px] text-[var(--muted-fg)] mt-1">Roles are managed by organization owners and cannot be changed here.</p>
            </div>
            <Button type="submit" loading={saving}>Save profile</Button>
          </form>
        </Card>
      )}

      {tab === "org" && isAdmin && (
        <div className="space-y-4 max-w-xl">
          <Card className="p-5">
            <form onSubmit={saveOrg} className="space-y-4">
              <div>
                <Label htmlFor="og-name">Organization name</Label>
                <Input id="og-name" required value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="og-ind">Industry</Label>
                <Input id="og-ind" value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="og-web">Website</Label>
                <Input id="og-web" placeholder="https://..." value={orgForm.website} onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })} />
              </div>
              <Button type="submit" loading={saving}>Save organization</Button>
            </form>
          </Card>

          {role === "owner" && (
            <Card className="p-5 border-[var(--danger)]/40 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--danger)]">Danger zone</h2>
              <p className="text-xs text-[var(--muted-fg)]">
                Deleting this organization permanently removes all deals, contacts, companies, leads, and activities. Type{" "}
                <strong>{me.activeOrganization.name}</strong> to confirm.
              </p>
              <Input value={confirmDeleteName} onChange={(e) => setConfirmDeleteName(e.target.value)} placeholder={me.activeOrganization.name} />
              <Button variant="danger" loading={saving} disabled={confirmDeleteName !== me.activeOrganization.name} onClick={deleteOrg}>
                Delete organization
              </Button>
            </Card>
          )}
        </div>
      )}

      {tab === "pipelines" && isAdmin && (
        <div className="space-y-3 max-w-2xl">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setNewPipeOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New pipeline
            </Button>
          </div>
          {pipelines.map((p) => (
            <Card key={p.id} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{p.name}</h2>
                {p.isDefault && <Badge tone="primary">Default</Badge>}
              </div>
              <div className="divide-y divide-[var(--border)]">
                {p.stages.map((s: any) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{s.name}</span>
                    <div className="flex items-center gap-2">
                      <Badge>{s.stageType}</Badge>
                      <span className="tabular-nums text-[var(--muted-fg)]">{s.probability}%</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit stage ${s.name}`}
                        onClick={() => setEditStage({ pipelineId: p.id, id: s.id, name: s.name, probability: s.probability })}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}

          <Modal open={newPipeOpen} onClose={() => setNewPipeOpen(false)} title="Create pipeline" description="Adds a new sales pipeline with the default 6 stages.">
            <form onSubmit={createPipeline} className="space-y-3">
              <div>
                <Label htmlFor="np-name">Pipeline name *</Label>
                <Input id="np-name" required minLength={2} value={newPipeName} onChange={(e) => setNewPipeName(e.target.value)} placeholder="Enterprise Renewals" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setNewPipeOpen(false)}>Cancel</Button>
                <Button type="submit" loading={saving}>Create pipeline</Button>
              </div>
            </form>
          </Modal>

          <Modal open={!!editStage} onClose={() => setEditStage(null)} title="Edit pipeline stage">
            {editStage && (
              <form onSubmit={saveStage} className="space-y-3">
                <div>
                  <Label htmlFor="es-name">Stage name *</Label>
                  <Input id="es-name" required value={editStage.name} onChange={(e) => setEditStage({ ...editStage, name: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="es-prob">Probability (0–100%)</Label>
                  <Input
                    id="es-prob"
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={editStage.probability}
                    onChange={(e) => setEditStage({ ...editStage, probability: Number(e.target.value) })}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setEditStage(null)}>Cancel</Button>
                  <Button type="submit" loading={saving}>Save stage</Button>
                </div>
              </form>
            )}
          </Modal>
        </div>
      )}

      {tab === "audit" && isAdmin && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-left font-semibold text-[var(--muted-fg)]">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 tabular-nums text-[var(--muted-fg)] whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2">{l.actorName || "System"}</td>
                    <td className="px-4 py-2 font-mono">{l.action}</td>
                    <td className="px-4 py-2 text-[var(--muted-fg)]">{l.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
