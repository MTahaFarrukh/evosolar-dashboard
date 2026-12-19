"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClientDataScope } from "@/lib/authz";
import { encryptJson } from "@/lib/encryption";
import type { FormState } from "@/lib/form-state";
import { prisma } from "@/lib/prisma";

const fields = z.object({
  label: z.string().trim().min(2).max(80),
  stationCode: z.string().trim().min(1).max(200),
  userName: z.string().trim().min(1).max(200),
  systemCode: z.string().min(1).max(500).refine((value) => value.trim().length > 0),
});

export async function addPrivateConnection(_previous: FormState, form: FormData): Promise<FormState> {
  const { clientId } = await requireClientDataScope();
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the label, station code, API username and system code." };

  const { label, stationCode, userName, systemCode } = parsed.data;
  try {
    await prisma.connection.create({
      data: {
        ownerClientId: clientId,
        privateStationCode: stationCode,
        platform: "FUSIONSOLAR",
        label,
        credentialsEnc: encryptJson({ userName, systemCode }),
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "This station already has a private connection." };
    }
    return { error: "Could not save the connection." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/connections");
  return { success: "Connection saved. The worker will check the selected station on its next sync." };
}
