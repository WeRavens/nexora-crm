"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  UserPlus,
  Users,
  Building2,
  Briefcase,
  Kanban,
  CheckSquare,
  BarChart3,
  ShieldCheck,
  Settings,
  Trash2,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  Menu,
  X,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Check,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { apiFetch } from "@/lib/api/client";
import { Button, Input, Label, Modal, Badge } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS, type Role } from "@/types";
import { hasPermission } from "@/lib/permissions/rbac";
import { formatCurrency } from "@/lib/utils/currency";

export interface ShellProps {
  user: { id: string; email: string; fullName: string };
  activeOrg: { id: string; name: string; role: Role };
  memberships: Array<{ organizationId: string; name: string; slug: string; role: Role }>;
  unreadCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, perm: null },
  { href: "/leads", label: "Leads", icon: UserPlus, perm: null },
  { href: "/contacts", label: "Contacts", icon: Users, perm: null },
  { href: "/companies", label: "Companies", icon: Building2, perm: null },
  { href: "/deals", label: "Deals", icon: Briefcase, perm: null },
  { href: "/pipeline", label: "Sales Pipeline", icon: Kanban, perm: null },
  { href: "/activities", label: "Activities", icon: CheckSquare, perm: null },
  { href: "/analytics", label: "Reports & Analytics", icon: BarChart3, perm: "reports:view" as const },
  { href: "/team", label: "Team Members", icon: ShieldCheck, perm: "team:view" as const },
  { href: "/trash", label: "Trash", icon: Trash2, perm: "records:delete_any" as const },
  { href: "/settings", label: "Settings", icon: Settings, perm: null },
];

export function AppShell({ user, activeOrg, memberships, unreadCount: initialUnread, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [notifs, setNotifs] = useState<Array<{ id: string; title: string; message: string; readAt: string | null; createdAt: string }>>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchRes, setSearchRes] = useState<{
    companies: Array<{ id: string; name: string; industry: string | null }>;
    contacts: Array<{ id: string; name: string; email: string | null }>;
    leads: Array<{ id: string; title: string; status: string }>;
    deals: Array<{ id: string; title: string; amountCents: number; currency: string }>;
  } | null>(null);
  const [newOrgOpen, setNewOrgOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(async () => {
      if (!searchQ.trim()) {
        setSearchRes(null);
        return;
      }
      try {
        setSearchRes(await apiFetch(`/api/search?q=${encodeURIComponent(searchQ)}`));
      } catch {
        /* ignore transient */
      }
    }, 180);
    return () => clearTimeout(t);
  }, [searchQ, searchOpen]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("nexora-theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  };

  const openNotifs = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setOrgMenuOpen(false);
    setUserMenuOpen(false);
    if (next) {
      try {
        const data = await apiFetch("/api/notifications");
        setNotifs(data.items);
        setUnread(data.unreadCount);
      } catch {
        toast("Failed to load notifications", "error");
      }
    }
  };

  const markAllRead = async () => {
    try {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      setNotifs((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      setUnread(0);
    } catch {
      toast("Failed to update notifications", "error");
    }
  };

  const switchOrg = async (organizationId: string) => {
    setOrgMenuOpen(false);
    if (organizationId === activeOrg.id) return;
    try {
      await apiFetch("/api/organizations/switch", { method: "POST", body: JSON.stringify({ organizationId }) });
      toast("Switched organization", "success");
      router.refresh();
      window.location.href = "/dashboard";
    } catch (e: any) {
      toast(e.message || "Could not switch organization", "error");
    }
  };

  const createOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    try {
      await apiFetch("/api/organizations", { method: "POST", body: JSON.stringify({ name: newOrgName.trim() }) });
      setNewOrgOpen(false);
      setNewOrgName("");
      toast("Organization created", "success");
      window.location.href = "/dashboard";
    } catch (err: any) {
      toast(err.message || "Failed to create organization", "error");
    } finally {
      setCreatingOrg(false);
    }
  };

  const signOut = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const visibleNav = NAV_ITEMS.filter((n) => !n.perm || hasPermission(activeOrg.role, n.perm));
  const currentLabel = visibleNav.find((n) => pathname === n.href || pathname.startsWith(n.href + "/"))?.label ?? "Workspace";

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--surface)] border-r border-[var(--border)]">
      <div className="flex h-14 items-center justify-between px-3 border-b border-[var(--border)]">
        <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0" onClick={() => setMobileOpen(false)}>
          <div className="h-7 w-7 shrink-0 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-extrabold text-sm">
            N
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-bold tracking-tight text-sm text-[var(--fg)] truncate">NEXORA CRM</span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1 text-[var(--muted-fg)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex p-1 rounded-md text-[var(--muted-fg)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Org switcher */}
      <div className="relative p-2 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => {
            setOrgMenuOpen((o) => !o);
            setUserMenuOpen(false);
            setNotifOpen(false);
          }}
          className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-2)] transition-colors"
        >
          <div className="h-6 w-6 shrink-0 rounded bg-[var(--accent-soft)] text-[var(--primary)] flex items-center justify-center text-xs font-bold">
            {initials(activeOrg.name)}
          </div>
          {(!collapsed || isMobile) && (
            <>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--fg)] truncate">{activeOrg.name}</p>
                <p className="text-[11px] text-[var(--muted-fg)] truncate">{ROLE_LABELS[activeOrg.role]}</p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--muted-fg)] shrink-0" />
            </>
          )}
        </button>
        {orgMenuOpen && (
          <div className="absolute left-2 right-2 top-full mt-1 z-40 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg py-1 min-w-[210px]">
            <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">Organizations</p>
            {memberships.map((m) => (
              <button
                key={m.organizationId}
                type="button"
                onClick={() => switchOrg(m.organizationId)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-[var(--surface-2)] text-left"
              >
                <span className="truncate font-medium">{m.name}</span>
                {m.organizationId === activeOrg.id && <Check className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />}
              </button>
            ))}
            <div className="border-t border-[var(--border)] mt-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOrgMenuOpen(false);
                  setNewOrgOpen(true);
                }}
                className="w-full flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--primary)] hover:bg-[var(--surface-2)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create organization
              </button>
            </div>
          </div>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-[var(--accent-soft)] text-[var(--primary)]"
                  : "text-[var(--muted-fg)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop sidebar */}
      <aside className={cn("hidden lg:block shrink-0 transition-[width] duration-150", collapsed ? "w-16" : "w-60")}>
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-xl">{sidebarContent(true)}</div>
          <div className="flex-1 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-1.5 text-[var(--muted-fg)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-[var(--muted-fg)] min-w-0">
              <span className="hidden sm:inline truncate">{activeOrg.name}</span>
              <span className="hidden sm:inline">/</span>
              <span className="font-semibold text-[var(--fg)] truncate">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 h-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--muted-fg)] hover:text-[var(--fg)] transition-colors"
            >
              <Search className="h-3.5 w-3.5" aria-hidden />
              <span>Search CRM...</span>
              <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 text-[10px]">Ctrl K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search CRM"
              className="sm:hidden rounded-lg p-1.5 text-[var(--muted-fg)] hover:bg-[var(--surface-2)]"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              className="rounded-lg p-1.5 text-[var(--muted-fg)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={openNotifs}
                aria-label="Notifications"
                className="relative rounded-lg p-1.5 text-[var(--muted-fg)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute top-0.5 right-0.5 h-3.5 min-w-[14px] rounded-full bg-[var(--danger)] px-1 text-[9px] font-bold text-white flex items-center justify-center">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg z-40">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border)]">
                    <span className="text-xs font-semibold">Notifications</span>
                    {unread > 0 && (
                      <button type="button" onClick={markAllRead} className="text-xs text-[var(--primary)] hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
                    {notifs.length === 0 ? (
                      <p className="p-4 text-xs text-[var(--muted-fg)] text-center">You are all caught up.</p>
                    ) : (
                      notifs.map((n) => (
                        <div key={n.id} className={cn("px-3.5 py-2.5 text-xs", !n.readAt && "bg-[var(--accent-soft)]/40")}>
                          <p className="font-semibold text-[var(--fg)]">{n.title}</p>
                          <p className="text-[var(--muted-fg)] mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((u) => !u);
                  setNotifOpen(false);
                  setOrgMenuOpen(false);
                }}
                aria-label="User menu"
                className="flex items-center gap-2 rounded-lg p-1 hover:bg-[var(--surface-2)]"
              >
                <div className="h-7 w-7 rounded-full bg-[var(--primary)] text-white flex items-center justify-center text-xs font-semibold">
                  {initials(user.fullName)}
                </div>
                <span className="hidden md:inline text-xs font-medium max-w-[120px] truncate">{user.fullName}</span>
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg z-40 py-1">
                  <div className="px-3 py-2 border-b border-[var(--border)]">
                    <p className="text-xs font-semibold truncate">{user.fullName}</p>
                    <p className="text-[11px] text-[var(--muted-fg)] truncate">{user.email}</p>
                    <Badge tone="primary" className="mt-1.5">
                      {ROLE_LABELS[activeOrg.role]}
                    </Badge>
                  </div>
                  <Link
                    href="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--surface-2)]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Profile & Settings
                  </Link>
                  <button
                    type="button"
                    onClick={signOut}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--danger)] hover:bg-[var(--surface-2)] text-left"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Modal */}
      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Global Search" description="Search companies, contacts, leads, and deals in your organization.">
        <Input
          autoFocus
          placeholder="Type a name, email, or deal title..."
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
        />
        <div className="mt-4 space-y-3 max-h-80 overflow-y-auto">
          {!searchRes && <p className="text-xs text-[var(--muted-fg)] text-center py-6">Start typing to search across your workspace.</p>}
          {searchRes &&
            !searchRes.companies.length &&
            !searchRes.contacts.length &&
            !searchRes.leads.length &&
            !searchRes.deals.length && (
              <p className="text-xs text-[var(--muted-fg)] text-center py-6">No matching records found.</p>
            )}
          {searchRes?.deals.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase text-[var(--muted-fg)] mb-1">Deals</p>
              {searchRes.deals.map((d) => (
                <Link
                  key={d.id}
                  href={`/deals/${d.id}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-[var(--surface-2)]"
                >
                  <span className="font-medium">{d.title}</span>
                  <span className="tabular-nums text-[var(--muted-fg)]">{formatCurrency(d.amountCents, d.currency)}</span>
                </Link>
              ))}
            </div>
          ) : null}
          {searchRes?.leads.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase text-[var(--muted-fg)] mb-1">Leads</p>
              {searchRes.leads.map((l) => (
                <Link
                  key={l.id}
                  href={`/leads/${l.id}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-[var(--surface-2)]"
                >
                  <span className="font-medium">{l.title}</span>
                  <Badge>{l.status}</Badge>
                </Link>
              ))}
            </div>
          ) : null}
          {searchRes?.contacts.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase text-[var(--muted-fg)] mb-1">Contacts</p>
              {searchRes.contacts.map((c) => (
                <Link
                  key={c.id}
                  href={`/contacts/${c.id}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-[var(--surface-2)]"
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="text-[var(--muted-fg)]">{c.email}</span>
                </Link>
              ))}
            </div>
          ) : null}
          {searchRes?.companies.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase text-[var(--muted-fg)] mb-1">Companies</p>
              {searchRes.companies.map((c) => (
                <Link
                  key={c.id}
                  href={`/companies/${c.id}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-[var(--surface-2)]"
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="text-[var(--muted-fg)]">{c.industry}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </Modal>

      {/* Create Org Modal */}
      <Modal open={newOrgOpen} onClose={() => setNewOrgOpen(false)} title="Create organization" description="Establish a new isolated workspace with a default sales pipeline.">
        <form onSubmit={createOrg} className="space-y-4">
          <div>
            <Label htmlFor="new-org-name">Organization name</Label>
            <Input
              id="new-org-name"
              required
              minLength={2}
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="Acme Corp"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewOrgOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingOrg}>
              Create workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
