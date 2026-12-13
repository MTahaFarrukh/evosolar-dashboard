import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/auth";

export type AppSession = Session & {
  user: NonNullable<Session["user"]>;
};

export type ClientSession = AppSession & {
  user: {
    clientId: string;
  };
};

export async function requireSession(): Promise<AppSession> {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  return session as AppSession;
}

export async function requireAdminSession(): Promise<AppSession> {
  const session = await requireSession();
  if (session.user.role !== "ADMIN") {
    redirect("/dashboard");
  }
  return session;
}

export async function requireClientSession(): Promise<ClientSession> {
  const session = await requireSession();
  if (session.user.role !== "CLIENT") {
    redirect("/admin");
  }
  if (!session.user.clientId) {
    redirect("/access-denied");
  }
  return session as ClientSession;
}
