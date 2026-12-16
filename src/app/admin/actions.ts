"use server";

import { requireAdminDataScope } from "@/lib/authz";
import { DataAccessError } from "@/lib/data";
import { assignPlantToClient } from "@/lib/data/admin";
import { isTransientDbError } from "@/lib/db-errors";
import type { FormState } from "@/lib/form-state";
import { revalidateAdminViews } from "@/lib/revalidate";

function failureMessage(error: unknown, fallback: string): string {
  if (error instanceof DataAccessError) return error.message;
  if (isTransientDbError(error)) {
    return "The database connection dropped. Please press the button once more.";
  }
  return fallback;
}

/**
 * Assigns a plant to a client. Used by both the Plants page (pick a client
 * for a plant) and the Clients page (pick a plant for a client).
 *
 * Errors are returned to the form instead of being swallowed, so a failed
 * attempt never looks like a button that "did nothing".
 */
export async function assignPlantToClientAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const scope = await requireAdminDataScope();

  const plantId = String(formData.get("plantId") ?? "").trim();
  const clientId = String(formData.get("clientId") ?? "").trim();
  if (!plantId || !clientId) {
    return { error: "Choose a client and a plant first." };
  }

  try {
    await assignPlantToClient(scope, { plantId, clientId });
    revalidateAdminViews();
    return { success: "Assigned." };
  } catch (error) {
    return { error: failureMessage(error, "Could not assign the plant.") };
  }
}

export async function unassignPlantAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const scope = await requireAdminDataScope();

  const plantId = String(formData.get("plantId") ?? "").trim();
  if (!plantId) {
    return { error: "Plant is missing." };
  }

  try {
    await assignPlantToClient(scope, { plantId, clientId: null });
    revalidateAdminViews();
    return { success: "Unassigned." };
  } catch (error) {
    return { error: failureMessage(error, "Could not unassign the plant.") };
  }
}
