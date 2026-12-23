import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BarChart3, CheckCircle2, Kanban, ShieldCheck, Users } from "lucide-react";
import { getSessionState } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export default async function Home() {
  const state = await getSessionState();
  if (state?.ctx) redirect("/dashboard");
  if (state) redirect("/onboarding");

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-extrabold text-sm">
              N
            </div>
            <span className="font-bold tracking-tight text-base">NEXORA CRM</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-[var(--muted-fg)] hover:text-[var(--fg)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)] transition-colors"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 lg:py-24 w-full">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--primary)]">
              Multi-tenant B2B Sales Intelligence Platform
            </div>
            <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.1]">
              One focused workspace for your entire revenue pipeline.
            </h1>
            <p className="text-base lg:text-lg text-[var(--muted-fg)] max-w-2xl leading-relaxed">
              Manage leads, contacts, companies, and deals end to end. Convert qualified leads in one atomic step, move
              deals across a live Kanban pipeline, and track real revenue vs. weighted forecast.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] transition-colors"
              >
                Create workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold hover:bg-[var(--surface-2)] transition-colors"
              >
                Sign in to demo
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--muted-fg)]">Demo Environment</h2>
              <p className="text-sm text-[var(--fg)]">
                Explore <strong>Apex Cloud Systems</strong> pre-populated with 12 companies, 24 contacts, 22 leads, 18 deals,
                and 35 activities.
              </p>
              <div className="rounded-lg bg-[var(--surface-2)] p-3.5 text-xs space-y-1.5 font-mono">
                <div>
                  <span className="text-[var(--muted-fg)]">Owner:</span> alex.morgan@nexora-demo.test
                </div>
                <div>
                  <span className="text-[var(--muted-fg)]">Password:</span> NexoraDemo!2026
                </div>
              </div>
              <ul className="space-y-2 pt-2 text-xs text-[var(--muted-fg)]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Strict organization isolation & RBAC
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Integer-cents financial accuracy
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Append-only audit logs
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-16">
          {[
            { icon: Users, title: "Contacts & Companies", desc: "Duplicate-checked directory with linked deals and full activity timelines." },
            { icon: Kanban, title: "Sales Pipeline", desc: "Persistent drag-and-drop Kanban board with stage probability forecasting." },
            { icon: BarChart3, title: "Revenue Analytics", desc: "Real SQL aggregations separating closed revenue from weighted pipeline." },
            { icon: ShieldCheck, title: "Multi-Tenant Security", desc: "Server-enforced membership checks, composite foreign keys, and role matrix." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <f.icon className="h-5 w-5 text-[var(--primary)] mb-3" />
              <h3 className="text-sm font-semibold mb-1">{f.title}</h3>
              <p className="text-xs text-[var(--muted-fg)] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-[var(--border)] py-5 text-center text-xs text-[var(--muted-fg)] flex flex-wrap items-center justify-center gap-4">
        <span>NEXORA CRM · Built by WeRavens · Cloudflare Workers &amp; D1</span>
        <Link href="/privacy" className="hover:text-[var(--fg)] hover:underline">Privacy Policy</Link>
        <Link href="/terms" className="hover:text-[var(--fg)] hover:underline">Terms of Service</Link>
      </footer>
    </div>
  );
}
