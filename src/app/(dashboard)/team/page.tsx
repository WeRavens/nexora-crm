"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, Check, Plus, Trash2, UserMinus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils/currency";
import { ROLE_LABELS, type Role } from "@/types";
import { Badge, Button, Card, ConfirmDialog, Input, Label, Modal, PageHeader, Select, Skeleton, statusTone } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

export default function TeamPage() {
  const { toast } = useToast();
  const [data, setData] = useState<{ members: any[]; invitations: any[] } | null>(null);
  const [me, setMe] = useState<{ userId: string; role: Role } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "manager" | "sales_rep">("sales_rep");
  const [inviting, setInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState<{ inviteUrl: string; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<any>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [meRes, teamRes] = await Promise.all([apiFetch("/api/auth/me"), apiFetch("/api/team")]);
      setMe({ userId: meRes.user.id, role: meRes.activeOrganization.role });
      setData(teamRes);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "You do not have permission to view the team.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const canManage = me?.role === "owner" || me?.role === "admin";

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setInviteResult(null);
    try {
      const res = await apiFetch<{ inviteUrl: string; message: string }>("/api/team/invitations", {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      setInviteResult(res);
      setInviteEmail("");
      toast("Invitation link generated", "success");
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to create invitation", "error");
    } finally {
      setInviting(false);
    }
  };

  const revokeInvite = async (id: string) => {
    try {
      await apiFetch(`/api/team/invitations/${id}`, { method: "DELETE" });
      toast("Invitation revoked", "success");
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not revoke invitation", "error");
    }
  };

  const changeRole = async (userId: string, role: Role) => {
    try {
      await apiFetch(`/api/team/members/${userId}`, { method: "PATCH", body: JSON.stringify({ role }) });
      toast("Role updated", "success");
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not change role", "error");
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiFetch(`/api/team/members/${removeTarget.userId}`, { method: "DELETE" });
      toast("Member removed", "success");
      setRemoveTarget(null);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not remove member", "error");
    } finally {
      setRemoving(false);
    }
  };

  if (error) return <Card className="p-6 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data || !me) return <div className="space-y-3"><Skeleton className="h-10 w-48" /><Skeleton className="h-64 w-full" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team Members"
        description="Manage organization members, roles, performance metrics, and pending invitations."
        actions={
          canManage ? (
            <Button onClick={() => { setInviteResult(null); setInviteOpen(true); }}>
              <Plus className="h-4 w-4" /> Invite member
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs font-semibold text-[var(--muted-fg)]">
                <th className="px-4 py-2.5 text-left">Member</th>
                <th className="px-4 py-2.5 text-left">Role</th>
                <th className="px-4 py-2.5 text-right">Open Deals</th>
                <th className="px-4 py-2.5 text-right">Won Deals</th>
                <th className="px-4 py-2.5 text-right">Won Revenue</th>
                <th className="px-4 py-2.5 text-right">Tasks (Open / Done)</th>
                {canManage && <th className="px-4 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data.members.map((m) => (
                <tr key={m.userId} className="hover:bg-[var(--surface-2)]/40">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-xs">{m.fullName}</p>
                    <p className="text-[11px] text-[var(--muted-fg)]">{m.email}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    {canManage && m.userId !== me.userId && (me.role === "owner" || (m.role !== "owner" && m.role !== "admin")) ? (
                      <Select
                        aria-label={`Role for ${m.fullName}`}
                        value={m.role}
                        onChange={(e) => changeRole(m.userId, e.target.value as Role)}
                        className="h-8 w-40 text-xs"
                      >
                        {(me.role === "owner" ? ["owner", "admin", "manager", "sales_rep"] : ["manager", "sales_rep"]).map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r as Role]}</option>
                        ))}
                      </Select>
                    ) : (
                      <Badge tone={m.role === "owner" ? "primary" : "neutral"}>{ROLE_LABELS[m.role as Role]}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs">{m.openDeals}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs">{m.wonDeals}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs font-semibold">{formatCurrency(m.wonCents)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs text-[var(--muted-fg)]">{m.openTasks} / {m.completedTasks}</td>
                  {canManage && (
                    <td className="px-4 py-2.5 text-right">
                      {m.userId !== me.userId && (me.role === "owner" || (m.role !== "owner" && m.role !== "admin")) && (
                        <Button variant="ghost" size="icon" aria-label={`Remove ${m.fullName}`} onClick={() => setRemoveTarget(m)}>
                          <UserMinus className="h-3.5 w-3.5 text-[var(--danger)]" />
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold mb-3">Invitations ({data.invitations.length})</h2>
        {data.invitations.length === 0 ? (
          <p className="text-xs text-[var(--muted-fg)]">No invitations sent yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {data.invitations.map((inv) => (
              <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium">{inv.email}</p>
                  <p className="text-[var(--muted-fg)]">
                    Role: {ROLE_LABELS[inv.role as Role]} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                  {canManage && inv.status === "pending" && (
                    <Button variant="ghost" size="icon" aria-label={`Revoke ${inv.email}`} onClick={() => revokeInvite(inv.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite team member" description="Generate a secure single-use invitation link (valid for 7 days).">
        {inviteResult ? (
          <div className="space-y-3">
            <p className="text-xs rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3">
              {inviteResult.message}
            </p>
            <div className="flex gap-2">
              <Input readOnly value={inviteResult.inviteUrl} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteResult.inviteUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={sendInvite} className="space-y-3">
            <div>
              <Label htmlFor="inv-email">Email address *</Label>
              <Input id="inv-email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="inv-role">Role</Label>
              <Select id="inv-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as any)}>
                {me.role === "owner" && <option value="admin">Admin</option>}
                <option value="manager">Manager</option>
                <option value="sales_rep">Sales Representative</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button type="submit" loading={inviting}>Create invite link</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
        loading={removing}
        confirmLabel="Remove"
        title="Remove team member"
        description={`Remove ${removeTarget?.fullName} from this organization? Their assigned deals, leads, and tasks will be unassigned.`}
      />
    </div>
  );
}
