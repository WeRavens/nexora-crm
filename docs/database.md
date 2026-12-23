# Database Schema — NEXORA CRM

Relational SQLite schema managed via `migrations/0001_initial_schema.sql` on Cloudflare D1.

## Tables (16)

| Table | Purpose | Key Constraints |
|-------|---------|-----------------|
| `users` | Auth accounts | Unique `lower(email)` |
| `profiles` | Display name & avatar | FK `users(id)` |
| `organizations` | Tenants | Unique `slug` |
| `memberships` | User-org role links | Unique `(organization_id, user_id)`, role CHECK |
| `sessions` | Hashed session tokens | Unique `token_hash` |
| `password_reset_tokens` | One-time reset tokens | Unique `token_hash`, expiry |
| `rate_limits` | Fixed-window counters | PK `(key, window_start)` |
| `invitations` | Hashed team invite tokens | Unique `token_hash`, role CHECK |
| `companies` | B2B accounts | Unique `(id, organization_id)` |
| `contacts` | People directory | Unique `(organization_id, lower(email))` partial, composite FK `companies` |
| `leads` | Inbound/outbound prospects | Source/status CHECK, score `0..100`, integer cents |
| `pipelines` | Sales pipelines | Partial unique index (1 default per org) |
| `pipeline_stages` | Ordered stages | Unique `(id, pipeline_id)`, probability `0..100`, `open|won|lost` |
| `deals` | Revenue opportunities | Composite FKs to pipeline, stage, company, contact, lead; unique `lead_id` |
| `activities` | Calls, emails, meetings, tasks, notes | Composite FKs to CRM entities |
| `notifications` | User alerts | Scoped to `(user_id, organization_id)` |
| `audit_logs` | Append-only event log | `BEFORE UPDATE` & `BEFORE DELETE` triggers raise abort |

## Financial Precision
All monetary columns (`amount_cents`, `estimated_value_cents`) store integer minor units (cents) with ISO 4217 `currency` codes (`USD` default). Zero floating-point arithmetic is used in financial calculations.
