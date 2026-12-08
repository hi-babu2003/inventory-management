import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return NextResponse.json({ error: "Phone number already in use" }, { status: 409 });
    if (e.code === "P2025") return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  console.error(e);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}

/** Parse a positive integer route id or throw 404. */
export function parseId(raw: string): number {
  if (!/^\d{1,9}$/.test(raw)) throw new ApiError("Not found", 404);
  return parseInt(raw, 10);
}

/** Trimmed string field with a max length; returns "" when missing. */
export function str(form: FormData, key: string, max: number): string {
  const v = form.get(key);
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > max) throw new ApiError(`${key} is too long (max ${max} characters)`);
  return s;
}

/** Finite number within [min, max] or throw. Empty string -> fallback when provided. */
export function num(raw: unknown, label: string, min: number, max: number, fallback?: number): number {
  if ((raw === null || raw === undefined || raw === "") && fallback !== undefined) return fallback;
  const n = typeof raw === "number" ? raw : parseFloat(String(raw));
  if (!Number.isFinite(n) || n < min || n > max) throw new ApiError(`${label} must be between ${min} and ${max}`);
  return Math.round(n * 100) / 100;
}
