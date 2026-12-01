"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DashButton,
  DashCard,
  DashTable,
  DashTableEmpty,
  DashTableHead,
  DashTbody,
  DashTd,
  DashTh,
  DashTr,
  PageHeader,
  dashInputClass,
} from "@/components/dashboard/ui";

type Item = {
  id: string;
  productKey: string;
  originalDescriptionSample: string;
  hsCode: string;
  approvalCount: number;
  lastApprovedAt: string;
  approvedByName: string | null;
  sourceCaseNumber: string | null;
};

const PAGE_SIZES = [25, 50, 100];

function formatWhen(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString();
}

export function PastDecisionsPanel() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q,
        page: String(page),
        pageSize: String(pageSize),
      });
      const res = await fetch(`/api/dashboard/decisions?${params.toString()}`);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        items?: Item[];
        total?: number;
      };
      if (!res.ok) throw new Error(data.error ?? "Could not load past decisions");
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load past decisions");
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [q, page, pageSize]);

  useEffect(() => {
    void load();
  }, [load]);

  const pages = Math.max(1, Math.ceil(total / pageSize));

  async function handleDelete(id: string) {
    if (!window.confirm("Remove this remembered decision? It will no longer be offered as a suggestion.")) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/dashboard/decisions/${id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not delete");
      toast.success("Remembered decision removed");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Past decisions"
        description="HS codes you have approved before, remembered by product name. They are offered as suggestions only — a person still has to approve them."
      />
      <DashCard>
        <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 px-5 py-3">
          <div className="min-w-56 flex-1">
            <label htmlFor="decision-search" className="text-xs text-slate-500">
              Search
            </label>
            <input
              id="decision-search"
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              className={`${dashInputClass} mt-1 w-full pl-3 text-sm`}
              placeholder="Product name or HS code"
            />
          </div>
          <DashButton variant="secondary" onClick={() => void load()} disabled={loading} className="text-xs">
            {loading ? "Loading…" : "Refresh"}
          </DashButton>
        </div>
        {error ? (
          <p role="alert" className="px-5 py-3 text-sm text-amber-800">
            {error}
          </p>
        ) : null}
        <DashTable>
          <DashTableHead>
            <DashTr>
              <DashTh>Product</DashTh>
              <DashTh>HS code</DashTh>
              <DashTh>Approved</DashTh>
              <DashTh>Last approved</DashTh>
              <DashTh>By</DashTh>
              <DashTh>Case</DashTh>
              <DashTh className="text-right"> </DashTh>
            </DashTr>
          </DashTableHead>
          <DashTbody>
            {!loading && items.length === 0 ? (
              <DashTableEmpty colSpan={7}>
                {q.trim() ? "No remembered decisions match this search." : "No remembered decisions yet. Approving a code will start this list."}
              </DashTableEmpty>
            ) : (
              items.map((row) => (
                <DashTr key={row.id}>
                  <DashTd>
                    <p className="font-medium text-slate-900">{row.originalDescriptionSample}</p>
                    <p className="text-xs text-slate-500">{row.productKey}</p>
                  </DashTd>
                  <DashTd>
                    <span className="font-mono text-sm text-indigo-700">{row.hsCode}</span>
                  </DashTd>
                  <DashTd>{row.approvalCount === 1 ? "1 time" : `${row.approvalCount} times`}</DashTd>
                  <DashTd>{formatWhen(row.lastApprovedAt)}</DashTd>
                  <DashTd>{row.approvedByName ?? "—"}</DashTd>
                  <DashTd>{row.sourceCaseNumber ?? "—"}</DashTd>
                  <DashTd className="text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(row.id)}
                      disabled={deletingId === row.id}
                      className="text-xs font-medium text-rose-700 hover:text-rose-800 disabled:opacity-50"
                    >
                      {deletingId === row.id ? "Removing…" : "Remove"}
                    </button>
                  </DashTd>
                </DashTr>
              ))
            )}
          </DashTbody>
        </DashTable>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
          <p>
            {total} remembered {total === 1 ? "decision" : "decisions"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label>
              Rows
              <select
                className="ml-1 rounded-lg border border-slate-200 bg-white px-2 py-1"
                value={pageSize}
                onChange={(e) => {
                  setPage(1);
                  setPageSize(Number(e.target.value));
                }}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <DashButton
              variant="secondary"
              className="text-xs"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </DashButton>
            <span>
              Page {page} of {pages}
            </span>
            <DashButton
              variant="secondary"
              className="text-xs"
              disabled={page >= pages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </DashButton>
          </div>
        </div>
      </DashCard>
    </div>
  );
}