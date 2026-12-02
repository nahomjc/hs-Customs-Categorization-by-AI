import { DashCard, DashCardHeader } from "@/components/dashboard/ui";
import type { AccuracyDashboardData } from "@/lib/accuracy/load";

export function AccuracyDashboard({ data }: { data: AccuracyDashboardData }) {
  const { summary } = data;
  const noClassifications = summary.classified === 0;
  const keywordUnmeasured =
    summary.classified > 0 && summary.keywordNotRecorded === summary.classified;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Products classified"
          value={String(summary.classified)}
          detail={
            noClassifications
              ? "No products were classified in this period."
              : `${summary.approved} approved in this period.`
          }
        />
        <Metric
          label="Approved as first suggestion"
          value={summary.keptPercent == null ? "—" : `${summary.keptPercent}%`}
          detail={
            summary.approved === 0
              ? "No approved products in this period."
              : `${summary.keptFirst} of ${summary.approved} approved products kept the first suggested code.`
          }
        />
        <Metric
          label="Changed by a reviewer"
          value={summary.changedPercent == null ? "—" : `${summary.changedPercent}%`}
          detail={
            summary.approved === 0
              ? "No approved products in this period."
              : `${summary.changed} of ${summary.approved} approved products use a different code.`
          }
        />
        <Metric
          label="Price warnings"
          value={data.priceRiskWarnings == null ? "—" : String(data.priceRiskWarnings)}
          detail={priceDetail(data)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashCard>
          <DashCardHeader title="Where the approved code came from" />
          <div className="space-y-3 px-5 py-5">
            {summary.approved === 0 ? (
              <p className="text-sm text-slate-500">No approved products in this period.</p>
            ) : (
              <ul className="space-y-2">
                {summary.channels
                  .filter((row) => row.id !== "not_recorded" || row.count > 0)
                  .filter((row) => row.id !== "reviewer" || row.count > 0)
                  .map((row) => (
                    <li key={row.id} className="flex items-baseline justify-between gap-4 text-sm">
                      <span className="text-slate-700">{row.label}</span>
                      <span className="font-semibold tabular-nums text-slate-900">{row.count}</span>
                    </li>
                  ))}
              </ul>
            )}
            {summary.sourceNotRecorded > 0 ? (
              <p className="text-xs text-slate-500">
                {data.sourceTrackedFrom
                  ? `Source is stored from ${data.sourceTrackedFrom}. `
                  : ""}
                {summary.sourceNotRecorded} approved{" "}
                {summary.sourceNotRecorded === 1 ? "product has" : "products have"} no stored
                source, so {summary.sourceNotRecorded === 1 ? "it is" : "they are"} left out of the
                split above except for the “Source not stored” line.
              </p>
            ) : null}
          </div>
        </DashCard>

        <DashCard>
          <DashCardHeader title="Word-check warnings" />
          <div className="space-y-3 px-5 py-5 text-sm text-slate-700">
            {keywordUnmeasured ? (
              <p className="text-slate-500">
                Word-check results are not stored for products in this period.
              </p>
            ) : noClassifications ? (
              <p className="text-slate-500">No products were classified in this period.</p>
            ) : (
              <>
                <p>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {summary.keywordWarnings}
                  </span>{" "}
                  {summary.keywordWarnings === 1 ? "warning" : "warnings"} on products with a stored
                  word check.
                </p>
                <p>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {summary.keywordOverridden}
                  </span>{" "}
                  of those were approved with the warned code still in place.
                </p>
              </>
            )}
            {summary.keywordNotRecorded > 0 && !keywordUnmeasured ? (
              <p className="text-xs text-slate-500">
                {data.keywordTrackedFrom
                  ? `Word-check results are stored from ${data.keywordTrackedFrom}. `
                  : ""}
                {summary.keywordNotRecorded}{" "}
                {summary.keywordNotRecorded === 1 ? "product has" : "products have"} no stored
                word-check result and {summary.keywordNotRecorded === 1 ? "is" : "are"} not included.
              </p>
            ) : null}
          </div>
        </DashCard>
      </div>

      <DashCard>
        <DashCardHeader title="Review queue" />
        <div className="px-5 py-5 text-sm text-slate-700">
          {data.reviewBacklog === 0 ? (
            <p>Nothing is waiting for review.</p>
          ) : (
            <p>
              <span className="font-semibold tabular-nums text-slate-900">{data.reviewBacklog}</span>{" "}
              {data.reviewBacklog === 1 ? "product is" : "products are"} still waiting for a
              decision.{" "}
              <span className="font-semibold tabular-nums text-slate-900">{data.needsCloserLook}</span>{" "}
              of them were flagged for a closer look.
            </p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            This is the open queue right now, not limited to the dates above.
          </p>
        </div>
      </DashCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CorrectionList
          title="Most corrected codes"
          empty="No corrected codes in this period."
          rows={summary.corrections.map((row) => ({
            key: `${row.fromCode}-${row.toCode}`,
            label: `${row.fromCode} → ${row.toCode}`,
            count: row.count,
          }))}
        />
        <CorrectionList
          title="Most corrected chapters"
          empty={
            summary.changed === 0
              ? "No corrected codes in this period."
              : "No chapter changes in this period. Corrections stayed in the same chapter."
          }
          rows={summary.chapterCorrections.map((row) => ({
            key: `${row.fromChapter}-${row.toChapter}`,
            label: `Chapter ${row.fromChapter} → ${row.toChapter}`,
            count: row.count,
          }))}
        />
      </div>
    </div>
  );
}

function priceDetail(data: AccuracyDashboardData): string {
  if (data.priceRiskWarnings == null || data.priceRiskCompared == null) {
    return "Customs price records are not available, so price warnings are not counted.";
  }
  if (data.priceRiskCompared === 0) {
    return "No product in this period has an invoice price and a past assessed price in the same unit.";
  }
  return `${data.priceRiskWarnings} of ${data.priceRiskCompared} products that could be compared. A warning means the invoice unit price is under ${data.priceRiskThresholdPercent}% of the assessed price on file now.`;
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{value}</p>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">{detail}</p>
    </div>
  );
}

function CorrectionList({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: Array<{ key: string; label: string; count: number }>;
}) {
  return (
    <DashCard>
      <DashCardHeader title={title} />
      <div className="px-5 py-5">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500">{empty}</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.key} className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-slate-800">{row.label}</span>
                <span className="font-semibold tabular-nums text-slate-900">{row.count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashCard>
  );
}
