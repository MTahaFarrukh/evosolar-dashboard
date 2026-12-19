import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), create: vi.fn(), findConnection: vi.fn(), findUnique: vi.fn() }));
vi.mock("@/lib/authz", () => ({ requireAdminDataScope: mocks.requireAdmin }));
vi.mock("@/lib/prisma", () => ({ prisma: { connection: { findUnique: mocks.findConnection }, vendorJob: { create: mocks.create, findUnique: mocks.findUnique } } }));
vi.mock("@/lib/data/admin", () => ({ createConnection: vi.fn(), deleteConnection: vi.fn() }));
vi.mock("@/lib/revalidate", () => ({ revalidateAdminViews: vi.fn() }));
import { enqueueConnectionJobAction, getConnectionJobAction } from "./actions";

beforeEach(() => { vi.resetAllMocks(); mocks.requireAdmin.mockResolvedValue({ role: "ADMIN" }); });
describe("manual job authorization", () => {
  it("blocks non-admins before creating or reading a job", async () => {
    mocks.requireAdmin.mockRejectedValue(new Error("denied"));
    await expect(enqueueConnectionJobAction("connection", "SYNC")).rejects.toThrow("denied");
    await expect(getConnectionJobAction("job")).rejects.toThrow("denied");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
  it("rejects private connections before creating an admin job", async () => {
    mocks.findConnection.mockResolvedValue(null);
    await expect(enqueueConnectionJobAction("private", "SYNC")).resolves.toMatchObject({ ok: false });
    expect(mocks.findConnection).toHaveBeenCalledWith({
      where: { id: "private", ownerClientId: null },
      select: { id: true },
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("queues an admin request without contacting a vendor", async () => {
    mocks.findConnection.mockResolvedValue({ id: "connection" });
    mocks.create.mockResolvedValue({ id: "job" });
    expect(await enqueueConnectionJobAction("connection", "SYNC")).toMatchObject({ ok: true, jobId: "job" });
    expect(mocks.create).toHaveBeenCalledWith({ data: { connectionId: "connection", type: "SYNC" }, select: { id: true } });
  });
});
