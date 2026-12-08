import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { uploadToStorage } from "@/lib/supabase";
import { ApiError, errorResponse, str } from "@/lib/apiError";

export async function GET() {
  const settings =
    (await prisma.settings.findUnique({ where: { id: 1 } })) ??
    (await prisma.settings.create({ data: { id: 1, shopName: "My Fish Shop" } }));
  // Shop name / QR rarely change: let the browser reuse it briefly and refresh in the background.
  return NextResponse.json(settings, {
    headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=300" },
  });
}

export async function PUT(req: NextRequest) {
  try {
    const form = await req.formData();
    const shopName = str(form, "shopName", 60) || "My Fish Shop";
    const upiId = str(form, "upiId", 60) || null;
    if (upiId && !/^[\w.\-]{2,}@[A-Za-z][\w.\-]{1,}$/.test(upiId)) throw new ApiError("Enter a valid UPI ID (e.g. name@bank)");
    const qrImage = form.get("qrImage");

    let qrImageUrl: string | undefined;
    if (qrImage instanceof File && qrImage.size > 0) {
      qrImageUrl = await uploadToStorage(qrImage, "qr", 3 * 1024 * 1024);
    }

    const settings = await prisma.settings.upsert({
      where: { id: 1 },
      update: { shopName, upiId, ...(qrImageUrl ? { qrImageUrl } : {}) },
      create: { id: 1, shopName, upiId, qrImageUrl },
    });
    return NextResponse.json(settings);
  } catch (e) {
    return errorResponse(e);
  }
}
