import { Prisma } from "@/generated/prisma/client";

/** A unique constraint refused the write (two items with the same normalized name). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
