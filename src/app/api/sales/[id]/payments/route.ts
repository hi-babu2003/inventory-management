import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, errorResponse, num, parseId } from "@/lib/apiError";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const saleId = parseId((await params).id);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new ApiError("Invalid request");
    const amount = num(body.amount, "Payment amount", 0.01, 100_000_000);
    const method: string = body.method === "UPI" ? "UPI" : "CASH";

    const sale = await prisma.sale.findUnique({ where: { id: saleId }, include: { payments: true } });
    if (!sale) throw new ApiError("Sale not found", 404);

    const alreadyPaid = sale.payments.reduce((s, p) => s + p.amount, 0);
    const outstanding = Math.round((sale.totalAmount - alreadyPaid) * 100) / 100;
    if (amount > outstanding + 0.01) throw new ApiError(`Amount exceeds outstanding balance of ${outstanding}`);

    const payment = await prisma.payment.create({ data: { saleId, amount, method } });
    return NextResponse.json(payment, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
