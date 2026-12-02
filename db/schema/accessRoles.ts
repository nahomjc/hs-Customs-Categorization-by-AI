import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/** Tenant roles. `system_key` is set for the seeded Admin, Staff, and Assessor roles. */
export const accessRoles = pgTable(
  "access_roles",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    tenantId: varchar("tenant_id", { length: 30 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 40 }).notNull(),
    systemKey: varchar("system_key", { length: 20 }),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    accessRolesTenantSlug: uniqueIndex("access_roles_tenant_slug_key").on(
      table.tenantId,
      table.slug,
    ),
    idxAccessRolesTenant: index("idx_access_roles_tenant").on(table.tenantId),
  }),
);

export const accessRolePermissions = pgTable(
  "access_role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => accessRoles.id, { onDelete: "cascade" }),
    permission: varchar("permission", { length: 80 }).notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.roleId, table.permission] }),
    idxAccessRolePermissionsRole: index("idx_access_role_permissions_role").on(
      table.roleId,
    ),
  }),
);

export type AccessRoleRow = typeof accessRoles.$inferSelect;
