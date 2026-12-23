# Architecture — NEXORA CRM

## System Overview

NEXORA CRM is a modular monolith built with Next.js App Router (`vinext`), React 19, TypeScript (strict), Tailwind CSS v4, and Cloudflare Workers + Cloudflare D1 (SQLite).

```text
Browser / Client
   │
   ▼
Cloudflare Workers (nexora-crm / nexora.weravens.com)
   ├── App Router Pages (src/app/(auth), src/app/(dashboard))
   ├── API Route Handlers (src/app/api/**)
   │     └── publicRoute / sessionRoute / authedRoute (CSRF + Session + RBAC)
   ├── Domain Services (src/features/*/service.ts)
   │     └── Explicit organization_id scoping + validation + audit logging
   └── Cloudflare D1 (SQLite relational DB, binding env.DB)
```

## Database & Auth Adaptation Decision

The original spec proposed Supabase PostgreSQL + Supabase Auth + Vercel. During environment inspection:
- The connected Supabase organization (`WeRavens's Org`) was on the Free plan with 2/2 active projects already running (`quiz-arena`, `VeriTrail`).
- Docker was not installed locally for a local Supabase stack.
- Cloudflare Workers + Cloudflare D1 + custom domain `weravens.com` were authenticated and ready for immediate production deployment.

To avoid pausing/modifying existing live Supabase projects, NEXORA CRM uses:
- **Cloudflare D1** with `PRAGMA foreign_keys = ON`, composite `(id, organization_id)` foreign keys, strict `CHECK` constraints, and append-only `audit_logs` triggers.
- **Web Crypto Auth**: PBKDF2-SHA256 (100k iterations, random 16-byte salt, constant-time byte comparison), 256-bit random tokens stored as SHA-256 hashes in D1 for sessions, invitations, and password resets.

## Layer Separation
1. **Presentation Layer:** `src/app/` pages and `src/components/`.
2. **Route & Guard Layer:** `src/lib/api/route.ts` enforces same-origin checks, session resolution, organization context, and RBAC before handler execution.
3. **Validation Layer:** `src/lib/validations/index.ts` (Zod v4 schemas, integer-cents money conversion, strict profile updates).
4. **Business Logic & Data Access Layer:** `src/features/*/service.ts` receives `db: D1Database` and verified `AuthContext`. Every query scopes by `ctx.organizationId`.
5. **Audit & Notification Layer:** `src/lib/audit/logger.ts` emits atomic D1 statements executed inside `db.batch(...)`.
