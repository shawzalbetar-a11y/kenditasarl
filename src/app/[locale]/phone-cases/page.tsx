import PhoneCasesCatalogClient from "@/components/ui/PhoneCasesCatalogClient";
import { fetchPublishedPhoneCaseCatalogData } from "@/lib/server/phoneCaseCatalog";
import type { PhoneCaseCatalogMode } from "@/lib/phoneCaseCatalogProjection";

export const dynamic = "force-dynamic";

export default async function PhoneCasesPage({
  searchParams,
}: {
  searchParams?: { mode?: string; search?: string };
}) {
  const { products, brands, models } = await fetchPublishedPhoneCaseCatalogData();

  const rawMode = String(searchParams?.mode || "all").toLowerCase();
  const initialMode: PhoneCaseCatalogMode =
    rawMode === "ready" || rawMode === "blank" ? rawMode : "all";
  const initialSearch = typeof searchParams?.search === "string" ? searchParams.search : "";

  return (
    <PhoneCasesCatalogClient
      initialProducts={products}
      brands={brands}
      models={models}
      initialMode={initialMode}
      initialSearch={initialSearch}
    />
  );
}
