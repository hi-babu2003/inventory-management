import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";

export const DEFAULT_PHONE = "1234567891";
export const DEFAULT_PASSWORD = "12345678";

/** Single admin row (id 1), created with default credentials on first use. */
export async function getAdmin() {
  const found = await prisma.admin.findUnique({ where: { id: 1 } });
  if (found) return found;
  return prisma.admin.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, phone: DEFAULT_PHONE, passwordHash: await hashPassword(DEFAULT_PASSWORD) },
  });
}
