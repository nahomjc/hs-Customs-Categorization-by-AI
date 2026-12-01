/**
 * Save an approved HS code against the product name, so the next similar name
 * can be offered that code as a suggestion. Upserts on tenant + key + code.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { isDecisionMemoryEnabled, normalizeProductKey } from "./normalize";
import { db } from "@/db";
import { hsDecisionMemory } from "@/db/schema";
import {
  decisionRecordDraft,
  type RecordHsDecisionInput,
} from "./draft";
import {
  lookupDecisionMemory,
  type DecisionMemoryLookup,
  type DecisionMemoryRecord,
} from "./lookup";

export { decisionRecordDraft, type RecordHsDecisionInput } from "./draft";

export async function recordHsDecision(
  input: RecordHsDecisionInput,
): Promise<{ productKey: string } | null> {
  const draft = decisionRecordDraft(input);
  if (!draft) return null;
  const { productKey, hsCode } = draft;
  const now = new Date();

  const [existing] = await db
    .select({ id: hsDecisionMemory.id })
    .from(hsDecisionMemory)
    .where(
      and(
        eq(hsDecisionMemory.tenantId, input.tenantId),
        eq(hsDecisionMemory.productKey, productKey),
        eq(hsDecisionMemory.hsCode, hsCode),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(hsDecisionMemory)
      .set({
        approvalCount: sql`${hsDecisionMemory.approvalCount} + 1`,
        lastApprovedAt: now,
        lastApprovedByUserId: input.userId ?? null,
        sourceCaseId: input.caseId ?? null,
        updatedAt: now,
      })
      .where(eq(hsDecisionMemory.id, existing.id));
  } else {
    await db.insert(hsDecisionMemory).values({
      tenantId: input.tenantId,
      productKey,
      originalDescriptionSample: draft.originalDescriptionSample,
      hsCode,
      approvalCount: 1,
      lastApprovedAt: now,
      lastApprovedByUserId: input.userId ?? null,
      sourceCaseId: input.caseId ?? null,
    });
  }
  return { productKey };
}

const LOOKUP_POOL = 400;

export async function loadDecisionMemoryLookup(
  tenantId: string,
  description: string,
): Promise<DecisionMemoryLookup> {
  if (!isDecisionMemoryEnabled()) return { exact: null, fuzzy: [] };
  try {
    const key = normalizeProductKey(description);
    if (!key) return { exact: null, fuzzy: [] };
  
    const exactRows = await db
      .select()
      .from(hsDecisionMemory)
      .where(
        and(
          eq(hsDecisionMemory.tenantId, tenantId),
          eq(hsDecisionMemory.productKey, key),
        ),
      )
      .orderBy(desc(hsDecisionMemory.approvalCount));
  
    const recent = await db
      .select()
      .from(hsDecisionMemory)
      .where(eq(hsDecisionMemory.tenantId, tenantId))
      .orderBy(desc(hsDecisionMemory.lastApprovedAt))
      .limit(LOOKUP_POOL);
  
    const byId = new Map<string, DecisionMemoryRecord>();
    for (const row of [...exactRows, ...recent]) {
      byId.set(row.id, {
        id: row.id,
        productKey: row.productKey,
        originalDescriptionSample: row.originalDescriptionSample,
        hsCode: row.hsCode,
        approvalCount: row.approvalCount,
        lastApprovedAt: row.lastApprovedAt,
        lastApprovedByUserId: row.lastApprovedByUserId,
        sourceCaseId: row.sourceCaseId,
      });
    }
    return lookupDecisionMemory(description, [...byId.values()]);
  } catch (error) {
    console.warn(
      "[HS decision memory] could not load:",
      error instanceof Error ? error.message : error,
    );
    return { exact: null, fuzzy: [] };
  }
}
