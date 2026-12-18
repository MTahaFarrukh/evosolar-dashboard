import { describe, expect, it, vi } from "vitest";
import { loginGoodWe } from "./session";
import { ProviderAuthError, ProviderRateLimitError } from "../types";

describe("unofficial GoodWe login", () => {
  it("sends credentials only to the fixed endpoint and rejects redirects", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "00000", data: { uid: "fixture-user", token: "fixture-token", api: "https://eu-gateway.semsportal.com/web/sems" } }), { status: 200 }));
    expect(await loginGoodWe("fixture@example.test", "fixture-password", fetcher, () => 1000)).toMatchObject({ uid: "fixture-user", token: "fixture-token", apiBase: "https://eu-gateway.semsportal.com/web/sems" });
    expect(fetcher.mock.calls[0]![0]).toBe("https://semsplus.goodwe.com/web/sems/sems-user/api/v1/auth/cross-login");
    const request = fetcher.mock.calls[0]![1];
    expect(request.redirect).toBe("error");
    expect(request.body).not.toContain("fixture-password");
  });
  it("reports rejected credentials and rate limits without revealing server content", async () => {
    const rejected = vi.fn().mockResolvedValue(new Response("secret", { status: 403 }));
    await expect(loginGoodWe("user", "password", rejected)).rejects.toBeInstanceOf(ProviderAuthError);
    const limited = vi.fn().mockResolvedValue(new Response("", { status: 429 }));
    await expect(loginGoodWe("user", "password", limited)).rejects.toBeInstanceOf(ProviderRateLimitError);
  });
});
