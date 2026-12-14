"use server";

import { requireAdminDataScope } from "@/lib/authz";
import { assignPlantToClient } from "@/lib/data/admin";
import { revalidateAdminViews } from "@/lib/revalidate";

export async function assignPlantToClientAction(
  formData: FormData,
): Promise<void> {
  const scope = await requireAdminDataScope();

  const plantId = String(formData.get("plantId") ?? "").trim();
  const clientId = String(formData.get("clientId") ?? "").trim() || null;
  if (!plantId) return;

  try {
    await assignPlantToClient(scope, { plantId, clientId });
    revalidateAdminViews();
  } catch {
    // The rendered forms only submit existing ids; ignore stale submissions.
  }
}

export async function unassignPlantAction(
  formData: FormData,
): Promise<void> {
  const scope = await requireAdminDataScope();
  const plantId = String(formData.get("plantId") ?? "").trim();
  if (!plantId) return;

  try {
    await assignPlantToClient(scope, { plantId, clientId: null });
    revalidateAdminViews();
  } catch {
    // Ignore stale submissions.
  }
}
