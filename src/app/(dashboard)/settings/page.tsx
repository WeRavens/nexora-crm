"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Pencil, Plus, Send, Star, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, SUPPORTED_CURRENCIES, WEBHOOK_EVENTS, type Role } from "@/types";
import { Badge, Button, Card, Input, Label, Modal, PageHeader, Select, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

type SettingsTab = "profile" | "security" | "org" | "pipelines" | "integrations" | "audit";

export default function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [me, setMe] = useState<{
    user: { fullName: string; email: string };
    activeOrganization: { id: string; name: string; role: Role; defaultCurrency: string; repVisibility: "all" | "own" };
  } | null>(null);
  const [fullName, setFullName] = useState("");
  const [orgForm, setOrgForm] = useState({
    name: "",
    industry: "",
    website: "",
    defaultCurrency: "USD",
    repVisibility: "all" as "all" | "own",
    leadCaptureEnabled: false,
    leadCaptureToken: "" as string,
  });
  const [confirmDeleteName, setConfirmDeleteName] = useState("");

  // Security
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });
  const [sessions, setSessions] = useState<Array<{ id: string; createdAt: string; expiresAt: string; current: boolean }>>([]);

  // Pipelines
  const [pipelines, setPipelines] = useState<any[]>([]);
  const [newPipeOpen, setNewPipeOpen] = useState(false);
  const [newPipeName, setNewPipeName] = useState("");
  const [editStage, setEditStage] = useState<{ pipelineId: string; id: string; name: string; probability: number } | null>(null);
  const [addStagePipeId, setAddStagePipeId] = useState<string | null>(null);
  const [newStage, setNewStage] = useState({ name: "", probability: 40, stageType: "open" as "open" | "won" | "lost" });
  const [delStage, setDelStage] = useState<{ pipelineId: string; id: string; name: string; dealCount: number; options: Array<{ id: string; name: string }> } | null>(null);
  const [migrateToId, setMigrateToId] = useState("");

  // Integrations
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [whOpen, setWhOpen] = useState(false);
  const [whForm, setWhForm] = useState({ name: "", url: "", events: ["deal.won", "lead.created"] as string[] });
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const loadMe = useCallback(() => {
    apiFetch("/api/auth/me").then((r) => {
      setMe(r);
      setFullName(r.user.fullName);
    });
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const loadOrg = useCallback(async () => {
    const o = await apiFetch("/api/organizations/current");
    setOrgForm({
      name: o.name ?? "",
      industry: o.industry ?? "",
      website: o.website ?? "",
      defaultCurrency: o.defaultCurrency ?? "USD",
      repVisibility: o.repVisibility ?? "all",
      leadCaptureEnabled: !!o.leadCaptureEnabled,
      leadCaptureToken: o.leadCaptureToken ?? "",
    });
  }, []);

  const loadSessions = useCallback(async () => {
    setSessions(await apiFetch("/api/auth/sessions"));
  }, []);

  const loadWebhooks = useCallback(async () => {
    setWebhooks(await apiFetch("/api/webhooks"));
  }, []);

  useEffect(() => {
    if (!me) return;
    const role = me.activeOrganization.role;
    const isAdmin = role === "owner" || role === "admin";
    if (tab === "security") loadSessions().catch(() => {});
    if (tab === "org" && isAdmin) loadOrg().catch(() => {});
    if (tab === "pipelines" && isAdmin) apiFetch("/api/pipelines").then(setPipelines).catch(() => {});
    if (tab === "integrations" && isAdmin) {
      loadOrg().catch(() => {});
      loadWebhooks().catch(() => {});
    }
    if (tab === "audit" && isAdmin) apiFetch("/api/audit-logs?pageSize=30").then((r) => setAuditLogs(r.items)).catch(() => {});
  }, [tab, me, loadOrg, loadSessions, loadWebhooks]);

  if (!me) return <Skeleton className="h-64 w-full" />;
  const role = me.activeOrganization.role;
  const isAdmin = role === "owner" || role === "admin";

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify({ fullName, avatarUrl: null }) });
      toast("Profile updated", "success");
      loadMe();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const submitChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/auth/change-password", { method: "POST", body: JSON.stringify(pwForm) });
      setPwForm({ currentPassword: "", newPassword: "" });
      toast("Password changed & other sessions signed out", "success");
      loadSessions();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not change password", "error");
    } finally {
      setSaving(false);
    }
  };

  const revokeSession = async (id: string) => {
    await apiFetch(`/api/auth/sessions/${id}`, { method: "DELETE" });
    toast("Session revoked", "success");
    loadSessions();
  };

  const revokeOtherSessions = async () => {
    const res = await apiFetch<{ revokedCount: number }>("/api/auth/sessions/revoke-others", { method: "POST" });
    toast(`Signed out ${res.revokedCount} other session(s)`, "success");
    loadSessions();
  };

  const saveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/organizations/current", {
        method: "PATCH",
        body: JSON.stringify({
          name: orgForm.name,
          industry: orgForm.industry || null,
          website: orgForm.website || null,
          defaultCurrency: orgForm.defaultCurrency,
          repVisibility: orgForm.repVisibility,
        }),
      });
      toast("Organization settings saved", "success");
      window.location.reload();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update organization", "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleLeadCapture = async (enabled: boolean) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ leadCaptureToken: string }>("/api/organizations/current", {
        method: "PATCH",
        body: JSON.stringify({ leadCaptureEnabled: enabled }),
      });
      setOrgForm((f) => ({ ...f, leadCaptureEnabled: enabled, leadCaptureToken: res.leadCaptureToken || f.leadCaptureToken }));
      toast(enabled ? "Lead capture form enabled" : "Lead capture form disabled", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not update form setting", "error");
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

  const setDefaultPipe = async (id: string) => {
    try {
      await apiFetch(`/api/pipelines/${id}/default`, { method: "POST" });
      setPipelines(await apiFetch("/api/pipelines"));
      toast("Default pipeline updated", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to update default pipeline", "error");
    }
  };

  const submitAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStagePipeId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/pipelines/${addStagePipeId}/stages`, { method: "POST", body: JSON.stringify(newStage) });
      setAddStagePipeId(null);
      setNewStage({ name: "", probability: 40, stageType: "open" });
      setPipelines(await apiFetch("/api/pipelines"));
      toast("Stage added", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to add stage", "error");
    } finally {
      setSaving(false);
    }
  };

  const moveStageOrder = async (pipe: any, index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= pipe.stages.length) return;
    const ids = pipe.stages.map((s: any) => s.id);
    [ids[index], ids[nextIdx]] = [ids[nextIdx], ids[index]];
    try {
      await apiFetch(`/api/pipelines/${pipe.id}/stages/reorder`, { method: "POST", body: JSON.stringify({ stageIds: ids }) });
      setPipelines(await apiFetch("/api/pipelines"));
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to reorder stages", "error");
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

  const confirmDeleteStage = async () => {
    if (!delStage) return;
    setSaving(true);
    try {
      await apiFetch(`/api/pipelines/${delStage.pipelineId}/stages/${delStage.id}`, {
        method: "DELETE",
        body: JSON.stringify({ migrateToStageId: migrateToId || null }),
      });
      setDelStage(null);
      setMigrateToId("");
      setPipelines(await apiFetch("/api/pipelines"));
      toast("Stage deleted", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete stage", "error");
    } finally {
      setSaving(false);
    }
  };

  const submitWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ secret: string }>("/api/webhooks", { method: "POST", body: JSON.stringify(whForm) });
      setNewSecret(res.secret);
      setWhForm({ name: "", url: "", events: ["deal.won", "lead.created"] });
      loadWebhooks();
      toast("Webhook created", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to create webhook", "error");
    } finally {
      setSaving(false);
    }
  };

  const triggerTestWebhook = async (id: string) => {
    try {
      const res = await apiFetch<{ status: number | null }>(`/api/webhooks/${id}/test`, { method: "POST" });
      toast(res.status ? `Test delivered (HTTP ${res.status})` : "Test failed to connect", res.status && res.status < 300 ? "success" : "error");
      loadWebhooks();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Test failed", "error");
    }
  };

  const removeWebhook = async (id: string) => {
    await apiFetch(`/api/webhooks/${id}`, { method: "DELETE" });
    toast("Webhook deleted", "success");
    loadWebhooks();
  };

  const tabs: Array<{ key: SettingsTab; label: string; show: boolean }> = [
    { key: "profile", label: "Profile", show: true },
    { key: "security", label: "Security", show: true },
    { key: "org", label: "Organization", show: isAdmin },
    { key: "pipelines", label: "Pipelines", show: isAdmin },
    { key: "integrations", label: "Integrations", show: isAdmin },
    { key: "audit", label: "Audit Log", show: isAdmin },
  ];

  const captureUrl =
    typeof window !== "undefined" && orgForm.leadCaptureToken
      ? `${window.location.origin}/forms/${orgForm.leadCaptureToken}`
      : "";

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Manage your profile, account security, workspace configuration, pipelines, and integrations." />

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

      {tab === "security" && (
        <div className="space-y-4 max-w-xl">
          <Card className="p-5">
            <h2 className="text-sm font-semibold mb-3">Change password</h2>
            <form onSubmit={submitChangePassword} className="space-y-3">
              <div>
                <Label htmlFor="cp-curr">Current password</Label>
                <Input id="cp-curr" type="password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="cp-new">New password</Label>
                <Input id="cp-new" type="password" required minLength={8} placeholder="Min 8 chars, letters + numbers" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
              </div>
              <Button type="submit" loading={saving}>Update password</Button>
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Active sessions ({sessions.length})</h2>
              {sessions.length > 1 && (
                <Button variant="outline" size="sm" onClick={revokeOtherSessions}>Sign out others</Button>
              )}
            </div>
            <div className="divide-y divide-[var(--border)]">
              {sessions.map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between text-xs gap-2">
                  <div>
                    <p className="font-medium">
                      Started {new Date(s.createdAt).toLocaleString()} {s.current && <Badge tone="success" className="ml-1">Current</Badge>}
                    </p>
                    <p className="text-[11px] text-[var(--muted-fg)]">Expires {new Date(s.expiresAt).toLocaleDateString()}</p>
                  </div>
                  {!s.current && (
                    <Button variant="ghost" size="sm" onClick={() => revokeSession(s.id)}>Revoke</Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "org" && isAdmin && (
        <div className="space-y-4 max-w-xl">
          <Card className="p-5">
            <form onSubmit={saveOrg} className="space-y-4">
              <div>
                <Label htmlFor="og-name">Organization name</Label>
                <Input id="og-name" required value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="og-ind">Industry</Label>
                  <Input id="og-ind" value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="og-curr">Default currency</Label>
                  <Select id="og-curr" value={orgForm.defaultCurrency} onChange={(e) => setOrgForm({ ...orgForm, defaultCurrency: e.target.value })}>
                    {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="og-vis">Sales Rep visibility policy</Label>
                <Select id="og-vis" value={orgForm.repVisibility} onChange={(e) => setOrgForm({ ...orgForm, repVisibility: e.target.value as "all" | "own" })}>
                  <option value="all">Team-wide — reps can view all org records</option>
                  <option value="own">Private — reps only view records assigned to them</option>
                </Select>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold">{p.name}</h2>
                  {p.isDefault && <Badge tone="primary">Default</Badge>}
                </div>
                <div className="flex items-center gap-1.5">
                  {!p.isDefault && (
                    <Button variant="outline" size="sm" onClick={() => setDefaultPipe(p.id)}>
                      <Star className="h-3.5 w-3.5" /> Set default
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => { setAddStagePipeId(p.id); setNewStage({ name: "", probability: 40, stageType: "open" }); }}>
                    <Plus className="h-3.5 w-3.5" /> Add stage
                  </Button>
                </div>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {p.stages.map((s: any, idx: number) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium truncate">{s.name}</span>
                      <Badge>{s.stageType}</Badge>
                      <span className="tabular-nums text-[var(--muted-fg)]">{s.probability}%</span>
                      <span className="text-[11px] text-[var(--muted-fg)] tabular-nums">({s.dealCount ?? 0} deals)</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button variant="ghost" size="icon" disabled={idx === 0} aria-label={`Move ${s.name} up`} onClick={() => moveStageOrder(p, idx, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" disabled={idx === p.stages.length - 1} aria-label={`Move ${s.name} down`} onClick={() => moveStageOrder(p, idx, 1)}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit stage ${s.name}`}
                        onClick={() => setEditStage({ pipelineId: p.id, id: s.id, name: s.name, probability: s.probability })}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={p.stages.length <= 1}
                        aria-label={`Delete stage ${s.name}`}
                        onClick={() => {
                          const opts = p.stages.filter((o: any) => o.id !== s.id).map((o: any) => ({ id: o.id, name: o.name }));
                          setMigrateToId(opts[0]?.id ?? "");
                          setDelStage({ pipelineId: p.id, id: s.id, name: s.name, dealCount: s.dealCount ?? 0, options: opts });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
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

          <Modal open={!!addStagePipeId} onClose={() => setAddStagePipeId(null)} title="Add pipeline stage">
            <form onSubmit={submitAddStage} className="space-y-3">
              <div>
                <Label htmlFor="as-name">Stage name *</Label>
                <Input id="as-name" required value={newStage.name} onChange={(e) => setNewStage({ ...newStage, name: e.target.value })} placeholder="Security Review" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="as-prob">Probability (%)</Label>
                  <Input id="as-prob" type="number" min={0} max={100} value={newStage.probability} onChange={(e) => setNewStage({ ...newStage, probability: Number(e.target.value) })} />
                </div>
                <div>
                  <Label htmlFor="as-type">Type</Label>
                  <Select id="as-type" value={newStage.stageType} onChange={(e) => setNewStage({ ...newStage, stageType: e.target.value as any })}>
                    <option value="open">Open</option>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAddStagePipeId(null)}>Cancel</Button>
                <Button type="submit" loading={saving}>Add stage</Button>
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
                  <Input id="es-prob" type="number" min={0} max={100} required value={editStage.probability} onChange={(e) => setEditStage({ ...editStage, probability: Number(e.target.value) })} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setEditStage(null)}>Cancel</Button>
                  <Button type="submit" loading={saving}>Save stage</Button>
                </div>
              </form>
            )}
          </Modal>

          <Modal open={!!delStage} onClose={() => setDelStage(null)} title="Delete pipeline stage">
            {delStage && (
              <div className="space-y-3 text-xs">
                <p>Delete stage <strong>{delStage.name}</strong>?</p>
                {delStage.dealCount > 0 && (
                  <div>
                    <Label htmlFor="mig-stage">Move {delStage.dealCount} existing deal(s) to:</Label>
                    <Select id="mig-stage" value={migrateToId} onChange={(e) => setMigrateToId(e.target.value)}>
                      {delStage.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </Select>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setDelStage(null)}>Cancel</Button>
                  <Button variant="danger" loading={saving} onClick={confirmDeleteStage}>Delete stage</Button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}

      {tab === "integrations" && isAdmin && (
        <div className="space-y-5 max-w-2xl">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Public Lead Capture Form</h2>
                <p className="text-xs text-[var(--muted-fg)]">Embed on your website or share the link so inquiries land directly in Leads.</p>
              </div>
              <Button variant={orgForm.leadCaptureEnabled ? "outline" : "primary"} size="sm" loading={saving} onClick={() => toggleLeadCapture(!orgForm.leadCaptureEnabled)}>
                {orgForm.leadCaptureEnabled ? "Disable" : "Enable"}
              </Button>
            </div>
            {orgForm.leadCaptureEnabled && captureUrl && (
              <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                <Label>Public form URL</Label>
                <div className="flex gap-2">
                  <Input readOnly value={captureUrl} className="font-mono text-xs" />
                  <Button variant="outline" onClick={() => copyText("form-url", captureUrl)}>
                    {copiedKey === "form-url" ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <Label>Iframe embed snippet</Label>
                <div className="flex gap-2">
                  <Input readOnly value={`<iframe src="${captureUrl}" width="100%" height="520" style="border:0"></iframe>`} className="font-mono text-[11px]" />
                  <Button variant="outline" onClick={() => copyText("iframe", `<iframe src="${captureUrl}" width="100%" height="520" style="border:0"></iframe>`)}>
                    {copiedKey === "iframe" ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Outbound Webhooks</h2>
                <p className="text-xs text-[var(--muted-fg)]">Send signed HTTPS events to n8n, Zapier, Make, or your own server.</p>
              </div>
              <Button size="sm" onClick={() => { setNewSecret(null); setWhOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Add webhook
              </Button>
            </div>
            {webhooks.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">No webhooks configured yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {webhooks.map((w) => (
                  <div key={w.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold">{w.name}</p>
                      <p className="font-mono text-[11px] text-[var(--muted-fg)] truncate max-w-sm">{w.url}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {w.events.map((ev: string) => <Badge key={ev}>{ev}</Badge>)}
                        {w.lastStatus !== null && (
                          <Badge tone={w.lastStatus >= 200 && w.lastStatus < 300 ? "success" : "danger"}>
                            Last: {w.lastStatus || "ERR"}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" onClick={() => triggerTestWebhook(w.id)}>
                        <Send className="h-3 w-3" /> Test
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${w.name}`} onClick={() => removeWebhook(w.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Modal open={whOpen} onClose={() => setWhOpen(false)} title="Add outbound webhook">
            {newSecret ? (
              <div className="space-y-3 text-xs">
                <p className="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3">
                  Save this HMAC-SHA256 signing secret now. It will not be shown again.
                </p>
                <div className="flex gap-2">
                  <Input readOnly value={newSecret} className="font-mono text-xs" />
                  <Button variant="outline" onClick={() => copyText("whsec", newSecret)}>
                    {copiedKey === "whsec" ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <div className="flex justify-end"><Button onClick={() => setWhOpen(false)}>Done</Button></div>
              </div>
            ) : (
              <form onSubmit={submitWebhook} className="space-y-3">
                <div>
                  <Label htmlFor="wh-name">Name *</Label>
                  <Input id="wh-name" required value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="n8n Sales Alerts" />
                </div>
                <div>
                  <Label htmlFor="wh-url">HTTPS Endpoint URL *</Label>
                  <Input id="wh-url" required type="url" value={whForm.url} onChange={(e) => setWhForm({ ...whForm, url: e.target.value })} placeholder="https://example.com/webhook" />
                </div>
                <div>
                  <Label>Events</Label>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-xs">
                    {WEBHOOK_EVENTS.map((ev) => {
                      const checked = whForm.events.includes(ev);
                      return (
                        <label key={ev} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setWhForm((f) => ({
                                ...f,
                                events: e.target.checked ? [...f.events, ev] : f.events.filter((x) => x !== ev),
                              }))
                            }
                          />
                          <span className="font-mono text-[11px]">{ev}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setWhOpen(false)}>Cancel</Button>
                  <Button type="submit" loading={saving} disabled={whForm.events.length === 0}>Create webhook</Button>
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
