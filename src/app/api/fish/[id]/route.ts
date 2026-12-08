import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { errorResponse, parseId } from "@/lib/apiError";
import { parseFishForm } from "@/lib/fishForm";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const fishId = parseId((await params).id);
    const { imageUrl, ...data } = await parseFishForm(req);
    const fish = await prisma.fish.update({
      where: { id: fishId },
      data: { ...data, ...(imageUrl ? { imageUrl } : {}) },
    });
    return NextResponse.json(fish);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const fishId = parseId((await params).id);
    await prisma.fish.update({ where: { id: fishId }, data: { active: false } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
