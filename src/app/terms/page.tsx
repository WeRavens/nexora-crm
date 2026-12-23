import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--fg)] py-12 px-6">
      <article className="max-w-3xl mx-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-6 text-sm leading-relaxed">
        <div>
          <Link href="/" className="text-xs font-medium text-[var(--primary)] hover:underline">
            ← Back to NEXORA CRM
          </Link>
          <h1 className="text-2xl font-bold tracking-tight mt-3">Terms of Service</h1>
          <p className="text-xs text-[var(--muted-fg)] mt-1">Last updated: December 24, 2026 · WeRavens</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">1. Acceptable Use</h2>
          <p className="text-[var(--muted-fg)]">
            You may use NEXORA CRM only for lawful business relationship management. You agree not to attempt
            unauthorized access to other organizations, bypass rate limits, or upload unlawful or abusive content.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">2. Accounts &amp; Organizations</h2>
          <p className="text-[var(--muted-fg)]">
            Organization Owners are responsible for managing team invitations, roles, and access permissions within
            their workspace. Keep your credentials confidential and notify us promptly of any suspected unauthorized use.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">3. Availability &amp; Warranty</h2>
          <p className="text-[var(--muted-fg)]">
            NEXORA CRM is provided &ldquo;as is&rdquo; on Cloudflare Workers and D1 infrastructure. While we take
            reasonable measures to maintain reliability and data integrity, we recommend exporting critical business
            reports regularly via CSV.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">4. Termination</h2>
          <p className="text-[var(--muted-fg)]">
            You may stop using the service and delete your organization at any time. We reserve the right to suspend
            accounts that violate these terms or threaten platform security.
          </p>
        </section>
      </article>
    </main>
  );
}
