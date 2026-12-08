"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BulkReviewToolbar } from "@/components/dashboard/import-case/BulkReviewActions";
import {
  DashCard,
  DashTableBusy,
  StatusBadge,
  dashInputClass,
} from "@/components/dashboard/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DocumentCheckRow } from "@/db/schema/documentChecks";
import { useBulkReview } from "@/lib/import-cases/use-bulk-review";
import { useSyncServerProp } from "@/lib/import-cases/use-sync-server-prop";

type ChecksTabProps = {
  caseId: string;
  checks: DocumentCheckRow[];
  onChecksChange?: (checks: DocumentCheckRow[]) => void;
};

type ChecksListTab = "warnings" | "resolved";

const DRAWER_PANEL_CLASS =
  "!fixed !inset-y-0 !right-0 !left-auto !top-0 !flex !h-full !max-h-none !w-full !max-w-lg !translate-x-0 !translate-y-0 !flex-col !gap-0 !rounded-none !border-y-0 !border-l !border-r-0 !border-slate-200 !bg-white !p-0 !shadow-none sm:!max-w-lg";

function checkSearchHaystack(check: DocumentCheckRow): string {
  return [
    check.title,
    check.message,
    check.severity,
    check.status,
    check.checkType,
    check.resolutionNote,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function formatCheckWhen(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function humanizeKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatDetailValue(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatDetailValue(item)).join(", ");
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function CheckDetailsBlock({ details }: { details: unknown }) {
  if (details == null) return null;
  if (typeof details === "object" && !Array.isArray(details) && details !== null) {
    const entries = Object.entries(details as Record<string, unknown>);
    if (entries.length === 0) return null;
    return (
      <dl className="space-y-3">
        {entries.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {humanizeKey(key)}
            </dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
              {formatDetailValue(value)}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <pre className="overflow-x-auto rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
      {formatDetailValue(details)}
    </pre>
  );
}

export function ChecksTab({
  caseId,
  checks: initialChecks,
  onChecksChange,
}: ChecksTabProps) {
  const router = useRouter();
  const [checks, setChecks] = useState(initialChecks);
  useSyncServerProp(initialChecks, setChecks);
  const [search, setSearch] = useState("");
  const [revalidating, setRevalidating] = useState(false);
  const [listTab, setListTab] = useState<ChecksListTab>("warnings");
  const [selectedCheck, setSelectedCheck] = useState<DocumentCheckRow | null>(null);

  const refreshChecks = useCallback(
    async (options?: { silent?: boolean; skipRecompute?: boolean }) => {
      if (!options?.silent) setRevalidating(true);
      try {
        const qs = options?.skipRecompute ? "?refresh=0" : "";
        const res = await fetch(`/api/import-cases/${caseId}/checks${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { checks: DocumentCheckRow[] };
        setChecks(data.checks);
        onChecksChange?.(data.checks);
        router.refresh();
      } finally {
        if (!options?.silent) setRevalidating(false);
      }
    },
    [caseId, onChecksChange, router],
  );

  useEffect(() => {
    void refreshChecks({ silent: true });
  }, [refreshChecks]);

  const filteredChecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return checks;
    return checks.filter((c) => checkSearchHaystack(c).includes(q));
  }, [checks, search]);

  const openChecks = checks.filter((c) => c.status === "open");
  const pendingCount = openChecks.length;
  const filteredOpen = filteredChecks.filter((c) => c.status === "open");
  const closed = filteredChecks.filter((c) => c.status !== "open");

  const bulk = useBulkReview({
    caseId,
    endpoint: "checks/bulk-review",
    itemLabel: "checks",
    onSuccess: () => {
      void refreshChecks({ skipRecompute: true });
    },
  });

  useEffect(() => {
    if (!selectedCheck) return;
    const fresh = checks.find((c) => c.id === selectedCheck.id);
    if (fresh) setSelectedCheck(fresh);
  }, [checks, selectedCheck]);

  useEffect(() => {
    if (listTab === "warnings" && filteredOpen.length === 0 && closed.length > 0) {
      setListTab("resolved");
    }
  }, [listTab, filteredOpen.length, closed.length]);

  const searchField = (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-600">Search checks</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Title, message, severity, status…"
          className={`${dashInputClass} max-w-md pl-3`}
        />
      </label>
      {search.trim() ? (
        <p className="mt-2 text-xs text-slate-500">
          {filteredChecks.length} of {checks.length} check(s) match
        </p>
      ) : null}
    </div>
  );

  const listTabs = (
    <div className="rounded-2xl border border-slate-200 bg-white p-1.5">
      <div className="flex flex-wrap gap-1">
        <ChecksTabButton
          active={listTab === "warnings"}
          onClick={() => setListTab("warnings")}
          label="Warnings"
          count={filteredOpen.length}
        />
        <ChecksTabButton
          active={listTab === "resolved"}
          onClick={() => setListTab("resolved")}
          label="Resolved / ignored"
          count={closed.length}
        />
      </div>
    </div>
  );

  const tabChecks = listTab === "warnings" ? filteredOpen : closed;
  const noTabMatches = search.trim().length > 0 && tabChecks.length === 0;

  if (revalidating && checks.length === 0) {
    return (
      <DashCard>
        <div className="p-8 text-center text-slate-500">
          <p className="font-medium text-slate-700">Re-validating…</p>
          <p className="mt-2 text-sm">
            Checking invoice and packing list lines against the latest data.
          </p>
        </div>
      </DashCard>
    );
  }

  if (checks.length === 0) {
    return (
      <DashCard>
        <div className="p-8 text-center text-slate-500">
          <p className="font-medium text-slate-700">No open issues</p>
          <p className="mt-2 text-sm">
            Invoice and packing list quantities currently match. You can continue to
            harmonized products.
          </p>
        </div>
      </DashCard>
    );
  }

  if (openChecks.length === 0) {
    return (
      <div className="space-y-6">
        <DashCard>
          <div className="p-8 text-center">
            <p className="font-medium text-emerald-800">All checks clear</p>
            <p className="mt-2 text-sm text-slate-600">
              Previous issues were fixed or resolved. Continue to the next step.
            </p>
            <button
              type="button"
              onClick={() => void refreshChecks()}
              disabled={revalidating}
              className="mt-4 text-sm font-medium text-[#2563eb] hover:underline disabled:opacity-50"
            >
              {revalidating ? "Re-validating…" : "Re-validate now"}
            </button>
          </div>
        </DashCard>
        <div className="flex flex-col gap-4">
        {searchField}
        {closed.length > 0 ? listTabs : null}
        {closed.length > 0 ? (
          <CheckList
            checks={listTab === "warnings" ? filteredOpen : closed}
            muted={listTab === "resolved"}
            emptyLabel={
              listTab === "warnings"
                ? "No open warnings or errors."
                : "No resolved or ignored checks."
            }
            onSelect={setSelectedCheck}
          />
        ) : null}
        {noTabMatches ? emptySearchCard() : null}
        </div>
        <CheckDetailDrawer
          check={selectedCheck}
          onOpenChange={(open) => !open && setSelectedCheck(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <p className="text-sm text-slate-600">
            Review validation checks before continuing to harmonization.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Checks refresh automatically when you edit invoice or packing list lines.
            {revalidating ? " Updating…" : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshChecks()}
            disabled={revalidating}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {revalidating ? "Re-validating…" : "Re-validate"}
          </button>
          {pendingCount > 0 ? (
            <BulkReviewToolbar
              pendingCount={pendingCount}
              itemLabel="checks"
              loading={bulk.loading}
              modalAction={bulk.modalAction}
              actionMessages={{
                ...bulk.actionMessages,
                approve: {
                  ...bulk.actionMessages.approve,
                  title: "Resolve all checks?",
                  description:
                    "Mark every open check as resolved. Use this when issues are acceptable or corrected.",
                  confirm: "Resolve all",
                },
                reject: {
                  ...bulk.actionMessages.reject,
                  title: "Ignore all checks?",
                  description:
                    "Mark every open check as ignored. The case may still need manual follow-up.",
                  confirm: "Ignore all",
                },
              }}
              onActionClick={bulk.openModal}
              onModalOpenChange={(open) => !open && bulk.closeModal()}
              onConfirm={(payload) =>
                bulk.modalAction
                  ? bulk.executeBulkReview(bulk.modalAction, payload)
                  : undefined
              }
            />
          ) : null}
        </div>
      </div>

      <DashTableBusy
        busy={revalidating || bulk.loading}
        label={revalidating ? "Re-validating checks…" : "Updating checks…"}
      >
        <div className="flex flex-col gap-4">
          {searchField}
          {listTabs}
          {noTabMatches ? (
            emptySearchCard()
          ) : (
            <CheckList
              checks={tabChecks}
              muted={listTab === "resolved"}
              emptyLabel={
                listTab === "warnings"
                  ? "No open warnings or errors."
                  : "No resolved or ignored checks."
              }
              onSelect={setSelectedCheck}
            />
          )}
        </div>
      </DashTableBusy>

      <CheckDetailDrawer
        check={selectedCheck}
        onOpenChange={(open) => !open && setSelectedCheck(null)}
      />
    </div>
  );
}

function ChecksTabButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
        active
          ? "bg-[#007bff] text-white"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      {label}
      <span
        className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
          active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function emptySearchCard() {
  return (
    <DashCard>
      <div className="p-8 text-center text-sm text-slate-500">
        No checks match your search in this tab.
      </div>
    </DashCard>
  );
}

function CheckList({
  checks,
  muted = false,
  emptyLabel,
  onSelect,
}: {
  checks: DocumentCheckRow[];
  muted?: boolean;
  emptyLabel: string;
  onSelect: (check: DocumentCheckRow) => void;
}) {
  if (checks.length === 0) {
    return (
      <DashCard className={muted ? "opacity-80" : undefined}>
        <div className="px-5 py-10 text-center text-sm text-slate-500">{emptyLabel}</div>
      </DashCard>
    );
  }

  return (
    <DashCard className={muted ? "opacity-90" : undefined}>
      <ul className="divide-y divide-slate-100">
        {checks.map((check) => (
          <li key={check.id}>
            <button
              type="button"
              onClick={() => onSelect(check)}
              className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50/80"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <StatusBadge label={check.severity} status={check.severity} />
                  <StatusBadge label={check.status} status={check.status} />
                </div>
                <p className="font-medium text-slate-900">{check.title}</p>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{check.message}</p>
              </div>
              <span className="mt-2 shrink-0 text-slate-300" aria-hidden>
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </DashCard>
  );
}

function CheckDetailDrawer({
  check,
  onOpenChange,
}: {
  check: DocumentCheckRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = check != null;
  const resolvedAt = formatCheckWhen(check?.resolvedAt);
  const createdAt = formatCheckWhen(check?.createdAt);
  const updatedAt = formatCheckWhen(check?.updatedAt);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose className={DRAWER_PANEL_CLASS}>
        {check ? (
          <>
            <DialogHeader className="border-b border-slate-100 px-5 py-4 text-left">
              <div className="mb-2 flex flex-wrap gap-2">
                <StatusBadge label={check.severity} status={check.severity} />
                <StatusBadge label={check.status} status={check.status} />
              </div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                {check.title}
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600">
                {check.checkType.replace(/_/g, " ")}
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <section>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  Message
                </h4>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {check.message}
                </p>
              </section>

              {check.details != null ? (
                <section>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Details
                  </h4>
                  <div className="mt-2">
                    <CheckDetailsBlock details={check.details} />
                  </div>
                </section>
              ) : null}

              {check.resolutionNote ? (
                <section>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Resolution note
                  </h4>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">
                    {check.resolutionNote}
                  </p>
                </section>
              ) : null}

              <section className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-xs text-slate-500">
                {createdAt ? <p>Created {createdAt}</p> : null}
                {updatedAt ? <p className="mt-1">Updated {updatedAt}</p> : null}
                {resolvedAt ? <p className="mt-1">Resolved {resolvedAt}</p> : null}
              </section>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}