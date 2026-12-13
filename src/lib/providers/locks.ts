const tails = new Map<string, Promise<void>>();

/**
 * Serializes work per connection. Used around a full sync so the same
 * connection never runs twice concurrently in one worker process.
 */
export async function withConnectionLock<T>(
  connectionId: string,
  work: () => Promise<T>,
): Promise<T> {
  const previous = tails.get(connectionId) ?? Promise.resolve();

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const tail = previous.then(() => gate);
  tails.set(connectionId, tail);

  await previous;

  try {
    return await work();
  } finally {
    release();
    if (tails.get(connectionId) === tail) {
      tails.delete(connectionId);
    }
  }
}
