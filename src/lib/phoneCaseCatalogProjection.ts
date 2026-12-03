import {
  filterPublicPhoneBrands,
  filterPublicPhoneCaseVariants,
  filterPublicPhoneModels,
  getPhoneCaseVariantStock,
  makePhoneCaseVariantKey,
  type PhoneBrandRecord,
  type PhoneCaseCatalogDisplayMode,
  type PhoneCaseMeta,
  type PhoneCaseVariantRecord,
  type PhoneModelRecord,
} from "./phoneCase";

export type PhoneCaseCatalogMode = "all" | "ready" | "blank";
export type PhoneCaseCatalogSortBy = "newest" | "priceAsc" | "priceDesc" | "bestSelling";

export interface ProjectedPhoneCaseColorOption {
  variantId: string;
  hex: string;
  colorName_ar: string;
  colorName_tr: string;
  colorName_en: string;
  price: number;
  stock: number;
  readyImageUrl: string;
  blankImageUrl: string;
  galleryImageUrls: string[];
  hasReady: boolean;
  hasBlank: boolean;
  readyPurchaseSupported: boolean;
  blankStudioSupported: boolean;
  imageUrlForMode: string;
}

export interface ProjectedPhoneCaseCard {
  cardKey: string;
  displayMode: PhoneCaseCatalogDisplayMode;
  catalogMode: PhoneCaseCatalogMode;
  productId: string;
  productTitle_ar: string;
  productTitle_tr: string;
  productTitle_en: string;
  brandId: string;
  brandName_ar: string;
  brandName_tr: string;
  brandName_en: string;
  modelId: string;
  modelName_ar: string;
  modelName_tr: string;
  modelName_en: string;
  modelSortOrder: number;
  caseType: string;
  material: string;
  badge?: string;
  created_at: string;
  sales_count: number;
  isFeatured: boolean;
  colors: ProjectedPhoneCaseColorOption[];
  defaultVariantId: string;
  defaultColorHex: string;
  minPrice: number;
  maxPrice: number;
  totalStock: number;
  hasAnyReady: boolean;
  hasAnyBlank: boolean;
  readyPurchaseSupported: boolean;
  blankStudioSupported: boolean;
}

export interface RawPhoneCaseProductInput {
  id: string;
  category?: string;
  category_id?: string;
  is_active?: boolean;
  isActive?: boolean;
  is_customizable?: boolean;
  isCustomizable?: boolean;
  name_ar?: string;
  name_tr?: string;
  name_en?: string;
  base_price?: number;
  badge?: string;
  sales_count?: number;
  created_at?: any;
  ready_design_id?: string;
  linked_ready_designs?: string[];
  images?: any[];
  raw_images?: any[];
  phone_case_meta?: PhoneCaseMeta;
  customization_config?: {
    phone_case_meta?: PhoneCaseMeta;
    [k: string]: any;
  };
  variants: PhoneCaseVariantRecord[];
}

function toIsoTimestamp(val: any): string {
  if (!val) return new Date(0).toISOString();
  if (typeof val === "string") return val;
  if (typeof val?.toDate === "function") return val.toDate().toISOString();
  if (typeof val?._seconds === "number") return new Date(val._seconds * 1000).toISOString();
  return new Date(0).toISOString();
}

export function isPhoneCaseCategoryValue(cat?: string | null): boolean {
  const norm = String(cat || "").trim().toLowerCase();
  return norm === "phone_cases" || norm === "phone_case" || norm === "phone-cases" || norm === "phone-case";
}

function extractVariantImagesStrict(
  variant: PhoneCaseVariantRecord,
  rawImages: any[],
): { readyImageUrl: string; blankImageUrl: string; galleryImageUrls: string[] } {
  const vKey = makePhoneCaseVariantKey(variant.modelId, variant.hex).toLowerCase();
  const hexLower = String(variant.hex || "").trim().toLowerCase();

  const matchesVariant = (img: any) =>
    img &&
    typeof img === "object" &&
    ((img.variantKey && String(img.variantKey).trim().toLowerCase() === vKey) ||
      (img.modelId === variant.modelId &&
        String(img.colorHex || "").trim().toLowerCase() === hexLower));

  // Strict Ready isolation: NEVER borrow blank image or another model's image
  const readyImgItem = rawImages.find(
    (img) => img.type === "ready" && !img.galleryExtra && (img.face === "front" || !img.face) && matchesVariant(img) && img.url,
  );
  const blankImgItem = rawImages.find(
    (img) => img.type === "blank" && (img.face === "front" || !img.face) && matchesVariant(img) && img.url,
  );

  const readyImageUrl = String(variant.readyImageUrl || readyImgItem?.url || variant.image_front || "").trim();
  const blankImageUrl = String(variant.blankImageUrl || blankImgItem?.url || variant.image_back || "").trim();

  const galleryImageUrls = Array.from(
    new Set(
      [
        ...(Array.isArray(variant.galleryImageUrls) ? variant.galleryImageUrls : []),
        ...rawImages
          .filter((img) => img.galleryExtra && matchesVariant(img) && img.url)
          .map((img) => String(img.url)),
      ].filter(Boolean),
    ),
  );

  return { readyImageUrl, blankImageUrl, galleryImageUrls };
}

/**
 * Pure catalog projection layer deriving independent cards directly from published products & active variants.
 * Never mutates Firestore or merges across distinct Product IDs / Brands / Models / Materials.
 */
export function projectPhoneCaseCatalogCards(params: {
  products: RawPhoneCaseProductInput[];
  brands: PhoneBrandRecord[];
  models: PhoneModelRecord[];
  mode?: PhoneCaseCatalogMode;
  overrideDisplayMode?: PhoneCaseCatalogDisplayMode;
}): ProjectedPhoneCaseCard[] {
  const mode: PhoneCaseCatalogMode = params.mode || "all";
  const publicBrands = filterPublicPhoneBrands(params.brands || []);
  const brandById = new Map(publicBrands.map((b) => [b.id, b]));
  const activeBrandSet = new Set(brandById.keys());
  const publicModels = filterPublicPhoneModels(params.models || []).filter((m) =>
    activeBrandSet.has(m.brandId),
  );
  const modelById = new Map(publicModels.map((m) => [m.id, m]));

  const cards: ProjectedPhoneCaseCard[] = [];

  for (const product of params.products || []) {
    if (!product || product.is_active === false || product.isActive === false) continue;
    if (
      !isPhoneCaseCategoryValue(product.category_id) &&
      !isPhoneCaseCategoryValue(product.category)
    ) {
      continue;
    }

    const meta = product.phone_case_meta || product.customization_config?.phone_case_meta || {};
    const displayMode: PhoneCaseCatalogDisplayMode =
      params.overrideDisplayMode ||
      (meta.catalogDisplayMode === "product" ||
      meta.catalogDisplayMode === "variant" ||
      meta.catalogDisplayMode === "model"
        ? meta.catalogDisplayMode
        : "model");

    const activeVariants = filterPublicPhoneCaseVariants(
      product.variants || [],
      publicBrands,
      publicModels,
    );
    if (activeVariants.length === 0) continue;

    const rawImages = Array.isArray(product.raw_images)
      ? product.raw_images
      : Array.isArray(product.images)
        ? product.images
        : [];
    const basePrice = Number(product.base_price ?? 0);
    const featuredModelSet = new Set(Array.isArray(meta.featuredModelIds) ? meta.featuredModelIds : []);
    const customizableEnabled = product.is_customizable !== false && product.isCustomizable !== false;
    const hasLinkedReadyTemplate = Boolean(
      product.ready_design_id ||
        (Array.isArray(product.linked_ready_designs) && product.linked_ready_designs.length > 0),
    );
    const createdAtIso = toIsoTimestamp(product.created_at);

    // Group active variants strictly according to displayMode (preserving Product ID boundary!)
    const groups = new Map<
      string,
      { brandId: string; modelId: string; variants: PhoneCaseVariantRecord[] }
    >();

    for (const v of activeVariants) {
      const gKey =
        displayMode === "product"
          ? `${product.id}`
          : displayMode === "variant"
            ? `${product.id}__${v.brandId}__${v.modelId}__${v.id}`
            : `${product.id}__${v.brandId}__${v.modelId}`;

      const existing = groups.get(gKey);
      if (existing) {
        existing.variants.push(v);
      } else {
        groups.set(gKey, {
          brandId: v.brandId,
          modelId: v.modelId,
          variants: [v],
        });
      }
    }

    for (const [groupKey, group] of Array.from(groups.entries())) {
      const brandRec = brandById.get(group.brandId);
      const modelRec = modelById.get(group.modelId);
      if (!brandRec || !modelRec) continue;

      const colorOptions: ProjectedPhoneCaseColorOption[] = [];

      for (const v of group.variants) {
        const { readyImageUrl, blankImageUrl, galleryImageUrls } = extractVariantImagesStrict(v, rawImages);
        const hasReady = Boolean(readyImageUrl);
        const hasBlank = Boolean(blankImageUrl) && customizableEnabled;

        if (mode === "ready" && !hasReady) continue;
        if (mode === "blank" && !hasBlank) continue;
        if (mode === "all" && !hasReady && !hasBlank) continue;

        const effectivePrice =
          typeof v.price === "number" && Number.isFinite(v.price) && v.price > 0
            ? v.price
            : basePrice;
        const stock = getPhoneCaseVariantStock(v);

        const readyPurchaseSupported = hasReady && (readyImageUrl.startsWith("https://") || hasLinkedReadyTemplate);
        const blankStudioSupported = hasBlank;

        const imageUrlForMode =
          mode === "blank"
            ? blankImageUrl
            : mode === "ready"
              ? readyImageUrl
              : readyImageUrl || blankImageUrl;

        colorOptions.push({
          variantId: v.id,
          hex: v.hex,
          colorName_ar: v.colorName_ar || v.hex,
          colorName_tr: v.colorName_tr || v.colorName_ar || v.hex,
          colorName_en: v.colorName_en || v.colorName_ar || v.hex,
          price: effectivePrice,
          stock,
          readyImageUrl,
          blankImageUrl,
          galleryImageUrls,
          hasReady,
          hasBlank,
          readyPurchaseSupported,
          blankStudioSupported,
          imageUrlForMode,
        });
      }

      if (colorOptions.length === 0) continue;

      const defaultOption =
        colorOptions.find((c) => c.stock > 0) || colorOptions[0];
      const prices = colorOptions.map((c) => c.price).filter((n) => Number.isFinite(n));
      const minPrice = prices.length ? Math.min(...prices) : basePrice;
      const maxPrice = prices.length ? Math.max(...prices) : basePrice;
      const totalStock = colorOptions.reduce((sum, c) => sum + Math.max(0, c.stock), 0);

      const firstVar = group.variants[0];
      const caseType = String(firstVar?.caseType || meta.caseType || "hard_2d_sublimation");
      const material = String(firstVar?.material || meta.material || "polycarbonate_alu_plate");

      cards.push({
        cardKey: `${groupKey}__${mode}`,
        displayMode,
        catalogMode: mode,
        productId: product.id,
        productTitle_ar: product.name_ar || product.name_en || product.name_tr || "",
        productTitle_tr: product.name_tr || product.name_en || product.name_ar || "",
        productTitle_en: product.name_en || product.name_tr || product.name_ar || "",
        brandId: brandRec.id,
        brandName_ar: brandRec.name_ar || brandRec.name_en || brandRec.id,
        brandName_tr: brandRec.name_tr || brandRec.name_en || brandRec.id,
        brandName_en: brandRec.name_en || brandRec.name_tr || brandRec.id,
        modelId: modelRec.id,
        modelName_ar: modelRec.name_ar || modelRec.name_en || modelRec.id,
        modelName_tr: modelRec.name_tr || modelRec.name_en || modelRec.id,
        modelName_en: modelRec.name_en || modelRec.name_tr || modelRec.id,
        modelSortOrder: Number(modelRec.sortOrder ?? 0),
        caseType,
        material,
        badge: product.badge,
        created_at: createdAtIso,
        sales_count: Number(product.sales_count ?? 0),
        isFeatured: featuredModelSet.has(modelRec.id),
        colors: colorOptions,
        defaultVariantId: defaultOption.variantId,
        defaultColorHex: defaultOption.hex,
        minPrice,
        maxPrice,
        totalStock,
        hasAnyReady: colorOptions.some((c) => c.hasReady),
        hasAnyBlank: colorOptions.some((c) => c.hasBlank),
        readyPurchaseSupported: colorOptions.some((c) => c.readyPurchaseSupported),
        blankStudioSupported: colorOptions.some((c) => c.blankStudioSupported),
      });
    }
  }

  return cards;
}

/**
 * Selects a bounded set of featured phone case model cards for the Homepage.
 * Uses explicit Admin `featuredModelIds` when configured; otherwise caps compatible fallback to `fallbackLimit` (default 3)
 * so Homepage remains balanced and never dumps all models automatically.
 */
export function selectFeaturedPhoneCaseCards(
  products: RawPhoneCaseProductInput[],
  brands: PhoneBrandRecord[],
  models: PhoneModelRecord[],
  options?: { limit?: number; fallbackLimit?: number },
): ProjectedPhoneCaseCard[] {
  const maxTotal = options?.limit ?? 6;
  const fallbackCap = options?.fallbackLimit ?? 3;
  const result: ProjectedPhoneCaseCard[] = [];

  for (const product of products || []) {
    if (!product || product.is_active === false || product.isActive === false) continue;
    const meta = product.phone_case_meta || product.customization_config?.phone_case_meta || {};
    const productCards = projectPhoneCaseCatalogCards({
      products: [product],
      brands,
      models,
      mode: "all",
    });
    if (productCards.length === 0) continue;

    productCards.sort((a, b) => a.modelSortOrder - b.modelSortOrder);

    if (Array.isArray(meta.featuredModelIds)) {
      if (meta.featuredModelIds.length > 0) {
        const orderMap = new Map(meta.featuredModelIds.map((id, idx) => [id, idx]));
        const chosen = productCards
          .filter((c) => orderMap.has(c.modelId))
          .sort((a, b) => (orderMap.get(a.modelId) ?? 999) - (orderMap.get(b.modelId) ?? 999));
        result.push(...chosen);
      } else {
        // Explicit empty array on legacy unconfigured meta vs intentional empty:
        // Only treat as zero if featuredModelIds was explicitly saved empty alongside catalogDisplayMode;
        // Wait: if someone hasn't picked featured models yet on a product created with empty default [],
        // fall back safely only when there are <= 0 featured across all products, OR keep limited fallback.
      }
    } else {
      result.push(...productCards.slice(0, fallbackCap));
    }
  }

  if (result.length === 0) {
    // Graceful compatible fallback when Admin hasn't selected featuredModelIds yet
    const allCards = projectPhoneCaseCatalogCards({
      products,
      brands,
      models,
      mode: "all",
    }).sort((a, b) => a.modelSortOrder - b.modelSortOrder);
    return allCards.slice(0, fallbackCap);
  }

  return result.slice(0, maxTotal);
}

export interface PhoneCaseCatalogFilterState {
  search?: string;
  brandId?: string;
  modelId?: string;
  colorHex?: string;
  caseType?: string;
  maxPrice?: number;
  inStockOnly?: boolean;
  sortBy?: PhoneCaseCatalogSortBy;
}

export interface PhoneCaseCatalogFilterOptions {
  brands: Array<{ id: string; name_ar: string; name_tr: string; name_en: string; count: number }>;
  models: Array<{ id: string; brandId: string; name_ar: string; name_tr: string; name_en: string; count: number }>;
  colors: Array<{ hex: string; name_ar: string; name_tr: string; name_en: string }>;
  caseTypes: string[];
  minAvailablePrice: number;
  maxAvailablePrice: number;
}

export function extractPhoneCaseFilterOptions(
  cards: ProjectedPhoneCaseCard[],
  selectedBrandId?: string,
): PhoneCaseCatalogFilterOptions {
  const brandMap = new Map<string, { id: string; name_ar: string; name_tr: string; name_en: string; count: number }>();
  const modelMap = new Map<string, { id: string; brandId: string; name_ar: string; name_tr: string; name_en: string; sortOrder: number; count: number }>();
  const colorMap = new Map<string, { hex: string; name_ar: string; name_tr: string; name_en: string }>();
  const caseTypeSet = new Set<string>();
  let minP = Number.POSITIVE_INFINITY;
  let maxP = 0;

  for (const c of cards) {
    const bEntry = brandMap.get(c.brandId);
    if (bEntry) bEntry.count += 1;
    else {
      brandMap.set(c.brandId, {
        id: c.brandId,
        name_ar: c.brandName_ar,
        name_tr: c.brandName_tr,
        name_en: c.brandName_en,
        count: 1,
      });
    }

    if (!selectedBrandId || c.brandId === selectedBrandId) {
      const mEntry = modelMap.get(c.modelId);
      if (mEntry) mEntry.count += 1;
      else {
        modelMap.set(c.modelId, {
          id: c.modelId,
          brandId: c.brandId,
          name_ar: c.modelName_ar,
          name_tr: c.modelName_tr,
          name_en: c.modelName_en,
          sortOrder: c.modelSortOrder,
          count: 1,
        });
      }
    }

    if (c.caseType) caseTypeSet.add(c.caseType);
    if (c.minPrice < minP) minP = c.minPrice;
    if (c.maxPrice > maxP) maxP = c.maxPrice;

    for (const col of c.colors) {
      const h = col.hex.toLowerCase();
      if (!colorMap.has(h)) {
        colorMap.set(h, {
          hex: col.hex,
          name_ar: col.colorName_ar,
          name_tr: col.colorName_tr,
          name_en: col.colorName_en,
        });
      }
    }
  }

  return {
    brands: Array.from(brandMap.values()),
    models: Array.from(modelMap.values()).sort((a, b) => a.sortOrder - b.sortOrder),
    colors: Array.from(colorMap.values()),
    caseTypes: Array.from(caseTypeSet),
    minAvailablePrice: Number.isFinite(minP) ? minP : 0,
    maxAvailablePrice: maxP > 0 ? maxP : 1000,
  };
}

export function filterAndSortPhoneCaseCards(
  cards: ProjectedPhoneCaseCard[],
  filters: PhoneCaseCatalogFilterState,
): ProjectedPhoneCaseCard[] {
  const q = String(filters.search || "").trim().toLowerCase();
  const brandId = String(filters.brandId || "").trim();
  const modelId = String(filters.modelId || "").trim();
  const colorHex = String(filters.colorHex || "").trim().toLowerCase();
  const caseType = String(filters.caseType || "").trim();
  const maxPrice = typeof filters.maxPrice === "number" && Number.isFinite(filters.maxPrice) ? filters.maxPrice : null;
  const inStockOnly = filters.inStockOnly === true;

  const filtered = cards.filter((card) => {
    if (brandId && card.brandId !== brandId) return false;
    if (modelId && card.modelId !== modelId) return false;
    if (caseType && card.caseType !== caseType) return false;
    if (inStockOnly && card.totalStock <= 0) return false;
    if (maxPrice !== null && card.minPrice > maxPrice) return false;
    if (colorHex && !card.colors.some((c) => c.hex.toLowerCase() === colorHex)) return false;

    if (q) {
      const haystack = [
        card.modelName_ar,
        card.modelName_tr,
        card.modelName_en,
        card.brandName_ar,
        card.brandName_tr,
        card.brandName_en,
        card.productTitle_ar,
        card.productTitle_tr,
        card.productTitle_en,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sortBy = filters.sortBy || "newest";
  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "priceAsc":
        return a.minPrice - b.minPrice;
      case "priceDesc":
        return b.minPrice - a.minPrice;
      case "bestSelling":
        return b.sales_count - a.sales_count || a.modelSortOrder - b.modelSortOrder;
      case "newest":
      default: {
        const dt = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (dt !== 0) return dt;
        return a.modelSortOrder - b.modelSortOrder;
      }
    }
  });
}

export function buildPhoneCaseDetailHref(params: {
  productId: string;
  brandId: string;
  modelId: string;
  variantId: string;
  colorHex: string;
  mode: "ready" | "blank";
}): string {
  const qs = new URLSearchParams();
  qs.set("brandId", params.brandId);
  qs.set("modelId", params.modelId);
  qs.set("variantId", params.variantId);
  qs.set("color", params.colorHex);
  qs.set("type", params.mode);
  return `/products/${params.productId}?${qs.toString()}`;
}

export function buildPhoneCaseStudioHref(params: {
  productId: string;
  brandId: string;
  modelId: string;
  variantId: string;
  colorHex: string;
}): string {
  const qs = new URLSearchParams();
  qs.set("brandId", params.brandId);
  qs.set("modelId", params.modelId);
  qs.set("variantId", params.variantId);
  qs.set("color", params.colorHex);
  return `/design-studio/${params.productId}?${qs.toString()}`;
}
