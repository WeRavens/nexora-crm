import { z } from "zod";
import {
  ACTIVITY_PRIORITIES,
  ACTIVITY_STATUSES,
  ACTIVITY_TYPES,
  DEAL_STATUSES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  REP_VISIBILITY_MODES,
  SUPPORTED_CURRENCIES,
  WEBHOOK_EVENTS,
} from "@/types";
import { parseCurrencyToCents } from "@/lib/utils/currency";
import { isSafeWebhookUrl } from "@/lib/webhooks/dispatcher";

const str = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const tags = z
  .string()
  .trim()
  .max(240)
  .optional()
  .nullable()
  .transform((v) =>
    v
      ? v
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 10)
          .join(", ")
      : "",
  );

const id = z.guid("Invalid id");
const optId = z
  .union([z.guid("Invalid id"), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

const url = str(300).refine((v) => v === null || /^https?:\/\/.+/i.test(v), "Must start with http:// or https://");
const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
const optEmail = z
  .union([z.literal(""), z.null(), z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"))])
  .optional()
  .transform((v) => (v ? v : null));

const money = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const cents = parseCurrencyToCents(v);
  if (cents === null) {
    ctx.addIssue({ code: "custom", message: "Enter a valid amount, e.g. 1500 or 1500.50" });
    return z.NEVER;
  }
  return cents;
});

const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code")
  .default("USD");

const isoDate = z
  .union([z.literal(""), z.null(), z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date")])
  .optional()
  .transform((v) => (v ? v : null));

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include at least one letter and one number");

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120),
  email,
  password: passwordSchema,
});
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(10), password: passwordSchema });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: passwordSchema,
});

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(120),
  industry: str(80),
  website: url,
});
export const updateOrgSchema = createOrgSchema.partial().extend({
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
  repVisibility: z.enum(REP_VISIBILITY_MODES).optional(),
  leadCaptureEnabled: z.boolean().optional(),
});
export const switchOrgSchema = z.object({ organizationId: id });
export const deleteOrgSchema = z.object({ confirmName: z.string() });

export const companySchema = z.object({
  name: z.string().trim().min(1, "Enter a company name").max(160),
  website: url,
  industry: str(80),
  phone: str(40),
  address: str(200),
  city: str(80),
  country: str(80),
  description: str(2000),
  tags,
});

export const contactSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name").max(80),
  lastName: z.string().trim().min(1, "Enter a last name").max(80),
  email: optEmail,
  phone: str(40),
  jobTitle: str(120),
  source: str(60),
  notes: str(4000),
  companyId: optId,
  ownerId: optId,
  tags,
});

export const leadSchema = z.object({
  title: z.string().trim().min(1, "Enter a lead title").max(200),
  contactName: str(160),
  contactEmail: optEmail,
  companyName: str(160),
  source: z.enum(LEAD_SOURCES).default("other"),
  status: z.enum(LEAD_STATUSES.filter((s) => s !== "converted") as [string, ...string[]]).default("new"),
  score: z.coerce.number().int().min(0).max(100).default(0),
  estimatedValue: money.default(0),
  currency,
  ownerId: optId,
  companyId: optId,
  contactId: optId,
  tags,
});

export const convertLeadSchema = z.object({
  createCompany: z.boolean().default(true),
  dealTitle: str(200),
  amount: money.optional(),
  pipelineId: optId,
  stageId: optId,
  ownerId: optId,
  expectedCloseDate: isoDate,
});

export const dealSchema = z.object({
  title: z.string().trim().min(1, "Enter a deal title").max(200),
  description: str(4000),
  amount: money,
  currency,
  pipelineId: id,
  stageId: id,
  companyId: optId,
  contactId: optId,
  ownerId: optId,
  expectedCloseDate: isoDate,
  lostReason: str(120),
  tags,
});

export const moveDealSchema = z.object({
  stageId: id,
  lostReason: str(120),
});

export const activitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES),
  subject: z.string().trim().min(1, "Enter a subject").max(200),
  description: str(4000),
  dueAt: isoDate,
  priority: z.enum(ACTIVITY_PRIORITIES).default("medium"),
  status: z.enum(ACTIVITY_STATUSES).default("open"),
  contactId: optId,
  companyId: optId,
  leadId: optId,
  dealId: optId,
  assignedTo: optId,
});

export const inviteSchema = z.object({ email, role: z.enum(["admin", "manager", "sales_rep"]) });
export const changeRoleSchema = z.object({ role: z.enum(["owner", "admin", "manager", "sales_rep"]) });
export const profileSchema = z.object({ fullName: z.string().trim().min(1).max(120), avatarUrl: url }).strict();
export const stageUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  probability: z.coerce.number().int().min(0).max(100),
});
export const createStageSchema = z.object({
  name: z.string().trim().min(1).max(80),
  probability: z.coerce.number().int().min(0).max(100).default(25),
  stageType: z.enum(["open", "won", "lost"]).default("open"),
});
export const reorderStagesSchema = z.object({
  stageIds: z.array(id).min(1),
});
export const deleteStageSchema = z.object({
  migrateToStageId: optId,
});

export const bulkActionSchema = z.object({
  entity: z.enum(["contacts", "leads", "deals"]),
  ids: z.array(id).min(1).max(100),
  action: z.enum(["delete", "assign_owner", "update_status", "add_tag"]),
  value: z.string().max(120).optional().nullable(),
});

export const webhookSchema = z.object({
  name: z.string().trim().min(1, "Enter a webhook name").max(80),
  url: z
    .string()
    .trim()
    .refine(isSafeWebhookUrl, "Must be a public HTTPS URL (no localhost or private IPs)"),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Select at least one event"),
});

export const publicLeadSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email,
  company: str(160),
  title: z.string().trim().min(2, "Tell us briefly what you need").max(200),
  estimatedValue: money.optional().default(0),
});

export const trashActionSchema = z.object({
  entity: z.enum(["companies", "contacts", "leads", "deals", "activities"]),
  id,
});

export const dealStatusFilter = z.enum(DEAL_STATUSES);
