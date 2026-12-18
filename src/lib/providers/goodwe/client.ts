import { ProviderAuthError, ProviderError, ProviderRateLimitError, type NormalizedPlant } from "../types";
import { approvedGoodWeGateway, makeSignature, type FetchLike, type GoodWeWebSession } from "./session";
import { parseStationPage } from "./stations";

const MAX_PAGES = 100;
const PAGE_SIZE = 50;

export async function listGoodWeStations(session: GoodWeWebSession, fetchImpl: FetchLike, now = Date.now): Promise<NormalizedPlant[]> {
  const apiBase = approvedGoodWeGateway(session.apiBase);
  const plants: NormalizedPlant[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    let response: Response;
    try {
      response = await fetchImpl(`${apiBase}/sems-plant/api/portal/stations/page`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", Accept: "application/json", Token: JSON.stringify(session.tokenHeader), "X-Signature": makeSignature(session, now()) },
        body: JSON.stringify({ current: page, size: PAGE_SIZE }),
      });
    } catch { throw new ProviderError("GOODWE", "GoodWe station request failed."); }
    if (response.status === 429) throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
    if (response.status === 401 || response.status === 403) throw new ProviderAuthError("GOODWE", "GoodWe session was rejected.");
    if (!response.ok) throw new ProviderError("GOODWE", "GoodWe station request failed.");
    let body: unknown;
    try { body = await response.json(); } catch { throw new ProviderError("GOODWE", "GoodWe returned an invalid response."); }
    if (!body || typeof body !== "object") throw new ProviderError("GOODWE", "GoodWe returned an invalid response.");
    const result = body as { code?: unknown; data?: unknown };
    if (result.code === "GY0429") throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
    if (![0, "0", "00000"].includes(result.code as string | number)) throw new ProviderError("GOODWE", "GoodWe station request was rejected.");
    if (!result.data || typeof result.data !== "object" || (result.data as { current?: unknown }).current !== page) {
      throw new ProviderError("GOODWE", "GoodWe returned an unexpected page.");
    }
    const parsed = parseStationPage(result.data);
    for (const plant of parsed.plants) {
      if (seen.has(plant.externalCode)) throw new ProviderError("GOODWE", "GoodWe returned duplicate stations.");
      seen.add(plant.externalCode);
      plants.push(plant);
    }
    if (!parsed.hasMore) return plants;
  }
  throw new ProviderError("GOODWE", "GoodWe station list exceeds the page limit.");
}

/** Fetch a fixed SEMS+ monitoring path; never follow redirects or arbitrary hosts. */
export async function getGoodWeMonitoringData(session: GoodWeWebSession, path: string, fetchImpl: FetchLike, now = Date.now): Promise<unknown> {
  const apiBase = approvedGoodWeGateway(session.apiBase);
  if (!path.startsWith("/sems-plant/api/") || path.includes("..")) {
    throw new ProviderError("GOODWE", "GoodWe monitoring endpoint is not approved.");
  }
  let response: Response;
  try {
    response = await fetchImpl(`${apiBase}${path}`, {
      method: "GET", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { Accept: "application/json", Token: JSON.stringify(session.tokenHeader), "X-Signature": makeSignature(session, now()) },
    });
  } catch { throw new ProviderError("GOODWE", "GoodWe monitoring request failed."); }
  if (response.status === 429) throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
  if (response.status === 401 || response.status === 403) throw new ProviderAuthError("GOODWE", "GoodWe session was rejected.");
  if (!response.ok) throw new ProviderError("GOODWE", "GoodWe monitoring request failed.");
  let body: unknown;
  try { body = await response.json(); } catch { throw new ProviderError("GOODWE", "GoodWe returned an invalid response."); }
  if (!body || typeof body !== "object") throw new ProviderError("GOODWE", "GoodWe returned an invalid response.");
  const result = body as { code?: unknown; data?: unknown };
  if (result.code === "GY0429") throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
  if (result.code === "C0602") throw new ProviderAuthError("GOODWE", "GoodWe session was rejected.");
  if (![0, "0", "00000"].includes(result.code as string | number)) throw new ProviderError("GOODWE", "GoodWe monitoring request was rejected.");
  return result.data;
}
