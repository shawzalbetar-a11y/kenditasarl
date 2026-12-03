import type { CustomizationConfig, PrintArea } from "./customizationConfig";
import {
  getLocalizedPhoneCatalogName,
  makePhoneCaseVariantKey,
  resolvePhoneCaseVariantGeometry,
  type PhoneBrandRecord,
  type PhoneCaseVariantRecord,
  type PhoneModelRecord,
  type ResolvedPhoneCaseVariantGeometry,
} from "./phoneCase";
import {
  getOuterPolygonInNative,
  resolveMaskScaleFactors,
  isNonRectangularPhoneCaseMask,
  pointToNative,
  pointToNormalizedInPrintRect,
  toNativeRect,
  type PhoneCaseMaskCoordinateSpace,
  type PhoneCaseMaskExclusion,
  type PhoneCaseOuterShape,
  type PhoneCasePoint,
} from "./phoneCaseGeometry";

export const PHONE_CASE_STANDARD_SIZE = "Standard" as const;

export interface PhoneCaseSnapshotRect {
  left: number;
  top: number;
  width: number;
  height: number;
  cornerRadiusPx?: number;
}

export interface SavedPhoneCaseReference {
  variantId?: string;
  brandId?: string;
  modelId?: string;
  variantKey?: string;
  maskId?: string;
  maskRevision?: string;
  calibrationRevision?: string;
  coordinateSpace?: string;
}

export interface ImmutablePhoneCaseExclusionSnapshot {
  id: string;
  label?: string;
  kind: PhoneCaseMaskExclusion["kind"];
  shape: PhoneCaseMaskExclusion["shape"];
  coordinateSpace: PhoneCaseMaskCoordinateSpace;
  rect: PhoneCaseSnapshotRect;
  nativeRect: PhoneCaseSnapshotRect;
  normalizedInPrintRect: PhoneCaseSnapshotRect;
  borderRadiusPx?: number;
  points?: PhoneCasePoint[];
  pointsNative?: PhoneCasePoint[];
  svgPathData?: string;
}

export interface ImmutablePhoneCaseSnapshot {
  schemaVersion: 1;
  snapshotType: "phone_case";
  geometryVersion: 1;

  // Product Identity
  productId: string;
  variantId: string;
  brandId: string;
  modelId: string;
  variantKey: string;
  brandName: string;
  brandName_ar?: string | null;
  brandName_tr?: string | null;
  brandName_en?: string | null;
  modelName: string;
  modelName_ar?: string | null;
  modelName_tr?: string | null;
  modelName_en?: string | null;
  color: string;
  colorName: string;
  colorName_ar?: string | null;
  colorName_tr?: string | null;
  colorName_en?: string | null;
  caseType: string | null;
  material: string | null;
  readyImageUrl: string;
  blankImageUrl: string;

  // Design & Placement
  placementMode: string | null;
  selectedPlacementIds: string[];
  printMethod: string;

  // Coordinate Reference
  coordinateSpace: PhoneCaseMaskCoordinateSpace;
  nativeWidth: number;
  nativeHeight: number;
  printRect: PhoneCaseSnapshotRect;
  printArea: PrintArea;
  physicalDimensionsCm: { width: number; height: number };
  targetDPI: number;
  calibrationRevision: string;

  // Mask & Exclusions Geometry
  maskId: string;
  maskRevision: string;
  maskCoordinateSpace: PhoneCaseMaskCoordinateSpace;
  geometrySource: string;
  maskSemantic: string;
  outerShape: PhoneCaseOuterShape;
  outerPrintableRect: PhoneCaseSnapshotRect;
  outerPrintableNativeRect: PhoneCaseSnapshotRect;
  cornerRadiusPx: number | null;
  outerPolygonPoints?: PhoneCasePoint[];
  outerPolygonNative?: PhoneCasePoint[];
  exclusions: ImmutablePhoneCaseExclusionSnapshot[];
  composedSvgPathNormalized?: string | null;
  lowerBadgeBounds: {
    left: number;
    top: number;
    width: number;
    height: number;
    physicalWidthCm: number;
    physicalHeightCm: number;
  };

  // Production Settings
  outputPolicy: "2d_sublimation_clipped";
  mirrorMode: "NONE" | "OUTPUT_HORIZONTAL";
  safeMarginMm: number;
  outputBleedMm: number;
  nonRectangularMask: boolean;
  productionEngineSupported: boolean;
  productionRendererPending: boolean;
}

export function isPhoneCaseProductData(product: Record<string, any> | null | undefined): boolean {
  if (!product || typeof product !== "object") return false;
  return (
    product.category_id === "phone_cases" ||
    product.category === "phone_cases" ||
    product.customization_config?.garmentType === "phone_case" ||
    product.config?.garmentType === "phone_case" ||
    Boolean(product.phone_case_meta)
  );
}

export function getLocalizedColorName(
  variant: Partial<PhoneCaseVariantRecord> | Record<string, any> | null | undefined,
  locale: string = "ar",
): string {
  if (!variant) return "";
  const anyVar = variant as Record<string, any>;
  if (locale === "ar") {
    return String(anyVar.colorName_ar || anyVar.colorName_en || anyVar.colorName_tr || anyVar.hex || anyVar.color || "");
  }
  if (locale === "tr") {
    return String(anyVar.colorName_tr || anyVar.colorName_en || anyVar.colorName_ar || anyVar.hex || anyVar.color || "");
  }
  return String(anyVar.colorName_en || anyVar.colorName_tr || anyVar.colorName_ar || anyVar.hex || anyVar.color || "");
}

export function extractSavedPhoneCaseRef(
  design: Record<string, any> | null | undefined,
): SavedPhoneCaseReference {
  if (!design || typeof design !== "object") return {};
  let parsedSnapshotPhone: any = null;
  if (design.phone_case_snapshot && typeof design.phone_case_snapshot === "object") {
    parsedSnapshotPhone = design.phone_case_snapshot;
  } else if (design.production_snapshot) {
    try {
      const parsed =
        typeof design.production_snapshot === "string"
          ? JSON.parse(design.production_snapshot)
          : design.production_snapshot;
      if (parsed?.phone_case_snapshot && typeof parsed.phone_case_snapshot === "object") {
        parsedSnapshotPhone = parsed.phone_case_snapshot;
      }
    } catch {
      parsedSnapshotPhone = null;
    }
  }

  return {
    variantId: parsedSnapshotPhone?.variantId || (design.brand_id && design.model_id ? design.variant_id : undefined),
    brandId: parsedSnapshotPhone?.brandId || design.brand_id || undefined,
    modelId: parsedSnapshotPhone?.modelId || design.model_id || undefined,
    variantKey: parsedSnapshotPhone?.variantKey || design.variant_key || undefined,
    maskId: parsedSnapshotPhone?.maskId || design.mask_id || undefined,
    maskRevision: parsedSnapshotPhone?.maskRevision || design.mask_revision || undefined,
    calibrationRevision: parsedSnapshotPhone?.calibrationRevision || design.calibration_revision || undefined,
    coordinateSpace: parsedSnapshotPhone?.coordinateSpace || design.coordinate_space || undefined,
  };
}

export function buildImmutablePhoneCaseSnapshot(params: {
  productId: string;
  product: Record<string, any>;
  variant: PhoneCaseVariantRecord;
  brand?: Partial<PhoneBrandRecord> | null;
  model?: Partial<PhoneModelRecord> | null;
  geometry: ResolvedPhoneCaseVariantGeometry;
  placementMode?: string | null;
  selectedPlacementIds?: string[];
  printMethod?: string | null;
  locale?: string;
}): ImmutablePhoneCaseSnapshot {
  const {
    productId,
    product,
    variant,
    brand,
    model,
    geometry,
    placementMode = null,
    selectedPlacementIds = [],
    printMethod,
    locale = "en",
  } = params;

  const { studioGeometry, mask } = geometry;
  const printRect = { ...studioGeometry.printRect, nativeWidth: studioGeometry.nativeWidth, nativeHeight: studioGeometry.nativeHeight };
  const { sx, sy } = resolveMaskScaleFactors(mask, printRect);
  const radiusScale = Math.min(sx, sy);
  const normalizedSvg = studioGeometry.composedSvgPathNormalized || null;
  const compactSvg =
    normalizedSvg && normalizedSvg.length <= 8000 ? normalizedSvg : null;
  const space: PhoneCaseMaskCoordinateSpace =
    mask.coordinateSpace || "PRINT_AREA_LOCAL";

  const exclusions: ImmutablePhoneCaseExclusionSnapshot[] = (mask.exclusions || []).map((ex) => {
    const rawRect: PhoneCaseSnapshotRect = {
      left: ex.x,
      top: ex.y,
      width: ex.width,
      height: ex.height,
    };
    const native = toNativeRect(
      { x: ex.x, y: ex.y, width: ex.width, height: ex.height },
      space,
      printRect, sx, sy,
    );
    const nativeRect: PhoneCaseSnapshotRect = {
      left: native.x,
      top: native.y,
      width: native.width,
      height: native.height,
    };
    const normTopLeft = pointToNormalizedInPrintRect(
      { x: native.x, y: native.y },
      printRect,
    );
    const normRect: PhoneCaseSnapshotRect = {
      left: normTopLeft.x,
      top: normTopLeft.y,
      width: printRect.width > 0 ? Number((native.width / printRect.width).toFixed(4)) : 0,
      height: printRect.height > 0 ? Number((native.height / printRect.height).toFixed(4)) : 0,
    };

    const pointsNative = Array.isArray(ex.points) && ex.points.length <= 64
      ? ex.points.map((pt) => pointToNative(pt, space, printRect, sx, sy))
      : undefined;

    return {
      id: ex.id,
      ...(ex.label ? { label: ex.label } : {}),
      kind: ex.kind,
      shape: ex.shape,
      coordinateSpace: space,
      rect: rawRect,
      nativeRect,
      normalizedInPrintRect: normRect,
      ...(typeof ex.borderRadiusPx === "number" ? { borderRadiusPx: ex.borderRadiusPx * radiusScale } : {}),
      ...(Array.isArray(ex.points) && ex.points.length <= 64
        ? { points: ex.points }
        : {}),
      ...(pointsNative ? { pointsNative } : {}),
      ...(typeof ex.svgPathData === "string" && ex.svgPathData.length <= 4000
        ? { svgPathData: ex.svgPathData }
        : {}),
    };
  });

  const nonRect = isNonRectangularPhoneCaseMask(mask);
  const resolvedPrintMethod =
    printMethod ||
    geometry.printArea.printMethod ||
    "Sublimation";
  const outerPrintableNativeRect: PhoneCaseSnapshotRect =
    space === "PRINT_AREA_LOCAL"
      ? {
          left: printRect.left,
          top: printRect.top,
          width: printRect.width,
          height: printRect.height,
          ...(typeof mask.outerPrintableRect?.cornerRadiusPx === "number"
            ? { cornerRadiusPx: mask.outerPrintableRect.cornerRadiusPx * radiusScale }
            : {}),
        }
      : { left: mask.outerPrintableRect.left * sx, top: mask.outerPrintableRect.top * sy,
          width: mask.outerPrintableRect.width * sx, height: mask.outerPrintableRect.height * sy };
  const outerPolyNat = getOuterPolygonInNative(mask, printRect);

  const brandName =
    getLocalizedPhoneCatalogName(brand as PhoneBrandRecord, locale) ||
    variant.brandId;
  const modelName =
    getLocalizedPhoneCatalogName(model as PhoneModelRecord, locale) ||
    variant.modelId;
  const colorName = getLocalizedColorName(variant, locale) || variant.hex;

  return {
    schemaVersion: 1,
    snapshotType: "phone_case",
    geometryVersion: 1,

    productId,
    variantId: variant.id,
    brandId: geometry.brandId,
    modelId: geometry.modelId,
    variantKey: geometry.variantKey || makePhoneCaseVariantKey(variant.modelId, variant.hex),
    brandName,
    brandName_ar: brand?.name_ar ?? null,
    brandName_tr: brand?.name_tr ?? null,
    brandName_en: brand?.name_en ?? null,
    modelName,
    modelName_ar: model?.name_ar ?? null,
    modelName_tr: model?.name_tr ?? null,
    modelName_en: model?.name_en ?? null,
    color: variant.hex,
    colorName,
    colorName_ar: variant.colorName_ar ?? null,
    colorName_tr: variant.colorName_tr ?? null,
    colorName_en: variant.colorName_en ?? null,
    caseType: variant.caseType || product.phone_case_meta?.caseType || null,
    material: variant.material || product.phone_case_meta?.material || null,
    readyImageUrl: geometry.readyImageUrl,
    blankImageUrl: geometry.blankImageUrl,

    placementMode,
    selectedPlacementIds,
    printMethod: String(resolvedPrintMethod),

    coordinateSpace: studioGeometry.coordinateSpace,
    nativeWidth: studioGeometry.nativeWidth,
    nativeHeight: studioGeometry.nativeHeight,
    printRect: {
      left: printRect.left,
      top: printRect.top,
      width: printRect.width,
      height: printRect.height,
    },
    printArea: geometry.printArea,
    physicalDimensionsCm: geometry.physicalDimensionsCm,
    targetDPI: Number(geometry.printArea.targetDPI || 300),
    calibrationRevision: geometry.calibrationRevision,

    maskId: geometry.maskId,
    maskRevision: geometry.maskRevision,
    maskCoordinateSpace: space,
    geometrySource: mask.geometrySource || "visual_dynamic",
    maskSemantic: mask.maskSemantic || "geometric_cutout",
    outerShape: mask.outerShape || "rounded_rectangle",
    outerPrintableRect: mask.outerPrintableRect,
    outerPrintableNativeRect,
    cornerRadiusPx:
      typeof mask.outerPrintableRect?.cornerRadiusPx === "number"
        ? mask.outerPrintableRect.cornerRadiusPx * radiusScale
        : null,
    ...(Array.isArray(mask.outerPolygonPoints) && mask.outerPolygonPoints.length <= 128
      ? { outerPolygonPoints: mask.outerPolygonPoints }
      : {}),
    ...(mask.outerShape === "polygon" && outerPolyNat.length <= 128
      ? { outerPolygonNative: outerPolyNat }
      : {}),
    exclusions,
    composedSvgPathNormalized: compactSvg,
    lowerBadgeBounds: {
      left: geometry.lowerBadgeBounds.left,
      top: geometry.lowerBadgeBounds.top,
      width: geometry.lowerBadgeBounds.width,
      height: geometry.lowerBadgeBounds.height,
      physicalWidthCm: geometry.lowerBadgeBounds.physicalWidthCm,
      physicalHeightCm: geometry.lowerBadgeBounds.physicalHeightCm,
    },

    outputPolicy: "2d_sublimation_clipped",
    mirrorMode: geometry.mirrorMode,
    safeMarginMm: geometry.safeMarginMm,
    outputBleedMm: geometry.outputBleedMm,
    nonRectangularMask: nonRect,
    productionEngineSupported: true,
    productionRendererPending: false,
  };
}

export function buildEffectivePhoneCaseCustomizationConfig(
  baseConfig: CustomizationConfig | Record<string, any> | undefined,
  geometry: ResolvedPhoneCaseVariantGeometry,
): CustomizationConfig {
  const cfg = (baseConfig || {}) as CustomizationConfig;
  const frontFace = cfg.faces?.front || { name: "FRONT", enabled: true };
  const { image_geometries, phone_case_meta, phoneCaseStudioGeometry, ...cleanCfg } = cfg as any;

  const placement = (placementId: string, r: typeof geometry.lowerBadgeBounds) => ({
    placementId, x: r.left, y: r.top, width: r.width, height: r.height,
    nativeWidth: geometry.studioGeometry.nativeWidth, nativeHeight: geometry.studioGeometry.nativeHeight,
    physicalWidthCm: r.physicalWidthCm, physicalHeightCm: r.physicalHeightCm,
  });
  return {
    ...cleanCfg,
    calibratedPlacements: {
      ...cleanCfg.calibratedPlacements,
      phone_full_back: placement("phone_full_back", { ...geometry.studioGeometry.printRect,
        physicalWidthCm: geometry.physicalDimensionsCm.width, physicalHeightCm: geometry.physicalDimensionsCm.height }),
      phone_lower_badge: placement("phone_lower_badge", geometry.lowerBadgeBounds),
    },
    productType: "phone_cases",
    garmentType: "phone_case",
    allowedPlacements:
      Array.isArray(cleanCfg.allowedPlacements) && cleanCfg.allowedPlacements.length > 0
        ? cleanCfg.allowedPlacements
        : ["phone_full_back", "phone_lower_badge"],
    defaultPlacementId: cleanCfg.defaultPlacementId || "phone_full_back",
    faces: {
      ...(cleanCfg.faces || {}),
      front: {
        ...frontFace,
        enabled: true,
        printArea: geometry.printArea,
      },
    },
  };
}

export function verifyPhoneCaseDesignAgainstServerVariant(params: {
  productId: string;
  product: Record<string, any>;
  variant: PhoneCaseVariantRecord;
  design?: Record<string, any> | null;
  brand?: Partial<PhoneBrandRecord> | null;
  model?: Partial<PhoneModelRecord> | null;
  locale?: string;
  requireSavedCoordinates?: boolean;
}):
  | {
      ok: true;
      geometry: ResolvedPhoneCaseVariantGeometry;
      effectiveConfig: CustomizationConfig;
      savedRef: SavedPhoneCaseReference;
    }
  | {
      ok: false;
      code: string;
      message: string;
    } {
  const {
    productId,
    product,
    variant,
    design,
    brand,
    model,
    locale = "en",
    requireSavedCoordinates = true,
  } = params;

  if (variant.isActive === false) {
    return {
      ok: false,
      code: "PHONE_VARIANT_DISABLED",
      message: "Phone case variant is disabled.",
    };
  }
  const caseTech = String(product.phone_case_meta?.printTechnology || "2d_sublimation").trim().toLowerCase();
  if (caseTech && caseTech !== "2d_sublimation") {
    return {
      ok: false,
      code: "PHONE_UNSUPPORTED_PRINT_TECHNOLOGY",
      message: `Phone case print technology '${caseTech}' is not supported in v1 (2d_sublimation only).`,
    };
  }
  const caseType = String(variant.caseType || product.phone_case_meta?.caseType || "hard_2d_sublimation").trim().toLowerCase();
  if (caseType && caseType !== "hard_2d_sublimation") {
    return {
      ok: false,
      code: "PHONE_UNSUPPORTED_CASE_TYPE",
      message: `Phone case body type '${caseType}' is not supported in v1 (hard_2d_sublimation only).`,
    };
  }
  if (!variant.brandId || !variant.modelId) {
    return {
      ok: false,
      code: "PHONE_VARIANT_MISSING_CATALOG",
      message: "Phone case variant is missing brandId or modelId.",
    };
  }
  if (brand && (brand.isActive !== true || brand.archived === true)) {
    return {
      ok: false,
      code: "PHONE_BRAND_INACTIVE",
      message: "Phone brand is inactive or archived.",
    };
  }
  if (
    model &&
    (model.isActive !== true ||
      model.archived === true ||
      (model.brandId && model.brandId !== variant.brandId))
  ) {
    return {
      ok: false,
      code: "PHONE_MODEL_INACTIVE",
      message: "Phone model is inactive, archived, or does not match brand.",
    };
  }

  const savedRef = extractSavedPhoneCaseRef(design);
  if (requireSavedCoordinates) {
    if (
      !savedRef.modelId ||
      !savedRef.maskId ||
      !savedRef.calibrationRevision
    ) {
      return {
        ok: false,
        code: "PHONE_MISSING_SAVED_COORDINATE_REF",
        message: "Phone case design is missing calibrated model/mask/calibration reference.",
      };
    }
  }

  const geometry = resolvePhoneCaseVariantGeometry({
    product: { ...product, id: productId },
    variant,
    locale,
    expectedSavedRef: requireSavedCoordinates ? savedRef : null,
  });

  if (!geometry.ok) {
    return {
      ok: false,
      code: geometry.errorCode,
      message: geometry.message,
    };
  }

  if (requireSavedCoordinates && geometry.revisionMismatch) {
    return {
      ok: false,
      code: `PHONE_REVISION_MISMATCH:${geometry.revisionMismatchReasons.join(",")}`,
      message: `Phone case design calibration mismatch (${geometry.revisionMismatchReasons.join(", ")}).`,
    };
  }

  if (
    requireSavedCoordinates &&
    savedRef.brandId &&
    savedRef.brandId !== geometry.brandId
  ) {
    return {
      ok: false,
      code: "PHONE_BRAND_MISMATCH",
      message: "Phone case saved brandId does not match active variant brandId.",
    };
  }

  return {
    ok: true,
    geometry,
    effectiveConfig: buildEffectivePhoneCaseCustomizationConfig(
      product.customization_config || product.config,
      geometry,
    ),
    savedRef,
  };
}
