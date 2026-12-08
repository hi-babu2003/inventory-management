import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdmin } from "@/lib/admin";
import { hashPassword, verifyPassword } from "@/lib/password";
import { ApiError, errorResponse } from "@/lib/apiError";

/** Current login phone (never the password). */
export async function GET() {
  const admin = await getAdmin();
  return NextResponse.json({ phone: admin.phone });
}

/** Change phone and/or password. Requires the current password. */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPhone = typeof body.newPhone === "string" ? body.newPhone.replace(/\D/g, "") : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    const admin = await getAdmin();
    if (!(await verifyPassword(current, admin.passwordHash))) throw new ApiError("Current password is wrong", 403);
    if (!newPhone && !newPassword) throw new ApiError("Enter a new phone number or password");
    if (newPhone && !/^\d{10}$/.test(newPhone)) throw new ApiError("Phone must be exactly 10 digits");
    if (newPassword && (newPassword.length < 8 || newPassword.length > 100)) throw new ApiError("Password must be 8-100 characters");

    await prisma.admin.update({
      where: { id: 1 },
      data: {
        ...(newPhone ? { phone: newPhone } : {}),
        ...(newPassword ? { passwordHash: await hashPassword(newPassword) } : {}),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
