import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseVendorForm, errorResponse } from "@/lib/vendorForm";
import { ApiError, parseId } from "@/lib/apiError";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const vendorId = parseId((await params).id);
    const { name, phone, address, photoUrl, removePhoto } = await parseVendorForm(req, vendorId);
    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: { name, phone, address, ...(photoUrl ? { photoUrl } : removePhoto ? { photoUrl: null } : {}) },
    });
    return NextResponse.json(vendor);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const vendorId = parseId((await params).id);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new ApiError("Invalid request");

    const data: { reminderNote?: string | null; reminderDate?: Date | null; isFavorite?: boolean } = {};
    if (typeof body.isFavorite === "boolean") data.isFavorite = body.isFavorite;
    if ("reminderNote" in body) {
      const note = typeof body.reminderNote === "string" ? body.reminderNote.trim() : "";
      if (note.length > 300) throw new ApiError("Note too long (max 300 characters)");
      data.reminderNote = note || null;
    }
    if ("reminderDate" in body) {
      if (body.reminderDate) {
        const d = new Date(body.reminderDate);
        if (Number.isNaN(d.getTime())) throw new ApiError("Invalid reminder date");
        data.reminderDate = d;
      } else {
        data.reminderDate = null;
      }
    }

    const vendor = await prisma.vendor.update({ where: { id: vendorId }, data });
    return NextResponse.json(vendor);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const vendorId = parseId((await params).id);
    await prisma.vendor.update({ where: { id: vendorId }, data: { active: false } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
