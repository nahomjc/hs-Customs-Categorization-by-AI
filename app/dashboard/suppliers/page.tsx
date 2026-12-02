import { AccessDenied } from "@/components/dashboard/AccessDenied";
import { SuppliersTable } from "@/components/dashboard/SuppliersTable";
import { enforcePage } from "@/lib/auth/guard";
import { getTenantId } from "@/lib/import-cases/queries";
import { listSuppliers } from "@/lib/suppliers/queries";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const gate = await enforcePage("suppliers.view");
  if (!gate.ok) return <AccessDenied />;

  let items: Awaited<ReturnType<typeof listSuppliers>>["items"] = [];
  let total = 0;

  try {
    const list = await listSuppliers({
      tenantId: getTenantId(),
      limit: 50,
      offset: 0,
    });
    items = list.items;
    total = list.total;
  } catch {
    // DB not configured / migration pending
  }

  return <SuppliersTable initialItems={items} initialTotal={total} />;
}
