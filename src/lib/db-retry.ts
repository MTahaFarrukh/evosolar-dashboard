import { isTransientDbError } from "@/lib/db-errors";

export type DbRetryOptions = {
  /** How many extra attempts after the first one. Default 1. */
  retries?: number;
  /** Base pause before a retry in milliseconds. Default 750. */
  delayMs?: number;
  /** Called before each retry with a sanitized, secret-free description. */
  onRetry?: (info: { attempt: number; error: unknown }) => void;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs a database operation and retries it when (and only when) the failure
 * is a transient connection problem. Prisma discards the dead pooled
 * connection on its own, so a plain retry opens a fresh one.
 *
 * The callback must be safe to run twice. Build Prisma promises INSIDE the
 * callback, and do not wrap non-idempotent creates.
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  options: DbRetryOptions = {},
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 1);
  const delayMs = Math.max(0, options.delayMs ?? 750);
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries || !isTransientDbError(error)) {
        throw error;
      }
      options.onRetry?.({ attempt: attempt + 1, error });
      await sleep(delayMs * (attempt + 1));
    }
  }
}
