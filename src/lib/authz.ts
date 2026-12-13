import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { DataScope } from "@/lib/data";
import { prisma } from "@/lib/prisma";

export async function currentDataScope(): Promise<DataScope> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, clientId: true },
  });

  if (!user) {
    redirect("/login");
  }

  if (user.role === "ADMIN") {
    return { role: "ADMIN" };
  }

  if (!user.clientId) {
    redirect("/access-denied");
  }

  return { role: "CLIENT", clientId: user.clientId };
}
