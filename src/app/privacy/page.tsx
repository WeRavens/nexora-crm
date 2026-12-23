import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--fg)] py-12 px-6">
      <article className="max-w-3xl mx-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-6 text-sm leading-relaxed">
        <div>
          <Link href="/" className="text-xs font-medium text-[var(--primary)] hover:underline">
            ← Back to NEXORA CRM
          </Link>
          <h1 className="text-2xl font-bold tracking-tight mt-3">Privacy Policy</h1>
          <p className="text-xs text-[var(--muted-fg)] mt-1">Last updated: December 24, 2026 · WeRavens</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">1. Information We Collect</h2>
          <p className="text-[var(--muted-fg)]">
            When you create a workspace or use NEXORA CRM, we store account details (name, email, salted PBKDF2 password
            hash), organization metadata, and business CRM records you enter (companies, contacts, leads, deals,
            activities, and team memberships).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">2. How We Use Data</h2>
          <p className="text-[var(--muted-fg)]">
            Data is used solely to operate your isolated multi-tenant CRM workspace, authenticate sessions, enforce
            role-based access control, compute organization analytics, and send transactional emails (invitations and
            password resets). We do not sell or share your CRM data with advertisers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">3. Cookies &amp; Security</h2>
          <p className="text-[var(--muted-fg)]">
            NEXORA CRM uses a single <code>HttpOnly</code>, <code>SameSite=Lax</code>, HTTPS-only session cookie
            (<code>nexora_session</code>) containing a random token whose SHA-256 hash is stored in Cloudflare D1. All
            business records are scoped to your organization ID with composite foreign-key constraints.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">4. Data Retention &amp; Deletion</h2>
          <p className="text-[var(--muted-fg)]">
            Expired sessions and password-reset tokens are purged automatically. Organization Owners may permanently
            delete their entire organization and all associated records at any time from{" "}
            <strong>Settings → Organization → Danger zone</strong>.
          </p>
        </section>
      </article>
    </main>
  );
}
