import { z } from "zod";
import { ProviderError, type NormalizedPlant } from "../types";

// Shape observed in a public, sanitized SEMS+ Web station-list capture.
// Capacity and location are deliberately not inferred until confirmed for
// this account. Vendor contact and address fields are never returned.
const pageSchema = z.object({
  dataList: z.array(z.object({ id: z.string().min(1), name: z.string().trim().min(1) })),
  current: z.number().int().positive(),
  size: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export function parseStationPage(data: unknown): { plants: NormalizedPlant[]; hasMore: boolean } {
  const parsed = pageSchema.safeParse(data);
  if (!parsed.success) throw new ProviderError("GOODWE", "GoodWe station list has an unexpected format.");
  const { dataList, current, size, total } = parsed.data;
  if (dataList.length > size || (dataList.length === 0 && (current - 1) * size < total)) {
    throw new ProviderError("GOODWE", "GoodWe station pagination is inconsistent.");
  }
  return {
    plants: dataList.map((station) => ({ externalCode: station.id, name: station.name, capacityKwp: null, latitude: null, longitude: null })),
    hasMore: current * size < total,
  };
}
