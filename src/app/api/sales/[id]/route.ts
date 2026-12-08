import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Sale not found" }, { status: 404 });
  const saleId = parseInt(id, 10);

  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    include: {
      vendor: true,
      items: { include: { fish: true } },
      payments: { orderBy: { paidAt: "asc" } },
    },
  });

  if (!sale) {
    return NextResponse.json({ error: "Sale not found" }, { status: 404 });
  }

  const settings =
    (await prisma.settings.findUnique({ where: { id: 1 } })) ??
    (await prisma.settings.create({ data: { id: 1, shopName: "My Fish Shop" } }));

  const paid = sale.payments.reduce((s, p) => s + p.amount, 0);
  const balance = Math.round((sale.totalAmount - paid) * 100) / 100;

  return NextResponse.json({ ...sale, balance, settings });
}
