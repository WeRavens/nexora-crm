import { z } from "zod";
import { ACTIVITY_PRIORITIES, ACTIVITY_STATUSES, ACTIVITY_TYPES, DEAL_STATUSES, LEAD_SOURCES, LEAD_STATUSES } from "@/types";
import { parseCurrencyToCents } from "@/lib/utils/currency";

const str = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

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

/** Dollars (string or number) → integer cents. */
const money = z
  .union([z.string(), z.number()])
  .transform((v, ctx) => {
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

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(120),
  industry: str(80),
  website: url,
});
export const updateOrgSchema = createOrgSchema.partial();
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
});

export const moveDealSchema = z.object({ stageId: id });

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

export const dealStatusFilter = z.enum(DEAL_STATUSES);
