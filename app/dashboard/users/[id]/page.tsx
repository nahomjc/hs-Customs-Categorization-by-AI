import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { DashboardPageBreadcrumbTail } from "@/components/dashboard/DashboardBreadcrumbTail";
import { UserDetailPanel } from "@/components/dashboard/UserDetailPanel";
import { listStoredRoles, lookupAccessRoleNames } from "@/lib/auth/access-roles-store";
import { assignableRoleOptions, selectedAssignableRole } from "@/lib/auth/assignable-roles";
import { enforcePage } from "@/lib/auth/guard";
import { getDashboardUserDetail } from "@/lib/dashboard/users";
import { getUserAuditLogs } from "@/lib/import-cases/audit-queries";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function UserDetailPage({ params }: PageProps) {
  const gate = await enforcePage("users.view");
  if (!gate.ok) return <AccessDenied />;

  const { id } = await params;
  const user = await getDashboardUserDetail(id);

  const activityLog =
    user != null ? await getUserAuditLogs(user.id, user.tenantId) : [];
  const canManageRoles = gate.access.can("users.manage");
  const listed = gate.access.tenantId
    ? await listStoredRoles(gate.access.tenantId)
    : { ready: false as const };
  const roleOptions = assignableRoleOptions(listed.ready ? listed.roles : null);
  const names = user ? await lookupAccessRoleNames([user.id]) : null;
  const accessRoleId = user ? names?.get(user.id)?.accessRoleId ?? null : null;

  if (!user) {
    return (
      <div className="space-y-4">
        <DashboardPageBreadcrumbTail
          items={[
            { label: "IAM" },
            { label: "User list", href: "/dashboard/users" },
            { label: "Not found" },
          ]}
        />
        <div className="landing-float-card bg-white rounded-2xl p-8 text-center">
          <p className="font-semibold text-gray-900">User not found</p>
          <p className="text-sm text-gray-500 mt-1">
            This user may have been removed.
          </p>
        </div>
      </div>
    );
  }

  const displayName = user.fullName?.trim() || user.email;

  return (
    <div className="space-y-4">
      <DashboardPageBreadcrumbTail
        items={[
          { label: "IAM" },
          { label: "User list", href: "/dashboard/users" },
          { label: displayName },
        ]}
      />
      <UserDetailPanel
        user={user}
        activityLog={activityLog}
        canManageRoles={canManageRoles}
        viewerRole={gate.access.legacyRole}
        roleOptions={roleOptions}
        selectedRoleId={selectedAssignableRole(
          { role: user.role, accessRoleId },
          roleOptions,
        )}
      />
    </div>
  );
}
