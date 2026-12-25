export const ROLES = ["owner", "admin", "manager", "sales_rep"] as const;
export type Role = (typeof ROLES)[number];

export const LEAD_SOURCES = ["website", "referral", "social_media", "advertisement", "cold_calling", "event", "other"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified", "converted"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const ACTIVITY_TYPES = ["call", "email", "meeting", "task", "note"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const ACTIVITY_STATUSES = ["open", "completed", "cancelled"] as const;
export const DEAL_STATUSES = ["open", "won", "lost"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];
export const STAGE_TYPES = ["open", "won", "lost"] as const;

export const SUPPORTED_CURRENCIES = ["USD", "IDR", "SGD", "MYR", "EUR", "GBP", "AUD", "JPY"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const LOST_REASONS = [
  "Price too high",
  "Chose competitor",
  "No budget / timing",
  "Missing required feature",
  "No response / ghosted",
  "Other",
] as const;

export const WEBHOOK_EVENTS = [
  "lead.created",
  "lead.converted",
  "deal.stage_moved",
  "deal.won",
  "deal.lost",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const REP_VISIBILITY_MODES = ["all", "own"] as const;
export type RepVisibility = (typeof REP_VISIBILITY_MODES)[number];

export const SOURCE_LABELS: Record<LeadSource, string> = {
  website: "Website",
  referral: "Referral",
  social_media: "Social Media",
  advertisement: "Advertisement",
  cold_calling: "Cold Calling",
  event: "Event",
  other: "Other",
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  sales_rep: "Sales Representative",
};

/** Verified identity + active organization + live role, resolved on the server for every request. */
export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  sessionId: string;
  organizationId: string;
  organizationName: string;
  role: Role;
  defaultCurrency: string;
  repVisibility: RepVisibility;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const DEFAULT_PIPELINE_STAGES = [
  { name: "New", probability: 10, stage_type: "open" },
  { name: "Qualified", probability: 30, stage_type: "open" },
  { name: "Proposal", probability: 50, stage_type: "open" },
  { name: "Negotiation", probability: 75, stage_type: "open" },
  { name: "Won", probability: 100, stage_type: "won" },
  { name: "Lost", probability: 0, stage_type: "lost" },
] as const;
