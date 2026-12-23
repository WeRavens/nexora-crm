# NEXORA CRM — Sales Intelligence & Customer Relationship Platform

A production-quality, multi-tenant B2B CRM and Sales Management SaaS built with **Next.js App Router (`vinext`)**, **React 19**, **TypeScript (strict)**, **Tailwind CSS v4**, **Recharts**, **TanStack Table**, and **Cloudflare Workers + D1**.

**Live Demo:** https://nexora.weravens.com

---

## Problem Statement

Growing B2B sales teams often juggle spreadsheets, disconnected contact lists, and ad-hoc deal trackers. NEXORA CRM centralizes accounts, contacts, leads, sales pipelines, activities, team permissions, and revenue analytics inside one fast, isolated, multi-tenant workspace.

## Main Features

- **Authentication & Onboarding:** Email/password registration, PBKDF2-SHA256 login, logout, session persistence, password reset links, and idempotent organization onboarding with a default 6-stage pipeline.
- **Multi-Tenant Security & RBAC:** Server-enforced membership resolution, composite `(id, organization_id)` foreign keys, 4 roles (`Owner`, `Admin`, `Manager`, `Sales Representative`), organization switcher, and append-only `audit_logs` enforced via SQLite triggers.
- **Executive Dashboard:** Real SQL aggregations separating **Total Revenue (Won Deals only)** from **Weighted Pipeline Value**, plus 5 responsive Recharts visualizations, recent deals, upcoming tasks, and recent activities.
- **Companies & Contacts:** Paginated, searchable, sortable TanStack Tables, duplicate email validation per organization, safe deletion guards (`409 Conflict` when linked records exist), and detail pages with timelines.
- **Leads & Atomic Conversion:** All 7 lead sources, qualification statuses, lead scoring (0–100), and idempotent atomic conversion into Company + Contact + Deal.
- **Deals & Sales Pipeline Kanban:** Persistent drag-and-drop Kanban board (plus accessible keyboard/mobile "Move stage" controls) that immediately updates D1 and syncs `status` and `closed_at`.
- **Activities & Tasks:** Calls, emails, meetings, tasks, and notes with tabs (All, Upcoming, Overdue, My Activities, Completed), priorities, and one-click completion.
- **Team Management & Invitations:** Member performance metrics, role changes with last-owner protection, removal, and secure single-use copyable invitation links.
- **Reports & Analytics:** Date range filters, revenue by month, win rate, average deal value, average sales cycle duration, lead source performance, rep leaderboard, KPI methodology documentation, and formula-safe RFC 4180 CSV exports.
- **Global UX:** Light/dark theme toggle, `Ctrl+K` global search, notification center, responsive mobile drawer, loading skeletons, empty states, and confirmation dialogs.

## Screenshots

| Executive Overview (Light) | Sales Pipeline Kanban |
|---|---|
| ![Dashboard](public/screenshots/dashboard.png) | ![Pipeline](public/screenshots/pipeline.png) |

| Reports & Analytics | Executive Overview (Dark) |
|---|---|
| ![Analytics](public/screenshots/analytics.png) | ![Dark Mode](public/screenshots/dark-mode.png) |

![Mobile Dashboard](public/screenshots/mobile-dashboard.png)

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js App Router (`vinext`) + React 19 + TypeScript (strict) |
| Styling | Tailwind CSS v4 + `Plus Jakarta Sans` + Lucide React |
| Data Viz & Tables | Recharts 3 + TanStack Table 8 |
| Forms & Validation | React Hook Form + Zod 4 |
| Runtime & Hosting | Cloudflare Workers (`nexora.weravens.com`) |
| Database | Cloudflare D1 (SQLite relational DB with composite FKs) |
| Auth & Crypto | Web Crypto PBKDF2-SHA256 + SHA-256 hashed session/invite tokens |
| Testing | Vitest 5 + Node `node:sqlite` D1 test harness + Playwright config |

## Architecture

```mermaid
flowchart LR
  U[Browser / Mobile] --> W[Cloudflare Worker - vinext]
  W --> G[Route Guards: CSRF + Session + RBAC]
  G --> S[Domain Services: org-scoped SQL]
  S --> D[(Cloudflare D1 SQLite)]
```

See [docs/architecture.md](docs/architecture.md), [docs/database.md](docs/database.md), [docs/security.md](docs/security.md), [docs/api.md](docs/api.md), and [docs/testing.md](docs/testing.md).

## Demo Credentials

Organization: **Apex Cloud Systems** (12 companies, 24 contacts, 22 leads, 18 deals, 35 activities)

| Role | Email | Password |
|------|-------|----------|
| Owner | `alex.morgan@nexora-demo.test` | `NexoraDemo!2026` |
| Admin | `priya.patel@nexora-demo.test` | `NexoraDemo!2026` |
| Manager | `marcus.chen@nexora-demo.test` | `NexoraDemo!2026` |
| Sales Rep | `elena.rossi@nexora-demo.test` | `NexoraDemo!2026` |

## Local Development

```bash
npm install
npm run db:migrate:local
npx tsx scripts/generate-seed.ts
npm run db:seed:local
npm run dev
```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Known Limitations & Future Improvements

See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Planned next steps:
- Transactional email provider integration (Cloudflare Email Sending / Resend) for invitations & password resets.
- Multi-currency FX conversion for consolidated cross-currency dashboards.
- Automated Playwright Chromium CI job.
