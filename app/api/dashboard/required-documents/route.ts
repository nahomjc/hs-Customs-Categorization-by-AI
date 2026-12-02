import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guard";
import { getTenantId, writeAuditLog } from "@/lib/import-cases/queries";
import {
  loadRequiredDocumentSettings,
  RequiredDocumentStorageMissingError,
  saveRequiredDocumentSettings,
} from "@/lib/required-documents/store";
import {
  duplicateRuleError,
  normalizeRule,
  saveRequiredDocumentsSchema,
} from "@/lib/required-documents/validation";
import type { DocumentRuleInput } from "@/lib/required-documents/defaults";

export async function GET() {
  const admin = await requirePermission("settings.required_documents.view");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  const settings = await loadRequiredDocumentSettings(getTenantId());
  return NextResponse.json(settings);
}

export async function PUT(request: NextRequest) {
  const admin = await requirePermission("settings.required_documents.edit");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = saveRequiredDocumentsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the document names and try again." }, { status: 400 });
  }
  const rules: DocumentRuleInput[] = [];
  for (const row of parsed.data.rules) {
    const normalized = normalizeRule(row);
    if (typeof normalized === "string") {
      return NextResponse.json({ error: normalized }, { status: 400 });
    }
    rules.push(normalized);
  }
  const duplicate = duplicateRuleError(rules);
  if (duplicate) return NextResponse.json({ error: duplicate }, { status: 400 });

  const tenantId = getTenantId();
  try {
    await saveRequiredDocumentSettings({ tenantId, rules });
  } catch (error) {
    if (error instanceof RequiredDocumentStorageMissingError) {
      return NextResponse.json(
        { error: "Required document tables are not in the database yet." },
        { status: 503 },
      );
    }
    console.error("[required documents] save failed", error);
    return NextResponse.json({ error: "Could not save required documents." }, { status: 500 });
  }
  await writeAuditLog({
    tenantId,
    userId: admin.session.authUser.id,
    entityType: "required_document_rules",
    entityId: tenantId,
    action: "required_documents_saved",
    newData: { count: rules.length },
  });
  const settings = await loadRequiredDocumentSettings(tenantId);
  return NextResponse.json(settings);
}
