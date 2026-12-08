import { AccuracyDashboard } from "@/components/dashboard/AccuracyDashboard";
import { AnalyticsDateFilter } from "@/components/dashboard/AnalyticsDateFilter";
import { formatRangeLabel } from "@/lib/dashboard-analytics-utils";
import type { AccuracyDashboardData } from "@/lib/accuracy/load";

type AccuracyViewProps = {
  fromKey: string;
  toKey: string;
  data: AccuracyDashboardData;
};

export function AccuracyView({ fromKey, toKey, data }: AccuracyViewProps) {
  const rangeLabel = formatRangeLabel(fromKey, toKey);

  return (
    <div className="w-full min-w-0 space-y-4">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#007bff]">
          Insights
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Accuracy
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {rangeLabel} &mdash; how classification is holding up from stored
          suggestions and approvals.
        </p>
      </div>

      <AnalyticsDateFilter from={fromKey} to={toKey} />

      <AccuracyDashboard data={data} rangeLabel={rangeLabel} />
    </div>
  );
}