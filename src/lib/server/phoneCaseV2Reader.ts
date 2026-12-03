import {
  resolvePhoneCaseVariantGeometry,
  type PhoneBrandRecord,
  type PhoneCaseGeometryResolution,
  type PhoneCaseVariantRecord,
  type PhoneModelRecord,
} from "../phoneCase";
import {
  buildHydratedProductForV2Collection,
  buildHydratedProductForV2Variant,
  CALIBRATIONS_SUBCOLLECTION,
  CATALOG_MODELS_SUBCOLLECTION,
  normalizeVariantStock,
  resolveStorageVersion,
  resolveVariantPublicationStatus,
  validateV2CalibrationDoc,
  type PhoneCaseCalibrationRevisionDoc,
  type PhoneCaseCatalogModelDoc,
  type PhoneCaseVariantV2Record,
} from "../phoneCaseV2";

export interface DocSnapLike {
  id: string;
  exists: boolean;
  ref: DocRefLike;
  data(): Record<string, any> | undefined;
}

export interface QuerySnapLike {
  empty: boolean;
  size: number;
  docs: DocSnapLike[];
}

export interface DocRefLike {
  id: string;
  path: string;
  collection(name: string): CollectionRefLike;
  get(): Promise<DocSnapLike>;
}

export interface CollectionRefLike {
  doc(id: string): DocRefLike;
  where(field: string, op: any, value: any): { get(): Promise<QuerySnapLike> };
  get(): Promise<QuerySnapLike>;
}

export interface StoreReaderDbLike {
  collection(name: string): CollectionRefLike;
  doc(path: string): DocRefLike;
}

export interface StoreTxLike {
  get(ref: DocRefLike | { get(): Promise<any> }): Promise<any>;
}

export function isV2VariantPublished(raw: Record<string, any> | null | undefined): boolean {
  if (!raw) return false;
  if (raw.archived === true || raw.isActive === false) return false;
  return resolveVariantPublicationStatus(raw) === "published";
}

export function normalizeV2VariantRecord(id: string, raw: Record<string, any>): PhoneCaseVariantV2Record {
  const stock = normalizeVariantStock(raw);
  const status = resolveVariantPublicationStatus(raw);
  return {
    ...(raw as any),
    id,
    productId: String(raw.productId || ""),
    brandId: String(raw.brandId || ""),
    modelId: String(raw.modelId || ""),
    hex: String(raw.hex || raw.color || "#000000"),
    variantKey: String(raw.variantKey || `${raw.modelId || ""}::${String(raw.hex || "#000000").toLowerCase()}`),
    normalizedColorHex: String(raw.normalizedColorHex || raw.hex || "#000000").toLowerCase(),
    stock,
    sizes:
      raw.sizes && typeof raw.sizes === "object"
        ? { ...raw.sizes, Standard: stock }
        : { Standard: stock },
    status,
    isActive: status === "published" && raw.isActive !== false && raw.archived !== true,
  };
}

export async function loadPhoneCaseProductForStore(params: {
  db: StoreReaderDbLike;
  productId: string;
  includeNonPublished?: boolean;
  variantId?: string;
}): Promise<{
  storageVersion: 1 | 2;
  product: Record<string, any> | null;
  variants: PhoneCaseVariantV2Record[];
  calibrationsById: Record<string, PhoneCaseCalibrationRevisionDoc>;
}> {
  const { db, productId, includeNonPublished = false, variantId } = params;
  const prodRef = db.collection("products").doc(productId);
  const prodSnap = await prodRef.get();
  if (!prodSnap.exists) {
    return { storageVersion: 1, product: null, variants: [], calibrationsById: {} };
  }

  const rawParent = { id: prodSnap.id, ...(prodSnap.data() || {}) } as Record<string, any>;
  const storageVersion = resolveStorageVersion(rawParent);
  const varsSnap = await prodRef.collection("variants").get();
  const allVariants = varsSnap.docs.map((d) => normalizeV2VariantRecord(d.id, d.data() || {}));

  if (storageVersion === 1) {
    const filtered = includeNonPublished
      ? allVariants
      : allVariants.filter((v) => v.isActive !== false && v.archived !== true);
    return {
      storageVersion: 1,
      product: rawParent,
      variants: filtered,
      calibrationsById: {},
    };
  }

  // V2: isolate unpublished variants from public Storefront
  const visibleVariants = includeNonPublished
    ? allVariants
    : allVariants.filter((v) => isV2VariantPublished(v));

  const targetVariants = variantId
    ? visibleVariants.filter((v) => v.id === variantId)
    : visibleVariants;

  const calIdsToLoad = Array.from(
    new Set(
      targetVariants
        .map((v) => v.activeCalibrationRevisionId)
        .filter((cid): cid is string => typeof cid === "string" && cid.trim().length > 0),
    ),
  );

  const calibrationsById: Record<string, PhoneCaseCalibrationRevisionDoc> = {};
  if (calIdsToLoad.length > 0) {
    const calCol = prodRef.collection(CALIBRATIONS_SUBCOLLECTION);
    const calSnaps = await Promise.all(calIdsToLoad.map((cid) => calCol.doc(cid).get()));
    for (const cs of calSnaps) {
      if (!cs.exists) continue;
      const calData = { revisionId: cs.id, ...(cs.data() || {}) } as PhoneCaseCalibrationRevisionDoc;
      if (!includeNonPublished && calData.approvalStatus !== "approved") continue;
      calibrationsById[cs.id] = calData;
    }
  }

  // For Admin Draft Preview, if a draft/ready variant has no activeCalibrationRevisionId yet,
  // check its latest calibration revision in calibrations subcollection so Admin can still preview it.
  if (includeNonPublished) {
    const missingVariantIds = new Set(
      targetVariants
        .filter((v) => !v.activeCalibrationRevisionId || !calibrationsById[v.activeCalibrationRevisionId])
        .map((v) => v.id),
    );
    if (missingVariantIds.size > 0) {
      const allCals = await prodRef.collection(CALIBRATIONS_SUBCOLLECTION).get();
      for (const cs of allCals.docs) {
        const calData = { revisionId: cs.id, ...(cs.data() || {}) } as PhoneCaseCalibrationRevisionDoc;
        if (!missingVariantIds.has(calData.variantId)) continue;
        if (calData.approvalStatus === "archived") continue;
        const targetVar = targetVariants.find((v) => v.id === calData.variantId);
        if (targetVar && !targetVar.activeCalibrationRevisionId) {
          targetVar.activeCalibrationRevisionId = calData.revisionId;
          calibrationsById[calData.revisionId] = calData;
        }
      }
    }
  }

  const hydratedProduct = buildHydratedProductForV2Collection({
    parentProduct: rawParent,
    variants: targetVariants.length > 0 ? visibleVariants : visibleVariants,
    calibrationsById,
  });

  // In V2, attach normalized mask & geometry data cleanly while returning all visibleVariants
  return {
    storageVersion: 2,
    product: hydratedProduct,
    variants: visibleVariants,
    calibrationsById,
  };
}

/**
 * Resolves single variant geometry in Checkout Transaction (supports both V1 and V2).
 * In V2: checks publication status (unless authorized Admin test mode), reads ONLY
 * `calibrations/{activeCalibrationRevisionId}` inside `tx`, validates calibration + mask,
 * and delegates to exact same `resolvePhoneCaseVariantGeometry` contract.
 */
export async function resolvePhoneCaseGeometryInCheckoutTx(params: {
  tx: StoreTxLike;
  productRef: DocRefLike;
  productData: Record<string, any>;
  variantId: string;
  variantData: Record<string, any>;
  isAdminTestCheckout: boolean;
  locale: string;
}): Promise<{
  storageVersion: 1 | 2;
  geometry: PhoneCaseGeometryResolution;
  calibrationDoc?: PhoneCaseCalibrationRevisionDoc | null;
}> {
  const { tx, productRef, productData, variantId, variantData, isAdminTestCheckout, locale } = params;
  const storageVersion = resolveStorageVersion(productData);

  if (storageVersion === 1) {
    const geo = resolvePhoneCaseVariantGeometry({
      product: { ...productData, id: productRef.id },
      variant: { id: variantId, ...variantData } as PhoneCaseVariantRecord,
      locale,
    });
    return { storageVersion: 1, geometry: geo, calibrationDoc: null };
  }

  // V2 isolation rule: public customers can ONLY checkout published variants with approved active calibration.
  if (!isAdminTestCheckout && !isV2VariantPublished(variantData)) {
    return {
      storageVersion: 2,
      geometry: {
        ok: false,
        errorCode: "MISSING_VARIANT",
        message: "Variant is not published for customer checkout.",
      },
      calibrationDoc: null,
    };
  }

  const calRevId =
    typeof variantData.activeCalibrationRevisionId === "string"
      ? variantData.activeCalibrationRevisionId.trim()
      : "";
  if (!calRevId) {
    return {
      storageVersion: 2,
      geometry: {
        ok: false,
        errorCode: "MISSING_PRINT_AREA",
        message: "Variant does not have an active calibration revision.",
      },
      calibrationDoc: null,
    };
  }

  const calSnap = await tx.get(productRef.collection(CALIBRATIONS_SUBCOLLECTION).doc(calRevId));
  if (!calSnap.exists) {
    return {
      storageVersion: 2,
      geometry: {
        ok: false,
        errorCode: "MISSING_MASK_REFERENCE",
        message: "Active calibration revision document does not exist.",
      },
      calibrationDoc: null,
    };
  }

  const calDoc = { revisionId: calSnap.id, ...(calSnap.data() || {}) } as PhoneCaseCalibrationRevisionDoc;
  if (
    calDoc.variantId !== variantId ||
    calDoc.modelId !== variantData.modelId ||
    (!isAdminTestCheckout && calDoc.approvalStatus !== "approved")
  ) {
    return {
      storageVersion: 2,
      geometry: {
        ok: false,
        errorCode: "INVALID_MASK_GEOMETRY",
        message: "Calibration revision mismatch or not approved.",
      },
      calibrationDoc: null,
    };
  }

  const calCheck = validateV2CalibrationDoc(calDoc);
  if (!calCheck.valid) {
    return {
      storageVersion: 2,
      geometry: {
        ok: false,
        errorCode: "INVALID_MASK_GEOMETRY",
        message: `Calibration failed geometry validation: ${calCheck.errors.join(", ")}`,
      },
      calibrationDoc: calDoc,
    };
  }

  const hydratedSingle = buildHydratedProductForV2Variant({
    parentProduct: { ...productData, id: productRef.id },
    variant: normalizeV2VariantRecord(variantId, variantData),
    calibration: calDoc,
  });

  const geo = resolvePhoneCaseVariantGeometry({
    product: hydratedSingle,
    variant: {
      id: variantId,
      ...(variantData as any),
      blankImageUrl: calDoc.blankImageUrl || variantData.blankImageUrl,
      printMaskId: calDoc.maskId,
    } as PhoneCaseVariantRecord,
    locale,
  });

  return { storageVersion: 2, geometry: geo, calibrationDoc: calDoc };
}

/**
 * Projects compact Storefront Catalog `PhoneCaseVariantRecord[]` from V2 `catalog_models`
 * read-models without reading heavy `calibrations` or unpublished `draft`/`ready` variants.
 */
export async function loadV2CatalogModelsAsVariants(params: {
  productRef: DocRefLike;
  activeBrandIds: Set<string>;
  activeModelIds: Set<string>;
}): Promise<PhoneCaseVariantRecord[]> {
  const { productRef, activeBrandIds, activeModelIds } = params;
  const cmSnap = await productRef
    .collection(CATALOG_MODELS_SUBCOLLECTION)
    .where("publishedCount", ">", 0)
    .get();

  const variants: PhoneCaseVariantRecord[] = [];
  for (const cmDoc of cmSnap.docs) {
    const cm = cmDoc.data() as PhoneCaseCatalogModelDoc;
    if (!cm || !activeBrandIds.has(cm.brandId) || !activeModelIds.has(cm.modelId)) continue;
    const colors = Array.isArray(cm.publishedColors) ? cm.publishedColors : [];
    for (const c of colors) {
      if (!c || c.status !== "published") continue;
      variants.push({
        id: c.variantId,
        brandId: cm.brandId,
        modelId: cm.modelId,
        caseType: cm.caseType,
        material: cm.material,
        hex: c.hex,
        colorName_ar: c.colorName_ar,
        colorName_tr: c.colorName_tr,
        colorName_en: c.colorName_en,
        price: c.price,
        stock: c.stockSummary,
        sizes: { Standard: c.stockSummary },
        isActive: true,
        readyImageUrl: c.readyImageUrl,
        blankImageUrl: c.blankImageUrl,
        galleryImageUrls: Array.isArray(c.galleryImageUrls) ? c.galleryImageUrls : [],
      });
    }
  }
  return variants;
}

export function filterPublicV1OrV2Variants(params: {
  storageVersion: 1 | 2;
  variants: PhoneCaseVariantRecord[];
  brands: PhoneBrandRecord[];
  models: PhoneModelRecord[];
}): PhoneCaseVariantRecord[] {
  const brandSet = new Set(params.brands.filter((b) => !b.archived && b.isActive !== false).map((b) => b.id));
  const modelSet = new Set(
    params.models.filter((m) => !m.archived && m.isActive !== false && brandSet.has(m.brandId)).map((m) => m.id),
  );
  return (params.variants || []).filter((v) => {
    if (!v || !v.brandId || !v.modelId || !v.hex) return false;
    if (!brandSet.has(v.brandId) || !modelSet.has(v.modelId)) return false;
    if (params.storageVersion === 2) return isV2VariantPublished(v);
    return v.isActive !== false && (v as any).archived !== true;
  });
}
