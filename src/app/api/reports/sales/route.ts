import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseRange, round2 } from "@/lib/range";

type Row = { id: number; createdAt: Date; dueDate: Date | null; vendorId: number; vendorName: string; total: number; paid: number };

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const { start, end } = parseRange(sp);
  const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "30", 10) || 30));
  const offset = Math.max(0, parseInt(sp.get("offset") || "0", 10) || 0);
  const status = sp.get("status") || "all";
  const q = (sp.get("q") || "").trim().slice(0, 60);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;

  const search = q
    ? Prisma.sql`AND (v.name ILIKE ${like} OR EXISTS (
        SELECT 1 FROM "SaleItem" si JOIN "Fish" f ON f.id = si."fishId" WHERE si."saleId" = s.id AND f.name ILIKE ${like}))`
    : Prisma.empty;
  const statusSql =
    status === "paid" ? Prisma.sql`WHERE total - paid <= 0.005`
    : status === "credit" ? Prisma.sql`WHERE paid <= 0.005 AND total > 0`
    : status === "partial" ? Prisma.sql`WHERE paid > 0.005 AND total - paid > 0.005`
    : Prisma.empty;

  const base = Prisma.sql`
    WITH base AS (
      SELECT s.id, s."createdAt", s."dueDate", s."vendorId", v.name AS "vendorName",
             s."totalAmount"::float AS total, COALESCE(pp.paid, 0)::float AS paid
      FROM "Sale" s
      JOIN "Vendor" v ON v.id = s."vendorId"
      LEFT JOIN (SELECT "saleId", SUM(amount) AS paid FROM "Payment" GROUP BY "saleId") pp ON pp."saleId" = s.id
      WHERE s."createdAt" >= ${start} AND s."createdAt" <= ${end} ${search}
    ), f AS (SELECT * FROM base ${statusSql})`;

  const [totals, rows] = await Promise.all([
    prisma.$queryRaw<{ n: number; total: number; paid: number }[]>`
      ${base} SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0)::float AS total, COALESCE(SUM(paid), 0)::float AS paid FROM f`,
    prisma.$queryRaw<Row[]>`${base} SELECT * FROM f ORDER BY "createdAt" DESC, id DESC LIMIT ${limit} OFFSET ${offset}`,
  ]);

  const items = rows.length
    ? await prisma.saleItem.findMany({
        where: { saleId: { in: rows.map((r) => r.id) } },
        select: { saleId: true, quantity: true, unitPrice: true, subtotal: true, fish: { select: { name: true, unit: true } } },
      })
    : [];
  const bySale = new Map<number, { name: string; qty: number; unit: string; rate: number; amount: number }[]>();
  for (const it of items) {
    const list = bySale.get(it.saleId) ?? [];
    list.push({ name: it.fish.name, qty: it.quantity, unit: it.fish.unit, rate: it.unitPrice, amount: it.subtotal });
    bySale.set(it.saleId, list);
  }

  const t = totals[0] ?? { n: 0, total: 0, paid: 0 };
  return NextResponse.json({
    count: t.n,
    total: round2(t.total),
    paid: round2(t.paid),
    pending: round2(t.total - t.paid),
    sales: rows.map((r) => {
      const due = round2(r.total - r.paid);
      return {
        id: r.id,
        date: r.createdAt.toISOString(),
        dueDate: r.dueDate?.toISOString() ?? null,
        vendorId: r.vendorId,
        vendor: r.vendorName,
        total: round2(r.total),
        paid: round2(r.paid),
        due: due > 0.005 ? due : 0,
        status: due <= 0.005 ? "PAID" : r.paid > 0.005 ? "PARTIAL" : "CREDIT",
        items: bySale.get(r.id) ?? [],
      };
    }),
  });
}
