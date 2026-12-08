import Link from "next/link";
import type { ReactNode } from "react";

export const STATUS_STYLES: Record<string, string> = {
  uploaded: "bg-gray-100 text-gray-700",
  parsed: "bg-amber-100 text-amber-800",
  ai_processed: "bg-blue-100 text-blue-800",
  completed: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
  draft: "bg-slate-100 text-slate-700",
  documents_uploaded: "bg-sky-100 text-sky-800",
  extraction_in_progress: "bg-amber-100 text-amber-800",
  needs_information: "bg-orange-100 text-orange-800",
  ready_for_classification: "bg-indigo-100 text-indigo-800",
  classification_in_review: "bg-violet-100 text-violet-800",
  ready_for_declaration: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-700",
  processing: "bg-amber-100 text-amber-800",
  extracted: "bg-blue-100 text-blue-800",
  // Demo request leads
  new: "bg-blue-100 text-blue-800",
  contacted: "bg-amber-100 text-amber-800",
  scheduled: "bg-indigo-100 text-indigo-800",
  closed: "bg-slate-100 text-slate-600",
  needs_review: "bg-orange-100 text-orange-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  pending: "bg-slate-100 text-slate-600",
  needs_mapping: "bg-amber-100 text-amber-800",
  reviewed: "bg-emerald-100 text-emerald-800",
  error: "bg-red-100 text-red-800",
  warning: "bg-amber-100 text-amber-800",
  info: "bg-blue-100 text-blue-800",
  open: "bg-orange-100 text-orange-800",
  resolved: "bg-emerald-100 text-emerald-800",
  ignored: "bg-slate-100 text-slate-500",
  // Client shipment tracking
  received: "bg-slate-100 text-slate-700",
  documents_in_progress: "bg-sky-100 text-sky-800",
  classification: "bg-indigo-100 text-indigo-800",
  customs_clearance: "bg-amber-100 text-amber-800",
  ready_for_pickup: "bg-orange-100 text-orange-800",
  delivered: "bg-emerald-100 text-emerald-800",
};

export function StatusBadge({
  label,
  status,
}: {
  label: string;
  status?: string | null;
}) {
  const key = status ?? "uploaded";
  const styles = STATUS_STYLES[key] ?? STATUS_STYLES.uploaded;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${styles}`}
    >
      {label}
    </span>
  );
}

/** Single-line truncation with native browser tooltip on hover. */
export function TruncatedText({
  text,
  className = "",
  title,
}: {
  text: string;
  className?: string;
  /** Defaults to full `text` when truncated content may be clipped. */
  title?: string;
}) {
  const tooltip = title ?? text;
  return (
    <span
      title={tooltip}
      className={`block truncate ${className}`}
    >
      {text}
    </span>
  );
}

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export function Breadcrumbs({
  items,
  variant = "default",
}: {
  items: BreadcrumbItem[];
  variant?: "default" | "header";
}) {
  if (items.length === 0) return null;

  const isHeader = variant === "header";

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol
        className={`flex min-w-0 flex-wrap items-center ${
          isHeader ? "gap-2 text-sm" : "gap-2 text-xs text-slate-500"
        }`}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li
              key={`${item.label}-${index}`}
              className="flex min-w-0 items-center gap-2"
            >
              {index > 0 ? (
                <span
                  className={isHeader ? "text-slate-400" : "text-slate-300"}
                  aria-hidden
                >
                  {isHeader ? "›" : "/"}
                </span>
              ) : null}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className={`truncate transition-colors ${
                    isHeader
                      ? "font-medium text-slate-500 hover:text-slate-800"
                      : "shrink-0 hover:text-indigo-600"
                  }`}
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={`truncate ${
                    isLast
                      ? isHeader
                        ? "font-semibold text-slate-900"
                        : "font-medium text-slate-700"
                      : isHeader
                        ? "font-medium text-slate-500"
                        : "text-slate-700"
                  }`}
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** @deprecated Breadcrumbs render in the dashboard content header. */
  breadcrumbs?: BreadcrumbItem[];
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-gray-500 text-sm sm:text-base">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  accent = "default",
}: {
  label: string;
  value: number | string;
  accent?: "default" | "green" | "blue";
}) {
  const valueColor =
    accent === "green"
      ? "text-emerald-600"
      : accent === "blue"
        ? "text-[#007bff]"
        : "text-gray-900";

  return (
    <div className="landing-float-card bg-white rounded-2xl p-5 sm:p-6">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums ${valueColor}`}>
        {value}
      </p>
    </div>
  );
}

export function DashCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-3xl border border-slate-200/70 bg-white overflow-hidden shadow-none ${className}`}
    >
      {children}
    </div>
  );
}

export function DashCardHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-b border-slate-200/35 px-5 py-4 flex items-center justify-between flex-wrap gap-3">
      <h2 className="font-bold text-slate-900">{title}</h2>
      {action}
    </div>
  );
}

export function DashButton({
  href,
  onClick,
  children,
  variant = "primary",
  disabled,
  className = "",
  type = "button",
}: {
  href?: string;
  onClick?: () => void;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  const variants = {
    primary:
      "px-5 py-2.5 rounded-xl bg-[#007bff] text-white shadow-none hover:bg-[#0069d9]",
    secondary:
      "px-5 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-900 shadow-none hover:bg-gray-50",
    ghost:
      "px-3 py-1.5 rounded-lg text-[#007bff] bg-blue-50 shadow-none hover:bg-blue-100",
  };
  const cls = `${base} ${variants[variant]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}

export function DashLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`text-sm font-medium text-[#007bff] hover:text-[#0069d9] hover:underline ${className}`}
    >
      {children}
    </Link>
  );
}

export const dashInputClass =
  "w-full min-h-10 py-2 pl-9 pr-3 text-sm text-gray-900 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#007bff] focus:ring-[3px] focus:ring-[#007bff]/12";

/** Native select fallback — pair with `.dashboard-page select` rules in globals.css */
export const dashSelectClass =
  "dash-native-select w-full min-h-10 py-2 pl-3 pr-10 text-sm text-gray-900 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#007bff] focus:ring-[3px] focus:ring-[#007bff]/12";

export const dashDateInputClass =
  "dash-date-input min-h-10 w-full min-w-[10.5rem] rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#007bff] focus:outline-none focus:ring-[3px] focus:ring-[#007bff]/12";

export { DashSelect } from "./DashSelect";

export {
  DashTable,
  DashTableHead,
  DashTableHeaderRow,
  DashTh,
  DashTbody,
  DashTr,
  DashTd,
  DashTableEmpty,
  DashTableFooter,
  DashTableAction,
  DashTableToolbar,
} from "./DashTable";

export function DashSpinner({
  className = "h-8 w-8",
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span className="inline-flex flex-col items-center gap-2" role="status">
      <span
        className={`inline-block animate-spin rounded-full border-2 border-slate-200 border-t-[#007bff] ${className}`}
        aria-hidden={Boolean(label)}
      />
      {label ? (
        <span className="text-sm font-medium text-slate-600">{label}</span>
      ) : null}
    </span>
  );
}

/** Semi-transparent overlay for tables while a step action is running. */
export function DashTableBusy({
  busy,
  label = "Working…",
  children,
}: {
  busy: boolean;
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-[8rem]">
      {children}
      {busy ? (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center rounded-b-3xl bg-white/80 backdrop-blur-[2px]"
          aria-busy="true"
          aria-live="polite"
        >
          <DashSpinner label={label} />
        </div>
      ) : null}
    </div>
  );
}

/** Pulse block — no visible “Loading” text */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`}
    />
  );
}

export function DashTableSkeleton({
  columns = 5,
  rows = 6,
  className = "",
}: {
  columns?: number;
  rows?: number;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-100 bg-white ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Loading content"
    >
      <div className="flex gap-3 border-b border-slate-100 bg-slate-50/90 px-4 py-3">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={`h-${i}`} className="h-3 flex-1 max-w-[5.5rem]" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex gap-3 px-4 py-3.5">
            {Array.from({ length: columns }, (_, col) => (
              <Skeleton
                key={`${row}-${col}`}
                className={`h-3.5 flex-1 ${col === 0 ? "max-w-[8rem]" : "max-w-[6rem]"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Matches settings layout (tabs + profile / preferences cards). */
export function SettingsPageSkeleton({
  showTabs = false,
}: {
  showTabs?: boolean;
}) {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading settings">
      {showTabs ? (
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-24 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      ) : null}
      <div className="space-y-6">
        <div className="rounded-3xl border border-slate-200/70 bg-white overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full max-w-md" />
          </div>
        </div>
        <div className="rounded-3xl border border-slate-200/70 bg-white overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="space-y-3 p-5 sm:p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-6 w-11 rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
    </div>
  );
}

/** Channels tab (Telegram + SMS cards). */
export function ChannelsSettingsPanelSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading channel settings">
      <Skeleton className="h-4 w-full max-w-lg" />
      {Array.from({ length: 2 }).map((_, card) => (
        <div
          key={card}
          className="rounded-3xl border border-slate-200/70 bg-white overflow-hidden"
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="space-y-4 p-5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full max-w-md" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
      ))}
      <Skeleton className="h-10 w-36 rounded-xl" />
    </div>
  );
}