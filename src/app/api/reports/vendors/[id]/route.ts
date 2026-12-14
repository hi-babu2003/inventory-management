import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseRange, round2 } from "@/lib/range";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vendorId = parseInt(id, 10);
  if (isNaN(vendorId)) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  const { start, end, range } = parseRange(new URL(req.url).searchParams);

  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

  const allSales = await prisma.sale.findMany({
    where: { vendorId },
    orderBy: { createdAt: "desc" },
    include: { items: { include: { fish: true } }, payments: true },
  });

  let outstanding = vendor.openingBalance;
  let totalSales = 0;
  let received = 0;
  const fish = new Map<string, { qty: number; amount: number; unit: string }>();
  type Bill = {
    id: number;
    date: string;
    dueDate: string | null;
    total: number;
    paid: number;
    due: number;
    status: "PAID" | "PARTIAL" | "CREDIT";
    items: { name: string; qty: number; unit: string; rate: number; amount: number }[];
  };
  const sales: Bill[] = [];
  const now = new Date();
  let overdue = 0;

  for (const s of allSales) {
    const paidAll = s.payments.reduce((a, p) => a + p.amount, 0);
    const dueAmt = s.totalAmount - paidAll;
    outstanding += dueAmt;
    if (dueAmt > 0.005 && s.dueDate && s.dueDate < now) overdue += dueAmt;
    for (const p of s.payments) if (p.paidAt >= start && p.paidAt <= end) received += p.amount;
    if (s.createdAt >= start && s.createdAt <= end) {
      totalSales += s.totalAmount;
      sales.push({
        id: s.id,
        date: s.createdAt.toISOString(),
        total: s.totalAmount,
        dueDate: s.dueDate?.toISOString() ?? null,
        paid: round2(paidAll),
        due: dueAmt > 0.005 ? round2(dueAmt) : 0,
        status: dueAmt <= 0.005 ? "PAID" : paidAll > 0.005 ? "PARTIAL" : "CREDIT",
        items: s.items.map((it) => ({ name: it.fish.name, qty: it.quantity, unit: it.fish.unit, rate: it.unitPrice, amount: it.subtotal })),
      });
      for (const it of s.items) {
        const f = fish.get(it.fish.name) ?? { qty: 0, amount: 0, unit: it.fish.unit };
        f.qty += it.quantity;
        f.amount += it.subtotal;
        fish.set(it.fish.name, f);
      }
    }
  }

  return NextResponse.json({
    range,
    vendor: { id: vendor.id, name: vendor.name, phone: vendor.phone, photoUrl: vendor.photoUrl },
    totalSales: round2(totalSales),
    salesCount: sales.length,
    received: round2(received),
    outstanding: round2(outstanding),
    overdue: round2(overdue),
    fish: Array.from(fish.entries())
      .map(([name, f]) => ({ name, qty: round2(f.qty), amount: round2(f.amount), unit: f.unit }))
      .sort((a, b) => b.amount - a.amount),
    sales,
  });
}
