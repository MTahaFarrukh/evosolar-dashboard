import { prisma } from "@/lib/prisma";

export const READING_RETENTION_DAYS = 60;

export async function purgeExpiredReadings(options?: {
  now?: Date;
  retentionDays?: number;
  batchSize?: number;
}): Promise<{ deleted: number }> {
  const now = options?.now ?? new Date();
  const retentionDays = options?.retentionDays ?? READING_RETENTION_DAYS;
  const batchSize = Math.max(1, options?.batchSize ?? 5_000);
  const cutoff = new Date(
    now.getTime() - retentionDays * 24 * 60 * 60 * 1000,
  );

  let deleted = 0;

  for (;;) {
    const rows = await prisma.reading.findMany({
      where: { ts: { lt: cutoff } },
      select: { id: true },
      take: batchSize,
    });

    if (rows.length === 0) break;

    const result = await prisma.reading.deleteMany({
      where: { id: { in: rows.map((row) => row.id) } },
    });
    deleted += result.count;

    if (rows.length < batchSize || result.count === 0) break;
  }

  return { deleted };
}
