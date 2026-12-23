/**
 * Generates deterministic, idempotent SQL seed data for NEXORA CRM.
 * Uses real PBKDF2 password hashes so demo accounts can sign in immediately.
 * Run with: npx tsx scripts/generate-seed.ts
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "../src/lib/auth/crypto";

const esc = (v: string | number | null | undefined): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  return `'${v.replace(/'/g, "''")}'`;
};

// Deterministic UUID v4-formatted IDs so re-running seed.sql is completely idempotent.
const uid = (prefix: string, n: number): string => {
  const p = prefix.padEnd(8, "0").slice(0, 8);
  const s = String(n).padStart(12, "0");
  return `${p}-0000-4000-8000-${s}`;
};

const daysAgo = (d: number): string => new Date(Date.now() - d * 86400_000).toISOString();
const daysAhead = (d: number): string => new Date(Date.now() + d * 86400_000).toISOString();
const dateOnly = (offsetDays: number): string => new Date(Date.now() + offsetDays * 86400_000).toISOString().slice(0, 10);

async function main() {
  const demoPass = process.env.DEMO_PASSWORD || "NexoraDemo!2026";
  const passHash = await hashPassword(demoPass);

  const lines: string[] = [
    "-- NEXORA CRM Demo Seed (idempotent: uses INSERT OR IGNORE)",
    "-- Demo accounts password: NexoraDemo!2026",
    "PRAGMA foreign_keys = ON;",
    "",
  ];

  // Organizations
  const org1 = uid("00000001", 1); // Apex Cloud Systems
  const org2 = uid("00000001", 2); // Meridian Logistics

  lines.push(
    `INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (${esc(uid("10000000", 1))}, 'alex.morgan@nexora-demo.test', ${esc(passHash)}, ${esc(daysAgo(210))});`,
    `INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (${esc(uid("10000000", 2))}, 'priya.patel@nexora-demo.test', ${esc(passHash)}, ${esc(daysAgo(200))});`,
    `INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (${esc(uid("10000000", 3))}, 'marcus.chen@nexora-demo.test', ${esc(passHash)}, ${esc(daysAgo(190))});`,
    `INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (${esc(uid("10000000", 4))}, 'elena.rossi@nexora-demo.test', ${esc(passHash)}, ${esc(daysAgo(180))});`,
    `INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (${esc(uid("10000000", 5))}, 'jordan.lee@meridian-demo.test', ${esc(passHash)}, ${esc(daysAgo(120))});`,
    "",
    `INSERT OR IGNORE INTO profiles (id, full_name, created_at, updated_at) VALUES (${esc(uid("10000000", 1))}, 'Alex Morgan', ${esc(daysAgo(210))}, ${esc(daysAgo(210))});`,
    `INSERT OR IGNORE INTO profiles (id, full_name, created_at, updated_at) VALUES (${esc(uid("10000000", 2))}, 'Priya Patel', ${esc(daysAgo(200))}, ${esc(daysAgo(200))});`,
    `INSERT OR IGNORE INTO profiles (id, full_name, created_at, updated_at) VALUES (${esc(uid("10000000", 3))}, 'Marcus Chen', ${esc(daysAgo(190))}, ${esc(daysAgo(190))});`,
    `INSERT OR IGNORE INTO profiles (id, full_name, created_at, updated_at) VALUES (${esc(uid("10000000", 4))}, 'Elena Rossi', ${esc(daysAgo(180))}, ${esc(daysAgo(180))});`,
    `INSERT OR IGNORE INTO profiles (id, full_name, created_at, updated_at) VALUES (${esc(uid("10000000", 5))}, 'Jordan Lee', ${esc(daysAgo(120))}, ${esc(daysAgo(120))});`,
    "",
    `INSERT OR IGNORE INTO organizations (id, name, slug, industry, website, created_by, created_at, updated_at) VALUES (${esc(org1)}, 'Apex Cloud Systems', 'apex-cloud', 'SaaS & Cloud Infrastructure', 'https://apexcloud.example.com', ${esc(uid("10000000", 1))}, ${esc(daysAgo(210))}, ${esc(daysAgo(10))});`,
    `INSERT OR IGNORE INTO organizations (id, name, slug, industry, website, created_by, created_at, updated_at) VALUES (${esc(org2)}, 'Meridian Logistics', 'meridian-logistics', 'Supply Chain & Freight', 'https://meridian.example.com', ${esc(uid("10000000", 5))}, ${esc(daysAgo(120))}, ${esc(daysAgo(10))});`,
    "",
    `INSERT OR IGNORE INTO memberships (id, organization_id, user_id, role, joined_at) VALUES (${esc(uid("20000000", 1))}, ${esc(org1)}, ${esc(uid("10000000", 1))}, 'owner', ${esc(daysAgo(210))});`,
    `INSERT OR IGNORE INTO memberships (id, organization_id, user_id, role, joined_at) VALUES (${esc(uid("20000000", 2))}, ${esc(org1)}, ${esc(uid("10000000", 2))}, 'admin', ${esc(daysAgo(200))});`,
    `INSERT OR IGNORE INTO memberships (id, organization_id, user_id, role, joined_at) VALUES (${esc(uid("20000000", 3))}, ${esc(org1)}, ${esc(uid("10000000", 3))}, 'manager', ${esc(daysAgo(190))});`,
    `INSERT OR IGNORE INTO memberships (id, organization_id, user_id, role, joined_at) VALUES (${esc(uid("20000000", 4))}, ${esc(org1)}, ${esc(uid("10000000", 4))}, 'sales_rep', ${esc(daysAgo(180))});`,
    `INSERT OR IGNORE INTO memberships (id, organization_id, user_id, role, joined_at) VALUES (${esc(uid("20000000", 5))}, ${esc(org2)}, ${esc(uid("10000000", 5))}, 'owner', ${esc(daysAgo(120))});`,
    "",
  );

  // Pipelines & stages
  const pipe1 = uid("30000000", 1);
  const pipe2 = uid("30000000", 2);
  const stagesDef = [
    { name: "New", prob: 10, type: "open" },
    { name: "Qualified", prob: 30, type: "open" },
    { name: "Proposal", prob: 50, type: "open" },
    { name: "Negotiation", prob: 75, type: "open" },
    { name: "Won", prob: 100, type: "won" },
    { name: "Lost", prob: 0, type: "lost" },
  ];
  lines.push(
    `INSERT OR IGNORE INTO pipelines (id, organization_id, name, is_default, created_at, updated_at) VALUES (${esc(pipe1)}, ${esc(org1)}, 'Sales Pipeline', 1, ${esc(daysAgo(210))}, ${esc(daysAgo(210))});`,
    `INSERT OR IGNORE INTO pipelines (id, organization_id, name, is_default, created_at, updated_at) VALUES (${esc(pipe2)}, ${esc(org2)}, 'Sales Pipeline', 1, ${esc(daysAgo(120))}, ${esc(daysAgo(120))});`,
  );
  stagesDef.forEach((s, i) => {
    lines.push(
      `INSERT OR IGNORE INTO pipeline_stages (id, organization_id, pipeline_id, name, position, probability, stage_type) VALUES (${esc(uid("31000001", i + 1))}, ${esc(org1)}, ${esc(pipe1)}, ${esc(s.name)}, ${i}, ${s.prob}, ${esc(s.type)});`,
      `INSERT OR IGNORE INTO pipeline_stages (id, organization_id, pipeline_id, name, position, probability, stage_type) VALUES (${esc(uid("31000002", i + 1))}, ${esc(org2)}, ${esc(pipe2)}, ${esc(s.name)}, ${i}, ${s.prob}, ${esc(s.type)});`,
    );
  });
  lines.push("");

  // 12 Companies (Org 1)
  const companies = [
    ["Northwind Analytics", "https://northwind.example.com", "Data & AI", "+1-415-555-0101", "San Francisco", "USA"],
    ["Harborview Health", "https://harborview.example.com", "Healthcare", "+1-617-555-0102", "Boston", "USA"],
    ["Cobalt Robotics", "https://cobalt.example.com", "Manufacturing", "+1-512-555-0103", "Austin", "USA"],
    ["Silverline FinTech", "https://silverline.example.com", "Financial Services", "+44-20-7946-0104", "London", "UK"],
    ["Redwood Retail Group", "https://redwood.example.com", "Retail", "+1-206-555-0105", "Seattle", "USA"],
    ["Kestrel Energy", "https://kestrel.example.com", "Energy", "+1-303-555-0106", "Denver", "USA"],
    ["Helios BioLabs", "https://helios.example.com", "Biotechnology", "+49-30-5550-0107", "Berlin", "Germany"],
    ["Atlas Freight Systems", "https://atlasfreight.example.com", "Logistics", "+1-312-555-0108", "Chicago", "USA"],
    ["Boreal Media Corp", "https://boreal.example.com", "Media", "+1-416-555-0109", "Toronto", "Canada"],
    ["Vertex Security", "https://vertexsec.example.com", "Cybersecurity", "+65-6555-0110", "Singapore", "Singapore"],
    ["Solstice Hospitality", "https://solstice.example.com", "Hospitality", "+1-305-555-0111", "Miami", "USA"],
    ["Cascade Education", "https://cascadeedu.example.com", "EdTech", "+61-2-5550-0112", "Sydney", "Australia"],
  ];
  companies.forEach((c, i) => {
    lines.push(
      `INSERT OR IGNORE INTO companies (id, organization_id, name, website, industry, phone, city, country, description, created_at, updated_at) VALUES (${esc(uid("40000001", i + 1))}, ${esc(org1)}, ${esc(c[0])}, ${esc(c[1])}, ${esc(c[2])}, ${esc(c[3])}, ${esc(c[4])}, ${esc(c[5])}, ${esc(`Enterprise account in ${c[2]} headquartered in ${c[4]}.`)}, ${esc(daysAgo(160 - i * 8))}, ${esc(daysAgo(12 - (i % 7)))});`,
    );
  });
  // Org 2 isolated company
  lines.push(
    `INSERT OR IGNORE INTO companies (id, organization_id, name, website, industry, phone, city, country, description) VALUES (${esc(uid("40000002", 1))}, ${esc(org2)}, 'Pacific Container Lines', 'https://pacificcontainer.example.com', 'Maritime Shipping', '+1-562-555-0199', 'Long Beach', 'USA', 'Private tenant test account for Meridian Logistics.');`,
    "",
  );

  // 24 Contacts (Org 1)
  const contacts = [
    ["Claire", "Bennett", "VP of Engineering", 1, "website", 1],
    ["Daniel", "Okafor", "Head of Data", 1, "referral", 3],
    ["Hannah", "Kim", "Chief Operating Officer", 2, "event", 2],
    ["Samuel", "Rivera", "IT Director", 2, "website", 4],
    ["Rachel", "Goldstein", "Operations Lead", 3, "cold_calling", 3],
    ["Lucas", "Meyer", "Plant Automation Mgr", 3, "referral", 4],
    ["Amara", "Singh", "VP of Finance", 4, "advertisement", 1],
    ["Oliver", "Grant", "Risk Director", 4, "social_media", 3],
    ["Sofia", "Martinez", "E-commerce Director", 5, "website", 4],
    ["Ethan", "Brooks", "Supply Chain Lead", 5, "event", 3],
    ["Maya", "Lin", "Grid Systems Manager", 6, "referral", 1],
    ["Liam", "Walker", "Procurement Lead", 6, "cold_calling", 4],
    ["Noah", "Weber", "Research Director", 7, "event", 2],
    ["Chloe", "Dupont", "Lab Operations Lead", 7, "website", 3],
    ["Mateo", "Silva", "Fleet VP", 8, "cold_calling", 4],
    ["Zoe", "Campbell", "Logistics Manager", 8, "referral", 3],
    ["Aria", "Tanaka", "Head of Product", 9, "social_media", 1],
    ["Benjamin", "Foster", "Ad Ops Director", 9, "advertisement", 4],
    ["Nadia", "Hassan", "CISO", 10, "referral", 2],
    ["Owen", "Murphy", "SecOps Lead", 10, "website", 3],
    ["Isabella", "Cruz", "VP Guest Experience", 11, "event", 4],
    ["Henry", "Adams", "Revenue Manager", 11, "social_media", 1],
    ["Grace", "Nguyen", "Dean of Innovation", 12, "website", 3],
    ["Caleb", "Wright", "Platform Architect", 12, "other", 4],
  ] as const;
  contacts.forEach((c, i) => {
    const email = `${c[0].toLowerCase()}.${c[1].toLowerCase()}@example.test`;
    lines.push(
      `INSERT OR IGNORE INTO contacts (id, organization_id, company_id, first_name, last_name, email, phone, job_title, source, notes, owner_id, created_at, updated_at) VALUES (${esc(uid("50000001", i + 1))}, ${esc(org1)}, ${esc(uid("40000001", c[3]))}, ${esc(c[0])}, ${esc(c[1])}, ${esc(email)}, ${esc(`+1-555-02${String(i + 10).padStart(2, "0")}`)}, ${esc(c[2])}, ${esc(c[4])}, ${esc(`Key stakeholder for ${companies[c[3] - 1][0]}.`)}, ${esc(uid("10000000", c[5]))}, ${esc(daysAgo(140 - i * 4))}, ${esc(daysAgo(5 + (i % 6)))});`,
    );
  });
  // Org 2 contact
  lines.push(
    `INSERT OR IGNORE INTO contacts (id, organization_id, company_id, first_name, last_name, email, job_title, source, owner_id) VALUES (${esc(uid("50000002", 1))}, ${esc(org2)}, ${esc(uid("40000002", 1))}, 'Victor', 'Alvarez', 'victor.alvarez@pacific-secret.test', 'Harbor Operations VP', 'referral', ${esc(uid("10000000", 5))});`,
    "",
  );

  // 22 Leads (Org 1) across all 7 sources and all statuses
  const leads = [
    ["Northwind Data Warehouse Upgrade", "Claire Bennett", "claire.bennett@example.test", "Northwind Analytics", "website", "converted", 92, 4800000, 1],
    ["Harborview Telehealth Portal", "Hannah Kim", "hannah.kim@example.test", "Harborview Health", "event", "converted", 88, 7200000, 2],
    ["Cobalt Edge Monitoring Rollout", "Rachel Goldstein", "rachel.goldstein@example.test", "Cobalt Robotics", "cold_calling", "qualified", 81, 3500000, 3],
    ["Silverline Treasury Automation", "Amara Singh", "amara.singh@example.test", "Silverline FinTech", "advertisement", "qualified", 79, 5400000, 1],
    ["Redwood Omnichannel Sync", "Sofia Martinez", "sofia.martinez@example.test", "Redwood Retail Group", "website", "contacted", 65, 2900000, 4],
    ["Kestrel Smart Grid Dashboard", "Maya Lin", "maya.lin@example.test", "Kestrel Energy", "referral", "qualified", 86, 6100000, 1],
    ["Helios Compliance Workflow", "Noah Weber", "noah.weber@example.test", "Helios BioLabs", "event", "contacted", 58, 3200000, 2],
    ["Atlas Route Optimizer Pilot", "Mateo Silva", "mateo.silva@example.test", "Atlas Freight Systems", "cold_calling", "new", 44, 1800000, 4],
    ["Boreal Ad Revenue Suite", "Aria Tanaka", "aria.tanaka@example.test", "Boreal Media Corp", "social_media", "qualified", 74, 2400000, 1],
    ["Vertex Zero-Trust Console", "Nadia Hassan", "nadia.hassan@example.test", "Vertex Security", "referral", "converted", 95, 8500000, 2],
    ["Solstice Loyalty Analytics", "Isabella Cruz", "isabella.cruz@example.test", "Solstice Hospitality", "event", "new", 49, 2100000, 4],
    ["Cascade LMS Integration", "Grace Nguyen", "grace.nguyen@example.test", "Cascade Education", "website", "contacted", 62, 1950000, 3],
    ["Nimbus SaaS Billing Audit", "Derek Shaw", "derek.shaw@nimbus.test", "Nimbus Labs", "advertisement", "unqualified", 22, 900000, 4],
    ["Fjord Cloud Migration Phase 2", "Ingrid Solberg", "ingrid@fjord.test", "Fjord Systems", "referral", "qualified", 83, 4600000, 3],
    ["Pulse BioMetrics Starter", "Kevin Park", "k.park@pulse.test", "Pulse Health", "social_media", "new", 38, 1200000, 4],
    ["Quarry Logistics Telemetry", "Tessa Boone", "tessa@quarry.test", "Quarry Freight", "cold_calling", "contacted", 54, 2750000, 3],
    ["Crest Financial Reporting", "Julian Price", "jprice@crest.test", "Crest Capital", "website", "new", 51, 3800000, 1],
    ["Driftwood Studios Expansion", "Lena Vogel", "lena@driftwood.test", "Driftwood Media", "other", "unqualified", 19, 650000, 4],
    ["Beacon Retail POS Sync", "Omar Farooq", "omar@beacon.test", "Beacon Stores", "event", "qualified", 77, 3100000, 3],
    ["Monolith DevSecOps Suite", "Elena Vance", "elena.v@monolith.test", "Monolith Software", "advertisement", "contacted", 60, 4200000, 2],
    ["Summit HR Analytics Trial", "Trevor Cole", "tcole@summit.test", "Summit People", "social_media", "new", 46, 1550000, 4],
    ["Vanguard Insurance API", "Priya Nair", "pnair@vanguard-demo.test", "Vanguard Mutual", "other", "qualified", 72, 5000000, 3],
  ] as const;
  leads.forEach((l, i) => {
    const isConv = l[5] === "converted";
    lines.push(
      `INSERT OR IGNORE INTO leads (id, organization_id, title, contact_name, contact_email, company_name, source, status, score, estimated_value_cents, currency, owner_id, converted_at, created_at, updated_at) VALUES (${esc(uid("60000001", i + 1))}, ${esc(org1)}, ${esc(l[0])}, ${esc(l[1])}, ${esc(l[2])}, ${esc(l[3])}, ${esc(l[4])}, ${esc(l[5])}, ${l[6]}, ${l[7]}, 'USD', ${esc(uid("10000000", l[8]))}, ${isConv ? esc(daysAgo(60 - i * 2)) : "NULL"}, ${esc(daysAgo(110 - i * 4))}, ${esc(daysAgo(10 - (i % 8)))});`,
    );
  });
  // Org 2 lead
  lines.push(
    `INSERT OR IGNORE INTO leads (id, organization_id, title, contact_name, contact_email, company_name, source, status, score, estimated_value_cents, owner_id) VALUES (${esc(uid("60000002", 1))}, ${esc(org2)}, 'Secret Freight Tender Q4', 'Victor Alvarez', 'victor.alvarez@pacific-secret.test', 'Pacific Container Lines', 'referral', 'qualified', 90, 9900000, ${esc(uid("10000000", 5))});`,
    "",
  );

  // 18 Deals (Org 1): historical won/lost across 6 months + open pipeline deals
  // stage index: 1=New, 2=Qualified, 3=Proposal, 4=Negotiation, 5=Won, 6=Lost
  const deals = [
    ["Northwind Enterprise Platform", 1, 1, 5, 4800000, "won", 1, 165, 130],
    ["Harborview Clinical Cloud", 2, 3, 5, 7200000, "won", 2, 145, 105],
    ["Vertex Zero-Trust Rollout", 10, 19, 5, 8500000, "won", 2, 125, 82],
    ["Silverline Core Ledger", 4, 7, 5, 5400000, "won", 1, 95, 61],
    ["Kestrel Telemetry Renewal", 6, 11, 5, 6100000, "won", 3, 75, 40],
    ["Boreal Insights License", 9, 17, 5, 2400000, "won", 4, 52, 22],
    ["Cascade Annual Seat Expansion", 12, 23, 5, 1950000, "won", 3, 40, 11],
    ["Redwood Legacy Migration", 5, 9, 6, 3600000, "lost", 4, 120, 75],
    ["Atlas Pilot Consolidation", 8, 15, 6, 2200000, "lost", 3, 85, 48],
    ["Solstice Booking Sync", 11, 21, 6, 1750000, "lost", 4, 60, 28],
    ["Cobalt Factory AI Suite", 3, 5, 4, 6800000, "open", 3, 45, null],
    ["Helios Regulatory Vault", 7, 13, 4, 4900000, "open", 2, 38, null],
    ["Northwind APAC Add-On", 1, 2, 3, 3200000, "open", 1, 30, null],
    ["Silverline Risk Module", 4, 8, 3, 4100000, "open", 3, 25, null],
    ["Kestrel Grid Forecasting", 6, 12, 2, 5500000, "open", 1, 18, null],
    ["Redwood POS Connector", 5, 10, 2, 2600000, "open", 4, 14, null],
    ["Boreal Analytics Starter", 9, 18, 1, 1450000, "open", 4, 9, null],
    ["Vertex Incident Copilot", 10, 20, 1, 3900000, "open", 3, 5, null],
  ] as const;
  deals.forEach((d, i) => {
    const closeDate = d[7] === null ? dateOnly(15 + i * 5) : dateOnly(-d[7]);
    lines.push(
      `INSERT OR IGNORE INTO deals (id, organization_id, pipeline_id, stage_id, company_id, contact_id, title, description, amount_cents, currency, expected_close_date, status, owner_id, created_at, updated_at, closed_at) VALUES (${esc(uid("70000001", i + 1))}, ${esc(org1)}, ${esc(pipe1)}, ${esc(uid("31000001", d[3]))}, ${esc(uid("40000001", d[1]))}, ${esc(uid("50000001", d[2]))}, ${esc(d[0])}, ${esc(`Strategic sales opportunity: ${d[0]}.`)}, ${d[4]}, 'USD', ${esc(closeDate)}, ${esc(d[5])}, ${esc(uid("10000000", d[6]))}, ${esc(daysAgo(d[7] ?? 30))}, ${esc(daysAgo(3))}, ${d[8] !== null ? esc(daysAgo(d[8])) : "NULL"});`,
    );
  });
  // Org 2 deal
  lines.push(
    `INSERT OR IGNORE INTO deals (id, organization_id, pipeline_id, stage_id, company_id, contact_id, title, amount_cents, currency, status, owner_id, created_at, closed_at) VALUES (${esc(uid("70000002", 1))}, ${esc(org2)}, ${esc(pipe2)}, ${esc(uid("31000002", 5))}, ${esc(uid("40000002", 1))}, ${esc(uid("50000002", 1))}, 'Meridian Confidential Contract', 9900000, 'USD', 'won', ${esc(uid("10000000", 5))}, ${esc(daysAgo(30))}, ${esc(daysAgo(5))});`,
    "",
  );

  // 35 Activities (Org 1): mix of types, priorities, upcoming, overdue, completed
  const actTypes = ["call", "email", "meeting", "task", "note"] as const;
  const priorities = ["low", "medium", "high", "urgent"] as const;
  const subjects = [
    "Discovery call with engineering VP",
    "Send updated security questionnaire",
    "Executive pricing review meeting",
    "Prepare custom ROI deck",
    "Notes from technical deep dive",
    "Follow up on MSA redlines",
    "Quarterly business review prep",
    "Demo environment provisioning",
    "Confirm procurement timeline",
    "Share SOC 2 compliance package",
  ];
  for (let i = 0; i < 35; i++) {
    const type = actTypes[i % actTypes.length];
    const prio = priorities[i % priorities.length];
    const owner = (i % 4) + 1;
    const isCompleted = i < 14;
    const isOverdue = i >= 14 && i < 20;
    const due = isCompleted ? daysAgo(4 + i) : isOverdue ? daysAgo(1 + (i - 14)) : daysAhead(1 + (i - 19));
    const status = isCompleted ? "completed" : "open";
    lines.push(
      `INSERT OR IGNORE INTO activities (id, organization_id, type, subject, description, due_at, completed_at, status, priority, company_id, contact_id, deal_id, assigned_to, created_by, created_at, updated_at) VALUES (${esc(uid("80000001", i + 1))}, ${esc(org1)}, ${esc(type)}, ${esc(`${subjects[i % subjects.length]} #${i + 1}`)}, ${esc("Logged activity during sales cycle.")}, ${esc(due)}, ${isCompleted ? esc(due) : "NULL"}, ${esc(status)}, ${esc(prio)}, ${esc(uid("40000001", (i % 12) + 1))}, ${esc(uid("50000001", (i % 24) + 1))}, ${esc(uid("70000001", (i % 18) + 1))}, ${esc(uid("10000000", owner))}, ${esc(uid("10000000", 1))}, ${esc(daysAgo(20 - (i % 15)))}, ${esc(daysAgo(2))});`,
    );
  }
  lines.push("");

  // Notifications & Audit Logs
  lines.push(
    `INSERT OR IGNORE INTO notifications (id, organization_id, user_id, title, message, type, created_at) VALUES (${esc(uid("90000001", 1))}, ${esc(org1)}, ${esc(uid("10000000", 1))}, 'Deal closed won', 'Cascade Annual Seat Expansion ($19,500.00) moved to Won.', 'success', ${esc(daysAgo(1))});`,
    `INSERT OR IGNORE INTO notifications (id, organization_id, user_id, title, message, type, created_at) VALUES (${esc(uid("90000001", 2))}, ${esc(org1)}, ${esc(uid("10000000", 1))}, 'Task overdue', '6 activities are past due and need attention.', 'warning', ${esc(daysAgo(0.5))});`,
    `INSERT OR IGNORE INTO notifications (id, organization_id, user_id, title, message, type, created_at) VALUES (${esc(uid("90000001", 3))}, ${esc(org1)}, ${esc(uid("10000000", 1))}, 'New lead assigned', 'Crest Financial Reporting was assigned to you.', 'assignment', ${esc(daysAgo(2))});`,
    `INSERT OR IGNORE INTO audit_logs (id, organization_id, actor_id, action, entity_type, entity_id, metadata, created_at) VALUES (${esc(uid("91000001", 1))}, ${esc(org1)}, ${esc(uid("10000000", 1))}, 'organization.seeded', 'organization', ${esc(org1)}, '{"source":"seed.sql"}', ${esc(daysAgo(1))});`,
  );

  const out = resolve("migrations/seed.sql");
  writeFileSync(out, lines.join("\n") + "\n", "utf8");
  console.log(`Generated ${out} (${lines.length} lines)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
