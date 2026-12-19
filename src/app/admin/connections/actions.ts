"use server";

import { z } from "zod";
import type { VendorJobType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdminDataScope } from "@/lib/authz";
import { DataAccessError } from "@/lib/data";
import {
  createConnection,
  deleteConnection,
} from "@/lib/data/admin";
import type { ActionResult, FormState } from "@/lib/form-state";
import { revalidateAdminViews } from "@/lib/revalidate";

const createConnectionSchema = z.object({
  platform: z.enum(["FUSIONSOLAR", "GOODWE"]),
  label: z
    .string()
    .trim()
    .min(2, "Connection label must be at least 2 characters.")
    .max(80, "Connection label is too long."),
  region: z.enum(["intl", "eu"]).optional(),
  baseUrl: z.string().trim().max(500).optional(),
  userName: z
    .string()
    .trim()
    .min(1, "Username is required.")
    .max(200),
  systemCode: z
    .string()
    .trim()
    .min(1, "Password or system code is required.")
    .max(500),
});

export async function createConnectionAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const scope = await requireAdminDataScope();
  const platform = String(formData.get("platform") ?? "FUSIONSOLAR");

  if (platform !== "FUSIONSOLAR" && platform !== "GOODWE") {
    return { error: "This platform is not available yet." };
  }

  const regionValue = String(formData.get("region") ?? "");

  const parsed = createConnectionSchema.safeParse({
    platform,
    label: String(formData.get("label") ?? ""),
    region:
      regionValue === "intl" || regionValue === "eu"
        ? regionValue
        : undefined,
    baseUrl: String(formData.get("baseUrl") ?? "").trim() || undefined,
    userName: String(formData.get("userName") ?? ""),
    systemCode: String(formData.get("systemCode") ?? ""),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form values.",
    };
  }

  try {
    await createConnection(scope, {
      platform: parsed.data.platform,
      label: parsed.data.label,
      region: parsed.data.region ?? null,
      baseUrl: parsed.data.baseUrl ?? null,
      userName: parsed.data.userName,
      systemCode: parsed.data.systemCode,
    });
    revalidateAdminViews();
    return {
      success:
        "Connection saved. Use Test to validate credentials, then Sync now.",
    };
  } catch (error) {
    if (error instanceof DataAccessError) {
      return { error: error.message };
    }
    return { error: "Could not save the connection." };
  }
}

export async function enqueueConnectionJobAction(connectionId: string, type: VendorJobType): Promise<{ ok: boolean; message: string; jobId?: string }> {
  await requireAdminDataScope();
  if (!connectionId || !["TEST", "SYNC", "BACKFILL"].includes(type)) {
    return { ok: false, message: "Invalid request." };
  }
  try {
    const connection = await prisma.connection.findUnique({
      where: { id: connectionId, ownerClientId: null },
      select: { id: true },
    });
    if (!connection) return { ok: false, message: "Connection not found." };
    const job = await prisma.vendorJob.create({ data: { connectionId, type }, select: { id: true } });
    return { ok: true, message: "Queued. Waiting for the worker.", jobId: job.id };
  } catch {
    return { ok: false, message: "Could not queue the request. Another request may already be running." };
  }
}

export async function getConnectionJobAction(jobId: string): Promise<{ status: string; message: string | null }> {
  await requireAdminDataScope();
  const job = await prisma.vendorJob.findUnique({ where: { id: jobId, connection: { ownerClientId: null } }, select: { status: true, message: true } });
  return job ?? { status: "FAILED", message: "Request no longer exists." };
}

export async function deleteConnectionAction(
  connectionId: string,
): Promise<ActionResult> {
  const scope = await requireAdminDataScope();

  try {
    await deleteConnection(scope, connectionId);
    revalidateAdminViews();
    return {
      ok: true,
      message: "Connection deleted along with its plants and history.",
    };
  } catch (error) {
    if (error instanceof DataAccessError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "Connection could not be deleted." };
  }
}
