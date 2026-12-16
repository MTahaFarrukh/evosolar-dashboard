import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { DataScope } from "@/lib/data";
import { withDbRetry } from "@/lib/db-retry";
import { prisma } from "@/lib/prisma";

export async function currentDataScope(): Promise<DataScope> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const userId = session.user.id;
  // Every admin and client action starts here, so this is also the query that
  // absorbs a stale pooled connection (for example after the DB pooler closed
  // an idle one). Without the retry the first click after idle can fail.
  const user = await withDbRetry(() =>
    prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, clientId: true },
    }),
  );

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

export async function requireAdminDataScope(): Promise<{
  role: "ADMIN";
}> {
  const scope = await currentDataScope();
  if (scope.role !== "ADMIN") {
    redirect("/dashboard");
  }
  return scope;
}

export async function requireClientDataScope(): Promise<{
  role: "CLIENT";
  clientId: string;
}> {
  const scope = await currentDataScope();
  if (scope.role !== "CLIENT") {
    redirect("/admin");
  }
  return scope;
}
