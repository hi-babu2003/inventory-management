import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseRange, round2 } from "@/lib/range";

type PendingRow = { overdue: number; not_due: number; no_date: number };

// Monday of the week containing d, as YYYY-MM-DD (local).
function weekStart(d: Date): string {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export async function GET(req: NextRequest) {
  const { start, end, range } = parseRange(new URL(req.url).searchParams);
  const now = new Date();

  const [sales, payments, vendorsOpening, pendingRows] = await Promise.all([
    prisma.sale.findMany({
      where: { createdAt: { gte: start, lte: end } },
      select: {
        totalAmount: true,
        creditAmount: true,
        createdAt: true,
        vendor: { select: { id: true, name: true } },
        items: { select: { quantity: true, unitPrice: true, subtotal: true, fish: { select: { name: true, unit: true } } } },
      },
    }),
    prisma.payment.findMany({ where: { paidAt: { gte: start, lte: end } }, select: { amount: true, paidAt: true } }),
    prisma.vendor.aggregate({ _sum: { openingBalance: true } }),
    // Unpaid balance of every bill, split by due date (one pass in SQL).
    prisma.$queryRaw<PendingRow[]>`
      SELECT
        COALESCE(SUM(CASE WHEN "dueDate" IS NOT NULL AND "dueDate" < ${now} THEN due END), 0)::float AS overdue,
        COALESCE(SUM(CASE WHEN "dueDate" IS NOT NULL AND "dueDate" >= ${now} THEN due END), 0)::float AS not_due,
        COALESCE(SUM(CASE WHEN "dueDate" IS NULL THEN due END), 0)::float AS no_date
      FROM (
        SELECT s."dueDate", s."totalAmount" - COALESCE(pp.paid, 0) AS due
        FROM "Sale" s
        LEFT JOIN (SELECT "saleId", SUM(amount) AS paid FROM "Payment" GROUP BY "saleId") pp ON pp."saleId" = s.id
      ) x
      WHERE due > 0.005`,
  ]);

  const totalSales = round2(sales.reduce((s, sale) => s + sale.totalAmount, 0));
  const moneyReceived = round2(payments.reduce((s, p) => s + p.amount, 0));
  const opening = vendorsOpening._sum.openingBalance || 0;
  const p = pendingRows[0] ?? { overdue: 0, not_due: 0, no_date: 0 };
  const pending = {
    overdue: round2(p.overdue),
    notDue: round2(p.not_due),
    noDate: round2(p.no_date + opening), // bills without a due date + opening balances
  };

  const fishTotals = new Map<string, { amount: number; qty: number; unit: string; min: number; max: number }>();
  const vendorTotals = new Map<number, { name: string; amount: number; count: number }>();
  const weeks = new Map<string, { sales: number; received: number; count: number }>();
  const week = (d: Date) => {
    const k = weekStart(d);
    const w = weeks.get(k) ?? { sales: 0, received: 0, count: 0 };
    weeks.set(k, w);
    return w;
  };
  for (const sale of sales) {
    const v = vendorTotals.get(sale.vendor.id) ?? { name: sale.vendor.name, amount: 0, count: 0 };
    v.amount += sale.totalAmount;
    v.count += 1;
    vendorTotals.set(sale.vendor.id, v);
    const w = week(sale.createdAt);
    w.sales += sale.totalAmount;
    w.count += 1;
    for (const item of sale.items) {
      const f = fishTotals.get(item.fish.name) ?? { amount: 0, qty: 0, unit: item.fish.unit, min: Infinity, max: 0 };
      f.amount += item.subtotal;
      f.qty += item.quantity;
      f.min = Math.min(f.min, item.unitPrice);
      f.max = Math.max(f.max, item.unitPrice);
      fishTotals.set(item.fish.name, f);
    }
  }
  for (const pay of payments) week(pay.paidAt).received += pay.amount;

  const rates = Array.from(fishTotals.entries())
    .map(([name, f]) => ({
      name,
      amount: round2(f.amount),
      qty: round2(f.qty),
      unit: f.unit,
      avgRate: f.qty ? round2(f.amount / f.qty) : 0,
      minRate: f.min === Infinity ? 0 : f.min,
      maxRate: f.max,
    }))
    .sort((a, b) => b.amount - a.amount);
  const topVendors = Array.from(vendorTotals.entries())
    .map(([id, v]) => ({ id, name: v.name, amount: round2(v.amount), count: v.count }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  const weekly = Array.from(weeks.entries())
    .map(([weekOf, w]) => ({ weekOf, sales: round2(w.sales), received: round2(w.received), count: w.count }))
    .sort((a, b) => a.weekOf.localeCompare(b.weekOf));

  return NextResponse.json({
    range,
    from: start.toISOString(),
    to: end.toISOString(),
    totalSales,
    moneyReceived,
    billToReceive: round2(pending.overdue + pending.notDue + pending.noDate),
    pending,
    salesCount: sales.length,
    creditGiven: round2(sales.reduce((s, x) => s + x.creditAmount, 0)),
    bestSelling: rates.slice(0, 5), // kept for compatibility
    rates,
    weekly,
    topVendors,
  });
}
