"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DashButton,
  DashCard,
  DashCardHeader,
  DashTable,
  DashTableBusy,
  DashTableHead,
  DashTableHeaderRow,
  DashTbody,
  DashTd,
  DashTh,
  DashTr,
  StatusBadge,
  dashSelectClass,
} from "@/components/dashboard/ui";
import { MapColumnsDialog } from "@/components/dashboard/import-case/MapColumnsDialog";
import { ShipmentDocumentsSection } from "@/components/dashboard/import-case/ShipmentDocumentsSection";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  type DocumentType,
} from "@/lib/import-cases/constants";
import type { ImportCaseDocumentRow } from "@/db/schema/importCaseDocuments";
import { formatBytes } from "@/lib/formatBytes";
import { useSyncServerProp } from "@/lib/import-cases/use-sync-server-prop";

type DocumentsTabProps = {
  caseId: string;
  initialDocuments: ImportCaseDocumentRow[];
};

const ACCEPTED_FILES =
  ".pdf,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg,application/pdf";

const EXTRACTION_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  completed: "Extracted",
  failed: "Failed",
  reviewed: "Reviewed",
  needs_mapping: "Needs mapping",
};

/** Invoice / packing list spreadsheets can have their columns mapped. */
function canMapColumns(doc: ImportCaseDocumentRow): boolean {
  const ext = doc.originalFileName.split(".").pop()?.toLowerCase() ?? "";
  return (
    (doc.documentType === "commercial_invoice" ||
      doc.documentType === "proforma_invoice" ||
      doc.documentType === "packing_list") &&
    (ext === "xlsx" || ext === "xls" || ext === "csv")
  );
}

/** Why the last extraction failed (saved by the import), if known. */
function extractionErrorOf(doc: ImportCaseDocumentRow): string | null {
  const data = doc.extractedData;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const err = (data as Record<string, unknown>).extractionError;
    if (typeof err === "string" && err) return err;
  }
  return null;
}

const REQUIRED_TYPES: DocumentType[] = [
  "commercial_invoice",
  "packing_list",
];

const SAMPLE_TEMPLATES: Partial<
  Record<DocumentType, { href: string; fileName: string; label: string }>
> = {
  commercial_invoice: {
    href: "/samples/commercial-invoice-sample.csv",
    fileName: "commercial-invoice-sample.csv",
    label: "Commercial invoice sample (CSV)",
  },
  packing_list: {
    href: "/samples/packing-list-sample.csv",
    fileName: "packing-list-sample.csv",
    label: "Packing list sample (CSV)",
  },
};

export function DocumentsTab({
  caseId,
  initialDocuments,
}: DocumentsTabProps) {
  const router = useRouter();
  const [documents, setDocuments] = useState(initialDocuments);
  useSyncServerProp(initialDocuments, setDocuments);
  const [uploadType, setUploadType] = useState<DocumentType>("commercial_invoice");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [docPendingDelete, setDocPendingDelete] =
    useState<ImportCaseDocumentRow | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [mappingDocId, setMappingDocId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sampleTemplate = SAMPLE_TEMPLATES[uploadType];

  const invoiceDocs = useMemo(
    () => documents.filter((d) => d.documentType === "commercial_invoice"),
    [documents],
  );
  const packingDocs = useMemo(
    () => documents.filter((d) => d.documentType === "packing_list"),
    [documents],
  );
  const requiredComplete = invoiceDocs.length > 0 && packingDocs.length > 0;
  const deleteBusy = deletingId !== null;

  async function refreshDocuments() {
    const res = await fetch(`/api/import-cases/${caseId}/documents`);
    if (!res.ok) return;
    const data = (await res.json()) as { documents: ImportCaseDocumentRow[] };
    setDocuments(data.documents);
    router.refresh();
  }

  async function handleUpload(file: File) {
    setLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("documentType", uploadType);
      const res = await fetch(`/api/import-cases/${caseId}/documents`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        error?: string;
        document?: { id: string };
        extraction?: {
          lineCount: number;
          extractionStatus: string;
          error?: string;
          needsMapping?: boolean;
          warnings?: string[];
        };
      };
      if (!res.ok) throw new Error(data.error ?? "Upload failed");

      if (data.extraction?.needsMapping) {
        toast.info("Uploaded - please check which column is which");
      } else if (data.extraction?.extractionStatus === "completed") {
        toast.success(
          `Document uploaded — ${data.extraction.lineCount} line(s) extracted`,
        );
        if (data.extraction.warnings?.length) {
          toast.message(data.extraction.warnings[0]);
        }
      } else if (data.extraction?.error) {
        toast.error(`Uploaded but extraction failed: ${data.extraction.error}`);
      } else {
        toast.success("Document uploaded");
      }
      setUploadOpen(false);
      await refreshDocuments();
      if (data.extraction?.needsMapping && data.document?.id) {
        setMappingDocId(data.document.id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleExtract(documentId: string) {
    setExtractingId(documentId);
    try {
      const res = await fetch(
        `/api/import-cases/${caseId}/documents/${documentId}/extract`,
        { method: "POST" },
      );
      const data = (await res.json()) as {
        error?: string;
        extraction?: {
          lineCount: number;
          extractionStatus: string;
          error?: string;
          needsMapping?: boolean;
        };
      };
      if (!res.ok) throw new Error(data.error ?? "Extraction failed");

      if (data.extraction?.needsMapping) {
        toast.info("Please check which column is which");
        setMappingDocId(documentId);
      } else if (data.extraction?.extractionStatus === "completed") {
        toast.success(`Extracted ${data.extraction.lineCount} line(s)`);
      } else {
        toast.error(data.extraction?.error ?? "Extraction failed");
      }
      await refreshDocuments();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Extraction failed");
    } finally {
      setExtractingId(null);
    }
  }

  async function confirmDelete() {
    if (!docPendingDelete) return;
    const doc = docPendingDelete;
    setDeletingId(doc.id);
    try {
      const res = await fetch(
        `/api/import-cases/${caseId}/documents/${doc.id}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Delete failed");
      toast.success("Document deleted");
      setDocPendingDelete(null);
      await refreshDocuments();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  }

  function openUpload(type: DocumentType) {
    setUploadType(type);
    setUploadOpen(true);
  }

  function onFileSelected(file: File | undefined) {
    if (file) void handleUpload(file);
  }

  return (
    <>
      <DashCard>
        <DashCardHeader
          title="Case documents"
          action={
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                requiredComplete
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {requiredComplete
                ? "Required docs complete"
                : "2 documents required"}
            </span>
          }
        />

        <section className="space-y-3 px-5 py-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Required documents
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a commercial invoice and packing list to continue the
              workflow.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <RequiredDocumentSlot
              type="commercial_invoice"
              documents={invoiceDocs}
              loading={loading && uploadType === "commercial_invoice"}
              extractingId={extractingId}
              deletingId={deletingId}
              onUpload={() => openUpload("commercial_invoice")}
              onExtract={handleExtract}
              onMapColumns={setMappingDocId}
              onDelete={setDocPendingDelete}
            />
            <RequiredDocumentSlot
              type="packing_list"
              documents={packingDocs}
              loading={loading && uploadType === "packing_list"}
              extractingId={extractingId}
              deletingId={deletingId}
              onUpload={() => openUpload("packing_list")}
              onExtract={handleExtract}
              onMapColumns={setMappingDocId}
              onDelete={setDocPendingDelete}
            />
          </div>
        </section>

        <section className="space-y-4 border-t border-slate-100 px-5 py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Upload file</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Lines are extracted automatically after upload. Supported: PDF,
                Word, Excel, CSV, and images.
              </p>
            </div>
            <DashButton
              type="button"
              variant="primary"
              disabled={loading}
              onClick={() => openUpload(uploadType)}
            >
              {loading ? "Uploading…" : "Upload document"}
            </DashButton>
          </div>
        </section>

        {documents.length > 0 ? (
          <section className="border-t border-slate-100">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Uploaded files
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {documents.length} document{documents.length === 1 ? "" : "s"} on
                this case
              </p>
            </div>
            <DashTableBusy
              busy={loading || extractingId != null || deletingId != null}
              label={
                extractingId
                  ? "Extracting lines…"
                  : deletingId
                    ? "Removing document…"
                    : "Uploading…"
              }
            >
            <DashTable tableClassName="min-w-[640px]">
              <DashTableHead>
                <DashTableHeaderRow>
                  <DashTh>File</DashTh>
                  <DashTh>Type</DashTh>
                  <DashTh>Status</DashTh>
                  <DashTh>Extraction</DashTh>
                  <DashTh align="right">Actions</DashTh>
                </DashTableHeaderRow>
              </DashTableHead>
              <DashTbody>
                {documents.map((doc) => (
                  <DocumentRow
                    key={doc.id}
                    doc={doc}
                    extractingId={extractingId}
                    deletingId={deletingId}
                    onExtract={handleExtract}
                    onMapColumns={setMappingDocId}
                    onDelete={setDocPendingDelete}
                  />
                ))}
              </DashTbody>
            </DashTable>
            </DashTableBusy>
          </section>
        ) : null}
      </DashCard>

      <ShipmentDocumentsSection caseId={caseId} />

      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!loading) {
            setUploadOpen(open);
            setDragActive(false);
          }
        }}
      >
        <DialogContent
          showClose={!loading}
          className="max-w-lg"
          onPointerDownOutside={(e) => {
            if (loading) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (loading) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Upload document</DialogTitle>
            <DialogDescription>
              Choose the document type, optionally download a sample template,
              then drop or browse for your file.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="upload-document-type"
                className="text-xs font-medium text-slate-600"
              >
                Document type
              </label>
              <select
                id="upload-document-type"
                value={uploadType}
                disabled={loading}
                onChange={(e) => setUploadType(e.target.value as DocumentType)}
                className={`w-full ${dashSelectClass}`}
              >
                {DOCUMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {DOCUMENT_TYPE_LABELS[type]}
                    {REQUIRED_TYPES.includes(type) ? " *" : ""}
                  </option>
                ))}
              </select>
            </div>

            {sampleTemplate ? (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
                <p className="text-xs font-semibold text-indigo-900">
                  Sample template
                </p>
                <p className="mt-0.5 text-xs text-indigo-800/80">
                  Download a ready-to-edit CSV for{" "}
                  {DOCUMENT_TYPE_LABELS[uploadType].toLowerCase()}, then upload
                  it here to try the workflow.
                </p>
                <a
                  href={sampleTemplate.href}
                  download={sampleTemplate.fileName}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                >
                  <DownloadIcon />
                  {sampleTemplate.label}
                </a>
              </div>
            ) : null}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!loading) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (!loading) onFileSelected(e.dataTransfer.files[0]);
              }}
              className={`rounded-2xl border-2 border-dashed transition-colors ${
                dragActive
                  ? "border-indigo-400 bg-indigo-50/50"
                  : "border-slate-200 bg-slate-50/40"
              }`}
            >
              <div className="flex flex-col items-center justify-center px-6 py-7 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-600">
                  <UploadIcon />
                </div>
                <p className="text-sm font-medium text-slate-800">
                  {dragActive
                    ? "Drop file to upload"
                    : "Drag and drop a file here"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Uploading as{" "}
                  <span className="font-medium text-slate-700">
                    {DOCUMENT_TYPE_LABELS[uploadType]}
                  </span>
                </p>
                <DashButton
                  type="button"
                  variant="secondary"
                  className="mt-4"
                  disabled={loading}
                  onClick={() => fileRef.current?.click()}
                >
                  {loading ? "Uploading…" : "Browse files"}
                </DashButton>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept={ACCEPTED_FILES}
              onChange={(e) => onFileSelected(e.target.files?.[0])}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <DashButton
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => setUploadOpen(false)}
            >
              Cancel
            </DashButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={docPendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDocPendingDelete(null);
        }}
      >
        <DialogContent showClose={!deleteBusy}>
          <DialogHeader>
            <DialogTitle>Delete document?</DialogTitle>
            <DialogDescription>
              This permanently removes{" "}
              <span className="font-semibold text-slate-800">
                {docPendingDelete?.originalFileName}
              </span>{" "}
              from the case. Any extracted invoice or packing list lines from
              this file will also be deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <DashButton
              type="button"
              variant="secondary"
              disabled={deleteBusy}
              onClick={() => setDocPendingDelete(null)}
            >
              Cancel
            </DashButton>
            <DashButton
              type="button"
              variant="primary"
              className="!bg-red-600 !text-white hover:!bg-red-700"
              disabled={deleteBusy}
              onClick={() => void confirmDelete()}
            >
              {deleteBusy ? "Deleting…" : "Delete document"}
            </DashButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MapColumnsDialog
        caseId={caseId}
        documentId={mappingDocId}
        onClose={() => setMappingDocId(null)}
        onApplied={refreshDocuments}
      />
    </>
  );
}

function RequiredDocumentSlot({
  type,
  documents,
  loading,
  extractingId,
  deletingId,
  onUpload,
  onExtract,
  onMapColumns,
  onDelete,
}: {
  type: DocumentType;
  documents: ImportCaseDocumentRow[];
  loading: boolean;
  extractingId: string | null;
  deletingId: string | null;
  onUpload: () => void;
  onExtract: (id: string) => void;
  onMapColumns: (id: string) => void;
  onDelete: (doc: ImportCaseDocumentRow) => void;
}) {
  const latest = documents[0];
  const latestError =
    latest?.extractionStatus === "failed" ? extractionErrorOf(latest) : null;
  const complete =
    latest &&
    (latest.extractionStatus === "completed" ||
      latest.extractionStatus === "reviewed");

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        complete
          ? "border-emerald-200 bg-emerald-50/40"
          : latest
            ? "border-indigo-200 bg-indigo-50/30"
            : "border-dashed border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
            complete
              ? "bg-emerald-100 text-emerald-700"
              : latest
                ? "bg-indigo-100 text-indigo-700"
                : "bg-slate-100 text-slate-500"
          }`}
        >
          {complete ? <CheckIcon /> : <DocumentTypeIcon type={type} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {DOCUMENT_TYPE_LABELS[type]}
          </p>
          {latest ? (
            <>
              <p className="mt-1 truncate text-xs text-slate-600">
                {latest.originalFileName}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  label={
                    EXTRACTION_LABELS[latest.extractionStatus ?? "pending"] ??
                    latest.extractionStatus ??
                    "Pending"
                  }
                  status={latest.extractionStatus ?? "pending"}
                />
                {documents.length > 1 ? (
                  <span className="text-[11px] text-slate-400">
                    +{documents.length - 1} more
                  </span>
                ) : null}
              </div>
              {latestError ? (
                <p className="mt-2 text-xs text-red-600">{latestError}</p>
              ) : null}
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Not uploaded yet</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <DashButton
          type="button"
          variant={latest ? "secondary" : "primary"}
          className="px-3 py-2 text-xs"
          disabled={loading}
          onClick={onUpload}
        >
          {loading ? "Uploading…" : latest ? "Replace file" : "Upload file"}
        </DashButton>
        {latest &&
        (latest.extractionStatus === "pending" ||
          latest.extractionStatus === "failed") ? (
          <DashButton
            type="button"
            variant="ghost"
            className="px-3 py-2 text-xs"
            disabled={extractingId === latest.id}
            onClick={() => onExtract(latest.id)}
          >
            {extractingId === latest.id ? "Extracting…" : "Extract now"}
          </DashButton>
        ) : null}
        {latest && canMapColumns(latest) ? (
          <DashButton
            type="button"
            variant={
              latest.extractionStatus === "needs_mapping" ? "primary" : "ghost"
            }
            className="px-3 py-2 text-xs"
            disabled={extractingId === latest.id}
            onClick={() => onMapColumns(latest.id)}
          >
            {latest.extractionStatus === "needs_mapping"
              ? "Map columns"
              : "Change columns"}
          </DashButton>
        ) : null}
        {latest ? (
          <DashButton
            type="button"
            variant="ghost"
            className="px-3 py-2 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
            disabled={deletingId === latest.id}
            onClick={() => onDelete(latest)}
          >
            {deletingId === latest.id ? "Deleting…" : "Delete"}
          </DashButton>
        ) : null}
      </div>
    </div>
  );
}

function DocumentRow({
  doc,
  extractingId,
  deletingId,
  onExtract,
  onMapColumns,
  onDelete,
}: {
  doc: ImportCaseDocumentRow;
  extractingId: string | null;
  deletingId: string | null;
  onExtract: (id: string) => void;
  onMapColumns: (id: string) => void;
  onDelete: (doc: ImportCaseDocumentRow) => void;
}) {
  const type = doc.documentType as DocumentType;
  const busy = extractingId === doc.id || deletingId === doc.id;

  return (
    <DashTr>
      <DashTd>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
            <FileIcon fileName={doc.originalFileName} />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900">
              {doc.originalFileName}
            </p>
            <p className="text-xs text-gray-500">
              {doc.fileSizeBytes ? formatBytes(doc.fileSizeBytes) : "—"}
              {doc.documentNumber ? ` · #${doc.documentNumber}` : ""}
            </p>
          </div>
        </div>
      </DashTd>
      <DashTd muted>
        {DOCUMENT_TYPE_LABELS[type] ?? doc.documentType}
      </DashTd>
      <DashTd>
        <StatusBadge
          label={doc.status ?? "uploaded"}
          status={doc.status ?? "uploaded"}
        />
      </DashTd>
      <DashTd>
        <StatusBadge
          label={
            EXTRACTION_LABELS[doc.extractionStatus ?? "pending"] ??
            doc.extractionStatus ??
            "Pending"
          }
          status={doc.extractionStatus ?? "pending"}
        />
      </DashTd>
      <DashTd align="right">
        <div className="flex items-center justify-end gap-1">
          {canMapColumns(doc) && (
            <DashButton
              type="button"
              variant="ghost"
              className="px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => onMapColumns(doc.id)}
            >
              {doc.extractionStatus === "needs_mapping"
                ? "Map columns"
                : "Change columns"}
            </DashButton>
          )}
          {(doc.extractionStatus === "pending" ||
            doc.extractionStatus === "failed") && (
            <DashButton
              type="button"
              variant="ghost"
              className="px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => onExtract(doc.id)}
            >
              {extractingId === doc.id ? "Extracting…" : "Extract"}
            </DashButton>
          )}
          <DashButton
            type="button"
            variant="ghost"
            className="px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
            disabled={busy}
            onClick={() => onDelete(doc)}
          >
            {deletingId === doc.id ? "Deleting…" : "Delete"}
          </DashButton>
        </div>
      </DashTd>
    </DashTr>
  );
}

function DocumentTypeIcon({ type }: { type: DocumentType }) {
  if (type === "packing_list") {
    return (
      <svg
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden
      >
        <title>Packing list</title>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    );
  }
  return (
    <svg
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <title>Commercial invoice</title>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    </svg>
  );
}

function FileIcon({ fileName }: { fileName: string }) {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "pdf") {
    return (
      <svg
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden
      >
        <title>PDF file</title>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
      </svg>
    );
  }
  return (
    <svg
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <title>Document file</title>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7M4 7h16M4 7l2-4h12l2 4"
      />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <title>Upload</title>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <title>Download</title>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <title>Complete</title>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M5 13l4 4L19 7"
      />
    </svg>
  );
}
