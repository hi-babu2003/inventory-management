import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseVendorForm, errorResponse } from "@/lib/vendorForm";
import { num } from "@/lib/apiError";

type Balance = { vendorId: number; outstanding: number; overdue: boolean; nextDue: Date | null };

// Per-vendor balance computed in SQL (one pass) instead of loading every sale + payment.
const BALANCES = Prisma.sql`
  WITH sale_bal AS (
    SELECT s."vendorId", s."dueDate",
           s."totalAmount" - COALESCE(SUM(p.amount), 0) AS bal
    FROM "Sale" s
    LEFT JOIN "Payment" p ON p."saleId" = s.id
    GROUP BY s.id
  ),
  bal AS (
    SELECT "vendorId",
           SUM(bal)::float8 AS outstanding,
           COALESCE(BOOL_OR(bal > 0 AND "dueDate" < NOW()), false) AS overdue,
           MIN("dueDate") FILTER (WHERE bal > 0) AS "nextDue"
    FROM sale_bal
    GROUP BY "vendorId"
  )`;

type Row = {
  id: number;
  name: string;
  phone: string;
  photoUrl: string | null;
  isFavorite: boolean;
  address: string | null;
  reminderNote: string | null;
  reminderDate: Date | null;
  outstanding: number;
  overdue: boolean;
  dueDate: Date | null;
  total: number;
};

const shape = (r: Row) => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  photoUrl: r.photoUrl,
  isFavorite: r.isFavorite,
  address: r.address,
  outstanding: Math.round(r.outstanding * 100) / 100,
  overdue: r.overdue,
  dueDate: r.dueDate,
  reminderNote: r.reminderNote,
  reminderDate: r.reminderDate,
});

/**
 * GET /api/vendors                       -> full array (New Sale picker, statements)
 * GET /api/vendors?limit=20&offset=0&q=&status=ALL|PENDING|CLEARED
 *                                        -> { items, total, hasMore, summary } (vendor list page)
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const paged = sp.has("limit");
  const limit = paged ? Math.min(200, Math.max(1, parseInt(sp.get("limit")!, 10) || 20)) : 100000;
  const offset = Math.max(0, parseInt(sp.get("offset") || "0", 10) || 0);
  const q = (sp.get("q") || "").trim().slice(0, 80).replace(/[\\%_]/g, (c) => "\\" + c);
  const status = sp.get("status");

  const search = q ? Prisma.sql`AND (v.name ILIKE ${"%" + q + "%"} OR v.phone LIKE ${"%" + q + "%"})` : Prisma.empty;
  const balance = Prisma.sql`(v."openingBalance" + COALESCE(b.outstanding, 0))`;
  const statusFilter =
    status === "PENDING" ? Prisma.sql`AND ${balance} > 0` : status === "CLEARED" ? Prisma.sql`AND ${balance} <= 0` : Prisma.empty;

  const [rows, summary] = await Promise.all([
    prisma.$queryRaw<Row[]>(Prisma.sql`
      ${BALANCES}
      SELECT v.id, v.name, v.phone, v."photoUrl", v."isFavorite", v.address, v."reminderNote", v."reminderDate",
             ${balance}::float8 AS outstanding,
             COALESCE(b.overdue, false) AS overdue,
             b."nextDue" AS "dueDate",
             COUNT(*) OVER()::int AS total
      FROM "Vendor" v
      LEFT JOIN bal b ON b."vendorId" = v.id
      WHERE v.active = true ${search} ${statusFilter}
      ORDER BY v."isFavorite" DESC, v.name ASC
      LIMIT ${limit} OFFSET ${offset}
    `),
    paged && offset === 0
      ? prisma.$queryRaw<{ totalPending: number; vendorCount: number }[]>(Prisma.sql`
          ${BALANCES}
          SELECT COALESCE(SUM(${balance}), 0)::float8 AS "totalPending", COUNT(*)::int AS "vendorCount"
          FROM "Vendor" v LEFT JOIN bal b ON b."vendorId" = v.id
          WHERE v.active = true
        `)
      : Promise.resolve(null),
  ]);

  const items = rows.map(shape);
  if (!paged) return NextResponse.json(items);

  const total = rows[0]?.total ?? 0;
  return NextResponse.json({
    items,
    total,
    hasMore: offset + items.length < total,
    summary: summary ? { totalPending: Math.round(summary[0].totalPending * 100) / 100, vendorCount: summary[0].vendorCount } : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const { name, phone, address, photoUrl, form } = await parseVendorForm(req);
    const openingBalance = num(form.get("openingBalance"), "Opening balance", 0, 100_000_000, 0);
    const vendor = await prisma.vendor.create({
      data: { name, phone, address, openingBalance, photoUrl: photoUrl ?? null },
    });
    return NextResponse.json(vendor, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
