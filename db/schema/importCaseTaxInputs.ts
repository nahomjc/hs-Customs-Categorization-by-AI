import { numeric, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { importCases } from "./importCases";

/** Freight, insurance and optional ETB rate entered for one case. */
export const importCaseTaxInputs = pgTable("import_case_tax_inputs", {
  importCaseId: uuid("import_case_id")
    .primaryKey()
    .references(() => importCases.id, { onDelete: "cascade" })
    .notNull(),
  freightMode: varchar("freight_mode", { length: 16 }),
  freightValue: numeric("freight_value", { precision: 18, scale: 4 }),
  insuranceMode: varchar("insurance_mode", { length: 16 }),
  insuranceValue: numeric("insurance_value", { precision: 18, scale: 4 }),
  exchangeRateEtb: numeric("exchange_rate_etb", { precision: 18, scale: 6 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ImportCaseTaxInputRow = typeof importCaseTaxInputs.$inferSelect;
