"use client";

import type { ReactNode } from "react";
import { UserMenu, type UserMenuUser } from "@/components/auth/UserMenu";
import { useDashboardBreadcrumbs } from "@/components/dashboard/DashboardBreadcrumbContext";
import { Breadcrumbs } from "@/components/dashboard/ui";

type DashboardContentHeaderProps = {
  user: UserMenuUser;
  isClient?: boolean;
  showMyShipmentsLink?: boolean;
  notificationSlot?: ReactNode;
  onMenuClick?: () => void;
};

export function DashboardContentHeader({
  user,
  isClient = false,
  showMyShipmentsLink = false,
  notificationSlot,
  onMenuClick,
}: DashboardContentHeaderProps) {
  const { items } = useDashboardBreadcrumbs();

  return (
    <header className="sticky top-4 z-40 overflow-hidden rounded-2xl border border-slate-200/70 bg-white">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            aria-label="Toggle navigation menu"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <Breadcrumbs items={items} variant="header" />
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {notificationSlot}
          <UserMenu
            user={user}
            variant="dashboard-header"
            isClient={isClient}
            showMyShipmentsLink={showMyShipmentsLink}
          />
        </div>
      </div>
    </header>
  );
}