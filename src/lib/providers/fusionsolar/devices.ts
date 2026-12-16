/**
 * Small in-memory cache of each connection's device list. Devices rarely
 * change, so the list is fetched at most once a day per connection (or again
 * when a plant we have never asked about shows up). This keeps API calls,
 * and therefore rate-limit pressure, low.
 */
export type DeviceRef = {
  id: string;
  typeId: number;
  stationCode: string;
};

type CacheEntry = {
  fetchedAt: number;
  requested: Set<string>;
  devices: DeviceRef[];
};

export const DEVICE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const cache = new Map<string, CacheEntry>();

export function getCachedDevices(
  connectionId: string,
  codes: string[],
  nowMs: number,
): DeviceRef[] | null {
  const entry = cache.get(connectionId);
  if (!entry) return null;
  if (nowMs - entry.fetchedAt > DEVICE_CACHE_TTL_MS) return null;
  for (const code of codes) {
    if (!entry.requested.has(code)) return null;
  }
  return entry.devices;
}

export function setCachedDevices(
  connectionId: string,
  codes: string[],
  devices: DeviceRef[],
  nowMs: number,
): void {
  cache.set(connectionId, {
    fetchedAt: nowMs,
    requested: new Set(codes),
    devices,
  });
}

export function clearDeviceCache(connectionId: string): void {
  cache.delete(connectionId);
}
