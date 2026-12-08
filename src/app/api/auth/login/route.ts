import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdmin } from "@/lib/admin";
import { verifyPassword } from "@/lib/password";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";
import { errorResponse } from "@/lib/apiError";

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length > 200) return NextResponse.json({ error: "Invalid login" }, { status: 401 });

    const admin = await getAdmin();
    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      const mins = Math.ceil((admin.lockedUntil.getTime() - Date.now()) / 60000);
      return NextResponse.json({ error: `Too many attempts. Try again in ${mins} min.` }, { status: 429 });
    }

    const valid = phone === admin.phone && (await verifyPassword(password, admin.passwordHash));
    if (!valid) {
      const failed = admin.failedAttempts + 1;
      await prisma.admin.update({
        where: { id: 1 },
        data: failed >= MAX_ATTEMPTS
          ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
          : { failedAttempts: failed },
      });
      return NextResponse.json({ error: "Wrong phone number or password" }, { status: 401 });
    }

    if (admin.failedAttempts || admin.lockedUntil) {
      await prisma.admin.update({ where: { id: 1 }, data: { failedAttempts: 0, lockedUntil: null } });
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSessionToken(), sessionCookieOptions);
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
