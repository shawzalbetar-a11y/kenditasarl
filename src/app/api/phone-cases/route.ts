import { NextRequest, NextResponse } from "next/server";
import { fetchPublishedPhoneCaseCatalogData } from "@/lib/server/phoneCaseCatalog";
import {
  extractPhoneCaseFilterOptions,
  filterAndSortPhoneCaseCards,
  projectPhoneCaseCatalogCards,
  selectFeaturedPhoneCaseCards,
  type PhoneCaseCatalogMode,
  type PhoneCaseCatalogSortBy,
} from "@/lib/phoneCaseCatalogProjection";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const modeParam = (sp.get("mode") || "all") as PhoneCaseCatalogMode;
    const mode: PhoneCaseCatalogMode =
      modeParam === "ready" || modeParam === "blank" || modeParam === "all"
        ? modeParam
        : "all";
    const featuredOnly = sp.get("featured") === "1" || sp.get("featured") === "true";

    const { products, brands, models } = await fetchPublishedPhoneCaseCatalogData();

    if (featuredOnly) {
      const featuredCards = selectFeaturedPhoneCaseCards(products, brands, models);
      return NextResponse.json(
        {
          cards: featuredCards,
          totalCount: featuredCards.length,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const allCards = projectPhoneCaseCatalogCards({
      products,
      brands,
      models,
      mode,
    });

    const search = sp.get("search") || "";
    const brandId = sp.get("brandId") || "";
    const modelId = sp.get("modelId") || "";
    const colorHex = sp.get("colorHex") || "";
    const caseType = sp.get("caseType") || "";
    const maxPriceRaw = sp.get("maxPrice");
    const maxPrice = maxPriceRaw ? Number(maxPriceRaw) : undefined;
    const inStockOnly = sp.get("inStockOnly") === "1" || sp.get("inStockOnly") === "true";
    const sortBy = (sp.get("sortBy") || "newest") as PhoneCaseCatalogSortBy;

    const filterOptions = extractPhoneCaseFilterOptions(allCards, brandId || undefined);
    const filteredCards = filterAndSortPhoneCaseCards(allCards, {
      search,
      brandId,
      modelId,
      colorHex,
      caseType,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      inStockOnly,
      sortBy,
    });

    const page = Math.max(1, Number(sp.get("page") || 1) || 1);
    const limit = Math.min(60, Math.max(1, Number(sp.get("limit") || 24) || 24));
    const offset = (page - 1) * limit;
    const items = filteredCards.slice(0, page * limit);

    return NextResponse.json(
      {
        cards: items,
        totalCount: filteredCards.length,
        unfilteredCount: allCards.length,
        page,
        limit,
        hasMore: offset + limit < filteredCards.length,
        filterOptions,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "FAILED_TO_PROJECT_PHONE_CASES";
    console.error("[Store /api/phone-cases] Error:", message);
    return NextResponse.json(
      {
        error: "phone_cases_unavailable",
        cards: [],
        totalCount: 0,
        unfilteredCount: 0,
        hasMore: false,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
