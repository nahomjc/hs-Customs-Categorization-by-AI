import {
  BentoCard,
  BentoCardHeader,
  KpiTile,
  PeriodPill,
} from "@/components/dashboard/bento/BentoCard";
import type { AccuracyDashboardData } from "@/lib/accuracy/load";

export function AccuracyDashboard({
  data,
  rangeLabel,
}: {
  data: AccuracyDashboardData;
  rangeLabel: string;
}) {
  const { summary } = data;
  const noClassifications = summary.classified === 0;
  const keywordUnmeasured =
    summary.classified > 0 && summary.keywordNotRecorded === summary.classified;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Products classified"
          value={summary.classified}
          icon="database"
          tone="blue"
          hint={
            noClassifications
              ? "No products were classified in this period."
              : `${summary.approved} approved in this period.`
          }
        />
        <KpiTile
          label="Approved as first suggestion"
          value={summary.keptPercent == null ? "—" : `${summary.keptPercent}%`}
          icon="check"
          tone="green"
          hint={
            summary.approved === 0
              ? "No approved products in this period."
              : `${summary.keptFirst} of ${summary.approved} approved products kept the first suggested code.`
          }
        />
        <KpiTile
          label="Changed by a reviewer"
          value={summary.changedPercent == null ? "—" : `${summary.changedPercent}%`}
          icon="refresh"
          tone="amber"
          hint={
            summary.approved === 0
              ? "No approved products in this period."
              : `${summary.changed} of ${summary.approved} approved products use a different code.`
          }
        />
        <KpiTile
          label="Price warnings"
          value={data.priceRiskWarnings == null ? "—" : data.priceRiskWarnings}
          icon="money"
          tone="red"
          hint={priceDetail(data)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BentoCard label="Approval sources">
          <BentoCardHeader
            title="Where the approved code came from"
            action={<PeriodPill>{rangeLabel}</PeriodPill>}
          />
          <div className="space-y-3">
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
                source, so {summary.sourceNotRecorded === 1 ? "it is" : "they are"} left out of
                the split above except for the “Source not stored” line.
              </p>
            ) : null}
          </div>
        </BentoCard>

        <BentoCard label="Word-check warnings">
          <BentoCardHeader
            title="Word-check warnings"
            action={<PeriodPill>{rangeLabel}</PeriodPill>}
          />
          <div className="space-y-3 text-sm text-slate-700">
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
                  {summary.keywordWarnings === 1 ? "warning" : "warnings"} on products with a
                  stored word check.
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
                word-check result and {summary.keywordNotRecorded === 1 ? "is" : "are"} not
                included.
              </p>
            ) : null}
          </div>
        </BentoCard>
      </div>

      <BentoCard label="Review queue">
        <BentoCardHeader title="Review queue" />
        <div className="text-sm text-slate-700">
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
      </BentoCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CorrectionList
          title="Most corrected codes"
          empty="No corrected codes in this period."
          rangeLabel={rangeLabel}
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
          rangeLabel={rangeLabel}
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

function CorrectionList({
  title,
  empty,
  rangeLabel,
  rows,
}: {
  title: string;
  empty: string;
  rangeLabel: string;
  rows: Array<{ key: string; label: string; count: number }>;
}) {
  return (
    <BentoCard label={title}>
      <BentoCardHeader title={title} action={<PeriodPill>{rangeLabel}</PeriodPill>} />
      <div>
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
    </BentoCard>
  );
}