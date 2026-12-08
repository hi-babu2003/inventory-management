import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type IncomingItem = { fishId: number; quantity: number; unitPrice: number };

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const sales = await prisma.sale.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: (page - 1) * limit,
    include: { vendor: true, items: { include: { fish: true } } },
  });
  return NextResponse.json(sales);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const vendorId = parseInt(body.vendorId, 10);
  const items: IncomingItem[] = body.items || [];
  const paidAmount = Math.round((parseFloat(body.paidAmount) || 0) * 100) / 100;
  const dueDate: string | null = body.dueDate || null;
  const paymentMethod: string = body.paymentMethod === "UPI" ? "UPI" : "CASH";

  if (!vendorId || items.length === 0) {
    return NextResponse.json({ error: "Vendor and at least one fish item required" }, { status: 400 });
  }

  if (
    paidAmount < 0 ||
    items.some((it) => !(it.quantity > 0) || !(it.unitPrice >= 0) || !Number.isInteger(it.fishId))
  ) {
    return NextResponse.json({ error: "Invalid quantity, price or paid amount" }, { status: 400 });
  }

  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const itemsWithSubtotal = items.map((it) => ({
    fishId: it.fishId,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    subtotal: Math.round(it.quantity * it.unitPrice * 100) / 100,
  }));

  const totalAmount = Math.round(itemsWithSubtotal.reduce((sum, it) => sum + it.subtotal, 0) * 100) / 100;
  if (paidAmount > totalAmount) {
    return NextResponse.json({ error: "Paid amount cannot exceed total" }, { status: 400 });
  }
  const creditAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);

  const sale = await prisma.$transaction(async (tx) => {
    const created = await tx.sale.create({
      data: {
        vendorId,
        totalAmount,
        paidAmount,
        creditAmount,
        dueDate: creditAmount > 0 && dueDate ? new Date(dueDate) : null,
        items: { create: itemsWithSubtotal },
      },
      include: { items: { include: { fish: true } }, vendor: true },
    });

    if (paidAmount > 0) {
      await tx.payment.create({
        data: { saleId: created.id, amount: paidAmount, method: paymentMethod },
      });
    }

    for (const it of itemsWithSubtotal) {
      await tx.fish.update({
        where: { id: it.fishId },
        data: { stockQty: { decrement: it.quantity } },
      });
    }

    return created;
  });

  return NextResponse.json(sale, { status: 201 });
}
