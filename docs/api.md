# API Reference — NEXORA CRM

All endpoints return a consistent JSON envelope:
- Success: `{ "ok": true, "data": ... }`
- Error: `{ "ok": false, "error": { "code": "...", "message": "...", "fields"?: {} } }`

## Auth & Onboarding
- `POST /api/auth/register` — Create user + profile + session
- `POST /api/auth/login` — Rate-limited login (PBKDF2)
- `POST /api/auth/logout` — Revoke session & clear cookie
- `GET /api/auth/me` — Current identity, active org, role, memberships, unread count
- `POST /api/auth/forgot-password` — Sends reset link via Cloudflare Email Sending; always returns uniform message without leaking `resetUrl`
- `POST /api/auth/reset-password` — Reset password & revoke all sessions
- `POST /api/organizations` — Create org + owner membership + default pipeline/stages (idempotent)
- `POST /api/organizations/switch` — Switch active org after membership verification
- `GET /api/organizations/members` — Lightweight `{ userId, fullName, role }` list for owner/assignee dropdowns
- `GET/PATCH/DELETE /api/organizations/current` — Manage current org (Owner-only delete)
- `GET /api/invitations/[token]` — Inspect invite validity
- `POST /api/invitations/[token]/accept` — Accept invite (email must match)

## CRM Entities
- `GET/POST /api/companies`, `GET/PATCH/DELETE /api/companies/[id]` (safe delete returns `409` if linked)
- `GET/POST /api/contacts`, `GET/PATCH/DELETE /api/contacts/[id]` (duplicate email returns `409`)
- `GET/POST /api/leads`, `GET/PATCH/DELETE /api/leads/[id]`
- `POST /api/leads/[id]/convert` — Idempotent atomic conversion to Company + Contact + Deal
- `GET/POST /api/pipelines`, `PATCH /api/pipelines/[id]/stages/[stageId]`
- `GET/POST /api/deals` (pass `?view=board` for Kanban board payload)
- `GET/PATCH/DELETE /api/deals/[id]`
- `PATCH /api/deals/[id]/stage` — Move deal stage & sync status/closed_at
- `GET/POST /api/activities`, `PATCH/DELETE /api/activities/[id]`

## Team, Analytics & System
- `GET /api/team`, `POST /api/team/invitations`, `DELETE /api/team/invitations/[id]`
- `PATCH/DELETE /api/team/members/[userId]`
- `GET /api/notifications`, `PATCH /api/notifications/[id]/read`, `POST /api/notifications/read-all`
- `PATCH /api/profile` (strict: `fullName`, `avatarUrl` only)
- `GET /api/audit-logs` (Owner/Admin only)
- `GET /api/search?q=...` (Global search scoped to active org)
- `GET /api/analytics/dashboard?range=7d|30d|90d|12m|all`
- `GET /api/analytics/reports?range=...` (Manager+ only)
- `GET /api/analytics/export?type=deals|leads|reps&range=...` (CSV download, Manager+ only)
- `GET /api/health` — Worker + D1 health check
