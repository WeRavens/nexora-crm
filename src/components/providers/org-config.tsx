"use client";

import React, { createContext, useContext } from "react";
import type { Role } from "@/types";

interface OrgConfig {
  organizationId: string;
  organizationName: string;
  defaultCurrency: string;
  role: Role;
}

const OrgConfigCtx = createContext<OrgConfig>({
  organizationId: "",
  organizationName: "",
  defaultCurrency: "USD",
  role: "sales_rep",
});

export function OrgConfigProvider({
  value,
  children,
}: {
  value: OrgConfig;
  children: React.ReactNode;
}) {
  return <OrgConfigCtx.Provider value={value}>{children}</OrgConfigCtx.Provider>;
}

export const useOrgConfig = () => useContext(OrgConfigCtx);
