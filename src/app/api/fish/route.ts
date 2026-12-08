import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errorResponse } from "@/lib/apiError";
import { parseFishForm } from "@/lib/fishForm";

/**
 * GET /api/fish                                  -> full array (New Sale)
 * GET /api/fish?limit=20&offset=0&category=ALL|LOW|SEA|RIVER|PRAWNS_CRAB&q=
 *                                                -> { items, total, hasMore, summary } (inventory page)
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (!sp.has("limit")) {
    const fish = await prisma.fish.findMany({ where: { active: true }, orderBy: { name: "asc" } });
    return NextResponse.json(fish);
  }

  const limit = Math.min(200, Math.max(1, parseInt(sp.get("limit")!, 10) || 20));
  const offset = Math.max(0, parseInt(sp.get("offset") || "0", 10) || 0);
  const category = sp.get("category") || "ALL";
  const q = (sp.get("q") || "").trim().slice(0, 80);

  const where: Prisma.FishWhereInput = { active: true };
  if (q) where.name = { contains: q, mode: "insensitive" };
  if (category === "SEA" || category === "RIVER" || category === "PRAWNS_CRAB") where.category = category;
  if (category === "LOW") {
    const low = await prisma.$queryRaw<{ id: number }[]>`SELECT id FROM "Fish" WHERE active = true AND "stockQty" <= "lowStockAt"`;
    where.id = { in: low.map((r) => r.id) };
  }

  const [items, total, summary] = await Promise.all([
    prisma.fish.findMany({ where, orderBy: { name: "asc" }, take: limit, skip: offset }),
    prisma.fish.count({ where }),
    offset === 0
      ? prisma.$queryRaw<{ totalStock: number; lowStockCount: number }[]>`
          SELECT COALESCE(SUM(GREATEST("stockQty", 0)), 0)::float8 AS "totalStock",
                 (COUNT(*) FILTER (WHERE "stockQty" <= "lowStockAt"))::int AS "lowStockCount"
          FROM "Fish" WHERE active = true`
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    items,
    total,
    hasMore: offset + items.length < total,
    summary: summary ? { totalStock: Math.round(summary[0].totalStock), lowStockCount: summary[0].lowStockCount } : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const { imageUrl, ...data } = await parseFishForm(req);
    const fish = await prisma.fish.create({ data: { ...data, imageUrl: imageUrl ?? null } });
    return NextResponse.json(fish, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
