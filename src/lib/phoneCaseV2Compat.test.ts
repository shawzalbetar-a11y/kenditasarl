import test from "node:test";
import assert from "node:assert/strict";
import { GeoPoint, Timestamp } from "firebase-admin/firestore";
import {
  buildHydratedProductForV2Variant,
  buildSyncedStockPayload,
  computeCanonicalVariantDigest,
  computeUniversalVariantUniquenessKey,
  estimateFirestoreDocumentSize,
  isEngineCapabilitySupported,
  makeUniversalVariantKeyDocId,
  normalizeVariantStock,
  validateTypedVariantAttributes,
  type PhoneCaseCalibrationRevisionDoc,
  type PhoneCaseCatalogModelDoc,
  type PhoneCaseVariantV2Record,
} from "./phoneCaseV2";
import { adaptMasterDesignToTargetPlacement, digest as bundleDigest } from "./matchingCollections";
import { buildBooleanSubtractedSvgPath, shapeToPolygon } from "./phoneCaseGeometry";
import {
  buildCompactV2ParentDoc,
  buildSafeRollbackPlan,
  deserializeTypedValue,
  serializeTypedValue,
  verifyDryRunManifestMatch,
} from "../../scripts/migrate-phone-case-v2";
import {
  loadPhoneCaseProductForStore,
  loadV2CatalogModelsAsVariants,
  resolvePhoneCaseGeometryInCheckoutTx,
  type DocRefLike,
  type StoreReaderDbLike,
  type StoreTxLike,
} from "./server/phoneCaseV2Reader";

class MockStoreDb implements StoreReaderDbLike {
  store = new Map<string, Record<string, any>>();

  doc(path: string): DocRefLike {
    const clean = path.replace(/^\/+/, "");
    const self = this;
    return {
      id: clean.split("/").pop() || clean,
      path: clean,
      collection: (sub: string) => self.collection(`${clean}/${sub}`),
      get: async () => {
        const d = self.store.get(clean);
        return {
          id: clean.split("/").pop() || clean,
          exists: d !== undefined,
          ref: self.doc(clean),
          data: () => (d ? structuredClone(d) : undefined),
        };
      },
    };
  }

  collection(colPath: string) {
    const self = this;
    const prefix = colPath + "/";
    const depth = colPath.split("/").length + 1;
    const makeQ = (filters: Array<{ field: string; op: string; val: any }>) => ({
      get: async () => {
        const docs: any[] = [];
        for (const [k, v] of Array.from(self.store.entries())) {
          if (!k.startsWith(prefix)) continue;
          if (k.split("/").length !== depth) continue;
          let ok = true;
          for (const f of filters) {
            if (f.op === "==" && v[f.field] !== f.val) ok = false;
            if (f.op === ">" && !(Number(v[f.field]) > Number(f.val))) ok = false;
          }
          if (ok) {
            docs.push({
              id: k.split("/").pop() || k,
              exists: true,
              ref: self.doc(k),
              data: () => structuredClone(v),
            });
          }
        }
        return { empty: docs.length === 0, size: docs.length, docs };
      },
    });
    return {
      doc: (id: string) => self.doc(`${colPath}/${id}`),
      where: (field: string, op: any, val: any) => makeQ([{ field, op, val }]),
      get: async () => makeQ([]).get(),
    };
  }
}

function makeSampleCalibration(variantId: string, modelId: string, brandId: string, approved: boolean): PhoneCaseCalibrationRevisionDoc {
  const outer = shapeToPolygon("rounded_rectangle", { x: 200, y: 100, width: 600, height: 1200 }, 60);
  const cam = shapeToPolygon("rounded_rect", { x: 240, y: 140, width: 220, height: 220 }, 24);
  const svgPath = buildBooleanSubtractedSvgPath(outer, [cam]);
  return {
    revisionId: `cal_${variantId}_v1`,
    geometrySchemaVersion: 2,
    productId: "prod_1",
    variantId,
    brandId,
    modelId,
    blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
    blankImageId: `v2_blank_${variantId}`,
    nativeWidth: 1000,
    nativeHeight: 1500,
    printRect: { left: 200, top: 100, width: 600, height: 1200 },
    coordinateSpace: "FULL_MOCKUP_NATIVE",
    physicalDimensionsCm: { width: 7.5, height: 15 },
    outerShape: "rounded_rectangle",
    outerPrintableRect: { left: 200, top: 100, width: 600, height: 1200, cornerRadiusPx: 60 },
    cornerRadiusPx: 60,
    exclusions: [
      { id: "cam_1", label: "Camera", kind: "camera_cutout", shape: "rounded_rect", x: 240, y: 140, width: 220, height: 220, borderRadiusPx: 24 },
    ],
    printArea: {
      id: "front",
      name: "FRONT",
      left: 200,
      top: 100,
      width: 600,
      height: 1200,
      nativeWidth: 1000,
      nativeHeight: 1500,
      physicalWidthCm: 7.5,
      physicalHeightCm: 15,
      targetDPI: 300,
      printMethod: "Sublimation",
      bleed: 0,
      safeMarginMm: 2,
      outputBleedMm: 0,
      mirrorHorizontal: false,
      mirrorMode: "NONE",
      offsetFromCollarCm: 0,
    },
    mask: {
      id: `mask_${modelId}`,
      modelId,
      kind: "svg_path",
      outerShape: "rounded_rectangle",
      maskSemantic: "geometric_cutout",
      coordinateSpace: "FULL_MOCKUP_NATIVE",
      nativeWidth: 1000,
      nativeHeight: 1500,
      outerPrintableRect: { left: 200, top: 100, width: 600, height: 1200, cornerRadiusPx: 60 },
      exclusions: [
        { id: "cam_1", label: "Camera", kind: "camera_cutout", shape: "rounded_rect", x: 240, y: 140, width: 220, height: 220, borderRadiusPx: 24 },
      ],
      svgOutlinePath: svgPath,
      maskRevision: "maskrev_1",
      productionEngineSupported: true,
    },
    maskId: `mask_${modelId}`,
    maskRevision: "maskrev_1",
    calibrationRevision: "calrev_1",
    targetDPI: 300,
    mirrorMode: "NONE",
    safeMarginMm: 2,
    outputBleedMm: 0,
    printMethod: "Sublimation",
    approvalStatus: approved ? "approved" : "draft",
  };
}

test("V2 Isolation: Published iPhone stays visible while Draft Samsung on same parent is blocked for customers and allowed only for Admin Test", async () => {
  const db = new MockStoreDb();
  const parentProduct = {
    id: "prod_1",
    category: "phone_cases",
    category_id: "phone_cases",
    is_active: true,
    base_price: 250,
    variantStorageVersion: 2,
    schemaVersion: 2,
    phone_case_meta: { caseType: "hard_2d_sublimation", material: "polycarbonate_alu_plate", selectionMode: "multi_model" },
  };
  const iphoneVar: PhoneCaseVariantV2Record = {
    id: "var_ip16p",
    productId: "prod_1",
    brandId: "brand_apple",
    modelId: "model_ip16p",
    variantKey: "model_ip16p::#111111",
    normalizedColorHex: "#111111",
    hex: "#111111",
    colorName_ar: "أسود",
    colorName_tr: "Siyah",
    colorName_en: "Black",
    price: 250,
    stock: 10,
    sizes: { Standard: 10 },
    readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/ip_ready.png",
    blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
    activeCalibrationRevisionId: "cal_var_ip16p_v1",
    printMaskId: "mask_model_ip16p",
    calibrationRevision: "calrev_1",
    status: "published",
    isActive: true,
  };
  const samsungDraftVar: PhoneCaseVariantV2Record = {
    id: "var_s24_draft",
    productId: "prod_1",
    brandId: "brand_samsung",
    modelId: "model_s24",
    variantKey: "model_s24::#111111",
    normalizedColorHex: "#111111",
    hex: "#111111",
    colorName_ar: "أسود",
    colorName_tr: "Siyah",
    colorName_en: "Black",
    price: 250,
    stock: 5,
    sizes: { Standard: 5 },
    readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/s_ready.png",
    blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
    activeCalibrationRevisionId: "cal_var_s24_draft_v1",
    printMaskId: "mask_model_s24",
    calibrationRevision: "calrev_1",
    status: "draft",
    isActive: false,
  };

  db.store.set("products/prod_1", parentProduct);
  db.store.set("products/prod_1/variants/var_ip16p", iphoneVar);
  db.store.set("products/prod_1/variants/var_s24_draft", samsungDraftVar);
  db.store.set("products/prod_1/calibrations/cal_var_ip16p_v1", makeSampleCalibration("var_ip16p", "model_ip16p", "brand_apple", true));
  db.store.set("products/prod_1/calibrations/cal_var_s24_draft_v1", makeSampleCalibration("var_s24_draft", "model_s24", "brand_samsung", false));

  // Public storefront read returns ONLY published iPhone variant
  const storeLoad = await loadPhoneCaseProductForStore({ db, productId: "prod_1", includeNonPublished: false });
  assert.equal(storeLoad.variants.length, 1);
  assert.equal(storeLoad.variants[0].id, "var_ip16p");

  const tx: StoreTxLike = { get: (ref: any) => ref.get() };

  // Customer checkout for published iPhone PASSES
  const resIp = await resolvePhoneCaseGeometryInCheckoutTx({
    tx,
    productRef: db.doc("products/prod_1"),
    productData: parentProduct,
    variantId: "var_ip16p",
    variantData: iphoneVar,
    isAdminTestCheckout: false,
    locale: "tr",
  });
  assert.equal(resIp.geometry.ok, true);
  if (resIp.geometry.ok) {
    assert.equal(resIp.geometry.studioGeometry.exclusionsNormalized.length, 1);
    assert.equal(resIp.geometry.physicalDimensionsCm.width, 7.5);
  }

  // Customer checkout for draft Samsung is BLOCKED
  const resSamCustomer = await resolvePhoneCaseGeometryInCheckoutTx({
    tx,
    productRef: db.doc("products/prod_1"),
    productData: parentProduct,
    variantId: "var_s24_draft",
    variantData: samsungDraftVar,
    isAdminTestCheckout: false,
    locale: "tr",
  });
  assert.equal(resSamCustomer.geometry.ok, false);

  // Admin Test Checkout for draft Samsung PASSES
  const resSamAdmin = await resolvePhoneCaseGeometryInCheckoutTx({
    tx,
    productRef: db.doc("products/prod_1"),
    productData: parentProduct,
    variantId: "var_s24_draft",
    variantData: samsungDraftVar,
    isAdminTestCheckout: true,
    locale: "ar",
  });
  assert.equal(resSamAdmin.geometry.ok, true);
});

test("Catalog V2 projection reads strictly catalog_models with publishedCount > 0 and builds identical SHA-256 digest", async () => {
  const db = new MockStoreDb();
  const cmPublished: PhoneCaseCatalogModelDoc = {
    catalogModelId: "brand_apple__model_ip16p",
    productId: "prod_1",
    brandId: "brand_apple",
    modelId: "model_ip16p",
    caseType: "hard_2d_sublimation",
    material: "polycarbonate_alu_plate",
    catalogDisplayMode: "model",
    isFeatured: true,
    colors: [],
    publishedColors: [
      {
        variantId: "var_ip16p",
        hex: "#111111",
        normalizedColorHex: "#111111",
        colorName_ar: "أسود",
        colorName_tr: "Siyah",
        colorName_en: "Black",
        price: 250,
        stockSummary: 10,
        inStock: true,
        readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/ready.png",
        blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
        galleryImageUrls: [],
        hasReady: true,
        hasBlank: true,
        hasApprovedCalibration: true,
        status: "published",
      },
    ],
    thumbnailUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/ready.png",
    totalVariants: 1,
    publishedCount: 1,
    readyCount: 0,
    draftCount: 0,
    disabledCount: 0,
    archivedCount: 0,
    totalStock: 10,
    publishedStock: 10,
    minPrice: 250,
    maxPrice: 250,
    readinessSummary: { allPublishedReady: true, missingImagesCount: 0, missingCalibrationCount: 0 },
    updatedAt: "2026-11-27T00:00:00Z",
  };
  const cmDraftOnly: PhoneCaseCatalogModelDoc = {
    ...cmPublished,
    catalogModelId: "brand_samsung__model_s24",
    brandId: "brand_samsung",
    modelId: "model_s24",
    publishedCount: 0,
    publishedColors: [],
    draftCount: 1,
  };
  db.store.set("products/prod_1/catalog_models/brand_apple__model_ip16p", cmPublished);
  db.store.set("products/prod_1/catalog_models/brand_samsung__model_s24", cmDraftOnly);

  const projectedVars = await loadV2CatalogModelsAsVariants({
    productRef: db.doc("products/prod_1"),
    activeBrandIds: new Set(["brand_apple", "brand_samsung"]),
    activeModelIds: new Set(["model_ip16p", "model_s24"]),
  });
  assert.equal(projectedVars.length, 1);
  assert.equal(projectedVars[0].id, "var_ip16p");

  // Verify V1 & V2 digest parity
  const d1 = computeCanonicalVariantDigest({
    variantId: "var_ip16p",
    brandId: "brand_apple",
    modelId: "model_ip16p",
    hex: "#111111",
    price: 250,
    stock: 10,
    readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/ready.png",
    blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
    calibrationRevision: "calrev_1",
    maskRevision: "maskrev_1",
  });
  const cal = makeSampleCalibration("var_ip16p", "model_ip16p", "brand_apple", true);
  const hydrated = buildHydratedProductForV2Variant({
    parentProduct: { id: "prod_1", base_price: 250 },
    variant: {
      id: "var_ip16p",
      productId: "prod_1",
      brandId: "brand_apple",
      modelId: "model_ip16p",
      variantKey: "model_ip16p::#111111",
      normalizedColorHex: "#111111",
      hex: "#111111",
      colorName_ar: "أسود",
      colorName_tr: "Siyah",
      colorName_en: "Black",
      price: 250,
      stock: 10,
      readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/ready.png",
      blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/blank.png",
      status: "published",
      isActive: true,
    },
    calibration: cal,
  });
  const d2 = computeCanonicalVariantDigest({
    variantId: "var_ip16p",
    brandId: "brand_apple",
    modelId: "model_ip16p",
    hex: "#111111",
    price: 250,
    stock: 10,
    readyImageUrl: hydrated.images.find((i: any) => i.type === "ready").url,
    blankImageUrl: hydrated.images.find((i: any) => i.type === "blank").url,
    calibrationRevision: hydrated.phone_case_meta.variantMetadata.var_ip16p.calibrationRevision,
    maskRevision: hydrated.phone_case_meta.masks[cal.maskId].maskRevision,
  });
  assert.equal(d1, d2);
});

test("Universal Product Architecture: typed attributes across categories, uniqueness keys, and engine capability separation", () => {
  const pcAttrs = { productType: "phone_case" as const, brandId: "apple", modelId: "ip16p", colorHex: "#111111" };
  const tsAttrs = { productType: "tshirt" as const, colorHex: "#FFFFFF", size: "XL" };
  const mugAttrs = { productType: "mug" as const, colorHex: "#111111", capacityMl: "330ml", mugStyle: "magic" };
  const penAttrs = { productType: "pen" as const, colorHex: "#1E3A8A", material: "metal", penStyle: "roller" };

  assert.equal(validateTypedVariantAttributes(pcAttrs).valid, true);
  assert.equal(validateTypedVariantAttributes(tsAttrs).valid, true);
  assert.equal(validateTypedVariantAttributes({ productType: "phone_case", colorHex: "#000" }).valid, false);
  assert.notEqual(computeUniversalVariantUniquenessKey(pcAttrs), computeUniversalVariantUniquenessKey(tsAttrs));
  assert.ok(makeUniversalVariantKeyDocId(mugAttrs).startsWith("mug___111111__330ml__magic__"));
  assert.ok(makeUniversalVariantKeyDocId(penAttrs).startsWith("pen___1e3a8a__metal__roller__"));

  // Explicit engine gate check: cylindrical wrap & UV custom pens are architecturally declared but NOT claimed in 4C.1
  assert.equal(isEngineCapabilitySupported("rounded_rectangle", "Sublimation"), true);
  assert.equal(isEngineCapabilitySupported("exclusion_zones", "Sublimation"), true);
  assert.equal(isEngineCapabilitySupported("cylindrical_wrap", "Sublimation"), false);
  assert.equal(isEngineCapabilitySupported("custom_surface_geometry", "UV_Printing"), false);
});

test("Matching Collections V1/V2 Compatibility: adapts Master Design across V1 Apparel & V2 Phone Case without cross-contamination", () => {
  const masterCanvas = {
    objects: [{ type: "textbox", text: "FAMILY 2026", left: 50, top: 50, width: 200, height: 60, scaleX: 1, scaleY: 1 }],
    referenceBounds: { width: 500, height: 500 },
  };
  const masterHash = bundleDigest({ canvasData: masterCanvas });
  assert.equal(masterHash.length, 64);

  // Piece 1: V1 T-Shirt (front chest area)
  const tshirtAdapt = adaptMasterDesignToTargetPlacement({ canvasData: masterCanvas }, { x: 100, y: 120, width: 300, height: 400 });
  // Piece 2: V2 Phone Case (back printable area scaled cleanly inside phone rect)
  const caseAdapt = adaptMasterDesignToTargetPlacement({ canvasData: masterCanvas }, { x: 220, y: 380, width: 420, height: 900 });

  assert.equal(tshirtAdapt.validationStatus, "valid");
  assert.equal(caseAdapt.validationStatus, "valid");
  assert.notDeepEqual(tshirtAdapt.mapping, caseAdapt.mapping);

  // Inventory sync check on V2 item inside matching bundle
  const syncedStock = buildSyncedStockPayload(8);
  assert.equal(normalizeVariantStock(syncedStock), 8);
  assert.equal(syncedStock.sizes.Standard, 8);
});

test("Bounded Parent Doc, Lossless Typed Backup Restore, Stock-Preserving Post-Order Rollback & Dry-Run Conflict Detection", () => {
  // 1. Bounded O(1) parent doc even with 500 variants passed in
  const manyVariants: PhoneCaseVariantV2Record[] = Array.from({ length: 500 }, (_, i) => ({
    id: `v_${i}`,
    productId: "p1",
    brandId: `brand_${i % 10}`,
    modelId: `model_${i}`,
    variantKey: `model_${i}::#111111`,
    normalizedColorHex: "#111111",
    hex: "#111111",
    colorName_ar: "أسود",
    colorName_tr: "Siyah",
    colorName_en: "Black",
    stock: 10,
    status: "published",
    isActive: true,
    readyImageUrl: "https://example.com/r.png",
    blankImageUrl: "https://example.com/b.png",
  }));
  const compact = buildCompactV2ParentDoc({ name_ar: "كفر", base_price: 250, phone_case_meta: { caseType: "hard_2d_sublimation" } }, manyVariants);
  const compactBytes = estimateFirestoreDocumentSize("products/p1", compact);
  assert.ok(compactBytes < 1500, `Compact V2 parent must not hold unbounded brandIds/modelIds arrays; got ${compactBytes}B`);
  assert.equal((compact.phone_case_meta as any).brandIds, undefined);
  assert.equal((compact.phone_case_meta as any).modelIds, undefined);

  // 2. Lossless typed serialize -> deserialize roundtrip
  const ts = new Timestamp(1764000000, 123000000);
  const gp = new GeoPoint(41.0082, 28.9784);
  const serialized = serializeTypedValue({ created_at: ts, loc: gp, price: null, count: 10, active: true }) as any;
  const restored = deserializeTypedValue(serialized) as any;
  assert.ok(restored.created_at instanceof Timestamp);
  assert.equal(restored.created_at.seconds, ts.seconds);
  assert.ok(restored.loc instanceof GeoPoint);
  assert.equal(restored.loc.latitude, 41.0082);
  assert.equal(restored.price, null);
  assert.equal(restored.count, 10);
  assert.equal(restored.active, true);

  // 3. Stock-preserving post-migration rollback NEVER restores stale stock over live post-order stock
  const rollbackPlan = buildSafeRollbackPlan({
    backupPayload: {
      productId: "p1",
      productDoc: serializeTypedValue({ name_ar: "كفر V1", variantStorageVersion: 1 }) as any,
      subcollections: {
        variants: [{ id: "v1", data: serializeTypedValue({ sizes: { Standard: 10 }, stock: null, stock_revision: 5 }) as any }],
      },
    },
    liveVariantsById: {
      v1: { stock: 7, sizes: { Standard: 7 }, stock_revision: 8 }, // 3 units sold after migration!
    },
    postMigrationWritesDetected: true,
  });
  assert.equal(rollbackPlan.mode, "post_writes_stock_preserving_restore");
  assert.equal(rollbackPlan.restoredVariants[0].preservedLiveStock, true);
  assert.equal(rollbackPlan.restoredVariants[0].data.stock, 7);
  assert.equal(rollbackPlan.restoredVariants[0].data.sizes.Standard, 7);
  assert.equal(rollbackPlan.restoredVariants[0].data.stock_revision, 8);

  // 4. Stale Dry-Run Manifest conflict detection
  const manifest = {
    productId: "p1",
    productUpdateTimeMs: 1000,
    variants: {
      v1: { updateTimeMs: 1000, stock_revision: 5, stock: 10, price: 250, digest: "abc" },
    },
    manifestChecksum: "chk",
  };
  const conflictCheck = verifyDryRunManifestMatch(manifest, {
    productId: "p1",
    currentStorageVersion: 1,
    productUpdateTimeMs: 2000, // Mutated after dry run!
    v1ParentBytes: 1000,
    v2CompactParentBytes: 400,
    bytesSavedOnParent: 600,
    parentCompactData: {},
    variantWrites: [],
    calibrationWrites: [],
    variantKeyWrites: [],
    catalogModelWrites: [],
    lockManifest: {
      productId: "p1",
      productUpdateTimeMs: 2000,
      variants: { v1: { updateTimeMs: 2000, stock_revision: 6, stock: 9, price: 250, digest: "abc" } },
      manifestChecksum: "chk2",
    },
    warnings: [],
    allDigestsMatch: true,
  });
  assert.equal(conflictCheck.ok, false);
  assert.equal(conflictCheck.conflicts.length, 2);
});
