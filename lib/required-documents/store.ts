import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  importCaseRequiredDocuments,
  importProducts,
  productClassifications,
  requiredDocumentRules,
} from "@/db/schema";
import { isSchemaMissing } from "@/lib/import-taxes/schema-missing";
import { isStorageConfigured } from "@/lib/storage/r2";
import { BASE_SHIPMENT_DOCUMENTS, type DocumentRuleInput } from "./defaults";
import {
  buildShipmentChecklist,
  type ChecklistItem,
  type ChecklistRule,
  type ChecklistStatus,
} from "./match";

export class RequiredDocumentStorageMissingError extends Error {
  constructor() {
    super("Required document tables are not in the database yet.");
    this.name = "RequiredDocumentStorageMissingError";
  }
}

export class FileStorageUnconfiguredError extends Error {
  constructor() {
    super("File storage is not set up. You can still mark the document received, not needed, or missing.");
    this.name = "FileStorageUnconfiguredError";
  }
}

export type RequiredDocumentSettings = {
  storageAvailable: boolean;
  rules: DocumentRuleInput[];
};

export type CaseChecklist = {
  storageAvailable: boolean;
  storageConfigured: boolean;
  items: ChecklistItem[];
};

export async function loadRequiredDocumentSettings(
  tenantId: string,
): Promise<RequiredDocumentSettings> {
  try {
    await ensureBaseDocuments(tenantId);
    const rows = await db
      .select()
      .from(requiredDocumentRules)
      .where(eq(requiredDocumentRules.tenantId, tenantId))
      .orderBy(asc(requiredDocumentRules.sortOrder), asc(requiredDocumentRules.documentName));
    return {
      storageAvailable: true,
      rules: rows.map((row) => ({
        scope: row.scope as DocumentRuleInput["scope"],
        hsKey: row.hsKey ?? "",
        documentName: row.documentName,
        issuingAuthority: row.issuingAuthority ?? "",
        note: row.note ?? "",
      })),
    };
  } catch (error) {
    if (isSchemaMissing(error)) return { storageAvailable: false, rules: [] };
    throw error;
  }
}

export async function saveRequiredDocumentSettings(input: {
  tenantId: string;
  rules: DocumentRuleInput[];
}): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(requiredDocumentRules)
        .where(eq(requiredDocumentRules.tenantId, input.tenantId));
      if (input.rules.length === 0) return;
      await tx.insert(requiredDocumentRules).values(
        input.rules.map((rule, index) => ({
          tenantId: input.tenantId,
          scope: rule.scope,
          hsKey: rule.scope === "base" ? null : rule.hsKey,
          documentName: rule.documentName,
          issuingAuthority: rule.issuingAuthority.trim() || null,
          note: rule.note.trim() || null,
          sortOrder: index,
          updatedAt: new Date(),
        })),
      );
    });
  } catch (error) {
    if (isSchemaMissing(error)) throw new RequiredDocumentStorageMissingError();
    throw error;
  }
}

export async function loadCaseChecklist(caseId: string, tenantId: string): Promise<CaseChecklist> {
  const storageConfigured = isStorageConfigured();
  try {
    await ensureBaseDocuments(tenantId);
    const [rules, products, saved] = await Promise.all([
      db
        .select()
        .from(requiredDocumentRules)
        .where(eq(requiredDocumentRules.tenantId, tenantId))
        .orderBy(asc(requiredDocumentRules.sortOrder)),
      db
        .select({
          id: importProducts.id,
          sequence: importProducts.productSequence,
          name: importProducts.productName,
          raw: importProducts.rawDescription,
          hsCode: productClassifications.hsCode,
        })
        .from(importProducts)
        .leftJoin(
          productClassifications,
          eq(productClassifications.productId, importProducts.id),
        )
        .where(eq(importProducts.importCaseId, caseId))
        .orderBy(asc(importProducts.productSequence), desc(productClassifications.isFinal)),
      db
        .select()
        .from(importCaseRequiredDocuments)
        .where(eq(importCaseRequiredDocuments.importCaseId, caseId)),
    ]);
    const items = buildShipmentChecklist({
      rules: rules.map(toChecklistRule),
      products: dedupeProducts(products).map((product) => ({
        id: product.id,
        label: productLabel(product.name, product.raw, product.sequence),
        hsCode: product.hsCode,
      })),
      statuses: saved.map((row) => ({
        documentKey: row.documentKey,
        status: isStatus(row.status) ? row.status : "missing",
        fileName: row.originalFileName,
      })),
    });
    return { storageAvailable: true, storageConfigured, items };
  } catch (error) {
    if (isSchemaMissing(error)) {
      return { storageAvailable: false, storageConfigured, items: [] };
    }
    throw error;
  }
}

export async function setChecklistStatus(input: {
  caseId: string;
  documentKey: string;
  status: ChecklistStatus;
  userId: string;
}): Promise<void> {
  try {
    await db
      .insert(importCaseRequiredDocuments)
      .values({
        importCaseId: input.caseId,
        documentKey: input.documentKey,
        status: input.status,
        updatedByUserId: input.userId,
      })
      .onConflictDoUpdate({
        target: [
          importCaseRequiredDocuments.importCaseId,
          importCaseRequiredDocuments.documentKey,
        ],
        set: {
          status: input.status,
          updatedByUserId: input.userId,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    if (isSchemaMissing(error)) throw new RequiredDocumentStorageMissingError();
    throw error;
  }
}

export async function saveChecklistFile(input: {
  caseId: string;
  documentKey: string;
  userId: string;
  storageKey: string;
  fileName: string;
  mimeType: string | null;
  fileSizeBytes: number;
}): Promise<void> {
  try {
    await db
      .insert(importCaseRequiredDocuments)
      .values({
        importCaseId: input.caseId,
        documentKey: input.documentKey,
        status: "received",
        storageKey: input.storageKey,
        originalFileName: input.fileName,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        updatedByUserId: input.userId,
      })
      .onConflictDoUpdate({
        target: [
          importCaseRequiredDocuments.importCaseId,
          importCaseRequiredDocuments.documentKey,
        ],
        set: {
          status: "received",
          storageKey: input.storageKey,
          originalFileName: input.fileName,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
          updatedByUserId: input.userId,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    if (isSchemaMissing(error)) throw new RequiredDocumentStorageMissingError();
    throw error;
  }
}

export async function getChecklistFile(caseId: string, documentKey: string) {
  try {
    const [row] = await db
      .select()
      .from(importCaseRequiredDocuments)
      .where(
        and(
          eq(importCaseRequiredDocuments.importCaseId, caseId),
          eq(importCaseRequiredDocuments.documentKey, documentKey),
        ),
      )
      .limit(1);
    return row ?? null;
  } catch (error) {
    if (isSchemaMissing(error)) return null;
    throw error;
  }
}

async function ensureBaseDocuments(tenantId: string): Promise<void> {
  const existing = await db
    .select({ id: requiredDocumentRules.id })
    .from(requiredDocumentRules)
    .where(eq(requiredDocumentRules.tenantId, tenantId))
    .limit(1);
  if (existing.length > 0) return;
  try {
    await db.insert(requiredDocumentRules).values(
      BASE_SHIPMENT_DOCUMENTS.map((name, index) => ({
        tenantId,
        scope: "base",
        hsKey: null,
        documentName: name,
        sortOrder: index,
      })),
    );
  } catch (error) {
    if (isUniqueViolation(error)) return;
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as { code?: unknown; cause?: unknown };
    if (record.code === "23505") return true;
    current = record.cause;
  }
  return false;
}

function dedupeProducts<T extends { id: string }>(products: T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const product of products) {
    if (seen.has(product.id)) continue;
    seen.add(product.id);
    unique.push(product);
  }
  return unique;
}

function toChecklistRule(row: typeof requiredDocumentRules.$inferSelect): ChecklistRule {
  return {
    scope: row.scope as ChecklistRule["scope"],
    hsKey: row.hsKey,
    documentName: row.documentName,
    issuingAuthority: row.issuingAuthority,
    note: row.note,
    sortOrder: row.sortOrder,
  };
}

function productLabel(name: string | null, raw: string, sequence: number): string {
  const text = (name ?? "").trim() || raw.trim();
  if (!text) return `Item ${sequence}`;
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}

function isStatus(value: string): value is ChecklistStatus {
  return value === "missing" || value === "received" || value === "not_needed";
}
