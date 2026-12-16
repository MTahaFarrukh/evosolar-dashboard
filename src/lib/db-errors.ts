import { Prisma } from "@prisma/client";

/**
 * Prisma error codes that mean "the database connection hiccuped", not
 * "the query is wrong". P1001/P1002 cannot reach the server, P1008 timeout,
 * P1017 server closed the connection, P2024 pool timeout, P2037 too many
 * connections.
 */
const TRANSIENT_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
  "P2037",
]);

const TRANSIENT_MESSAGE =
  /connection (?:reset|terminated|closed|refused|timed out)|forcibly closed|econnreset|etimedout|epipe|server has closed the connection|can't reach database server|timed out fetching a new connection|kind: io|socket hang up/i;

function isPrismaError(error: unknown): error is Error {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Error && error.name.startsWith("PrismaClient"))
  );
}

/**
 * True only for database connection problems that are worth retrying (for
 * example Windows code 10054 ConnectionReset after the PC slept, or Supabase
 * dropping an idle pooled connection). Vendor/API errors are never matched,
 * because only Prisma errors are considered.
 */
export function isTransientDbError(error: unknown): boolean {
  if (!isPrismaError(error)) return false;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_CODES.has(error.code);
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    if (error.errorCode) return TRANSIENT_CODES.has(error.errorCode);
    return TRANSIENT_MESSAGE.test(error.message);
  }

  return TRANSIENT_MESSAGE.test(error.message);
}
