import {
  boolean,
  date,
  index,
  numeric,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { importTaxPolicies } from "./importTaxPolicies";

/** Excise rate and tax exemptions for one HS code or chapter, dated. */
export const importTaxExceptions = pgTable(
  "import_tax_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    tenantId: varchar("tenant_id", { length: 30 }).notNull(),
    policyId: uuid("policy_id")
      .references(() => importTaxPolicies.id, { onDelete: "cascade" })
      .notNull(),
    scopeType: varchar("scope_type", { length: 16 }).notNull(),
    scopeCode: varchar("scope_code", { length: 20 }).notNull(),
    exciseRate: numeric("excise_rate", { precision: 8, scale: 4 }),
    vatExempt: boolean("vat_exempt").default(false).notNull(),
    surtaxExempt: boolean("surtax_exempt").default(false).notNull(),
    levyExempt: boolean("levy_exempt").default(false).notNull(),
    withholdingExempt: boolean("withholding_exempt").default(false).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    uqImportTaxExceptionScope: unique("uq_import_tax_exceptions_scope").on(
      table.policyId,
      table.scopeType,
      table.scopeCode,
    ),
    idxImportTaxExceptionsPolicy: index("idx_import_tax_exceptions_policy").on(
      table.policyId,
    ),
  }),
);

export type ImportTaxExceptionRow = typeof importTaxExceptions.$inferSelect;
