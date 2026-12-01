import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { hsDecisionMemory, importCases, users } from "@/db/schema";

export type DecisionMemoryListItem = {
  id: string;
  productKey: string;
  originalDescriptionSample: string;
  hsCode: string;
  approvalCount: number;
  lastApprovedAt: Date;
  approvedByName: string | null;
  sourceCaseNumber: string | null;
};

export async function listDecisionMemory(opts: {
  tenantId: string;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: DecisionMemoryListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(opts.page ?? 1, 1);
  const pageSize = Math.min(Math.max(opts.pageSize ?? 25, 1), 100);
  const filters = [eq(hsDecisionMemory.tenantId, opts.tenantId)];
  const q = opts.q?.trim();
  if (q) {
    const like = `%${q}%`;
    filters.push(
      or(
        ilike(hsDecisionMemory.productKey, like),
        ilike(hsDecisionMemory.originalDescriptionSample, like),
        ilike(hsDecisionMemory.hsCode, like),
      )!,
    );
  }
  const where = and(...filters);
  const [totalRow] = await db
    .select({ n: count() })
    .from(hsDecisionMemory)
    .where(where);
  const rows = await db
    .select({
      id: hsDecisionMemory.id,
      productKey: hsDecisionMemory.productKey,
      originalDescriptionSample: hsDecisionMemory.originalDescriptionSample,
      hsCode: hsDecisionMemory.hsCode,
      approvalCount: hsDecisionMemory.approvalCount,
      lastApprovedAt: hsDecisionMemory.lastApprovedAt,
      approvedByName: users.fullName,
      approvedByEmail: users.email,
      sourceCaseNumber: importCases.caseNumber,
    })
    .from(hsDecisionMemory)
    .leftJoin(users, eq(users.id, hsDecisionMemory.lastApprovedByUserId))
    .leftJoin(importCases, eq(importCases.id, hsDecisionMemory.sourceCaseId))
    .where(where)
    .orderBy(desc(hsDecisionMemory.lastApprovedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return {
    items: rows.map((r) => ({
      id: r.id,
      productKey: r.productKey,
      originalDescriptionSample: r.originalDescriptionSample,
      hsCode: r.hsCode,
      approvalCount: r.approvalCount,
      lastApprovedAt: r.lastApprovedAt,
      approvedByName: r.approvedByName || r.approvedByEmail || null,
      sourceCaseNumber: r.sourceCaseNumber,
    })),
    total: Number(totalRow?.n ?? 0),
    page,
    pageSize,
  };
}

export async function deleteDecisionMemory(opts: {
  tenantId: string;
  id: string;
}): Promise<boolean> {
  const deleted = await db
    .delete(hsDecisionMemory)
    .where(and(eq(hsDecisionMemory.id, opts.id), eq(hsDecisionMemory.tenantId, opts.tenantId)))
    .returning({ id: hsDecisionMemory.id });
  return deleted.length > 0;
}

