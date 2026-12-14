import { requireClientDataScope } from "@/lib/authz";
import { PlantDetailPage } from "@/components/plant-detail/plant-detail-page";

export const metadata = {
  title: "Plant detail",
};

export default async function ClientPlantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const scope = await requireClientDataScope();

  return (
    <PlantDetailPage
      scope={scope}
      plantId={id}
      backHref="/dashboard"
      backLabel="Back to overview"
    />
  );
}
