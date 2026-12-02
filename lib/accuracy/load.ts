import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  classificationAccuracyMarks,
  hsCodeCandidates,
  importCases,
  importProducts,
  productClassifications,
  vddReferenceRecords,
} from "@/db/schema";
import { toDateKey } from "@/lib/dashboard-analytics-utils";
import { asNumber } from "@/lib/import-taxes/money";
import { isSchemaMissing } from "@/lib/import-taxes/schema-missing";
import { classifyPriceRisk } from "@/lib/import-taxes/estimate";
import { loadMatchedAssessedPrices, loadTaxSettings } from "@/lib/import-taxes/store";
import {
  channelFromEvidence,
  isSuggestionChannel,
  keywordFromEvidence,
  type SuggestionChannel,
} from "./channels";
import { inDateRange, summarizeAccuracy, type AccuracyFact, type AccuracySummary } from "./metrics";

export type AccuracyDashboardData = {
  summary: AccuracySummary;
  reviewBacklog: number;
  needsCloserLook: number;
  /** Null when customs price tables are not available. */
  priceRiskWarnings: number | null;
  priceRiskCompared: number | null;
  priceRiskThresholdPercent: number;
  /** Earliest day a source was stored. Null when none of the rows in range have one. */
  sourceTrackedFrom: string | null;
  /** Earliest day a word-check result was stored. */
  keywordTrackedFrom: string | null;
};

const EMPTY_SUMMARY: AccuracySummary = summarizeAccuracy([]);

export async function loadAccuracyDashboard(
  tenantId: string,
  fromKey: string,
  toKey: string,
): Promise<AccuracyDashboardData> {
  const settings = await loadTaxSettings(tenantId);
  const threshold = settings.applied.policy.priceRiskThresholdPercent;
  const priceAvailable = await customsPricesAvailable();

  let rows: ClassifiedRow[] = [];
  try {
    rows = await db
      .select({
        productId: importProducts.id,
        unitPrice: importProducts.unitPrice,
        unit: importProducts.unitOfMeasure,
        classifiedAt: productClassifications.createdAt,
        isFinal: productClassifications.isFinal,
        classificationStatus: productClassifications.status,
        approvedHs: productClassifications.hsCode,
        firstHs: hsCodeCandidates.hsCode,
        evidence: hsCodeCandidates.classificationEvidence,
      })
      .from(productClassifications)
      .innerJoin(importProducts, eq(importProducts.id, productClassifications.productId))
      .innerJoin(importCases, eq(importCases.id, importProducts.importCaseId))
      .leftJoin(
        hsCodeCandidates,
        and(
          eq(hsCodeCandidates.productId, productClassifications.productId),
          eq(hsCodeCandidates.rank, 1),
        ),
      )
      .where(
        and(
          eq(importCases.tenantId, tenantId),
          sql`${productClassifications.createdAt} >= ${fromKey}::date`,
          sql`${productClassifications.createdAt} < (${toKey}::date + 1)`,
        ),
      );
  } catch (error) {
    if (!isSchemaMissing(error)) throw error;
    return emptyDashboard(threshold);
  }

  const uniqueRows = dedupeRows(rows);
  const marks = await loadMarks(uniqueRows.map((row) => row.productId));
  const facts: AccuracyFact[] = uniqueRows.map((row) => toFact(row, marks.get(row.productId)));
  const summary = summarizeAccuracy(facts);

  const [backlog, prices] = await Promise.all([
    loadBacklog(tenantId),
    priceAvailable
      ? loadMatchedAssessedPrices(uniqueRows.map((row) => row.productId))
      : Promise.resolve(null),
  ]);

  let warnings = 0;
  let compared = 0;
  if (prices) {
    for (const row of uniqueRows) {
      const match = prices.get(row.productId);
      const status = classifyPriceRisk({
        invoiceUnitPrice: asNumber(row.unitPrice),
        assessedUnitPrice: match?.assessedUnitPrice ?? null,
        invoiceUnit: row.unit,
        assessedUnit: match?.unit ?? null,
        thresholdPercent: threshold,
      });
      if (status === "warning" || status === "within_threshold") compared += 1;
      if (status === "warning") warnings += 1;
    }
  }

  return {
    summary,
    reviewBacklog: backlog.open,
    needsCloserLook: backlog.closer,
    priceRiskWarnings: prices ? warnings : null,
    priceRiskCompared: prices ? compared : null,
    priceRiskThresholdPercent: threshold,
    sourceTrackedFrom: earliest(facts, (fact) => fact.channel != null || fact.firstHs != null),
    keywordTrackedFrom: earliest(facts, (fact) => fact.keywordWarning != null),
  };
}

function emptyDashboard(threshold: number): AccuracyDashboardData {
  return {
    summary: EMPTY_SUMMARY,
    reviewBacklog: 0,
    needsCloserLook: 0,
    priceRiskWarnings: null,
    priceRiskCompared: null,
    priceRiskThresholdPercent: threshold,
    sourceTrackedFrom: null,
    keywordTrackedFrom: null,
  };
}

type ClassifiedRow = {
  productId: string;
  unitPrice: string | null;
  unit: string | null;
  classifiedAt: Date;
  isFinal: boolean;
  classificationStatus: string;
  approvedHs: string;
  firstHs: string | null;
  evidence: unknown;
};

type MarkRow = {
  firstSuggestedHsCode: string | null;
  suggestionChannel: string | null;
  keywordWarning: boolean | null;
  keywordOverridden: boolean | null;
};

function dedupeRows(rows: ClassifiedRow[]): ClassifiedRow[] {
  const byId = new Map<string, ClassifiedRow>();
  for (const row of rows) {
    const previous = byId.get(row.productId);
    if (!previous || (row.isFinal && !previous.isFinal)) byId.set(row.productId, row);
  }
  return [...byId.values()];
}

function toFact(row: ClassifiedRow, mark: MarkRow | undefined): AccuracyFact {
  const approved = row.isFinal || row.classificationStatus === "approved";
  const markedChannel = isSuggestionChannel(mark?.suggestionChannel)
    ? mark?.suggestionChannel
    : null;
  const channel: SuggestionChannel | null =
    markedChannel ?? channelFromEvidence(row.evidence);
  const firstHs = mark?.firstSuggestedHsCode || row.firstHs;
  return {
    productId: row.productId,
    classifiedAt: toDateKey(row.classifiedAt),
    approved,
    firstHs: firstHs || null,
    approvedHs: approved ? row.approvedHs : null,
    channel,
    keywordWarning: mark?.keywordWarning ?? keywordFromEvidence(row.evidence),
    keywordOverridden: mark?.keywordOverridden ?? null,
  };
}

async function loadMarks(productIds: string[]): Promise<Map<string, MarkRow>> {
  const found = new Map<string, MarkRow>();
  if (productIds.length === 0) return found;
  try {
    const rows = await db
      .select({
        productId: classificationAccuracyMarks.productId,
        firstSuggestedHsCode: classificationAccuracyMarks.firstSuggestedHsCode,
        suggestionChannel: classificationAccuracyMarks.suggestionChannel,
        keywordWarning: classificationAccuracyMarks.keywordWarning,
        keywordOverridden: classificationAccuracyMarks.keywordOverridden,
      })
      .from(classificationAccuracyMarks)
      .where(inArray(classificationAccuracyMarks.productId, productIds));
    for (const row of rows) found.set(row.productId, row);
  } catch (error) {
    if (!isSchemaMissing(error)) throw error;
  }
  return found;
}

async function loadBacklog(tenantId: string): Promise<{ open: number; closer: number }> {
  try {
    const [openRow] = await db
      .select({ count: sql<number>`count(distinct ${productClassifications.productId})::int` })
      .from(productClassifications)
      .innerJoin(importProducts, eq(importProducts.id, productClassifications.productId))
      .innerJoin(importCases, eq(importCases.id, importProducts.importCaseId))
      .where(and(eq(importCases.tenantId, tenantId), eq(productClassifications.isFinal, false)));
    const [closerRow] = await db
      .select({ count: sql<number>`count(distinct ${productClassifications.productId})::int` })
      .from(productClassifications)
      .innerJoin(importProducts, eq(importProducts.id, productClassifications.productId))
      .innerJoin(importCases, eq(importCases.id, importProducts.importCaseId))
      .where(
        and(
          eq(importCases.tenantId, tenantId),
          eq(productClassifications.isFinal, false),
          sql`(
            ${productClassifications.status} = 'needs_review'
            OR ${importProducts.status} = 'needs_expert_review'
          )`,
        ),
      );
    return { open: openRow?.count ?? 0, closer: closerRow?.count ?? 0 };
  } catch (error) {
    if (isSchemaMissing(error)) return { open: 0, closer: 0 };
    throw error;
  }
}

async function customsPricesAvailable(): Promise<boolean> {
  try {
    await db.select({ id: vddReferenceRecords.id }).from(vddReferenceRecords).limit(1);
    return true;
  } catch (error) {
    if (isSchemaMissing(error)) return false;
    throw error;
  }
}

function earliest(facts: AccuracyFact[], keep: (fact: AccuracyFact) => boolean): string | null {
  let best: string | null = null;
  for (const fact of facts) {
    if (!keep(fact)) continue;
    if (!inDateRange(fact.classifiedAt, "0000-01-01", "9999-12-31")) continue;
    if (best == null || fact.classifiedAt < best) best = fact.classifiedAt;
  }
  return best;
}
