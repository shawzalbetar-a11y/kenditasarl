/**
 * Store Phone Case Contract, Brand -> Model -> Variant Resolution & Revision Validation (CASE-02)
 *
 * Preserves canonical identifiers:
 * - Category: "phone_cases"
 * - Product Type: "phone_case"
 * - Internal Printable Face: "front" (Displayed to user as Case Back / ظهر الغلاف / Arka Yüzey)
 * - Placements: "phone_full_back" | "phone_lower_badge"
 */

import type { ImageSpecificGeometry, PrintArea, ProductImageItem } from "./customizationConfig";
import {
  buildPhoneCaseClipSvgPath,
  computeCalibrationRevision,
  computePhoneCaseLowerBadgeRect,
  serializeDynamicGeometryForStudio,
  type PhoneCasePrintMask,
  type PhoneCaseStudioGeometryContract,
} from "./phoneCaseGeometry";

export const PHONE_BRANDS_COLLECTION = "phone_brands" as const;
export const PHONE_MODELS_COLLECTION = "phone_models" as const;

export interface PhoneBrandRecord {
  id: string;
  name_ar: string;
  name_tr: string;
  name_en: string;
  logoUrl?: string;
  isActive: boolean;
  archived?: boolean;
  sortOrder: number;
}

export interface PhoneModelRecord {
  id: string;
  brandId: string;
  name_ar: string;
  name_tr: string;
  name_en: string;
  referenceImageUrl?: string;
  isActive: boolean;
  archived?: boolean;
  sortOrder: number;
}

export interface PhoneCaseVariantRecord {
  id: string;
  brandId: string;
  modelId: string;
  caseType?: string;
  material?: string;
  hex: string;
  colorName_ar?: string;
  colorName_tr?: string;
  colorName_en?: string;
  price?: number | null;
  sizes?: Record<string, number>;
  stock?: number;
  isActive?: boolean;
  readyImageUrl?: string;
  blankImageUrl?: string;
  image_front?: string;
  image_back?: string;
  galleryImageUrls?: string[];
  printMaskId?: string;
  calibrationRevision?: string;
}

export type PhoneCaseCatalogDisplayMode = "product" | "model" | "variant";

export interface PhoneCaseMeta {
  schemaVersion?: number;
  selectionMode?: "single_model" | "multi_model";
  catalogDisplayMode?: PhoneCaseCatalogDisplayMode;
  featuredModelIds?: string[];
  caseType?: string;
  material?: string;
  printTechnology?: string;
  printableFaces?: string[];
  brandIds?: string[];
  modelIds?: string[];
  masks?: Record<string, PhoneCasePrintMask>;
  variantMetadata?: Record<
    string,
    {
      variantId: string;
      brandId: string;
      modelId: string;
      caseType?: string;
      material?: string;
      hex?: string;
      printMaskId?: string;
      calibrationRevision?: string;
    }
  >;
}

const CASE_BODY_TYPE_LABELS: Record<string, { ar: string; tr: string; en: string }> = {
  hard_2d_sublimation: {
    ar: "كفر صلب 2D سبليميشن",
    tr: "2D Süblimasyon Sert Kapak",
    en: "2D Sublimation Hard Case",
  },
  tpu_silicone: {
    ar: "كفر سيليكون / TPU مرن",
    tr: "Esnek TPU / Silikon Kılıf",
    en: "Flexible TPU / Silicone Case",
  },
  bumper_shockproof: {
    ar: "كفر مقاومة صدمات (Bumper)",
    tr: "Darbe Emici Bumper Kılıf",
    en: "Shockproof Bumper Case",
  },
  magsafe_hybrid: {
    ar: "كفر MagSafe هجين",
    tr: "MagSafe Hibrit Kılıf",
    en: "MagSafe Hybrid Case",
  },
  transparent_clear: {
    ar: "كفر شفاف (Transparent)",
    tr: "Şeffaf Kılıf",
    en: "Transparent Clear Case",
  },
};

const CASE_MATERIAL_LABELS: Record<string, { ar: string; tr: string; en: string }> = {
  polycarbonate_alu_plate: {
    ar: "بولي كربونات + صفيحة ألمنيوم",
    tr: "Polikarbonat + Alüminyum Plaka",
    en: "Polycarbonate + Aluminum Plate",
  },
  tpu_soft: {
    ar: "TPU مرن",
    tr: "Esnek TPU",
    en: "Soft TPU",
  },
  tpu_pc_hybrid: {
    ar: "هجين PC + TPU",
    tr: "PC + TPU Hibrit",
    en: "PC + TPU Hybrid",
  },
  silicone: {
    ar: "سيليكون ناعم",
    tr: "Yumuşak Silikon",
    en: "Soft Silicone",
  },
  clear_acrylic: {
    ar: "أكريليك شفاف",
    tr: "Şeffaf Akrilik",
    en: "Clear Acrylic",
  },
};

export function getLocalizedPhoneCaseBodyType(caseType: string | undefined, locale: string): string {
  const key = String(caseType || "").trim();
  const entry = CASE_BODY_TYPE_LABELS[key];
  if (!entry) return key || "";
  return locale === "tr" ? entry.tr : locale === "en" ? entry.en : entry.ar;
}

export function getLocalizedPhoneCaseMaterial(material: string | undefined, locale: string): string {
  const key = String(material || "").trim();
  const entry = CASE_MATERIAL_LABELS[key];
  if (!entry) return key || "";
  return locale === "tr" ? entry.tr : locale === "en" ? entry.en : entry.ar;
}

export type PhoneCaseGeometryErrorCode =
  | "MISSING_META"
  | "MISSING_VARIANT"
  | "MISSING_BLANK_IMAGE"
  | "MISSING_PRINT_AREA"
  | "MISSING_MASK_REFERENCE"
  | "INVALID_MASK_GEOMETRY"
  | "MISSING_SVG_OR_ALPHA_MASK";

export interface ResolvedPhoneCaseVariantGeometry {
  ok: true;
  variant: PhoneCaseVariantRecord;
  variantKey: string;
  brandId: string;
  modelId: string;
  readyImageUrl: string;
  blankImageUrl: string;
  galleryImageUrls: string[];
  printArea: PrintArea;
  physicalDimensionsCm: { width: number; height: number };
  mirrorMode: "NONE" | "OUTPUT_HORIZONTAL";
  safeMarginMm: number;
  outputBleedMm: number;
  mask: PhoneCasePrintMask;
  maskId: string;
  maskRevision: string;
  calibrationRevision: string;
  studioGeometry: PhoneCaseStudioGeometryContract;
  fullBackSvgPathNative: string;
  lowerBadgeBounds: ReturnType<typeof computePhoneCaseLowerBadgeRect>;
  lowerBadgeSvgPathNative: string;
  revisionMismatch: boolean;
  revisionMismatchReasons: string[];
}

export interface RejectedPhoneCaseVariantGeometry {
  ok: false;
  errorCode: PhoneCaseGeometryErrorCode;
  message: string;
}

export type PhoneCaseGeometryResolution =
  | ResolvedPhoneCaseVariantGeometry
  | RejectedPhoneCaseVariantGeometry;

export function makePhoneCaseVariantKey(modelId: string, hex: string): string {
  return `${String(modelId || "").trim()}::${String(hex || "").trim().toLowerCase()}`;
}

export function getLocalizedPhoneCatalogName(
  item: { name_ar?: string; name_tr?: string; name_en?: string; id?: string } | null | undefined,
  locale: string,
): string {
  if (!item) return "";
  if (locale === "tr") return item.name_tr || item.name_en || item.name_ar || item.id || "";
  if (locale === "en") return item.name_en || item.name_tr || item.name_ar || item.id || "";
  return item.name_ar || item.name_en || item.name_tr || item.id || "";
}

export function localizePhoneCaseError(code: PhoneCaseGeometryErrorCode, locale: string): string {
  const messages: Record<PhoneCaseGeometryErrorCode, { ar: string; tr: string; en: string }> = {
    MISSING_META: {
      ar: "بيانات عقد غلاف الهاتف غير مكتملة لهذا المنتج.",
      tr: "Bu ürün için telefon kılıfı teknik sözleşmesi eksik.",
      en: "Phone case contract metadata is missing for this product.",
    },
    MISSING_VARIANT: {
      ar: "لم يتم العثور على متغير صالح ومفعّل لهذا الموديل واللون.",
      tr: "Seçilen model ve renk için aktif bir varyant bulunamadı.",
      en: "No active variant found for the selected model and color.",
    },
    MISSING_BLANK_IMAGE: {
      ar: "صورة الموكاب القابل للطباعة (Blank) غير متوفرة لهذا المتغير.",
      tr: "Bu varyant için baskıya uygun boş (Blank) ürün görseli bulunamadı.",
      en: "Blank printable mockup image is missing for this phone case variant.",
    },
    MISSING_PRINT_AREA: {
      ar: "منطقة الطباعة غير معايرة لهذا المتغير، لذلك تم إيقاف التخصيص حرصاً على دقة الطباعة.",
      tr: "Bu varyant için baskı alanı kalibrasyonu bulunamadı; hatalı baskıyı önlemek için özelleştirme durduruldu.",
      en: "Print area calibration is missing for this variant; customization is disabled.",
    },
    MISSING_MASK_REFERENCE: {
      ar: "مرجع هندسة القص (Print Mask) مفقود لهذا الموديل/المتغير.",
      tr: "Bu model veya varyant için kesim geometrisi (Print Mask) referansı eksik.",
      en: "Print Mask geometry reference is missing for this variant.",
    },
    INVALID_MASK_GEOMETRY: {
      ar: "هندسة القص المحفوظة لهذا المتغير غير صالحة أو خارج حدود منطقة الطباعة.",
      tr: "Bu varyant için kayıtlı kesim geometrisi geçersiz veya baskı alanı sınırları dışında.",
      en: "Saved cutout geometry is invalid or outside print area boundaries.",
    },
    MISSING_SVG_OR_ALPHA_MASK: {
      ar: "تعذر توليد مسار القص الديناميكي لعدم توفر مسار SVG أو قناع ألفا صالح.",
      tr: "Geçerli SVG veya alfa maske verisi olmadığı için dinamik kesim yolu oluşturulamadı.",
      en: "Unable to build dynamic clipping path: missing SVG outline or alpha mask.",
    },
  };
  const entry = messages[code];
  return locale === "tr" ? entry.tr : locale === "en" ? entry.en : entry.ar;
}

export function filterPublicPhoneBrands(brands: PhoneBrandRecord[]): PhoneBrandRecord[] {
  return [...(brands || [])]
    .filter((b) => b && !b.archived && b.isActive !== false && Boolean(b.id))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function filterPublicPhoneModels(
  models: PhoneModelRecord[],
  brandId?: string | null,
): PhoneModelRecord[] {
  const bId = String(brandId || "").trim();
  return [...(models || [])]
    .filter(
      (m) =>
        m &&
        !m.archived &&
        m.isActive !== false &&
        Boolean(m.id) &&
        (!bId || m.brandId === bId),
    )
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function filterPublicPhoneCaseVariants(
  variants: PhoneCaseVariantRecord[],
  activeBrands?: PhoneBrandRecord[],
  activeModels?: PhoneModelRecord[],
): PhoneCaseVariantRecord[] {
  const validBrandSet =
    activeBrands && activeBrands.length > 0
      ? new Set(filterPublicPhoneBrands(activeBrands).map((b) => b.id))
      : null;
  const validModelSet =
    activeModels && activeModels.length > 0
      ? new Set(filterPublicPhoneModels(activeModels).map((m) => m.id))
      : null;

  return (variants || []).filter((v) => {
    if (!v || v.isActive === false) return false;
    if (!v.brandId || !v.modelId || !v.hex) return false;
    if (validBrandSet && !validBrandSet.has(v.brandId)) return false;
    if (validModelSet && !validModelSet.has(v.modelId)) return false;
    return true;
  });
}

export function getPhoneCaseVariantStock(v: PhoneCaseVariantRecord | null | undefined): number {
  if (!v) return 0;
  if (typeof v.stock === "number" && Number.isFinite(v.stock)) return v.stock;
  if (v.sizes && typeof v.sizes === "object") {
    if (typeof v.sizes.Standard === "number") return v.sizes.Standard;
    return Object.values(v.sizes).reduce((sum, n) => sum + (Number(n) || 0), 0);
  }
  return 0;
}

/**
 * Deterministic selection resolver enforcing:
 *   Brand ID -> Model ID -> Variant ID (never color alone or mutable model name)
 */
export function resolvePhoneCaseVariantSelection(params: {
  brands: PhoneBrandRecord[];
  models: PhoneModelRecord[];
  variants: PhoneCaseVariantRecord[];
  requestedVariantId?: string | null;
  requestedBrandId?: string | null;
  requestedModelId?: string | null;
  requestedColor?: string | null;
}): {
  availableBrands: PhoneBrandRecord[];
  availableModels: PhoneModelRecord[];
  modelVariants: PhoneCaseVariantRecord[];
  selectedBrandId: string;
  selectedModelId: string;
  selectedVariant: PhoneCaseVariantRecord | null;
} {
  const publicBrands = filterPublicPhoneBrands(params.brands);
  const publicModels = filterPublicPhoneModels(params.models);
  const activeVariants = filterPublicPhoneCaseVariants(params.variants, publicBrands, publicModels);

  const brandIdsInProduct = new Set(activeVariants.map((v) => v.brandId));
  const modelIdsInProduct = new Set(activeVariants.map((v) => v.modelId));

  const availableBrands =
    publicBrands.length > 0
      ? publicBrands.filter((b) => brandIdsInProduct.has(b.id))
      : Array.from(brandIdsInProduct).map((id) => ({
          id,
          name_ar: id,
          name_tr: id,
          name_en: id,
          isActive: true,
          sortOrder: 0,
        }));

  // 1. Exact variantId match has highest priority
  const byVariantId = params.requestedVariantId
    ? activeVariants.find((v) => v.id === params.requestedVariantId) || null
    : null;

  const firstInStockVariant =
    !byVariantId && !params.requestedBrandId && !params.requestedModelId
      ? activeVariants.find((v) => getPhoneCaseVariantStock(v) > 0) || null
      : null;

  let selectedBrandId = byVariantId?.brandId || "";
  if (!selectedBrandId && params.requestedBrandId && brandIdsInProduct.has(params.requestedBrandId)) {
    selectedBrandId = params.requestedBrandId;
  }
  if (!selectedBrandId && params.requestedModelId) {
    const owner = activeVariants.find((v) => v.modelId === params.requestedModelId);
    if (owner) selectedBrandId = owner.brandId;
  }
  if (!selectedBrandId && firstInStockVariant && availableBrands.some((b) => b.id === firstInStockVariant.brandId)) {
    selectedBrandId = firstInStockVariant.brandId;
  }
  if (!selectedBrandId) {
    selectedBrandId = availableBrands[0]?.id || activeVariants[0]?.brandId || "";
  }

  const availableModels =
    publicModels.length > 0
      ? publicModels.filter((m) => m.brandId === selectedBrandId && modelIdsInProduct.has(m.id))
      : Array.from(
          new Set(activeVariants.filter((v) => v.brandId === selectedBrandId).map((v) => v.modelId)),
        ).map((id) => ({
          id,
          brandId: selectedBrandId,
          name_ar: id,
          name_tr: id,
          name_en: id,
          isActive: true,
          sortOrder: 0,
        }));

  let selectedModelId = byVariantId?.modelId || "";
  if (
    !selectedModelId &&
    params.requestedModelId &&
    availableModels.some((m) => m.id === params.requestedModelId)
  ) {
    selectedModelId = params.requestedModelId;
  }
  if (!selectedModelId) {
    const firstInStockModel = availableModels.find((m) =>
      activeVariants.some(
        (v) => v.brandId === selectedBrandId && v.modelId === m.id && getPhoneCaseVariantStock(v) > 0,
      ),
    );
    selectedModelId = firstInStockModel?.id || availableModels[0]?.id || "";
  }

  const modelVariants = activeVariants.filter(
    (v) => v.brandId === selectedBrandId && v.modelId === selectedModelId,
  );

  let selectedVariant = byVariantId && modelVariants.some((v) => v.id === byVariantId.id) ? byVariantId : null;
  if (!selectedVariant && params.requestedColor) {
    const cNorm = params.requestedColor.trim().toLowerCase();
    selectedVariant =
      modelVariants.find(
        (v) =>
          v.hex.toLowerCase() === cNorm ||
          (v.colorName_en || "").toLowerCase() === cNorm ||
          (v.colorName_ar || "").toLowerCase() === cNorm ||
          (v.colorName_tr || "").toLowerCase() === cNorm,
      ) || null;
  }
  if (!selectedVariant) {
    selectedVariant =
      modelVariants.find((v) => getPhoneCaseVariantStock(v) > 0) || modelVariants[0] || null;
  }

  return {
    availableBrands,
    availableModels,
    modelVariants,
    selectedBrandId,
    selectedModelId,
    selectedVariant,
  };
}

function normalizeMirrorMode(
  pa: any,
): "NONE" | "OUTPUT_HORIZONTAL" {
  const method = String(pa?.printMethod || "Sublimation");
  const byMethod =
    pa?.mirrorByMethod && typeof pa.mirrorByMethod === "object" ? pa.mirrorByMethod[method] : undefined;
  if (byMethod === "NONE" || byMethod === "OUTPUT_HORIZONTAL") return byMethod;
  if (pa?.mirrorMode === "NONE" || pa?.mirrorMode === "OUTPUT_HORIZONTAL") return pa.mirrorMode;
  if (pa?.mirrorHorizontal === true) return "OUTPUT_HORIZONTAL";
  return "NONE";
}

function normalizeImagePrintArea(rawPa: any, fallbackNativeW: number, fallbackNativeH: number): PrintArea | null {
  if (!rawPa || typeof rawPa !== "object") return null;
  const width = Number(rawPa.width);
  const height = Number(rawPa.height);
  const left = Number(rawPa.left ?? rawPa.x);
  const top = Number(rawPa.top ?? rawPa.y);
  const nativeWidth = Number(rawPa.nativeWidth || fallbackNativeW || 0);
  const nativeHeight = Number(rawPa.nativeHeight || fallbackNativeH || 0);

  const mirror = rawPa.mirrorByMethod?.[rawPa.printMethod] ?? rawPa.mirrorMode;
  if (
    (mirror !== "NONE" && mirror !== "OUTPUT_HORIZONTAL" && typeof rawPa.mirrorHorizontal !== "boolean") ||
    !rawPa.printMethod ||
    ![rawPa.physicalWidthCm, rawPa.physicalHeightCm, rawPa.targetDPI].every(n => Number.isFinite(n) && n > 0) ||
    !(width > 0) ||
    !(height > 0) ||
    !Number.isFinite(left) ||
    !Number.isFinite(top) ||
    left < 0 ||
    top < 0 ||
    !(nativeWidth > 0) ||
    !(nativeHeight > 0) ||
    left + width > nativeWidth + 0.5 ||
    top + height > nativeHeight + 0.5
  ) {
    return null;
  }

  return {
    id: rawPa.id || "front",
    name: rawPa.name || "FRONT",
    left,
    top,
    width,
    height,
    nativeWidth,
    nativeHeight,
    physicalWidthCm: rawPa.physicalWidthCm,
    physicalHeightCm: rawPa.physicalHeightCm,
    targetDPI: rawPa.targetDPI,
    printMethod: rawPa.printMethod || "Sublimation",
    bleed: Number(rawPa.outputBleedMm ?? rawPa.bleed ?? 0),
    safeMarginMm: Number(rawPa.safeMarginMm ?? 2),
    outputBleedMm: Number(rawPa.outputBleedMm ?? 0),
    mirrorHorizontal: normalizeMirrorMode(rawPa) === "OUTPUT_HORIZONTAL",
    mirrorMode: normalizeMirrorMode(rawPa),
    mirrorByMethod: rawPa.mirrorByMethod || {
      DTF: normalizeMirrorMode(rawPa),
      Sublimation: normalizeMirrorMode(rawPa),
    },
    offsetFromCollarCm: 0,
  };
}

/**
 * Strictly resolves Blank Image, PrintArea, Physical Dimensions, Calibration & Dynamic Mask
 * for a single Phone Case variant — NEVER borrowing another model's geometry or inventing fake rectangles.
 */
export function resolvePhoneCaseVariantGeometry(params: {
  product: Record<string, any>;
  variant: PhoneCaseVariantRecord | null | undefined;
  locale?: string;
  expectedSavedRef?: {
    variantId?: string;
    modelId?: string;
    maskId?: string;
    maskRevision?: string;
    calibrationRevision?: string;
  } | null;
}): PhoneCaseGeometryResolution {
  const locale = params.locale || "ar";
  const product = params.product || {};
  const variant = params.variant;

  if (!variant || !variant.id || !variant.modelId || !variant.hex) {
    return {
      ok: false,
      errorCode: "MISSING_VARIANT",
      message: localizePhoneCaseError("MISSING_VARIANT", locale),
    };
  }

  const config = product.customization_config || product.config || {};
  const meta: PhoneCaseMeta | undefined = product.phone_case_meta || config.phone_case_meta;
  if (!meta) {
    return {
      ok: false,
      errorCode: "MISSING_META",
      message: localizePhoneCaseError("MISSING_META", locale),
    };
  }

  const vKey = makePhoneCaseVariantKey(variant.modelId, variant.hex);
  const rawImages: ProductImageItem[] = Array.isArray(product.raw_images)
    ? product.raw_images
    : Array.isArray(product.images)
      ? product.images
      : [];

  // 1. Resolve variant-strict Blank & Ready images (never fall back across different models!)
  const matchesVariantImage = (img: any) =>
    img &&
    typeof img === "object" &&
    ((img.variantKey && img.variantKey.toLowerCase() === vKey.toLowerCase()) ||
      (img.modelId === variant.modelId &&
        (img.colorHex || "").trim().toLowerCase() === variant.hex.trim().toLowerCase()));

  const blankImgItem = rawImages.find(
    (img: any) => img.type === "blank" && (img.face === "front" || !img.face) && matchesVariantImage(img) && img.url,
  );
  const readyImgItem = rawImages.find(
    (img: any) =>
      img.type === "ready" && !img.galleryExtra && (img.face === "front" || !img.face) && matchesVariantImage(img) && img.url,
  );

  const blankImageUrl = variant.blankImageUrl || blankImgItem?.url || variant.image_back || "";
  const readyImageUrl =
    variant.readyImageUrl || readyImgItem?.url || variant.image_front || blankImageUrl;

  if (!blankImageUrl) {
    return {
      ok: false,
      errorCode: "MISSING_BLANK_IMAGE",
      message: localizePhoneCaseError("MISSING_BLANK_IMAGE", locale),
    };
  }

  const galleryImageUrls = Array.from(
    new Set(
      [
        ...(variant.galleryImageUrls || []),
        ...rawImages
          .filter((img: any) => img.galleryExtra && matchesVariantImage(img) && img.url)
          .map((img: any) => img.url),
      ].filter(Boolean),
    ),
  );

  // 2. Resolve Image-Specific Geometry matching this variant's Blank Image cleanly
  const geomsMap = config.image_geometries as Record<string, ImageSpecificGeometry> | undefined;
  const geomList = geomsMap ? Object.values(geomsMap) : [];
  const matchedGeom =
    (blankImgItem?.id
      ? geomList.find(
          (g) =>
            g.imageId === blankImgItem.id &&
            (!g.modelId || g.modelId === variant.modelId) &&
            (!g.variantKey || g.variantKey.toLowerCase() === vKey.toLowerCase()),
        )
      : undefined) ||
    geomList.find(
      (g) =>
        g.imageUrl === blankImageUrl &&
        (!g.modelId || g.modelId === variant.modelId) &&
        (!g.variantKey || g.variantKey.toLowerCase() === vKey.toLowerCase()),
    );

  const candidatePrintAreaRaw =
    matchedGeom?.printArea ||
    blankImgItem?.printArea ||
    (meta.selectionMode === "single_model" &&
    (!meta.modelIds || meta.modelIds.length <= 1)
      ? config.faces?.front?.printArea
      : null);

  const printArea = normalizeImagePrintArea(
    candidatePrintAreaRaw,
    Number(matchedGeom?.nativeWidth || blankImgItem?.printArea?.nativeWidth || 0),
    Number(matchedGeom?.nativeHeight || blankImgItem?.printArea?.nativeHeight || 0),
  );

  if (!printArea) {
    return {
      ok: false,
      errorCode: "MISSING_PRINT_AREA",
      message: localizePhoneCaseError("MISSING_PRINT_AREA", locale),
    };
  }

  // 3. Resolve exact Mask strictly from variant.printMaskId / variantMetadata (no blind fallback!)
  const vMeta = meta.variantMetadata?.[variant.id];
  const explicitMaskId = variant.printMaskId || vMeta?.printMaskId;
  let mask: PhoneCasePrintMask | undefined = explicitMaskId
    ? meta.masks?.[explicitMaskId]
    : undefined;

  if (!mask && meta.masks) {
    // Only allow verified deterministic match for this exact variantId, OR single-model legacy mask matching modelId
    const byVariant = Object.values(meta.masks).find(
      (m) => m && m.variantId === variant.id && m.modelId === variant.modelId,
    );
    if (byVariant) {
      mask = byVariant;
    } else if (
      meta.selectionMode === "single_model" &&
      meta.masks[variant.modelId]?.modelId === variant.modelId &&
      (!meta.masks[variant.modelId]?.variantId ||
        meta.masks[variant.modelId]?.variantId === variant.id)
    ) {
      mask = meta.masks[variant.modelId];
    }
  }

  if (!mask || !mask.id || mask.modelId !== variant.modelId) {
    return {
      ok: false,
      errorCode: "MISSING_MASK_REFERENCE",
      message: localizePhoneCaseError("MISSING_MASK_REFERENCE", locale),
    };
  }

  if (mask.variantId && mask.variantId !== variant.id) {
    return {
      ok: false,
      errorCode: "MISSING_MASK_REFERENCE",
      message: localizePhoneCaseError("MISSING_MASK_REFERENCE", locale),
    };
  }

  if (
    !mask.outerPrintableRect ||
    !(mask.outerPrintableRect.width > 0) ||
    !(mask.outerPrintableRect.height > 0) ||
    !(mask.nativeWidth > 0) ||
    !(mask.nativeHeight > 0)
  ) {
    return {
      ok: false,
      errorCode: "INVALID_MASK_GEOMETRY",
      message: localizePhoneCaseError("INVALID_MASK_GEOMETRY", locale),
    };
  }

  // 4. Serialize into FULL_MOCKUP_NATIVE Studio geometry contract
  const studioGeometry = serializeDynamicGeometryForStudio(mask, {
    left: printArea.left,
    top: printArea.top,
    width: printArea.width,
    height: printArea.height,
    nativeWidth: Number(printArea.nativeWidth),
    nativeHeight: Number(printArea.nativeHeight),
    physicalWidthCm: printArea.physicalWidthCm,
    physicalHeightCm: printArea.physicalHeightCm,
    targetDPI: printArea.targetDPI,
    printMethod: printArea.printMethod,
    safeMarginMm: printArea.safeMarginMm,
    outputBleedMm: printArea.outputBleedMm,
    mirrorMode: printArea.mirrorMode,
    mirrorByMethod: printArea.mirrorByMethod,
  });

  if (
    mask.kind !== "png_alpha_mask" &&
    (!studioGeometry.composedSvgPathNative || !studioGeometry.composedSvgPathNormalized)
  ) {
    return {
      ok: false,
      errorCode: "MISSING_SVG_OR_ALPHA_MASK",
      message: localizePhoneCaseError("MISSING_SVG_OR_ALPHA_MASK", locale),
    };
  }
  if (mask.kind === "png_alpha_mask" && !mask.maskImageUrl && !studioGeometry.composedSvgPathNative) {
    return {
      ok: false,
      errorCode: "MISSING_SVG_OR_ALPHA_MASK",
      message: localizePhoneCaseError("MISSING_SVG_OR_ALPHA_MASK", locale),
    };
  }

  const calibrationRevision =
    variant.calibrationRevision ||
    vMeta?.calibrationRevision ||
    computeCalibrationRevision(printArea);

  const calibratedLower = config.calibratedPlacements?.phone_lower_badge || null;
  const lowerBadgeBounds = computePhoneCaseLowerBadgeRect(studioGeometry, calibratedLower);
  const lowerBadgeSvgPathNative = buildPhoneCaseClipSvgPath(
    studioGeometry,
    "phone_lower_badge",
    studioGeometry.nativeWidth,
    studioGeometry.nativeHeight,
    calibratedLower,
  );

  // 5. Check saved design revision compatibility (TASK 10)
  const revisionMismatchReasons: string[] = [];
  if (params.expectedSavedRef) {
    const saved = params.expectedSavedRef;
    if (saved.modelId && saved.modelId !== variant.modelId) {
      revisionMismatchReasons.push("modelId");
    }
    if (saved.maskId && saved.maskId !== mask.id) {
      revisionMismatchReasons.push("maskId");
    }
    if (saved.maskRevision && saved.maskRevision !== mask.maskRevision) {
      revisionMismatchReasons.push("maskRevision");
    }
    if (saved.calibrationRevision && saved.calibrationRevision !== calibrationRevision) {
      revisionMismatchReasons.push("calibrationRevision");
    }
  }

  return {
    ok: true,
    variant,
    variantKey: vKey,
    brandId: variant.brandId,
    modelId: variant.modelId,
    readyImageUrl,
    blankImageUrl,
    galleryImageUrls,
    printArea,
    physicalDimensionsCm: studioGeometry.physicalDimensionsCm,
    mirrorMode: normalizeMirrorMode(printArea),
    safeMarginMm: Number(printArea.safeMarginMm ?? 2),
    outputBleedMm: Number(printArea.outputBleedMm ?? 0),
    mask,
    maskId: mask.id,
    maskRevision: mask.maskRevision,
    calibrationRevision,
    studioGeometry,
    fullBackSvgPathNative: studioGeometry.composedSvgPathNative,
    lowerBadgeBounds,
    lowerBadgeSvgPathNative,
    revisionMismatch: revisionMismatchReasons.length > 0,
    revisionMismatchReasons,
  };
}
