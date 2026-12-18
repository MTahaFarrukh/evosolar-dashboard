"use client";

import DashboardError from "@/app/dashboard/error";

export default function AdminError({ reset }: { reset: () => void }) {
  return <DashboardError reset={reset} />;
}
