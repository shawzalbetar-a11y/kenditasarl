import crypto from "node:crypto";
import type { CustomizationConfig, PrintArea } from "./customizationConfig";
import {
  makePhoneCaseVariantKey,
  type PhoneCaseMeta,
  type PhoneCaseVariantRecord,
} from "./phoneCase";
import type { PhoneCasePrintMask } from "./phoneCaseGeometry";
import {
  computeUniversalVariantUniquenessKey,
  makeUniversalVariantKeyDocId,
  type TypedVariantAttributes,
  type UniversalCalibrationRevision,
  type UniversalProductFamily,
  type UniversalProductVariant,
} from "./universalProduct";

export * from "./universalProduct";

export const VARIANT_KEYS_SUBCOLLECTION = "variant_keys" as const;
export const CALIBRATIONS_SUBCOLLECTION = "calibrations" as const;
export const CATALOG_MODELS_SUBCOLLECTION = "catalog_models" as const;

export const FIRESTORE_DOC_MAX_BYTES = 1_048_576;
export const FIRESTORE_SAFE_HEADROOM_BYTES = 850_000;

export type PhoneCaseStorageVersion = 1 | 2;
export type PhoneCasePublicationStatus = "draft" | "ready" | "published" | "disabled" | "archived";
export type PhoneCaseCalibrationStatus = "draft" | "approved" | "archived";

export interface PhoneCaseVariantReadinessV2 {
  hasReadyImage: boolean;
  hasBlankImage: boolean;
  hasApprovedCalibration: boolean;
  hasValidMask: boolean;
  hasValidPrice: boolean;
  hasStock: boolean;
  readyForStudio: boolean;
  readyForReadyOrder: boolean;
  readyForPublish: boolean;
  missingRequirements: string[];
}

export interface PhoneCaseVariantV2Record extends PhoneCaseVariantRecord {
  productId: string;
  variantKey: string;
  normalizedColorHex: string;
  sku?: string | null;
  stock: number;
  stock_revision?: number;
  revision?: number;
  activeCalibrationRevisionId?: string | null;
  status: PhoneCasePublicationStatus;
  isActive: boolean;
  archived?: boolean;
  readiness?: PhoneCaseVariantReadinessV2;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface PhoneCaseCalibrationRevisionDoc {
  revisionId: string;
  geometrySchemaVersion: 2;
  productId: string;
  variantId: string;
  brandId: string;
  modelId: string;
  blankImageUrl: string;
  blankImageId?: string;
  nativeWidth: number;
  nativeHeight: number;
  printRect: { left: number; top: number; width: number; height: number };
  coordinateSpace: "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL";
  physicalDimensionsCm: { width: number; height: number };
  outerShape: string;
  outerPrintableRect: { left: number; top: number; width: number; height: number; cornerRadiusPx?: number };
  cornerRadiusPx?: number;
  outerPolygonPoints?: Array<{ x: number; y: number }>;
  exclusions: PhoneCasePrintMask["exclusions"];
  printArea: PrintArea;
  mask: PhoneCasePrintMask;
  maskId: string;
  maskRevision: string;
  calibrationRevision: string;
  targetDPI: number;
  mirrorMode: "NONE" | "OUTPUT_HORIZONTAL";
  mirrorByMethod?: Record<string, "NONE" | "OUTPUT_HORIZONTAL">;
  safeMarginMm: number;
  outputBleedMm: number;
  printMethod: string;
  approvalStatus: PhoneCaseCalibrationStatus;
  createdAt?: unknown;
  approvedAt?: unknown;
  createdBy?: string | null;
  notes?: string;
}

export interface PhoneCaseCatalogModelColorSummary {
  variantId: string;
  hex: string;
  normalizedColorHex: string;
  colorName_ar: string;
  colorName_tr: string;
  colorName_en: string;
  sku?: string | null;
  price: number;
  stockSummary: number;
  inStock: boolean;
  readyImageUrl: string;
  blankImageUrl: string;
  galleryImageUrls: string[];
  hasReady: boolean;
  hasBlank: boolean;
  hasApprovedCalibration: boolean;
  status: PhoneCasePublicationStatus;
  activeCalibrationRevisionId?: string | null;
  updatedAt?: string;
}

export interface PhoneCaseCatalogModelDoc {
  catalogModelId: string;
  productId: string;
  brandId: string;
  modelId: string;
  caseType: string;
  material: string;
  catalogDisplayMode: "product" | "model" | "variant";
  isFeatured: boolean;
  colors: PhoneCaseCatalogModelColorSummary[];
  publishedColors: PhoneCaseCatalogModelColorSummary[];
  thumbnailUrl: string;
  totalVariants: number;
  publishedCount: number;
  readyCount: number;
  draftCount: number;
  disabledCount: number;
  archivedCount: number;
  totalStock: number;
  publishedStock: number;
  minPrice: number;
  maxPrice: number;
  readinessSummary: {
    allPublishedReady: boolean;
    missingImagesCount: number;
    missingCalibrationCount: number;
  };
  updatedAt: string;
}

export function estimateFirestoreValueSize(val: unknown): number {
  if (val === null || val === undefined) return 1;
  if (typeof val === "boolean") return 1;
  if (typeof val === "number") return 8;
  if (typeof val === "string") return Buffer.byteLength(val, "utf8") + 1;
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) return val.length;
  const anyVal = val as Record<string, any>;
  if (
    typeof anyVal?.toDate === "function" ||
    (typeof anyVal?._seconds === "number" && typeof anyVal?._nanoseconds === "number")
  ) {
    return 8;
  }
  if (Array.isArray(val)) {
    let total = 0;
    for (const item of val) total += estimateFirestoreValueSize(item);
    return total;
  }
  if (typeof val === "object") {
    if (typeof anyVal.path === "string" && typeof anyVal.id === "string") {
      return anyVal.path
        .split("/")
        .filter(Boolean)
        .reduce((acc: number, seg: string) => acc + Buffer.byteLength(seg, "utf8") + 1, 16);
    }
    let total = 0;
    for (const [k, v] of Object.entries(anyVal)) {
      if (v === undefined) continue;
      total += Buffer.byteLength(k, "utf8") + 1;
      total += estimateFirestoreValueSize(v);
    }
    return total;
  }
  return 0;
}

export function estimateFirestoreDocumentSize(docPath: string, data: Record<string, unknown>): number {
  const nameBytes = docPath
    .split("/")
    .filter(Boolean)
    .reduce((acc, seg) => acc + Buffer.byteLength(seg, "utf8") + 1, 16);
  let fieldsBytes = 0;
  for (const [k, v] of Object.entries(data || {})) {
    if (v === undefined) continue;
    fieldsBytes += Buffer.byteLength(k, "utf8") + 1 + estimateFirestoreValueSize(v);
  }
  return nameBytes + fieldsBytes + 32;
}

export function resolveStorageVersion(productData?: Record<string, any> | null): PhoneCaseStorageVersion {
  return productData?.variantStorageVersion === 2 ? 2 : 1;
}

export function normalizeColorHex(hex?: string | null): string {
  return String(hex || "#000000").trim().toLowerCase() || "#000000";
}

export function makeCatalogModelId(brandId: string, modelId: string): string {
  return `${String(brandId || "").trim()}__${String(modelId || "").trim()}`;
}

export function makeNormalizedVariantKeyDocId(brandId: string, modelId: string, hex: string): string {
  const safeHex = normalizeColorHex(hex).replace(/[^a-z0-9_-]/g, "_");
  return `${String(brandId || "").trim()}__${String(modelId || "").trim()}__${safeHex}`.slice(0, 140);
}

export function normalizeVariantStock(variant?: Record<string, any> | null): number {
  if (!variant) return 0;
  if (typeof variant.stock === "number" && Number.isFinite(variant.stock) && variant.stock >= 0) {
    return Math.trunc(variant.stock);
  }
  if (variant.sizes && typeof variant.sizes === "object") {
    if (typeof variant.sizes.Standard === "number" && Number.isFinite(variant.sizes.Standard)) {
      return Math.max(0, Math.trunc(variant.sizes.Standard));
    }
    return Math.max(0, Object.values(variant.sizes).reduce((s: number, n: any) => s + (Number(n) || 0), 0));
  }
  return 0;
}

export function buildSyncedStockPayload(stock: number): {
  stock: number;
  sizes: { Standard: number };
} {
  const safeStock = Math.max(0, Math.trunc(Number.isFinite(stock) ? stock : 0));
  return {
    stock: safeStock,
    sizes: { Standard: safeStock },
  };
}

export function resolveVariantPublicationStatus(rawVariant?: Record<string, any> | null): PhoneCasePublicationStatus {
  const explicit = rawVariant?.status;
  if (
    explicit === "draft" ||
    explicit === "ready" ||
    explicit === "published" ||
    explicit === "disabled" ||
    explicit === "archived"
  ) {
    return explicit;
  }
  if (rawVariant?.archived === true) return "archived";
  if (rawVariant?.isActive === false) return "disabled";
  return "published";
}

/** Hydrates a V1-compatible product payload for a specific V2 variant + approved calibration revision */
export function buildHydratedProductForV2Variant(params: {
  parentProduct: Record<string, any>;
  variant: PhoneCaseVariantV2Record | PhoneCaseVariantRecord;
  calibration: PhoneCaseCalibrationRevisionDoc;
}): Record<string, any> {
  const { parentProduct, variant, calibration } = params;
  const baseCfg = (parentProduct.customization_config || {}) as CustomizationConfig;
  const vKey = (variant as any).variantKey || makePhoneCaseVariantKey(variant.modelId, variant.hex);
  const blankImgId = calibration.blankImageId || `v2_blank_${variant.id}`;

  const syntheticImages = [
    ...(variant.readyImageUrl
      ? [
          {
            id: `v2_ready_${variant.id}`,
            url: variant.readyImageUrl,
            type: "ready" as const,
            face: "front" as const,
            colorHex: variant.hex,
            variantKey: vKey,
            brandId: variant.brandId,
            modelId: variant.modelId,
          },
        ]
      : []),
    ...(calibration.blankImageUrl
      ? [
          {
            id: blankImgId,
            url: calibration.blankImageUrl,
            type: "blank" as const,
            face: "front" as const,
            colorHex: variant.hex,
            variantKey: vKey,
            brandId: variant.brandId,
            modelId: variant.modelId,
            printArea: {
              ...calibration.printArea,
              x: calibration.printRect.left,
              y: calibration.printRect.top,
            },
          },
        ]
      : []),
  ];

  const meta: PhoneCaseMeta = {
    ...(parentProduct.phone_case_meta || baseCfg.phone_case_meta || {}),
    masks: {
      [calibration.maskId]: calibration.mask,
    },
    variantMetadata: {
      [variant.id]: {
        variantId: variant.id,
        brandId: variant.brandId,
        modelId: variant.modelId,
        caseType: variant.caseType || parentProduct.phone_case_meta?.caseType,
        material: variant.material || parentProduct.phone_case_meta?.material,
        hex: variant.hex,
        printMaskId: calibration.maskId,
        calibrationRevision: calibration.calibrationRevision,
      },
    },
  };

  return {
    ...parentProduct,
    raw_images: syntheticImages,
    images: syntheticImages,
    phone_case_meta: meta,
    customization_config: {
      ...baseCfg,
      productType: "phone_cases",
      garmentType: "phone_case",
      allowedPlacements:
        Array.isArray(baseCfg.allowedPlacements) && baseCfg.allowedPlacements.length > 0
          ? baseCfg.allowedPlacements
          : ["phone_full_back", "phone_lower_badge"],
      defaultPlacementId: baseCfg.defaultPlacementId || "phone_full_back",
      image_geometries: {
        [blankImgId]: {
          imageId: blankImgId,
          imageUrl: calibration.blankImageUrl,
          faceId: "front",
          variantKey: vKey,
          modelId: variant.modelId,
          nativeWidth: calibration.nativeWidth,
          nativeHeight: calibration.nativeHeight,
          printArea: calibration.printArea,
        },
      },
      faces: {
        front: {
          name: "FRONT",
          enabled: true,
          printArea: calibration.printArea,
        },
      },
      phone_case_meta: meta,
    },
  };
}

/**
 * Hydrates a V1-compatible product payload across a set of V2 variants + their calibration docs
 * for product detail & design studio pages without bloating the parent document in Firestore.
 */
export function buildHydratedProductForV2Collection(params: {
  parentProduct: Record<string, any>;
  variants: Array<PhoneCaseVariantV2Record | PhoneCaseVariantRecord>;
  calibrationsById: Record<string, PhoneCaseCalibrationRevisionDoc | undefined>;
}): Record<string, any> {
  const { parentProduct, variants, calibrationsById } = params;
  const baseCfg = (parentProduct.customization_config || {}) as CustomizationConfig;
  const baseMeta = (parentProduct.phone_case_meta || baseCfg.phone_case_meta || {}) as PhoneCaseMeta;

  const syntheticImages: any[] = [];
  const masks: Record<string, PhoneCasePrintMask> = { ...(baseMeta.masks || {}) };
  const variantMetadata: NonNullable<PhoneCaseMeta["variantMetadata"]> = {
    ...(baseMeta.variantMetadata || {}),
  };
  const imageGeometries: Record<string, any> = {
    ...((baseCfg.image_geometries as Record<string, any>) || {}),
  };

  let firstPrintArea: PrintArea | undefined = baseCfg.faces?.front?.printArea;

  for (const variant of variants) {
    const revId = (variant as any).activeCalibrationRevisionId;
    const cal = revId ? calibrationsById[revId] : undefined;
    const vKey = (variant as any).variantKey || makePhoneCaseVariantKey(variant.modelId, variant.hex);

    if (variant.readyImageUrl) {
      syntheticImages.push({
        id: `v2_ready_${variant.id}`,
        url: variant.readyImageUrl,
        type: "ready",
        face: "front",
        colorHex: variant.hex,
        variantKey: vKey,
        brandId: variant.brandId,
        modelId: variant.modelId,
      });
    }

    const extraGallery = Array.isArray(variant.galleryImageUrls) ? variant.galleryImageUrls : [];
    extraGallery.forEach((gUrl, idx) => {
      if (!gUrl) return;
      syntheticImages.push({
        id: `v2_gallery_${variant.id}_${idx}`,
        url: gUrl,
        type: "ready",
        face: "front",
        colorHex: variant.hex,
        variantKey: vKey,
        brandId: variant.brandId,
        modelId: variant.modelId,
        galleryExtra: true,
      });
    });

    const blankUrl = cal?.blankImageUrl || variant.blankImageUrl || "";
    const blankImgId = cal?.blankImageId || `v2_blank_${variant.id}`;
    if (blankUrl) {
      syntheticImages.push({
        id: blankImgId,
        url: blankUrl,
        type: "blank",
        face: "front",
        colorHex: variant.hex,
        variantKey: vKey,
        brandId: variant.brandId,
        modelId: variant.modelId,
        ...(cal?.printArea
          ? {
              printArea: {
                ...cal.printArea,
                x: cal.printRect.left,
                y: cal.printRect.top,
              },
            }
          : {}),
      });
    }

    if (cal) {
      if (!firstPrintArea) firstPrintArea = cal.printArea;
      masks[cal.maskId] = cal.mask;
      imageGeometries[blankImgId] = {
        imageId: blankImgId,
        imageUrl: blankUrl,
        faceId: "front",
        variantKey: vKey,
        modelId: variant.modelId,
        nativeWidth: cal.nativeWidth,
        nativeHeight: cal.nativeHeight,
        printArea: cal.printArea,
      };
      variantMetadata[variant.id] = {
        variantId: variant.id,
        brandId: variant.brandId,
        modelId: variant.modelId,
        caseType: variant.caseType || baseMeta.caseType,
        material: variant.material || baseMeta.material,
        hex: variant.hex,
        printMaskId: cal.maskId,
        calibrationRevision: cal.calibrationRevision,
      };
    }
  }

  const mergedMeta: PhoneCaseMeta = {
    ...baseMeta,
    masks,
    variantMetadata,
  };

  return {
    ...parentProduct,
    raw_images: syntheticImages.length > 0 ? syntheticImages : parentProduct.raw_images || parentProduct.images || [],
    images: syntheticImages.length > 0 ? syntheticImages : parentProduct.images || [],
    phone_case_meta: mergedMeta,
    customization_config: {
      ...baseCfg,
      productType: "phone_cases",
      garmentType: "phone_case",
      allowedPlacements:
        Array.isArray(baseCfg.allowedPlacements) && baseCfg.allowedPlacements.length > 0
          ? baseCfg.allowedPlacements
          : ["phone_full_back", "phone_lower_badge"],
      defaultPlacementId: baseCfg.defaultPlacementId || "phone_full_back",
      image_geometries: imageGeometries,
      faces: {
        ...(baseCfg.faces || {}),
        ...(firstPrintArea
          ? {
              front: {
                name: baseCfg.faces?.front?.name || "FRONT",
                enabled: true,
                printArea: firstPrintArea,
              },
            }
          : {}),
      },
      phone_case_meta: mergedMeta,
    },
  };
}

export function validateV2CalibrationDoc(cal: PhoneCaseCalibrationRevisionDoc | null | undefined): {
  valid: boolean;
  errors: string[];
} {
  if (!cal) return { valid: false, errors: ["MISSING_CALIBRATION"] };
  const errors: string[] = [];
  if (!cal.mask || !cal.mask.id) errors.push("MISSING_MASK_ID");
  if (!(Number(cal.nativeWidth) > 0) || !(Number(cal.nativeHeight) > 0)) {
    errors.push("INVALID_NATIVE_DIMENSIONS");
  }
  if (!cal.printRect || !(Number(cal.printRect.width) > 0) || !(Number(cal.printRect.height) > 0)) {
    errors.push("INVALID_PRINT_RECT");
  }
  if (cal.mask) {
    const o = cal.mask.outerPrintableRect;
    if (!o || !(Number(o.width) > 0) || !(Number(o.height) > 0)) {
      errors.push("INVALID_OUTER_PRINTABLE_RECT");
    }
    if (!Array.isArray(cal.mask.exclusions)) {
      errors.push("INVALID_EXCLUSIONS");
    } else {
      for (const ex of cal.mask.exclusions) {
        if (!ex || !(Number(ex.width) > 0) || !(Number(ex.height) > 0)) {
          errors.push(`INVALID_EXCLUSION_${ex?.id || "unknown"}`);
        }
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

export function computeCanonicalVariantDigest(input: {
  variantId: string;
  brandId: string;
  modelId: string;
  hex: string;
  price: number | null;
  stock: number;
  readyImageUrl: string;
  blankImageUrl: string;
  calibrationRevision?: string | null;
  maskRevision?: string | null;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        variantId: input.variantId,
        brandId: input.brandId,
        modelId: input.modelId,
        hex: normalizeColorHex(input.hex),
        price: input.price ?? null,
        stock: input.stock,
        readyImageUrl: input.readyImageUrl,
        blankImageUrl: input.blankImageUrl,
        calibrationRevision: input.calibrationRevision || null,
        maskRevision: input.maskRevision || null,
      }),
    )
    .digest("hex");
}
