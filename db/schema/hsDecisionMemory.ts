import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { importCases } from "./importCases";
import { users } from "./users";

/**
 * Remembered HS approvals for this tenant. Used only as a suggestion the next
 * time a similar product name appears; a person still has to approve the code.
 */
export const hsDecisionMemory = pgTable(
  "hs_decision_memory",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    tenantId: varchar("tenant_id", { length: 30 }).notNull(),
    /** Lowercased product name with pack/qty words removed. */
    productKey: varchar("product_key", { length: 512 }).notNull(),
    /** One original wording, kept as an example for the admin list. */
    originalDescriptionSample: text("original_description_sample").notNull(),
    hsCode: varchar("hs_code", { length: 20 }).notNull(),
    approvalCount: integer("approval_count").default(1).notNull(),
    lastApprovedAt: timestamp("last_approved_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastApprovedByUserId: uuid("last_approved_by_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    sourceCaseId: uuid("source_case_id").references(() => importCases.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    uqTenantKeyCode: uniqueIndex("uq_hs_decision_memory_tenant_key_code").on(
      table.tenantId,
      table.productKey,
      table.hsCode,
    ),
    idxTenantKey: index("idx_hs_decision_memory_tenant_key").on(
      table.tenantId,
      table.productKey,
    ),
    idxTenantApproved: index("idx_hs_decision_memory_tenant_approved").on(
      table.tenantId,
      table.lastApprovedAt,
    ),
  }),
);

export type HsDecisionMemoryRow = typeof hsDecisionMemory.$inferSelect;
export type HsDecisionMemoryInsert = typeof hsDecisionMemory.$inferInsert;