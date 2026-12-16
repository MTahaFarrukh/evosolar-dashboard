import { beforeEach, describe, expect, it } from "vitest";
import { checkLoginRateLimit, recordLoginFailure, resetLoginRateLimits } from "./rate-limit";

beforeEach(() => resetLoginRateLimits());
describe("account login rate limit", () => {
  it("blocks repeated failures for the same account regardless of client address", () => {
    const account = "account:client@example.test";
    for (let i = 0; i < 8; i++) recordLoginFailure(account, 1000);
    expect(checkLoginRateLimit(account, 1001).blocked).toBe(true);
    expect(checkLoginRateLimit("account:another@example.test", 1001).blocked).toBe(false);
    expect(checkLoginRateLimit(account, 1000 + 15 * 60 * 1000).blocked).toBe(false);
  });
});
