import { index, integer, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/** Base documents for every shipment, plus extras for a chapter, heading, or code. */
export const requiredDocumentRules = pgTable(
  "required_document_rules",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    tenantId: varchar("tenant_id", { length: 30 }).notNull(),
    scope: varchar("scope", { length: 16 }).notNull(),
    hsKey: varchar("hs_key", { length: 10 }),
    documentName: varchar("document_name", { length: 200 }).notNull(),
    issuingAuthority: varchar("issuing_authority", { length: 200 }),
    note: text("note"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    idxRequiredDocumentRulesTenant: index("idx_required_document_rules_tenant").on(
      table.tenantId,
    ),
  }),
);

export type RequiredDocumentRuleRow = typeof requiredDocumentRules.$inferSelect;
