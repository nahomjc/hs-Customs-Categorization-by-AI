import { NextRequest, NextResponse } from "next/server";
import { getSessionUserProfile } from "@/lib/auth/require-admin";
import { isStaffRole } from "@/lib/auth/roles";
import { getAuthUser } from "@/lib/auth/session";
import { notFoundResponse, unauthorizedResponse } from "@/lib/import-cases/api-helpers";
import { getImportCaseById, getTenantId, writeAuditLog } from "@/lib/import-cases/queries";
import {
  loadCaseChecklist,
  RequiredDocumentStorageMissingError,
  setChecklistStatus,
} from "@/lib/required-documents/store";
import { checklistStatusSchema } from "@/lib/required-documents/validation";

type RouteParams = { params: Promise<{ caseId: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const gate = await requireStaffCase();
  if (!gate.ok) return gate.response;
  const { caseId } = await params;
  const tenantId = getTenantId();
  const importCase = await getImportCaseById(caseId, tenantId);
  if (!importCase) return notFoundResponse("Import case not found");
  const checklist = await loadCaseChecklist(caseId, tenantId);
  return NextResponse.json(checklist);
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const gate = await requireStaffCase();
  if (!gate.ok) return gate.response;
  const { caseId } = await params;
  const tenantId = getTenantId();
  const importCase = await getImportCaseById(caseId, tenantId);
  if (!importCase) return notFoundResponse("Import case not found");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = checklistStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose received, not needed, or missing." }, { status: 400 });
  }
  const current = await loadCaseChecklist(caseId, tenantId);
  if (!current.storageAvailable) {
    return NextResponse.json(
      { error: "Required document tables are not in the database yet." },
      { status: 503 },
    );
  }
  if (!current.items.some((item) => item.documentKey === parsed.data.documentKey)) {
    return NextResponse.json({ error: "That document is not on this shipment." }, { status: 400 });
  }
  try {
    await setChecklistStatus({
      caseId,
      documentKey: parsed.data.documentKey,
      status: parsed.data.status,
      userId: gate.userId,
    });
  } catch (error) {
    if (error instanceof RequiredDocumentStorageMissingError) {
      return NextResponse.json(
        { error: "Required document tables are not in the database yet." },
        { status: 503 },
      );
    }
    console.error("[required documents] status failed", error);
    return NextResponse.json({ error: "Could not update the document." }, { status: 500 });
  }
  await writeAuditLog({
    tenantId,
    importCaseId: caseId,
    userId: gate.userId,
    entityType: "import_case_required_document",
    entityId: caseId,
    action: "required_document_status",
    newData: parsed.data,
  });
  return NextResponse.json(await loadCaseChecklist(caseId, tenantId));
}

async function requireStaffCase(): Promise<
  { ok: true; userId: string } | { ok: false; response: NextResponse }
> {
  const user = await getAuthUser();
  if (!user?.id) return { ok: false, response: unauthorizedResponse() };
  const session = await getSessionUserProfile();
  if (!isStaffRole(session?.profile?.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId: user.id };
}
