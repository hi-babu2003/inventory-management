import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseRange, round2 } from "@/lib/range";

export async function GET(req: NextRequest) {
  const { start, end } = parseRange(new URL(req.url).searchParams);
  const now = new Date();

  const vendors = await prisma.vendor.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    include: { sales: { include: { payments: true } } },
  });

  const rows = vendors.map((v) => {
    let sales = 0;
    let count = 0;
    let received = 0;
    let outstanding = v.openingBalance;
    let overdue = 0;
    let overdueDays = 0;
    for (const s of v.sales) {
      const paidAll = s.payments.reduce((a, p) => a + p.amount, 0);
      const due = s.totalAmount - paidAll;
      outstanding += due;
      if (due > 0.005 && s.dueDate && s.dueDate < now) {
        overdue += due;
        overdueDays = Math.max(overdueDays, Math.ceil((now.getTime() - s.dueDate.getTime()) / 86400000));
      }
      if (s.createdAt >= start && s.createdAt <= end) {
        sales += s.totalAmount;
        count += 1;
      }
      for (const p of s.payments) if (p.paidAt >= start && p.paidAt <= end) received += p.amount;
    }
    return {
      id: v.id,
      name: v.name,
      phone: v.phone,
      photoUrl: v.photoUrl,
      isFavorite: v.isFavorite,
      sales: round2(sales),
      salesCount: count,
      received: round2(received),
      outstanding: round2(outstanding),
      overdue: round2(overdue),
      overdueDays,
    };
  });

  return NextResponse.json(rows);
}
