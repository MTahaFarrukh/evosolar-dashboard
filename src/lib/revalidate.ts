import { revalidatePath } from "next/cache";

export function revalidateAdminViews(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/connections");
  revalidatePath("/admin/plants");
  revalidatePath("/admin/clients");
  revalidatePath("/admin/alarms");
  revalidatePath("/dashboard");
}
