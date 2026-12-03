"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/auth/PasswordInput";
import {
  DashCard,
  DashCardHeader,
  PageHeader,
  dashSelectClass,
} from "@/components/dashboard/ui";
import {
  isAccessRoleId,
  type AssignableRoleOption,
} from "@/lib/auth/assignable-roles";

const fieldClass =
  "w-full py-2.5 px-3 text-sm text-gray-900 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#007bff] focus:ring-[3px] focus:ring-[#007bff]/12";

export function InviteUserForm({
  roleOptions = [],
}: {
  roleOptions?: AssignableRoleOption[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const roleValue = String(form.get("role") ?? "user");
    const payload = {
      email: String(form.get("email") ?? "").trim(),
      fullName: String(form.get("fullName") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      password: String(form.get("password") ?? ""),
      role: isAccessRoleId(roleValue) ? "user" : roleValue,
      accessRoleId: isAccessRoleId(roleValue) ? roleValue : null,
      emailVerified: form.get("emailVerified") === "on",
      phoneVerified: form.get("phoneVerified") === "on",
    };

    try {
      const res = await fetch("/api/dashboard/users/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        resent?: boolean;
      };

      if (!res.ok) {
        throw new Error(data.error ?? "Failed to send invite");
      }

      toast.success(
        data.message ??
          (data.resent
            ? "Invite resent — user was already in auth and is now synced to the list."
            : "Invite email sent. Check spam if it does not arrive.")
      );
      router.push("/dashboard/users");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send invite");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invite user"
        description="Create an account and send an invitation email with login details."
        breadcrumbs={[
          { label: "Users", href: "/dashboard/users" },
          { label: "Invite" },
        ]}
      />

      <DashCard>
        <DashCardHeader title="User details" />
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div>
            <label htmlFor="invite-email" className="block text-sm font-medium text-gray-700 mb-1.5">
              Email
            </label>
            <input
              id="invite-email"
              name="email"
              type="email"
              required
              autoComplete="off"
              className={fieldClass}
              placeholder="user@company.com"
            />
          </div>
          <div>
            <label htmlFor="invite-fullName" className="block text-sm font-medium text-gray-700 mb-1.5">
              Full name
            </label>
            <input
              id="invite-fullName"
              name="fullName"
              type="text"
              required
              autoComplete="name"
              className={fieldClass}
              placeholder="Full name"
            />
          </div>
          <div>
            <label htmlFor="invite-phone" className="block text-sm font-medium text-gray-700 mb-1.5">
              Phone
            </label>
            <input
              id="invite-phone"
              name="phone"
              type="tel"
              required
              autoComplete="tel"
              className={fieldClass}
              placeholder="251911234567"
            />
            <p className="mt-1.5 text-xs text-gray-500">
              Ethiopian mobile in 251… format (used for SMS tracking alerts).
            </p>
          </div>
          <div>
            <label htmlFor="invite-role" className="block text-sm font-medium text-gray-700 mb-1.5">
              Role
            </label>
            <select
              id="invite-role"
              name="role"
              defaultValue={
                roleOptions.find((option) => option.systemKey === "staff")?.id ??
                "user"
              }
              className={dashSelectClass}
            >
              {(roleOptions.length > 0
                ? roleOptions
                : [
                    { id: "user", label: "User", systemKey: "staff" },
                    { id: "assessor", label: "Assessor", systemKey: "assessor" },
                    { id: "client", label: "Client", systemKey: "client" },
                    { id: "admin", label: "Admin", systemKey: "admin" },
                  ]
              ).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-gray-500">
              Clients see shipment tracking only. Other roles use the pages you tick for that role.
            </p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50/80 px-4 py-3 space-y-3">
            <p className="text-sm font-medium text-gray-900">Verification</p>
            <label className="flex items-start gap-2.5 text-sm text-gray-700">
              <input
                type="checkbox"
                name="emailVerified"
                defaultChecked
                className="mt-0.5 rounded border-gray-300 text-[#007bff] focus:ring-[#007bff]"
              />
              <span>
                <span className="font-medium">Email verified</span>
                <span className="block text-xs text-gray-500 mt-0.5">
                  Skip email confirmation so they can sign in immediately.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-gray-700">
              <input
                type="checkbox"
                name="phoneVerified"
                className="mt-0.5 rounded border-gray-300 text-[#007bff] focus:ring-[#007bff]"
              />
              <span>
                <span className="font-medium">Phone verified</span>
                <span className="block text-xs text-gray-500 mt-0.5">
                  Mark phone as verified for SMS notifications.
                </span>
              </span>
            </label>
          </div>
          <div>
            <label htmlFor="invite-password" className="block text-sm font-medium text-gray-700 mb-1.5">
              Password
            </label>
            <PasswordInput
              id="invite-password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-gray-500">
              Temporary password for first sign-in. They must choose a new password after accepting the invite.
              We send the invite by SMS and email when both are available.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex justify-center items-center px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#007bff] hover:bg-[#0069d9] disabled:opacity-60 transition-colors"
            >
              {loading ? "Sending invite…" : "Send invite"}
            </button>
            <Link
              href="/dashboard/users"
              className="inline-flex justify-center items-center px-5 py-2.5 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </Link>
          </div>
        </form>
      </DashCard>
    </div>
  );
}
