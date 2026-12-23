# Testing Strategy & Results — NEXORA CRM

## Running Tests
```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint static analysis
npm run test        # Vitest unit + integration tests (real SQLite constraints)
npm run test:e2e    # Playwright Chromium E2E tests (7 journeys)
npm run build       # Production vinext + Cloudflare Workers bundle
```

## Coverage Summary
- **Unit Tests (`tests/unit/`):**
  - `currency.test.ts` — Integer-cents parsing, formatting, weighted forecast rounding
  - `kpi.test.ts` — Won revenue vs weighted pipeline separation, conversion rate, win rate, avg deal value, sales cycle
  - `rbac.test.ts` — Role matrix, privilege escalation guards, sales rep ownership rules
  - `csv.test.ts` — RFC 4180 escaping & formula-injection neutralization
  - `validations.test.ts` — Zod schemas including strict profile update rejection
- **Integration Tests (`tests/integration/`):**
  - `auth-onboarding.test.ts` — Registration, PBKDF2 login, idempotent org creation, password reset session revocation, hashed invitation flow
  - `crm-workflows.test.ts` — Safe company delete, duplicate contact email protection, idempotent lead conversion, deal stage sync & KPI accuracy, activities
  - `tenant-isolation-security.test.ts` — Cross-org read/link rejection, cross-pipeline stage rejection, last-owner protection, append-only `audit_logs` trigger verification
- **End-to-End Tests (`tests/e2e/journeys.spec.ts`):**
  - Journey 1: Authentication & onboarding (register, create workspace, sign out, sign in)
  - Journey 2: CRM workflow (create company, linked contact, qualified lead, convert to deal)
  - Journey 3: Sales workflow (create deal, move across pipeline stages, reload persistence, mark won, verify revenue KPI)
  - Journey 4: Activities (create task, complete task, verify Completed tab)
  - Journey 5: Organization security (multi-tenant isolation 404 checks)
  - Journey 6: Permissions (RBAC nav visibility & 403/200 API checks)
  - Journey 7: Responsive experience (1440px, 768px, 375px zero horizontal overflow + screenshots)
- **Test Harness (`tests/helpers/d1-adapter.ts`):**
  - Wraps Node 24 built-in `node:sqlite` (`DatabaseSync(':memory:')`) into a `D1Database` interface running the exact `migrations/0001_initial_schema.sql`.
