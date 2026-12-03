import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { UsersTable } from "@/components/dashboard/UsersTable";
import { listStoredRoles, lookupAccessRoleNames } from "@/lib/auth/access-roles-store";
import { assignableRoleOptions } from "@/lib/auth/assignable-roles";
import { enforcePage } from "@/lib/auth/guard";
import {
  listDashboardUsers,
  parseUsersListSearchParams,
} from "@/lib/dashboard/users";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    q?: string;
    role?: string;
    status?: string;
    sort?: string;
    order?: string;
    page?: string;
    pageSize?: string;
  }>;
};

export default async function UsersPage({ searchParams }: PageProps) {
  const gate = await enforcePage("users.view");
  if (!gate.ok) return <AccessDenied />;

  const raw = await searchParams;
  const filters = parseUsersListSearchParams(raw);
  const result = await listDashboardUsers(filters);
  const names = await lookupAccessRoleNames(result.items.map((item) => item.id));
  const listed = gate.access.tenantId
    ? await listStoredRoles(gate.access.tenantId)
    : { ready: false as const };
  const roleOptions = assignableRoleOptions(listed.ready ? listed.roles : null);

  return (
    <UsersTable
      result={{
        ...result,
        items: result.items.map((item) => ({
          ...item,
          accessRoleId: names?.get(item.id)?.accessRoleId ?? null,
          accessRoleName: names?.get(item.id)?.accessRoleName ?? null,
        })),
      }}
      filters={filters}
      canManageRoles={gate.access.can("users.manage")}
      roleOptions={roleOptions}
    />
  );
}
