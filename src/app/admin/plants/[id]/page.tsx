import { requireAdminDataScope } from "@/lib/authz";
import { PlantDetailPage } from "@/components/plant-detail/plant-detail-page";

export const metadata = {
  title: "Plant detail",
};

export default async function AdminPlantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const scope = await requireAdminDataScope();

  return (
    <PlantDetailPage
      scope={scope}
      plantId={id}
      backHref="/admin/plants"
      backLabel="Back to plants"
      showConnection
    />
  );
}
