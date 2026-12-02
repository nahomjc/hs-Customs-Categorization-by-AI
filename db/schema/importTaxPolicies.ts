import {
  date,
  index,
  numeric,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users";

/** Versioned import-tax rates. A new row is inserted when the rates change. */
export const importTaxPolicies = pgTable(
  "import_tax_policies",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    tenantId: varchar("tenant_id", { length: 30 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    vatRate: numeric("vat_rate", { precision: 8, scale: 4 }).notNull(),
    surtaxRate: numeric("surtax_rate", { precision: 8, scale: 4 }).notNull(),
    surtaxMode: varchar("surtax_mode", { length: 32 }).notNull(),
    surtaxDutyThresholdPercent: numeric("surtax_duty_threshold_percent", {
      precision: 8,
      scale: 4,
    }).notNull(),
    welfareLevyRate: numeric("welfare_levy_rate", {
      precision: 8,
      scale: 4,
    }).notNull(),
    withholdingRate: numeric("withholding_rate", {
      precision: 8,
      scale: 4,
    }).notNull(),
    priceRiskThresholdPercent: numeric("price_risk_threshold_percent", {
      precision: 8,
      scale: 4,
    }).notNull(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    idxImportTaxPoliciesTenant: index("idx_import_tax_policies_tenant").on(
      table.tenantId,
      table.effectiveFrom,
    ),
  }),
);

export type ImportTaxPolicyRow = typeof importTaxPolicies.$inferSelect;
