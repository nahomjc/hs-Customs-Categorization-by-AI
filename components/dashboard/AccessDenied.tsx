import Link from "next/link";

export function AccessDenied({
  title = "You don't have access",
  description = "Ask an admin if you need this page.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#007bff]">
        <svg
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 11V7a4 4 0 0 0-8 0v4M6 11h12v9H6v-9Z"
          />
        </svg>
      </div>
      <h1 className="text-xl font-bold text-gray-900">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">{description}</p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#007bff] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0069d9]"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
