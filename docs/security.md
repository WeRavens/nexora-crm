# Security — NEXORA CRM

## Authentication & Sessions
- Passwords hashed with Web Crypto `PBKDF2-SHA256` (100,000 iterations, random 16-byte salt).
- Password comparison uses constant-time XOR byte comparison (`timingSafeEqual`).
- Sessions use 256-bit cryptographically random tokens (`crypto.getRandomValues`); only the SHA-256 hash is stored in D1.
- Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.
- Active organization and role are resolved live from `memberships` on every request — never trusted from the client.

## Multi-Tenant Isolation
- Every business record carries `organization_id`.
- Every service query explicitly filters by `ctx.organizationId`.
- Composite foreign keys `(id, organization_id)` make cross-organization links impossible at the database level.
- Deal stage moves validate that `stage_id` belongs to both `pipeline_id` and `organization_id`.

## Role-Based Access Control (RBAC)
Centralized in `src/lib/permissions/rbac.ts`:
- **Owner:** Full control, org deletion, all roles.
- **Admin:** Settings, pipelines, team (cannot modify Owners or grant Owner role), audit logs, all CRM data.
- **Manager:** View team, sales reports, CSV exports, manage team CRM records.
- **Sales Representative:** Create/manage own assigned leads, contacts, deals, and activities; cannot access team management, audit logs, or org settings.

## Additional Defenses
- Same-origin CSRF check (`assertSameOrigin`) on all state-changing API requests.
- D1-backed sliding/fixed-window rate limiting on login, registration, password reset, and invitations.
- Strict Zod schema on profile updates (rejects injected `role` fields).
- Formula-injection neutralization on CSV exports (`=`, `+`, `-`, `@` prefixed with `'`).
- Append-only `audit_logs` enforced via SQLite triggers.
- Uniform `/api/auth/forgot-password` response — reset tokens and URLs are **never** returned in API responses (delivered exclusively via Cloudflare Email Sending).
- HTTP security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) configured in `next.config.ts` and on API responses.
- Opportunistic expired-row cleanup on `sessions` and `password_reset_tokens`.
- Zero hardcoded production secrets.
