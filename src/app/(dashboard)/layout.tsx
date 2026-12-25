import React from "react";
import { requirePageContext } from "@/lib/api/route";
import { getDb } from "@/lib/db/client";
import { listMemberships } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";
import { OrgConfigProvider } from "@/components/providers/org-config";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageContext();
  const db = getDb();
  const [memberships, unreadRow] = await Promise.all([
    listMemberships(db, ctx.userId),
    db
      .prepare("SELECT COUNT(*) AS c FROM notifications WHERE organization_id = ? AND user_id = ? AND read_at IS NULL")
      .bind(ctx.organizationId, ctx.userId)
      .first<{ c: number }>(),
  ]);

  return (
    <OrgConfigProvider
      value={{
        organizationId: ctx.organizationId,
        organizationName: ctx.organizationName,
        defaultCurrency: ctx.defaultCurrency,
        role: ctx.role,
      }}
    >
      <AppShell
        user={{ id: ctx.userId, email: ctx.email, fullName: ctx.fullName }}
        activeOrg={{ id: ctx.organizationId, name: ctx.organizationName, role: ctx.role }}
        memberships={memberships}
        unreadCount={unreadRow?.c ?? 0}
      >
        {children}
      </AppShell>
    </OrgConfigProvider>
  );
}
