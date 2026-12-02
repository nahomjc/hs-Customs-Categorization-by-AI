import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classificationAccuracyMarks } from "@/db/schema";
import { isSchemaMissing } from "@/lib/import-taxes/schema-missing";
import { hsDigits } from "@/lib/hs-code-format";
import type { ProductClassifySource } from "@/lib/import-cases/classify-product-description";
import { channelFromClassifySource } from "./channels";
import { sameHsCode } from "./metrics";

export async function recordClassificationMark(input: {
  tenantId: string;
  productId: string;
  hsCode: string;
  source: ProductClassifySource;
  webUsed: boolean;
  /** Null when the word check did not run for this suggestion. */
  keywordWarning: boolean | null;
}): Promise<void> {
  try {
    const values = {
      tenantId: input.tenantId,
      productId: input.productId,
      firstSuggestedHsCode: hsDigits(input.hsCode) || input.hsCode.slice(0, 20),
      suggestionChannel: channelFromClassifySource(input.source, input.webUsed),
      keywordWarning: input.keywordWarning,
      keywordOverridden: null,
      classifiedAt: new Date(),
      updatedAt: new Date(),
    };
    await db
      .insert(classificationAccuracyMarks)
      .values(values)
      .onConflictDoUpdate({
        target: classificationAccuracyMarks.productId,
        set: {
          tenantId: values.tenantId,
          firstSuggestedHsCode: values.firstSuggestedHsCode,
          suggestionChannel: values.suggestionChannel,
          keywordWarning: values.keywordWarning,
          keywordOverridden: null,
          classifiedAt: values.classifiedAt,
          updatedAt: values.updatedAt,
        },
      });
  } catch (error) {
    if (isSchemaMissing(error)) return;
    console.warn(
      "[accuracy] could not store the suggestion record:",
      error instanceof Error ? error.message : error,
    );
  }
}

/** Remember whether a reviewer approved a code the word check had warned about. */
export async function recordApprovalMark(input: {
  productId: string;
  approvedHsCode: string;
}): Promise<void> {
  try {
    const [mark] = await db
      .select()
      .from(classificationAccuracyMarks)
      .where(eq(classificationAccuracyMarks.productId, input.productId))
      .limit(1);
    if (!mark || mark.keywordWarning == null) return;
    const overridden = mark.keywordWarning
      ? sameHsCode(mark.firstSuggestedHsCode, input.approvedHsCode)
      : false;
    await db
      .update(classificationAccuracyMarks)
      .set({ keywordOverridden: overridden, updatedAt: new Date() })
      .where(eq(classificationAccuracyMarks.productId, input.productId));
  } catch (error) {
    if (isSchemaMissing(error)) return;
    console.warn(
      "[accuracy] could not update the approval record:",
      error instanceof Error ? error.message : error,
    );
  }
}
