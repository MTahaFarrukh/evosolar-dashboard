"use server";

import { z } from "zod";
import { requireAdminDataScope } from "@/lib/authz";
import { DataAccessError } from "@/lib/data";
import {
  createConnection,
  deleteConnection,
  syncConnectionNow,
  testConnection,
} from "@/lib/data/admin";
import type { ActionResult, FormState } from "@/lib/form-state";
import { revalidateAdminViews } from "@/lib/revalidate";

const createConnectionSchema = z.object({
  platform: z.literal("FUSIONSOLAR"),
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
    .min(1, "FusionSolar username is required.")
    .max(200),
  systemCode: z
    .string()
    .trim()
    .min(1, "FusionSolar system code is required.")
    .max(500),
});

export async function createConnectionAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const scope = await requireAdminDataScope();
  const platform = String(formData.get("platform") ?? "FUSIONSOLAR");

  if (platform !== "FUSIONSOLAR") {
    return { error: "Only FusionSolar is available in Phase 1." };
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

export async function testConnectionAction(
  connectionId: string,
): Promise<ActionResult> {
  const scope = await requireAdminDataScope();

  try {
    const result = await testConnection(scope, connectionId);
    revalidateAdminViews();
    return { ok: result.ok, message: result.message };
  } catch (error) {
    if (error instanceof DataAccessError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "Connection test could not run." };
  }
}

export async function syncConnectionAction(
  connectionId: string,
): Promise<ActionResult> {
  const scope = await requireAdminDataScope();

  try {
    const outcome = await syncConnectionNow(scope, connectionId);
    revalidateAdminViews();

    if (outcome.status === "OK") {
      return {
        ok: true,
        message: `Sync complete: ${outcome.plants} plants, ${outcome.readings} new readings, ${outcome.alarms} alarms.`,
      };
    }

    if (outcome.status === "SKIPPED") {
      return {
        ok: false,
        message: "Sync was skipped because this connection is not available.",
      };
    }

    return {
      ok: false,
      message:
        outcome.error ??
        `Sync finished with status ${outcome.status.toLowerCase()}.`,
    };
  } catch (error) {
    if (error instanceof DataAccessError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "Sync could not run." };
  }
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
