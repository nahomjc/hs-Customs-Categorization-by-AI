import { NextResponse } from "next/server";
import { inviteDashboardUser } from "@/lib/dashboard/invite-user";
import { isAccessRoleId } from "@/lib/auth/assignable-roles";
import { requirePermission } from "@/lib/auth/guard";
import { isUserRole, type UserRole } from "@/lib/auth/roles";
import { syncAuthUserRole } from "@/lib/auth/sync-auth-role";
import { normalizeEthiopiaPhone } from "@/lib/notifications/phone";

export async function POST(request: Request) {
  const admin = await requirePermission("users.manage");
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }
  await syncAuthUserRole(admin.session.authUser.id, "admin");

  let body: {
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    role?: string;
    accessRoleId?: string;
    emailVerified?: boolean;
    phoneVerified?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.fullName ?? "").trim();
  const phoneRaw = String(body.phone ?? "").trim();
  const accessRoleId =
    body.accessRoleId && isAccessRoleId(body.accessRoleId)
      ? body.accessRoleId
      : null;
  const role: UserRole =
    body.role && isUserRole(body.role) ? body.role : "user";
  const emailVerified = Boolean(body.emailVerified);
  const phoneVerified = Boolean(body.phoneVerified);

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
  }
  if (!fullName) {
    return NextResponse.json({ error: "Full name is required" }, { status: 400 });
  }
  if (!phoneRaw) {
    return NextResponse.json({ error: "Phone number is required" }, { status: 400 });
  }
  const phone = normalizeEthiopiaPhone(phoneRaw) ?? phoneRaw;
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 },
    );
  }

  try {
    const { userId, resent, deliveredVia, smsError, emailError } =
      await inviteDashboardUser({
        email,
        password,
        fullName,
        phone,
        role,
        accessRoleId,
        emailVerified,
        phoneVerified,
      });

    const base = resent
      ? "User already existed — password updated."
      : "User created.";

    let message: string;
    if (deliveredVia === "both") {
      message = `${base} Invite sent by SMS and email.`;
    } else if (deliveredVia === "sms") {
      message = emailError
        ? `${base} Invite sent by SMS. Email failed (${emailError}).`
        : `${base} Invite sent by SMS.`;
    } else if (smsError && smsError !== "SMS not configured") {
      message = `${base} SMS failed (${smsError}); invite sent by email instead.`;
    } else {
      message = `${base} Invite sent by email.`;
    }

    return NextResponse.json({
      ok: true,
      userId,
      resent,
      deliveredVia,
      smsError: smsError ?? null,
      emailError: emailError ?? null,
      message,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invite failed";
    if (/BREVO_API_KEY|BREVO_SENDER_EMAIL/i.test(message)) {
      return NextResponse.json(
        {
          error:
            "Email is not configured. Add BREVO_API_KEY and BREVO_SENDER_EMAIL to your environment.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
