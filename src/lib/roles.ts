export type AppRole = "ADMIN" | "CLIENT";

export function homePathForRole(role: AppRole): "/admin" | "/dashboard" {
  return role === "ADMIN" ? "/admin" : "/dashboard";
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "ADMIN";
}
