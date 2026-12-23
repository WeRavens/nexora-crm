import { describe, expect, it } from "vitest";
import { contactSchema, leadSchema, profileSchema, registerSchema } from "@/lib/validations";

describe("Zod validation schemas", () => {
  it("enforces strong passwords and valid emails on registration", () => {
    expect(registerSchema.safeParse({ fullName: "Ada", email: "ada@example.com", password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ fullName: "Ada", email: "ada@example.com", password: "onlyletters" }).success).toBe(false);
    expect(registerSchema.safeParse({ fullName: "Ada", email: "ada@example.com", password: "Password123" }).success).toBe(true);
  });

  it("converts lead estimatedValue dollars to integer cents", () => {
    const parsed = leadSchema.parse({ title: "Big Deal", source: "website", estimatedValue: "$12,500.50", score: 85 });
    expect(parsed.estimatedValue).toBe(1250050);
  });

  it("rejects unexpected role field on profile updates", () => {
    expect(profileSchema.safeParse({ fullName: "Hack", avatarUrl: null, role: "owner" }).success).toBe(false);
    expect(profileSchema.safeParse({ fullName: "Safe User", avatarUrl: null }).success).toBe(true);
  });

  it("allows empty optional email on contacts", () => {
    const parsed = contactSchema.parse({ firstName: "Jane", lastName: "Doe", email: "" });
    expect(parsed.email).toBeNull();
  });
});
