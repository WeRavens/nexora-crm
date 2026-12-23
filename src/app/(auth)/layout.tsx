import React from "react";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg)] text-[var(--fg)]">
      <Link href="/" className="flex items-center gap-2.5 mb-6">
        <div className="h-8 w-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-extrabold text-sm">
          N
        </div>
        <span className="font-bold tracking-tight text-base">NEXORA CRM</span>
      </Link>
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        {children}
      </div>
      <div className="mt-5 flex items-center gap-4 text-[11px] text-[var(--muted-fg)]">
        <Link href="/privacy" className="hover:text-[var(--fg)] hover:underline">Privacy Policy</Link>
        <Link href="/terms" className="hover:text-[var(--fg)] hover:underline">Terms of Service</Link>
      </div>
    </div>
  );
}
