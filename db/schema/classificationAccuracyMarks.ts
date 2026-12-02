import { boolean, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { importProducts } from "./importProducts";

/**
 * What the system first suggested, kept even if a reviewer later changes the
 * approved code. Older products have no row; their suggestion is still read
 * from the stored candidate when that record exists.
 */
export const classificationAccuracyMarks = pgTable("classification_accuracy_marks", {
  productId: uuid("product_id")
    .primaryKey()
    .references(() => importProducts.id, { onDelete: "cascade" })
    .notNull(),
  tenantId: varchar("tenant_id", { length: 30 }).notNull(),
  firstSuggestedHsCode: varchar("first_suggested_hs_code", { length: 20 }),
  suggestionChannel: varchar("suggestion_channel", { length: 30 }),
  keywordWarning: boolean("keyword_warning"),
  keywordOverridden: boolean("keyword_overridden"),
  classifiedAt: timestamp("classified_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ClassificationAccuracyMarkRow = typeof classificationAccuracyMarks.$inferSelect;
