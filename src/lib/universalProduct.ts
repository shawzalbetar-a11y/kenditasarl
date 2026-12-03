import crypto from "node:crypto";

/**
 * Universal Product Architecture Contracts (CASE-07 Addendum)
 *
 * Shared vendor/category-agnostic contracts across T-Shirts, Mugs, Hats,
 * Phone Cases, Hoodies, Pens, Keychains, Photo Frames, Cushions, Bags, and Gifts.
 * Designed so existing V1 collections continue functioning untouched while V2 products
 * scale cleanly without duplicating identity, inventory, or pricing fields.
 */

export type UniversalProductType =
  | "phone_case"
  | "tshirt"
  | "hoodie"
  | "mug"
  | "hat"
  | "pen"
  | "keychain"
  | "photo_frame"
  | "cushion"
  | "bag"
  | "accessory"
  | "personalized_gift"
  | "corporate_gift"
  | "heart_product"
  | "seasonal_product"
  | "generic";

export type UniversalPublicationStatus = "draft" | "ready" | "published" | "disabled" | "archived";
export type UniversalCalibrationStatus = "draft" | "approved" | "archived";

export type GeometryShapeCapability =
  | "rectangle"
  | "rounded_rectangle"
  | "circle"
  | "ellipse"
  | "polygon"
  | "exclusion_zones"
  | "cylindrical_wrap"
  | "multiple_faces"
  | "custom_surface_geometry";

export type PrintMethodCapability = "DTF" | "Sublimation" | "UV_Printing" | "ScreenPrint" | "Engraving";

export interface EngineSupportDeclaration {
  geometryType: GeometryShapeCapability;
  printMethod: PrintMethodCapability;
  supportedInProductionV1_4C1: boolean;
  notes: string;
}

/** Explicit registry separating declared architectural geometries from current 4C.1 Production Engine capabilities */
export const PRODUCTION_ENGINE_CAPABILITIES: EngineSupportDeclaration[] = [
  { geometryType: "rectangle", printMethod: "DTF", supportedInProductionV1_4C1: true, notes: "Apparel / Hats 4A-4B" },
  { geometryType: "rectangle", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Mugs 2D & Phone Cases 4C.1" },
  { geometryType: "rounded_rectangle", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Phone Case 4C.1" },
  { geometryType: "circle", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Phone Case 4C.1" },
  { geometryType: "ellipse", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Phone Case 4C.1" },
  { geometryType: "polygon", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Phone Case 4C.1" },
  { geometryType: "exclusion_zones", printMethod: "Sublimation", supportedInProductionV1_4C1: true, notes: "Camera/Sensor cutouts 4C.1" },
  { geometryType: "multiple_faces", printMethod: "DTF", supportedInProductionV1_4C1: true, notes: "Apparel multi-face / Hat 4-face" },
  { geometryType: "cylindrical_wrap", printMethod: "Sublimation", supportedInProductionV1_4C1: false, notes: "Planned post-4C.1 cup/tumbler wrap" },
  { geometryType: "custom_surface_geometry", printMethod: "UV_Printing", supportedInProductionV1_4C1: false, notes: "Future UV rigid pens/gifts" },
];

export function isEngineCapabilitySupported(
  geometryType: GeometryShapeCapability,
  printMethod: PrintMethodCapability,
): boolean {
  return PRODUCTION_ENGINE_CAPABILITIES.some(
    (c) =>
      c.geometryType === geometryType &&
      c.printMethod === printMethod &&
      c.supportedInProductionV1_4C1 === true,
  );
}

/**
 * Discriminated Union of Typed Product Variant Attributes.
 * Identity, price, and stock belong ONLY on the parent Variant record — NEVER duplicated here.
 */
export type TypedVariantAttributes =
  | {
      productType: "phone_case";
      brandId: string;
      modelId: string;
      colorHex: string;
      caseType?: string;
      material?: string;
    }
  | {
      productType: "tshirt" | "hoodie";
      colorHex: string;
      size: string;
    }
  | {
      productType: "mug";
      colorHex: string;
      capacityMl?: string;
      mugStyle?: string;
    }
  | {
      productType: "hat";
      colorHex: string;
      size?: string;
      hatStyle?: string;
    }
  | {
      productType: "pen";
      colorHex: string;
      material?: string;
      penStyle?: string;
    }
  | {
      productType:
        | "keychain"
        | "photo_frame"
        | "cushion"
        | "bag"
        | "accessory"
        | "personalized_gift"
        | "corporate_gift"
        | "heart_product"
        | "seasonal_product"
        | "generic";
      colorHex?: string;
      shape?: string;
      size?: string;
      material?: string;
    };

export interface UniversalProductFamily {
  id: string;
  category: string;
  productType: UniversalProductType;
  collectionIds?: string[]; // Non-duplicating merchandising references (e.g. mothers-day, corporate-2026)
  base_price: number;
  is_active: boolean;
  variantStorageVersion?: 1 | 2;
  schemaVersion?: 1 | 2;
}

export interface UniversalProductVariant {
  id: string;
  productId: string;
  sku?: string | null;
  attributes: TypedVariantAttributes;
  variantKey: string;
  price?: number | null;
  /** Canonical stock source of truth in V2; `sizes` is strictly derived/synced when single-size */
  stock: number;
  sizes?: Record<string, number>;
  stock_revision?: number;
  revision?: number;
  status: UniversalPublicationStatus;
  isActive: boolean;
  activeCalibrationRevisionId?: string | null;
}

export interface UniversalCalibrationRevision {
  revisionId: string;
  geometrySchemaVersion: 2;
  productId: string;
  variantId: string;
  surfaceId: string; // e.g. "front", "back", "wrap", "left_shoulder"
  geometryType: GeometryShapeCapability;
  printMethod: PrintMethodCapability;
  nativeWidth: number;
  nativeHeight: number;
  approvalStatus: UniversalCalibrationStatus;
}

export interface UniversalCatalogSummary {
  summaryId: string;
  productId: string;
  productType: UniversalProductType;
  publishedCount: number;
  totalStock: number;
  minPrice: number;
  maxPrice: number;
  updatedAt: string;
}

/** Deterministic unique key based purely on Product Type + Validated Attributes */
export function computeUniversalVariantUniquenessKey(attrs: TypedVariantAttributes): string {
  const norm = (s?: string) => String(s || "").trim().toLowerCase();
  const payload = (() => {
    switch (attrs.productType) {
      case "phone_case":
        return ["phone_case", norm(attrs.brandId), norm(attrs.modelId), norm(attrs.colorHex)];
      case "tshirt":
      case "hoodie":
        return [attrs.productType, norm(attrs.colorHex), norm(attrs.size)];
      case "mug":
        return ["mug", norm(attrs.colorHex), norm(attrs.capacityMl || "11oz"), norm(attrs.mugStyle || "standard")];
      case "hat":
        return ["hat", norm(attrs.colorHex), norm(attrs.size || "standard"), norm(attrs.hatStyle || "baseball")];
      case "pen":
        return ["pen", norm(attrs.colorHex), norm(attrs.material), norm(attrs.penStyle)];
      default:
        return [attrs.productType, norm(attrs.colorHex), norm(attrs.shape), norm(attrs.size), norm(attrs.material)];
    }
  })();
  return payload.join("::");
}

export function makeUniversalVariantKeyDocId(attrs: TypedVariantAttributes): string {
  const rawKey = computeUniversalVariantUniquenessKey(attrs);
  const safeSlug = rawKey.replace(/[^a-z0-9_-]/g, "_").slice(0, 96);
  const shortHash = crypto.createHash("sha256").update(rawKey).digest("hex").slice(0, 12);
  return `${safeSlug}__${shortHash}`;
}

/**
 * Validates that TypedVariantAttributes match expected productType without arbitrary unverified blobs.
 */
export function validateTypedVariantAttributes(attrs: unknown): {
  valid: boolean;
  error?: string;
} {
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) {
    return { valid: false, error: "MISSING_ATTRIBUTES_OBJECT" };
  }
  const a = attrs as Record<string, unknown>;
  if (typeof a.productType !== "string" || !a.productType.trim()) {
    return { valid: false, error: "MISSING_PRODUCT_TYPE" };
  }
  if (a.productType === "phone_case") {
    if (typeof a.brandId !== "string" || !a.brandId.trim()) return { valid: false, error: "MISSING_PHONE_BRAND_ID" };
    if (typeof a.modelId !== "string" || !a.modelId.trim()) return { valid: false, error: "MISSING_PHONE_MODEL_ID" };
    if (typeof a.colorHex !== "string" || !a.colorHex.trim()) return { valid: false, error: "MISSING_COLOR_HEX" };
  } else if (a.productType === "tshirt" || a.productType === "hoodie") {
    if (typeof a.colorHex !== "string" || !a.colorHex.trim()) return { valid: false, error: "MISSING_COLOR_HEX" };
    if (typeof a.size !== "string" || !a.size.trim()) return { valid: false, error: "MISSING_SIZE" };
  }
  return { valid: true };
}
