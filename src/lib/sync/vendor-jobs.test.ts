import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findFirst: vi.fn(), updateMany: vi.fn(), sync: vi.fn(), test: vi.fn(), backfill: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { vendorJob: { findFirst: mocks.findFirst, updateMany: mocks.updateMany } } }));
vi.mock("@/lib/data/admin", () => ({ testConnection: mocks.test }));
vi.mock("@/lib/sync/sync", () => ({ syncConnection: mocks.sync }));
vi.mock("@/lib/sync/backfill", () => ({ backfillConnectionHistory: mocks.backfill }));
import { processNextVendorJob } from "./vendor-jobs";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findFirst.mockResolvedValue({ id: "job", connectionId: "connection", type: "SYNC" });
  mocks.updateMany.mockResolvedValue({ count: 1 });
});
describe("manual vendor jobs", () => {
  it("claims and completes a sync", async () => {
    mocks.sync.mockResolvedValue({ status: "OK", plants: 1, readings: 2, alarms: 0 });
    expect(await processNextVendorJob()).toBe(true);
    expect(mocks.sync).toHaveBeenCalledWith("connection", { force: true });
    expect(mocks.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SUCCEEDED" }) }));
  });
  it("does not execute a job claimed by another worker", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    await processNextVendorJob();
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it("stores a generic failure instead of exception details", async () => {
    mocks.sync.mockRejectedValue(new Error("secret"));
    await processNextVendorJob();
    expect(mocks.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "FAILED", message: "Action failed. Please retry." }) }));
  });
});
