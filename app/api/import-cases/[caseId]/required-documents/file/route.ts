import { NextRequest, NextResponse } from "next/server";
import { v4 as uuid } from "uuid";
import { getSessionUserProfile } from "@/lib/auth/require-admin";
import { isStaffRole } from "@/lib/auth/roles";
import { getAuthUser } from "@/lib/auth/session";
import { notFoundResponse, unauthorizedResponse } from "@/lib/import-cases/api-helpers";
import { getImportCaseById, getTenantId, writeAuditLog } from "@/lib/import-cases/queries";
import {
  FileStorageUnconfiguredError,
  getChecklistFile,
  loadCaseChecklist,
  RequiredDocumentStorageMissingError,
  saveChecklistFile,
} from "@/lib/required-documents/store";
import { downloadObject, isStorageConfigured, removeObject, uploadObject } from "@/lib/storage/r2";

type RouteParams = { params: Promise<{ caseId: string }> };

const ALLOWED_EXTENSIONS = new Set(["pdf", "docx", "xlsx", "xls", "csv", "png", "jpg", "jpeg"]);
const MAX_BYTES = 15 * 1024 * 1024;

export async function GET(request: NextRequest, { params }: RouteParams) {
  const gate = await requireStaffCase();
  if (!gate.ok) return gate.response;
  const { caseId } = await params;
  const tenantId = getTenantId();
  const importCase = await getImportCaseById(caseId, tenantId);
  if (!importCase) return notFoundResponse("Import case not found");
  const documentKey = request.nextUrl.searchParams.get("documentKey")?.trim() ?? "";
  if (!documentKey) {
    return NextResponse.json({ error: "Missing document." }, { status: 400 });
  }
  const row = await getChecklistFile(caseId, documentKey);
  if (!row?.storageKey) return notFoundResponse("No file stored for this document.");
  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "File storage is not set up." },
      { status: 503 },
    );
  }
  try {
    const buffer = await downloadObject(row.storageKey);
    const filename = (row.originalFileName ?? "document").replace(/["\r\n]/g, "");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": row.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("[required documents] download failed", error);
    return NextResponse.json({ error: "Could not download the file." }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const gate = await requireStaffCase();
  if (!gate.ok) return gate.response;
  const { caseId } = await params;
  const tenantId = getTenantId();
  const importCase = await getImportCaseById(caseId, tenantId);
  if (!importCase) return notFoundResponse("Import case not found");
  if (!isStorageConfigured()) {
    return NextResponse.json({ error: new FileStorageUnconfiguredError().message }, { status: 503 });
  }

  const form = await request.formData();
  const file = form.get("file");
  const documentKey = String(form.get("documentKey") ?? "").trim();
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!documentKey) {
    return NextResponse.json({ error: "Missing document." }, { status: 400 });
  }
  const current = await loadCaseChecklist(caseId, tenantId);
  if (!current.storageAvailable) {
    return NextResponse.json(
      { error: "Required document tables are not in the database yet." },
      { status: 503 },
    );
  }
  if (!current.items.some((item) => item.documentKey === documentKey)) {
    return NextResponse.json({ error: "That document is not on this shipment." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File is larger than 15 MB." }, { status: 400 });
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return NextResponse.json({ error: "Use a PDF, Word, Excel, CSV, or image file." }, { status: 400 });
  }

  const safeKey = documentKey.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document";
  const storageKey = `${tenantId}/import-cases/${caseId}/required/${safeKey}/${uuid()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    await uploadObject(storageKey, buffer, file.type || "application/octet-stream");
    await saveChecklistFile({
      caseId,
      documentKey,
      userId: gate.userId,
      storageKey,
      fileName: file.name,
      mimeType: file.type || null,
      fileSizeBytes: file.size,
    });
  } catch (error) {
    try {
      await removeObject(storageKey);
    } catch {
      // The upload may not have landed.
    }
    if (error instanceof RequiredDocumentStorageMissingError) {
      return NextResponse.json(
        { error: "Required document tables are not in the database yet." },
        { status: 503 },
      );
    }
    console.error("[required documents] upload failed", error);
    return NextResponse.json({ error: "Could not store the file." }, { status: 500 });
  }

  await writeAuditLog({
    tenantId,
    importCaseId: caseId,
    userId: gate.userId,
    entityType: "import_case_required_document",
    entityId: caseId,
    action: "required_document_uploaded",
    newData: { documentKey, fileName: file.name },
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
