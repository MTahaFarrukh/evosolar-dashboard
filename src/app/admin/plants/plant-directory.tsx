"use client";

import { useReadingClock } from "@/components/dashboard/live-controls";
import { displayPlant, type OverviewData } from "@/components/dashboard/overview-data";
import { PlantsTable } from "@/components/dashboard/plants-table";

export function PlantDirectory({ snapshots, initialTime, ...table }: {
  snapshots: OverviewData["plants"];
  initialTime: number;
  clients: Record<string, string | null>;
  codes: Record<string, string>;
  assignments: Record<string, React.ReactNode>;
}) {
  const now = useReadingClock(initialTime);
  return <PlantsTable plants={snapshots.map((plant) => displayPlant(plant, now))} {...table} />;
}
