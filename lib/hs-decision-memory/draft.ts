/**
 * Pure check: should this approval be remembered, and what would be stored?
 */
import { isCatchAllHsCode } from "@/lib/hs-catch-all";
import { isDecisionMemoryEnabled, normalizeProductKey } from "./normalize";

export type RecordHsDecisionInput = {
  tenantId: string;
  description: string;
  hsCode: string;
  userId?: string | null;
  caseId?: string | null;
};

/** What would be written for this approval (no database). Null = skip. */
export function decisionRecordDraft(input: RecordHsDecisionInput): {
  productKey: string;
  hsCode: string;
  originalDescriptionSample: string;
  approvalCount: number;
} | null {
  if (!isDecisionMemoryEnabled()) return null;
  const productKey = normalizeProductKey(input.description);
  if (!productKey) return null;
  const hsCode = (input.hsCode ?? "").trim();
  if (!hsCode || isCatchAllHsCode(hsCode)) return null;
  return {
    productKey,
    hsCode,
    originalDescriptionSample: input.description.trim().slice(0, 500),
    approvalCount: 1,
  };
}