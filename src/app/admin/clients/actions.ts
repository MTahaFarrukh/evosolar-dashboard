"use server";

import { z } from "zod";
import { requireAdminDataScope } from "@/lib/authz";
import { DataAccessError } from "@/lib/data";
import { createClientWithUser } from "@/lib/data/admin";
import type { FormState } from "@/lib/form-state";
import { revalidateAdminViews } from "@/lib/revalidate";

const createClientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Client name must be at least 2 characters.")
    .max(100, "Client name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(200, "Password is too long."),
});

export async function createClientAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const scope = await requireAdminDataScope();

  const parsed = createClientSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form values.",
    };
  }

  try {
    await createClientWithUser(scope, parsed.data);
    revalidateAdminViews();
    return {
      success:
        "Client and login created. Assign plants from this page or the Plants page.",
    };
  } catch (error) {
    if (error instanceof DataAccessError) {
      return { error: error.message };
    }
    return { error: "Could not create the client." };
  }
}
