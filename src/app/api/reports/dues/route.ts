import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/range";

type Row = { id: number; vendorId: number; name: string; phone: string; dueDate: Date | null; due: number };
const DAY = 86400000;

export async function GET() {
  const now = new Date();
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT s.id, s."vendorId", v.name, v.phone, s."dueDate", (s."totalAmount" - COALESCE(pp.paid, 0))::float AS due
    FROM "Sale" s
    JOIN "Vendor" v ON v.id = s."vendorId"
    LEFT JOIN (SELECT "saleId", SUM(amount) AS paid FROM "Payment" GROUP BY "saleId") pp ON pp."saleId" = s.id
    WHERE s."totalAmount" - COALESCE(pp.paid, 0) > 0.005`;
  const opening = await prisma.vendor.aggregate({ _sum: { openingBalance: true } });

  const aging = { overdue1to7: 0, overdue8to15: 0, overdue16plus: 0, dueNext7: 0, dueLater: 0, noDate: Math.max(0, opening._sum.openingBalance || 0) };
  const upcoming = new Map<string, number>(); // next 7 days, by date
  const vendors = new Map<number, { id: number; name: string; phone: string; overdue: number; oldestDays: number; bills: number }>();

  for (const r of rows) {
    if (!r.dueDate) {
      aging.noDate += r.due;
      continue;
    }
    const diff = (now.getTime() - r.dueDate.getTime()) / DAY; // >0 = days overdue
    if (diff > 0) {
      const days = Math.ceil(diff);
      if (days <= 7) aging.overdue1to7 += r.due;
      else if (days <= 15) aging.overdue8to15 += r.due;
      else aging.overdue16plus += r.due;
      const v = vendors.get(r.vendorId) ?? { id: r.vendorId, name: r.name, phone: r.phone, overdue: 0, oldestDays: 0, bills: 0 };
      v.overdue += r.due;
      v.bills += 1;
      v.oldestDays = Math.max(v.oldestDays, days);
      vendors.set(r.vendorId, v);
    } else if (-diff <= 7) {
      aging.dueNext7 += r.due;
      const key = r.dueDate.toISOString().slice(0, 10);
      upcoming.set(key, (upcoming.get(key) ?? 0) + r.due);
    } else {
      aging.dueLater += r.due;
    }
  }

  return NextResponse.json({
    aging: Object.fromEntries(Object.entries(aging).map(([k, v]) => [k, round2(v)])),
    upcoming: Array.from(upcoming.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, amount: round2(amount) })),
    overdueVendors: Array.from(vendors.values())
      .map((v) => ({ ...v, overdue: round2(v.overdue) }))
      .sort((a, b) => b.overdue - a.overdue)
      .slice(0, 200),
  });
}
