import { index, integer, pgTable, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { importCases } from "./importCases";
import { users } from "./users";

/** Received / not needed / missing, plus an optional file, per case document. */
export const importCaseRequiredDocuments = pgTable(
  "import_case_required_documents",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    importCaseId: uuid("import_case_id")
      .references(() => importCases.id, { onDelete: "cascade" })
      .notNull(),
    documentKey: varchar("document_key", { length: 240 }).notNull(),
    status: varchar("status", { length: 20 }).default("missing").notNull(),
    storageKey: text("storage_key"),
    originalFileName: varchar("original_file_name", { length: 255 }),
    mimeType: varchar("mime_type", { length: 100 }),
    fileSizeBytes: integer("file_size_bytes"),
    updatedByUserId: uuid("updated_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    caseDocumentUnique: unique("import_case_required_documents_case_key_unique").on(
      table.importCaseId,
      table.documentKey,
    ),
    idxCaseRequiredDocsCase: index("idx_import_case_required_documents_case").on(
      table.importCaseId,
    ),
  }),
);

export type ImportCaseRequiredDocumentRow = typeof importCaseRequiredDocuments.$inferSelect;
