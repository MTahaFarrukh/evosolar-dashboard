import { createHash } from "node:crypto";
import { ProviderAuthError, ProviderError, ProviderRateLimitError } from "../types";

// Unofficial SEMS+ web protocol. Kept isolated and disabled in the factory
// until plant discovery, units, alarms and account behavior are verified.
const LOGIN_URL = "https://semsplus.goodwe.com/web/sems/sems-user/api/v1/auth/cross-login";
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
export type GoodWeSession = { uid: string; token: string };
export type GoodWeWebSession = GoodWeSession & {
  apiBase: string; tokenHeader: Record<string, string | number>;
};

// SEMS+ International (HK) and Europe (EU) gateway origins and base paths.
export function approvedGoodWeGateway(value: unknown): string {
  if (
    value !== "https://hk-gateway.semsportal.com/web/sems" &&
    value !== "https://eu-gateway.semsportal.com/web/sems"
  ) {
    throw new ProviderError("GOODWE", "GoodWe returned an unapproved regional gateway.");
  }
  return value;
}

export function makeSignature(session: GoodWeSession, timestamp: number): string {
  const digest = createHash("sha256").update(`${timestamp}@${session.uid}@${session.token}`).digest("hex");
  return Buffer.from(`${digest}@${timestamp}`).toString("base64");
}

export async function loginGoodWe(
  account: string, password: string, fetchImpl: FetchLike, now = Date.now,
): Promise<GoodWeWebSession> {
  if (!account.trim() || !password) throw new ProviderAuthError("GOODWE", "GoodWe credentials are required.");
  const emptySession = { uid: "", token: "" };
  const passwordHash = createHash("md5").update(password).digest("hex");
  let response: Response;
  try {
    response = await fetchImpl(LOGIN_URL, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json", Accept: "application/json, text/plain, */*",
        Origin: "https://semsplus.goodwe.com", Referer: "https://semsplus.goodwe.com/",
        Token: JSON.stringify({ ...emptySession, timestamp: 0, client: "semsPlusWeb", version: "", language: "en" }),
        "X-Signature": makeSignature(emptySession, now()),
      },
      body: JSON.stringify({ account: account.trim(), pwd: Buffer.from(passwordHash).toString("base64"), agreement: 1, isChinese: false, isLocal: false }),
    });
  } catch {
    throw new ProviderError("GOODWE", "GoodWe login request failed.");
  }
  if (response.status === 429) throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
  if (response.status === 401 || response.status === 403) throw new ProviderAuthError("GOODWE", "GoodWe login rejected.");
  if (!response.ok) throw new ProviderError("GOODWE", "GoodWe login request failed.");
  let body: unknown;
  try { body = await response.json(); } catch { throw new ProviderError("GOODWE", "GoodWe returned an invalid response."); }
  if (!body || typeof body !== "object") throw new ProviderError("GOODWE", "GoodWe returned an invalid response.");
  const result = body as { code?: unknown; data?: unknown };
  if (result.code === "GY0429") throw new ProviderRateLimitError("GOODWE", "GoodWe rate limit reached.", 60000);
  if (![0, "0", "00000"].includes(result.code as string | number)) throw new ProviderAuthError("GOODWE", "GoodWe login rejected.");
  if (!result.data || typeof result.data !== "object") throw new ProviderAuthError("GOODWE", "GoodWe returned no session.");
  const data = result.data as { uid?: unknown; token?: unknown; api?: unknown; timestamp?: unknown; client?: unknown; version?: unknown; language?: unknown; uuid?: unknown };
  if (typeof data.uid !== "string" || !data.uid || typeof data.token !== "string" || !data.token) throw new ProviderAuthError("GOODWE", "GoodWe returned no session.");
  const apiBase = approvedGoodWeGateway(data.api);
  const tokenHeader: Record<string, string | number> = { uid: data.uid, token: data.token };
  for (const key of ["timestamp", "client", "version", "language", "uuid"] as const) {
    const value = data[key];
    if (typeof value === "string" || typeof value === "number") tokenHeader[key] = value;
  }
  return { uid: data.uid, token: data.token, apiBase, tokenHeader };
}
