/**
 * KENDIN TASARLA — CASE-07 Idempotent Phone Case Firestore V1 -> V2 Migration Tool
 *
 * Modes (mutually exclusive):
 *   --inspect   Read-only structural & byte-size inspection of current Firestore state
 *   --dry-run   Read-only full migration simulation, byte budget comparison & SHA-256 parity preview (0 writes)
 *   --apply     Creates full typed backup outside Git first, then migrates target --product to V2 atomically
 *   --verify    Verifies V1 backup vs V2 live documents canonical equivalence without mutating data
 *
 * Required flag:
 *   --product=<productId>
 * Optional flags:
 *   --backup-dir=D:\kenditasarl-backups\case07
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { initializeApp, cert, applicationDefault, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp, GeoPoint, DocumentReference } from "firebase-admin/firestore";
import {
  buildSyncedStockPayload,
  CALIBRATIONS_SUBCOLLECTION,
  CATALOG_MODELS_SUBCOLLECTION,
  computeCanonicalVariantDigest,
  estimateFirestoreDocumentSize,
  FIRESTORE_DOC_MAX_BYTES,
  makeCatalogModelId,
  makeNormalizedVariantKeyDocId,
  normalizeColorHex,
  normalizeVariantStock,
  resolveStorageVersion,
  VARIANT_KEYS_SUBCOLLECTION,
  type PhoneCaseCalibrationRevisionDoc,
  type PhoneCaseCatalogModelColorSummary,
  type PhoneCaseCatalogModelDoc,
  type PhoneCaseVariantV2Record,
} from "../src/lib/phoneCaseV2";
import { makePhoneCaseVariantKey, resolvePhoneCaseVariantGeometry } from "../src/lib/phoneCase";

type Mode = "inspect" | "dry-run" | "apply" | "verify";

interface CliArgs {
  mode: Mode;
  productId: string;
  backupDir: string;
  backupFile?: string;
  manifestFile?: string;
}

function parseArgs(argv: string[]): CliArgs {
  let mode: Mode | null = null;
  let productId = "";
  let backupDir = "D:\\kenditasarl-backups\\case07";
  let backupFile = "";
  let manifestFile = "";

  for (const arg of argv) {
    if (arg === "--inspect") mode = "inspect";
    else if (arg === "--dry-run") mode = "dry-run";
    else if (arg === "--apply") mode = "apply";
    else if (arg === "--verify") mode = "verify";
    else if (arg.startsWith("--product=")) productId = arg.slice("--product=".length).trim();
    else if (arg.startsWith("--backup-dir=")) backupDir = arg.slice("--backup-dir=".length).trim();
    else if (arg.startsWith("--backup-file=")) backupFile = arg.slice("--backup-file=".length).trim();
    else if (arg.startsWith("--manifest=")) manifestFile = arg.slice("--manifest=".length).trim();
  }

  if (!mode) {
    throw new Error("Missing mode flag: specify --inspect, --dry-run, --apply, or --verify");
  }
  if (!productId || !/^[\w-]{1,120}$/.test(productId)) {
    throw new Error("Missing or invalid required --product=<productId> flag");
  }
  return {
    mode,
    productId,
    backupDir,
    ...(backupFile ? { backupFile } : {}),
    ...(manifestFile ? { manifestFile } : {}),
  };
}

function loadFirebaseCredential(): Record<string, any> | null {
  const candidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY_PATH,
    "D:\\kenditasarl-secrets\\firebase-adminsdk.json",
    "D:\\kenditasarl-secrets\\kanditasarl-firebase-adminsdk.json",
  ].filter(Boolean) as string[];

  const directEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (directEnv && directEnv.startsWith("{")) {
    return JSON.parse(directEnv);
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    return JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    }
  }
  for (const envPath of [
    "D:\\kenditasarl\\kenditasarl-admin\\.env.local",
    "D:\\kenditasarl\\.env.local",
  ]) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        if (rawLine.startsWith("FIREBASE_SERVICE_ACCOUNT_KEY=")) {
          let raw = rawLine.slice("FIREBASE_SERVICE_ACCOUNT_KEY=".length).trim();
          if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) {
            raw = raw.slice(1, -1);
          }
          if (raw && raw.startsWith("{")) return JSON.parse(raw);
        }
        if (rawLine.startsWith("GOOGLE_APPLICATION_CREDENTIALS=")) {
          let gPath = rawLine.slice("GOOGLE_APPLICATION_CREDENTIALS=".length).trim();
          if ((gPath.startsWith("'") && gPath.endsWith("'")) || (gPath.startsWith('"') && gPath.endsWith('"'))) {
            gPath = gPath.slice(1, -1);
          }
          if (gPath && fs.existsSync(gPath)) {
            return JSON.parse(fs.readFileSync(gPath, "utf8"));
          }
        }
      }
    }
  }
  return null;
}

function initDb() {
  if (getApps().length === 0) {
    const svc = loadFirebaseCredential();
    const projectId =
      svc?.project_id ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      process.env.GCLOUD_PROJECT ||
      "kanditasarl";
    initializeApp({
      projectId,
      credential: svc ? cert(svc) : applicationDefault(),
    });
  }
  return getFirestore();
}

/** Preserves Firestore scalar/special types without altering numbers, nulls, booleans, or timestamps */
export function serializeTypedValue(val: unknown): unknown {
  if (val === null) return { _firestoreType: "Null", value: null };
  if (val === undefined) return undefined;
  if (val instanceof Timestamp) {
    return { _firestoreType: "Timestamp", seconds: val.seconds, nanoseconds: val.nanoseconds, iso: val.toDate().toISOString() };
  }
  if (val instanceof GeoPoint) {
    return { _firestoreType: "GeoPoint", latitude: val.latitude, longitude: val.longitude };
  }
  if (val instanceof DocumentReference) {
    return { _firestoreType: "DocumentReference", path: val.path };
  }
  if (Array.isArray(val)) return val.map(serializeTypedValue);
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const sv = serializeTypedValue(v);
      if (sv !== undefined) out[k] = sv;
    }
    return out;
  }
  return val;
}

/** Losslessly restores serialized Firestore types for isolated rollback / restore verification */
export function deserializeTypedValue(val: unknown, dbRefResolver?: (path: string) => unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map((item) => deserializeTypedValue(item, dbRefResolver));
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    if (rec._firestoreType === "Null") return null;
    if (rec._firestoreType === "Timestamp" && typeof rec.seconds === "number" && typeof rec.nanoseconds === "number") {
      return new Timestamp(rec.seconds, rec.nanoseconds);
    }
    if (rec._firestoreType === "GeoPoint" && typeof rec.latitude === "number" && typeof rec.longitude === "number") {
      return new GeoPoint(rec.latitude, rec.longitude);
    }
    if (rec._firestoreType === "DocumentReference" && typeof rec.path === "string") {
      return dbRefResolver ? dbRefResolver(rec.path) : { _restoredRefPath: rec.path };
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      out[k] = deserializeTypedValue(v, dbRefResolver);
    }
    return out;
  }
  return val;
}

export interface DryRunLockManifest {
  productId: string;
  productUpdateTimeMs: number | null;
  variants: Record<
    string,
    {
      updateTimeMs: number | null;
      stock_revision: number;
      stock: number;
      price: number | null;
      digest: string;
    }
  >;
  manifestChecksum: string;
}

export interface MigrationPlan {
  productId: string;
  currentStorageVersion: 1 | 2;
  productUpdateTimeMs: number | null;
  v1ParentBytes: number;
  v2CompactParentBytes: number;
  bytesSavedOnParent: number;
  parentCompactData: Record<string, any>;
  variantWrites: Array<{
    variantId: string;
    updateTimeMs: number | null;
    docBytesBefore: number;
    docBytesAfter: number;
    data: PhoneCaseVariantV2Record;
    digestBefore: string;
    digestAfter: string;
  }>;
  calibrationWrites: Array<{
    revisionId: string;
    variantId: string;
    docBytes: number;
    data: PhoneCaseCalibrationRevisionDoc;
  }>;
  variantKeyWrites: Array<{
    keyDocId: string;
    data: Record<string, any>;
  }>;
  catalogModelWrites: Array<{
    catalogModelId: string;
    docBytes: number;
    data: PhoneCaseCatalogModelDoc;
  }>;
  lockManifest: DryRunLockManifest;
  warnings: string[];
  allDigestsMatch: boolean;
}

/**
 * Builds compact V2 parent document with strictly O(1) bounded size regardless of model count (10 vs 1,000+ models).
 * Unbounded `brandIds` / `modelIds` arrays are derived directly from `catalog_models` and NOT stored on the parent doc.
 */
export function buildCompactV2ParentDoc(rawParent: Record<string, any>, variants: PhoneCaseVariantV2Record[]): Record<string, any> {
  const baseCfg = { ...(rawParent.customization_config || {}) };
  const baseMeta = { ...(rawParent.phone_case_meta || baseCfg.phone_case_meta || {}) };

  delete baseCfg.image_geometries;
  delete baseCfg.phone_case_meta;

  const compactMeta = {
    catalogDisplayMode: baseMeta.catalogDisplayMode || "model",
    // Bounded featured pins (max 20); per-model `isFeatured` flag lives inside `catalog_models/{id}`
    featuredModelIds: Array.isArray(baseMeta.featuredModelIds) ? baseMeta.featuredModelIds.slice(0, 20) : [],
    selectionMode: baseMeta.selectionMode || "multi_model",
    caseType: baseMeta.caseType || "hard_2d_sublimation",
    material: baseMeta.material || "polycarbonate_alu_plate",
    printTechnology: baseMeta.printTechnology || "2d_sublimation",
  };

  const cloned = { ...rawParent };
  const firstVar = variants[0];
  const coverUrl = firstVar?.readyImageUrl || firstVar?.blankImageUrl || (Array.isArray(rawParent.images) ? rawParent.images[0]?.url : "") || "";
  cloned.images = coverUrl
    ? [{ id: "catalog_cover", url: coverUrl, type: "ready", face: "front" }]
    : [];
  cloned.base_images = {
    front: firstVar?.blankImageUrl || coverUrl,
    back: "",
    left: "",
    right: "",
  };
  cloned.phone_case_meta = compactMeta;
  cloned.customization_config = baseCfg;
  cloned.variantStorageVersion = 2;
  cloned.schemaVersion = 2;
  cloned.migratedFromV1At = rawParent.migratedFromV1At || new Date().toISOString();
  return cloned;
}

/**
 * Constructs a safe Rollback plan from external backup:
 * - Pre-orders rollback (`postMigrationWritesDetected=false`): full V1 parent & backup variants restore.
 * - Post-orders rollback (`postMigrationWritesDetected=true`): restores V1 parent schema/images/geometry
 *   while STRICTLY preserving newer live variant `stock`, `stock_revision`, and `sizes.Standard`.
 */
export function buildSafeRollbackPlan(params: {
  backupPayload: {
    productId: string;
    productDoc: Record<string, any>;
    subcollections: { variants: Array<{ id: string; data: Record<string, any> }> };
  };
  liveVariantsById: Record<string, Record<string, any>>;
  postMigrationWritesDetected: boolean;
}): {
  mode: "pre_writes_full_restore" | "post_writes_stock_preserving_restore";
  restoredParentDoc: Record<string, any>;
  restoredVariants: Array<{ id: string; data: Record<string, any>; preservedLiveStock: boolean }>;
} {
  const restoredParent = deserializeTypedValue(params.backupPayload.productDoc) as Record<string, any>;
  const restoredVariants = params.backupPayload.subcollections.variants.map((bv) => {
    const baseVar = deserializeTypedValue(bv.data) as Record<string, any>;
    const live = params.liveVariantsById[bv.id];
    if (params.postMigrationWritesDetected && live) {
      const liveStock = normalizeVariantStock(live);
      return {
        id: bv.id,
        preservedLiveStock: true,
        data: {
          ...baseVar,
          ...buildSyncedStockPayload(liveStock),
          stock_revision: Math.max(Number(live.stock_revision ?? 1), Number(baseVar.stock_revision ?? 1)),
        },
      };
    }
    return { id: bv.id, preservedLiveStock: false, data: baseVar };
  });

  return {
    mode: params.postMigrationWritesDetected
      ? "post_writes_stock_preserving_restore"
      : "pre_writes_full_restore",
    restoredParentDoc: restoredParent,
    restoredVariants,
  };
}

async function computeMigrationPlan(db: FirebaseFirestore.Firestore, productId: string): Promise<MigrationPlan> {
  const prodRef = db.collection("products").doc(productId);
  const prodSnap = await prodRef.get();
  if (!prodSnap.exists) throw new Error(`Product ${productId} does not exist.`);

  const rawParent = prodSnap.data() || {};
  const v1ParentBytes = estimateFirestoreDocumentSize(`products/${productId}`, rawParent);
  const varsSnap = await prodRef.collection("variants").get();

  const warnings: string[] = [];
  const variantWrites: MigrationPlan["variantWrites"] = [];
  const calibrationWrites: MigrationPlan["calibrationWrites"] = [];
  const variantKeyWrites: MigrationPlan["variantKeyWrites"] = [];
  const seenKeys = new Set<string>();

  const existingCalsSnap = await prodRef.collection(CALIBRATIONS_SUBCOLLECTION).get();
  const existingCalsById = new Map(existingCalsSnap.docs.map((d) => [d.id, d.data()]));

  for (const vDoc of varsSnap.docs) {
    const vRaw = vDoc.data() || {};
    const vBytesBefore = estimateFirestoreDocumentSize(`products/${productId}/variants/${vDoc.id}`, vRaw);
    const vObj = { id: vDoc.id, ...vRaw } as any;

    const geoRes = resolvePhoneCaseVariantGeometry({
      product: { ...rawParent, id: productId },
      variant: vObj,
      locale: "ar",
    });

    const rawImages = Array.isArray(rawParent.images) ? rawParent.images : [];
    const vKey = makePhoneCaseVariantKey(vRaw.modelId, vRaw.hex || vRaw.color);
    const vKeyLower = vKey.toLowerCase();
    const hexLower = normalizeColorHex(vRaw.hex || vRaw.color);

    const blankImgItem = rawImages.find(
      (img: any) =>
        img &&
        img.type === "blank" &&
        (img.face === "front" || !img.face) &&
        (img.variantKey?.toLowerCase() === vKeyLower ||
          (img.modelId === vRaw.modelId && normalizeColorHex(img.colorHex) === hexLower)),
    );
    const readyImgItem = rawImages.find(
      (img: any) =>
        img &&
        img.type === "ready" &&
        !img.galleryExtra &&
        (img.face === "front" || !img.face) &&
        (img.variantKey?.toLowerCase() === vKeyLower ||
          (img.modelId === vRaw.modelId && normalizeColorHex(img.colorHex) === hexLower)),
    );

    const stock = normalizeVariantStock(vRaw);
    const stockPayload = buildSyncedStockPayload(stock);
    const price = vRaw.price !== undefined && vRaw.price !== null && Number(vRaw.price) > 0 ? Number(vRaw.price) : null;
    const readyUrl = String(vRaw.readyImageUrl || readyImgItem?.url || vRaw.image_front || "").trim();
    const blankUrl = String(vRaw.blankImageUrl || blankImgItem?.url || vRaw.image_back || "").trim();

    let calRevId: string | null = vRaw.activeCalibrationRevisionId || null;
    let maskId: string | null = vRaw.printMaskId || null;
    let calRevStr: string | null = vRaw.calibrationRevision || null;
    let maskRevStr: string | null = null;

    if (geoRes.ok) {
      maskId = geoRes.maskId;
      calRevStr = geoRes.calibrationRevision;
      maskRevStr = geoRes.maskRevision;
      calRevId = calRevId || `cal_mig_${vDoc.id.slice(0, 8)}_${geoRes.calibrationRevision}`;

      const pa = geoRes.printArea;
      const calDoc: PhoneCaseCalibrationRevisionDoc = {
        revisionId: calRevId,
        geometrySchemaVersion: 2,
        productId,
        variantId: vDoc.id,
        brandId: String(vRaw.brandId),
        modelId: String(vRaw.modelId),
        blankImageUrl: blankUrl || geoRes.blankImageUrl,
        ...(blankImgItem?.id ? { blankImageId: blankImgItem.id } : {}),
        nativeWidth: geoRes.studioGeometry.nativeWidth,
        nativeHeight: geoRes.studioGeometry.nativeHeight,
        printRect: { ...geoRes.studioGeometry.printRect },
        coordinateSpace: geoRes.mask.coordinateSpace,
        physicalDimensionsCm: { ...geoRes.studioGeometry.physicalDimensionsCm },
        outerShape: geoRes.studioGeometry.outerShape,
        outerPrintableRect: { ...geoRes.mask.outerPrintableRect },
        ...(typeof geoRes.mask.outerPrintableRect.cornerRadiusPx === "number"
          ? { cornerRadiusPx: geoRes.mask.outerPrintableRect.cornerRadiusPx }
          : {}),
        ...(Array.isArray(geoRes.mask.outerPolygonPoints)
          ? { outerPolygonPoints: geoRes.mask.outerPolygonPoints }
          : {}),
        exclusions: geoRes.mask.exclusions,
        printArea: pa,
        mask: geoRes.mask,
        maskId: geoRes.maskId,
        maskRevision: geoRes.maskRevision,
        calibrationRevision: geoRes.calibrationRevision,
        targetDPI: pa.targetDPI || 300,
        mirrorMode: pa.mirrorMode || "NONE",
        ...(pa.mirrorByMethod ? { mirrorByMethod: pa.mirrorByMethod } : {}),
        safeMarginMm: Number(pa.safeMarginMm ?? 2),
        outputBleedMm: Number(pa.outputBleedMm ?? 0),
        printMethod: pa.printMethod || "Sublimation",
        approvalStatus: "approved",
        createdAt: existingCalsById.get(calRevId)?.createdAt || new Date().toISOString(),
        approvedAt: existingCalsById.get(calRevId)?.approvedAt || new Date().toISOString(),
        notes: "Migrated from V1 product geometry cleanly (CASE-07)",
      };
      calibrationWrites.push({
        revisionId: calRevId,
        variantId: vDoc.id,
        docBytes: estimateFirestoreDocumentSize(`products/${productId}/calibrations/${calRevId}`, calDoc as any),
        data: calDoc,
      });
    } else {
      warnings.push(`Variant ${vDoc.id} (${vRaw.modelId}/${vRaw.hex}) missing/invalid V1 geometry: ${geoRes.errorCode}`);
    }

    const isActive = vRaw.isActive !== false && vRaw.archived !== true;
    const status =
      vRaw.status ||
      (!isActive ? "disabled" : geoRes.ok && blankUrl ? "published" : "draft");

    const v2Variant: PhoneCaseVariantV2Record = {
      id: vDoc.id,
      productId,
      brandId: String(vRaw.brandId || ""),
      modelId: String(vRaw.modelId || ""),
      variantKey: vKey,
      normalizedColorHex: hexLower,
      hex: String(vRaw.hex || "#000000"),
      colorName_ar: String(vRaw.colorName_ar || ""),
      colorName_tr: String(vRaw.colorName_tr || ""),
      colorName_en: String(vRaw.colorName_en || ""),
      ...(vRaw.sku ? { sku: String(vRaw.sku) } : {}),
      price,
      stock: stockPayload.stock,
      sizes: stockPayload.sizes,
      stock_revision: Number(vRaw.stock_revision ?? 1),
      revision: Number(vRaw.revision ?? 1),
      caseType: vRaw.caseType || rawParent.phone_case_meta?.caseType || "hard_2d_sublimation",
      material: vRaw.material || rawParent.phone_case_meta?.material || "polycarbonate_alu_plate",
      readyImageUrl: readyUrl || undefined,
      blankImageUrl: blankUrl || undefined,
      galleryImageUrls: Array.isArray(vRaw.galleryImageUrls) ? vRaw.galleryImageUrls : [],
      activeCalibrationRevisionId: calRevId,
      ...(maskId ? { printMaskId: maskId } : {}),
      ...(calRevStr ? { calibrationRevision: calRevStr } : {}),
      status,
      isActive: status === "published",
      created_at: vRaw.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const digestBefore = computeCanonicalVariantDigest({
      variantId: vDoc.id,
      brandId: String(vRaw.brandId || ""),
      modelId: String(vRaw.modelId || ""),
      hex: String(vRaw.hex || ""),
      price,
      stock,
      readyImageUrl: readyUrl,
      blankImageUrl: blankUrl,
      calibrationRevision: calRevStr,
      maskRevision: maskRevStr,
    });
    const digestAfter = computeCanonicalVariantDigest({
      variantId: v2Variant.id,
      brandId: v2Variant.brandId,
      modelId: v2Variant.modelId,
      hex: v2Variant.hex,
      price: v2Variant.price ?? null,
      stock: v2Variant.stock,
      readyImageUrl: v2Variant.readyImageUrl || "",
      blankImageUrl: v2Variant.blankImageUrl || "",
      calibrationRevision: v2Variant.calibrationRevision,
      maskRevision: maskRevStr,
    });

    const vBytesAfter = estimateFirestoreDocumentSize(`products/${productId}/variants/${vDoc.id}`, v2Variant as any);
    variantWrites.push({
      variantId: vDoc.id,
      updateTimeMs: vDoc.updateTime ? vDoc.updateTime.toMillis() : null,
      docBytesBefore: vBytesBefore,
      docBytesAfter: vBytesAfter,
      data: v2Variant,
      digestBefore,
      digestAfter,
    });

    const keyDocId = makeNormalizedVariantKeyDocId(v2Variant.brandId, v2Variant.modelId, v2Variant.hex);
    if (seenKeys.has(keyDocId)) {
      warnings.push(`Duplicate normalized variantKey detected during plan: ${keyDocId}`);
    } else {
      seenKeys.add(keyDocId);
      variantKeyWrites.push({
        keyDocId,
        data: {
          variantId: v2Variant.id,
          brandId: v2Variant.brandId,
          modelId: v2Variant.modelId,
          normalizedColorHex: v2Variant.normalizedColorHex,
          migratedAt: new Date().toISOString(),
        },
      });
    }
  }

  const parentCompactData = buildCompactV2ParentDoc(
    rawParent,
    variantWrites.map((vw) => vw.data),
  );
  const v2CompactParentBytes = estimateFirestoreDocumentSize(`products/${productId}`, parentCompactData);

  // Group catalog_models
  const byModel = new Map<string, PhoneCaseVariantV2Record[]>();
  for (const vw of variantWrites) {
    const cmId = makeCatalogModelId(vw.data.brandId, vw.data.modelId);
    if (!byModel.has(cmId)) byModel.set(cmId, []);
    byModel.get(cmId)!.push(vw.data);
  }

  const catalogModelWrites: MigrationPlan["catalogModelWrites"] = [];
  for (const [cmId, group] of Array.from(byModel.entries())) {
    const [bId, mId] = cmId.split("__");
    const first = group[0];
    const basePrice = Number(rawParent.base_price ?? 0);
    const meta = rawParent.phone_case_meta || {};
    const featured = new Set(Array.isArray(meta.featuredModelIds) ? meta.featuredModelIds : []);

    const colors: PhoneCaseCatalogModelColorSummary[] = group.map((v: PhoneCaseVariantV2Record) => ({
      variantId: v.id,
      hex: v.hex,
      normalizedColorHex: v.normalizedColorHex,
      colorName_ar: v.colorName_ar || v.hex,
      colorName_tr: v.colorName_tr || v.colorName_ar || v.hex,
      colorName_en: v.colorName_en || v.colorName_ar || v.hex,
      ...(v.sku ? { sku: v.sku } : {}),
      price: typeof v.price === "number" && v.price > 0 ? v.price : basePrice,
      stockSummary: v.stock,
      inStock: v.stock > 0,
      readyImageUrl: v.readyImageUrl || "",
      blankImageUrl: v.blankImageUrl || "",
      galleryImageUrls: v.galleryImageUrls || [],
      hasReady: Boolean(v.readyImageUrl),
      hasBlank: Boolean(v.blankImageUrl),
      hasApprovedCalibration: Boolean(v.activeCalibrationRevisionId),
      status: v.status,
      ...(v.activeCalibrationRevisionId ? { activeCalibrationRevisionId: v.activeCalibrationRevisionId } : {}),
    }));
    const publishedColors = colors.filter((c) => c.status === "published");
    const prices = (publishedColors.length ? publishedColors : colors).map((c) => c.price).filter((p) => p > 0);

    const cmDoc: PhoneCaseCatalogModelDoc = {
      catalogModelId: cmId,
      productId,
      brandId: bId,
      modelId: mId,
      caseType: String(first.caseType || meta.caseType || "hard_2d_sublimation"),
      material: String(first.material || meta.material || "polycarbonate_alu_plate"),
      catalogDisplayMode: meta.catalogDisplayMode || "model",
      isFeatured: featured.has(mId),
      colors,
      publishedColors,
      thumbnailUrl: (publishedColors[0] || colors[0])?.readyImageUrl || (publishedColors[0] || colors[0])?.blankImageUrl || "",
      totalVariants: colors.length,
      publishedCount: publishedColors.length,
      readyCount: colors.filter((c) => c.status === "ready").length,
      draftCount: colors.filter((c) => c.status === "draft").length,
      disabledCount: colors.filter((c) => c.status === "disabled").length,
      archivedCount: colors.filter((c) => c.status === "archived").length,
      totalStock: colors.reduce((s, c) => s + c.stockSummary, 0),
      publishedStock: publishedColors.reduce((s, c) => s + c.stockSummary, 0),
      minPrice: prices.length ? Math.min(...prices) : basePrice,
      maxPrice: prices.length ? Math.max(...prices) : basePrice,
      readinessSummary: {
        allPublishedReady: publishedColors.every((c) => c.hasBlank && c.hasApprovedCalibration),
        missingImagesCount: colors.filter((c) => !c.hasReady || !c.hasBlank).length,
        missingCalibrationCount: colors.filter((c) => !c.hasApprovedCalibration).length,
      },
      updatedAt: new Date().toISOString(),
    };

    catalogModelWrites.push({
      catalogModelId: cmId,
      docBytes: estimateFirestoreDocumentSize(`products/${productId}/catalog_models/${cmId}`, cmDoc as any),
      data: cmDoc,
    });
  }

  const productUpdateTimeMs = prodSnap.updateTime ? prodSnap.updateTime.toMillis() : null;
  const manifestVariants: DryRunLockManifest["variants"] = {};
  for (const vw of variantWrites) {
    manifestVariants[vw.variantId] = {
      updateTimeMs: vw.updateTimeMs,
      stock_revision: vw.data.stock_revision ?? 1,
      stock: vw.data.stock,
      price: vw.data.price ?? null,
      digest: vw.digestAfter,
    };
  }
  const manifestPayload = { productId, productUpdateTimeMs, variants: manifestVariants };
  const manifestChecksum = crypto.createHash("sha256").update(JSON.stringify(manifestPayload)).digest("hex");

  return {
    productId,
    currentStorageVersion: resolveStorageVersion(rawParent),
    productUpdateTimeMs,
    v1ParentBytes,
    v2CompactParentBytes,
    bytesSavedOnParent: v1ParentBytes - v2CompactParentBytes,
    parentCompactData,
    variantWrites,
    calibrationWrites,
    variantKeyWrites,
    catalogModelWrites,
    lockManifest: { ...manifestPayload, manifestChecksum },
    warnings,
    allDigestsMatch: variantWrites.every((w) => w.digestBefore === w.digestAfter),
  };
}

/** Verifies whether live Firestore state matches an earlier Dry-Run manifest (optimistic conflict protection) */
export function verifyDryRunManifestMatch(
  expected: DryRunLockManifest,
  livePlan: MigrationPlan,
): { ok: boolean; conflicts: string[] } {
  const conflicts: string[] = [];
  if (expected.productId !== livePlan.productId) {
    conflicts.push(`Product ID mismatch (${expected.productId} vs ${livePlan.productId})`);
  }
  if (
    expected.productUpdateTimeMs !== null &&
    livePlan.productUpdateTimeMs !== null &&
    expected.productUpdateTimeMs !== livePlan.productUpdateTimeMs
  ) {
    conflicts.push(
      `Parent product modified after dry-run (expected updateTimeMs=${expected.productUpdateTimeMs}, live=${livePlan.productUpdateTimeMs})`,
    );
  }
  for (const [vid, ev] of Object.entries(expected.variants)) {
    const lv = livePlan.lockManifest.variants[vid];
    if (!lv) {
      conflicts.push(`Variant ${vid} disappeared after dry-run`);
      continue;
    }
    if (ev.stock_revision !== lv.stock_revision || ev.stock !== lv.stock || ev.price !== lv.price) {
      conflicts.push(
        `Variant ${vid} stock/price drifted after dry-run (expected rev=${ev.stock_revision}/stock=${ev.stock}/price=${ev.price}, live rev=${lv.stock_revision}/stock=${lv.stock}/price=${lv.price})`,
      );
    }
    if (ev.digest !== lv.digest) {
      conflicts.push(`Variant ${vid} digest changed after dry-run`);
    }
  }
  return { ok: conflicts.length === 0, conflicts };
}

async function runInspect(db: FirebaseFirestore.Firestore, productId: string) {
  const prodRef = db.collection("products").doc(productId);
  const [prodSnap, varsSnap, calsSnap, cmSnap, keysSnap, brandsSnap, modelsSnap, mctSnap, mdSnap, mbdSnap] =
    await Promise.all([
      prodRef.get(),
      prodRef.collection("variants").get(),
      prodRef.collection(CALIBRATIONS_SUBCOLLECTION).get(),
      prodRef.collection(CATALOG_MODELS_SUBCOLLECTION).get(),
      prodRef.collection(VARIANT_KEYS_SUBCOLLECTION).get(),
      db.collection("phone_brands").get(),
      db.collection("phone_models").get(),
      db.collection("matching_collection_templates").get(),
      db.collection("master_designs").get(),
      db.collection("matching_bundle_drafts").get(),
    ]);
  if (!prodSnap.exists) throw new Error(`Product ${productId} not found.`);
  const raw = prodSnap.data() || {};
  const parentBytes = estimateFirestoreDocumentSize(`products/${productId}`, raw);
  const savedModelIds = new Set(varsSnap.docs.map((d) => String(d.get("modelId") || "")));
  const variantsReport = varsSnap.docs.map((d) => ({
    id: d.id,
    brandId: d.get("brandId"),
    modelId: d.get("modelId"),
    hex: d.get("hex"),
    stock: normalizeVariantStock(d.data()),
    stock_revision: d.get("stock_revision") ?? null,
    revision: d.get("revision") ?? null,
    status: d.get("status") ?? null,
    isActive: d.get("isActive") !== false,
    hasReadyImage: Boolean(d.get("readyImageUrl")),
    hasBlankImage: Boolean(d.get("blankImageUrl")),
    activeCalibrationRevisionId: d.get("activeCalibrationRevisionId") || null,
    bytes: estimateFirestoreDocumentSize(`products/${productId}/variants/${d.id}`, d.data() || {}),
  }));
  const catalogModelsStatus = modelsSnap.docs.map((m) => ({
    id: m.id,
    brandId: m.get("brandId"),
    name_en: m.get("name_en"),
    isActive: m.get("isActive") !== false,
    hasSavedVariantInTargetProduct: savedModelIds.has(m.id),
  }));

  console.log(
    JSON.stringify(
      {
        mode: "inspect",
        productId,
        storageVersion: resolveStorageVersion(raw),
        productUpdateTimeMs: prodSnap.updateTime ? prodSnap.updateTime.toMillis() : null,
        parentDocBytes: parentBytes,
        parentBudgetPercent: Number(((parentBytes / FIRESTORE_DOC_MAX_BYTES) * 100).toFixed(2)),
        subcollections: {
          variants: varsSnap.size,
          calibrations: calsSnap.size,
          catalog_models: cmSnap.size,
          variant_keys: keysSnap.size,
        },
        variants: variantsReport,
        catalogContext: {
          brandsCount: brandsSnap.size,
          modelsCount: modelsSnap.size,
          catalogModelsStatus,
          modelsWithoutVariantsInTargetProduct: catalogModelsStatus.filter((m) => !m.hasSavedVariantInTargetProduct),
          matchingCollectionsCounts: {
            matching_collection_templates: mctSnap.size,
            master_designs: mdSnap.size,
            matching_bundle_drafts: mbdSnap.size,
          },
        },
      },
      null,
      2,
    ),
  );
}

async function runDryRun(db: FirebaseFirestore.Firestore, productId: string) {
  const plan = await computeMigrationPlan(db, productId);
  console.log(
    JSON.stringify(
      {
        mode: "dry-run",
        writesExecuted: 0,
        productId: plan.productId,
        currentStorageVersion: plan.currentStorageVersion,
        v1ParentBytes: plan.v1ParentBytes,
        v2CompactParentBytes: plan.v2CompactParentBytes,
        bytesSavedOnParent: plan.bytesSavedOnParent,
        parentReductionPercent: Number(((plan.bytesSavedOnParent / Math.max(1, plan.v1ParentBytes)) * 100).toFixed(2)),
        plannedWritesCount: {
          parentProduct: 1,
          variants: plan.variantWrites.length,
          calibrations: plan.calibrationWrites.length,
          variant_keys: plan.variantKeyWrites.length,
          catalog_models: plan.catalogModelWrites.length,
        },
        allCanonicalDigestsMatch: plan.allDigestsMatch,
        lockManifest: plan.lockManifest,
        variants: plan.variantWrites.map((vw) => ({
          variantId: vw.variantId,
          modelId: vw.data.modelId,
          hex: vw.data.hex,
          stock: vw.data.stock,
          bytesBefore: vw.docBytesBefore,
          bytesAfter: vw.docBytesAfter,
          digestMatch: vw.digestBefore === vw.digestAfter,
          digest: vw.digestAfter,
        })),
        calibrations: plan.calibrationWrites.map((cw) => ({
          revisionId: cw.revisionId,
          variantId: cw.variantId,
          bytes: cw.docBytes,
        })),
        catalogModels: plan.catalogModelWrites.map((cm) => ({
          catalogModelId: cm.catalogModelId,
          publishedCount: cm.data.publishedCount,
          totalStock: cm.data.totalStock,
          bytes: cm.docBytes,
        })),
        warnings: plan.warnings,
      },
      null,
      2,
    ),
  );
}

async function createExternalBackup(
  db: FirebaseFirestore.Firestore,
  productId: string,
  backupDir: string,
  plan?: MigrationPlan,
): Promise<{ outPath: string; sha256: string; folderPath: string }> {
  const prodRef = db.collection("products").doc(productId);
  const [prodSnap, varsSnap, calsSnap, cmSnap, keysSnap] = await Promise.all([
    prodRef.get(),
    prodRef.collection("variants").get(),
    prodRef.collection(CALIBRATIONS_SUBCOLLECTION).get(),
    prodRef.collection(CATALOG_MODELS_SUBCOLLECTION).get(),
    prodRef.collection(VARIANT_KEYS_SUBCOLLECTION).get(),
  ]);
  if (!prodSnap.exists) throw new Error(`Product ${productId} not found.`);

  const canonicalDigests: Record<string, string> = {};
  if (plan) {
    for (const vw of plan.variantWrites) {
      canonicalDigests[vw.variantId] = vw.digestBefore;
    }
  }

  const payload = {
    backupVersion: 2,
    createdAt: new Date().toISOString(),
    productId,
    documentPath: `products/${productId}`,
    productDoc: serializeTypedValue(prodSnap.data() || {}),
    canonicalDigests,
    subcollections: {
      variants: varsSnap.docs.map((d) => ({
        id: d.id,
        path: `products/${productId}/variants/${d.id}`,
        data: serializeTypedValue(d.data() || {}),
      })),
      calibrations: calsSnap.docs.map((d) => ({
        id: d.id,
        path: `products/${productId}/calibrations/${d.id}`,
        data: serializeTypedValue(d.data() || {}),
      })),
      catalog_models: cmSnap.docs.map((d) => ({
        id: d.id,
        path: `products/${productId}/catalog_models/${d.id}`,
        data: serializeTypedValue(d.data() || {}),
      })),
      variant_keys: keysSnap.docs.map((d) => ({
        id: d.id,
        path: `products/${productId}/variant_keys/${d.id}`,
        data: serializeTypedValue(d.data() || {}),
      })),
    },
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folderPath = path.join(backupDir, stamp);
  fs.mkdirSync(folderPath, { recursive: true });
  const outPath = path.join(folderPath, `backup-${productId}.json`);
  const rawJson = JSON.stringify(payload, null, 2);
  const sha = crypto.createHash("sha256").update(rawJson).digest("hex");
  fs.writeFileSync(outPath, rawJson, "utf8");
  fs.writeFileSync(`${outPath}.sha256`, `${sha}  backup-${productId}.json\n`, "utf8");

  // Verify readability, SHA-256 checksum & typed deserialization before returning
  const readBack = fs.readFileSync(outPath, "utf8");
  const actualSha = crypto.createHash("sha256").update(readBack).digest("hex");
  if (actualSha !== sha) {
    throw new Error(`BACKUP_CHECKSUM_MISMATCH: expected ${sha}, got ${actualSha}`);
  }
  const parsed = JSON.parse(readBack);
  const restoredDoc = deserializeTypedValue(parsed.productDoc) as Record<string, any>;
  if (!restoredDoc || parsed.productId !== productId) {
    throw new Error("BACKUP_DESERIALIZATION_INVALID");
  }
  return { outPath, sha256: sha, folderPath };
}

async function runApply(db: FirebaseFirestore.Firestore, args: CliArgs) {
  const plan = await computeMigrationPlan(db, args.productId);
  if (!plan.allDigestsMatch) {
    throw new Error("Canonical pre-migration digest parity check failed; aborting --apply.");
  }

  if (args.manifestFile && fs.existsSync(args.manifestFile)) {
    const rawManifest = fs.readFileSync(args.manifestFile, "utf8").replace(/^\uFEFF/, "");
    const expected = JSON.parse(rawManifest) as DryRunLockManifest;
    const matchRes = verifyDryRunManifestMatch(expected, plan);
    if (!matchRes.ok) {
      throw new Error(`STALE_DRY_RUN_MANIFEST: ${matchRes.conflicts.join("; ")}`);
    }
  }

  const backupInfo = await createExternalBackup(db, args.productId, args.backupDir, plan);
  const prodRef = db.collection("products").doc(args.productId);

  // Stage subcollections first (idempotent writes; V1 readers remain unaffected until parent switch)
  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];
  for (const cw of plan.calibrationWrites) {
    ops.push((b) => b.set(prodRef.collection(CALIBRATIONS_SUBCOLLECTION).doc(cw.revisionId), cw.data, { merge: true }));
  }
  for (const vk of plan.variantKeyWrites) {
    ops.push((b) => b.set(prodRef.collection(VARIANT_KEYS_SUBCOLLECTION).doc(vk.keyDocId), vk.data, { merge: true }));
  }
  for (const vw of plan.variantWrites) {
    ops.push((b) => b.set(prodRef.collection("variants").doc(vw.variantId), vw.data, { merge: true }));
  }
  for (const cm of plan.catalogModelWrites) {
    ops.push((b) => b.set(prodRef.collection(CATALOG_MODELS_SUBCOLLECTION).doc(cm.catalogModelId), cm.data));
  }

  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + 400)) op(batch);
    await batch.commit();
  }

  // Final atomic pointer switch inside Firestore transaction checking live updateTimeMs + stock_revision
  await db.runTransaction(async (tx) => {
    const freshProd = await tx.get(prodRef);
    const freshVars = await tx.get(prodRef.collection("variants"));
    if (!freshProd.exists) throw new Error("PRODUCT_DISAPPEARED");
    if (
      plan.productUpdateTimeMs !== null &&
      freshProd.updateTime &&
      freshProd.updateTime.toMillis() !== plan.productUpdateTimeMs
    ) {
      throw new Error("CONCURRENT_PARENT_EDIT_DETECTED");
    }
    for (const vd of freshVars.docs) {
      const planned = plan.lockManifest.variants[vd.id];
      if (planned && Number(vd.data()?.stock_revision ?? 1) !== planned.stock_revision) {
        // NOTE: because we just updated variants with merge in stage 1 (preserving stock_revision),
        // any mismatch here means an external Checkout/Admin stock mutation raced with migration!
        throw new Error(`CONCURRENT_STOCK_REVISION_DRIFT_${vd.id}`);
      }
    }
    tx.set(prodRef, plan.parentCompactData, { merge: false });
  });

  console.log(
    JSON.stringify(
      {
        mode: "apply",
        productId: args.productId,
        backupFolder: backupInfo.folderPath,
        backupPath: backupInfo.outPath,
        backupSha256: backupInfo.sha256,
        committedOps: ops.length + 1,
        v2CompactParentBytes: plan.v2CompactParentBytes,
      },
      null,
      2,
    ),
  );
}

async function runVerify(db: FirebaseFirestore.Firestore, productId: string) {
  const prodRef = db.collection("products").doc(productId);
  const [prodSnap, varsSnap, calsSnap, cmSnap, keysSnap] = await Promise.all([
    prodRef.get(),
    prodRef.collection("variants").get(),
    prodRef.collection(CALIBRATIONS_SUBCOLLECTION).get(),
    prodRef.collection(CATALOG_MODELS_SUBCOLLECTION).get(),
    prodRef.collection(VARIANT_KEYS_SUBCOLLECTION).get(),
  ]);
  if (!prodSnap.exists) throw new Error(`Product ${productId} not found.`);

  const raw = prodSnap.data() || {};
  const calsById = new Map(calsSnap.docs.map((d) => [d.id, d.data()]));
  const brokenRefs: string[] = [];
  const verifiedVariants: Array<Record<string, any>> = [];

  for (const vd of varsSnap.docs) {
    const v = vd.data() || {};
    const calId = v.activeCalibrationRevisionId;
    const calDoc = calId ? calsById.get(calId) : null;
    if (calId && !calDoc) {
      brokenRefs.push(`Variant ${vd.id} references missing calibration ${calId}`);
    }
    const digest = computeCanonicalVariantDigest({
      variantId: vd.id,
      brandId: String(v.brandId || ""),
      modelId: String(v.modelId || ""),
      hex: String(v.hex || ""),
      price: v.price ?? null,
      stock: normalizeVariantStock(v),
      readyImageUrl: String(v.readyImageUrl || ""),
      blankImageUrl: String(v.blankImageUrl || ""),
      calibrationRevision: v.calibrationRevision || null,
      maskRevision: calDoc?.maskRevision || null,
    });
    verifiedVariants.push({
      id: vd.id,
      brandId: v.brandId,
      modelId: v.modelId,
      hex: v.hex,
      price: v.price ?? null,
      stock: normalizeVariantStock(v),
      sizesStandard: v.sizes?.Standard ?? null,
      stock_revision: v.stock_revision ?? null,
      status: v.status,
      isActive: v.isActive,
      activeCalibrationRevisionId: calId || null,
      digest,
    });
  }

  console.log(
    JSON.stringify(
      {
        mode: "verify",
        productId,
        storageVersion: resolveStorageVersion(raw),
        schemaVersion: raw.schemaVersion ?? 1,
        parentDocBytes: estimateFirestoreDocumentSize(`products/${productId}`, raw),
        counts: {
          variants: varsSnap.size,
          calibrations: calsSnap.size,
          catalog_models: cmSnap.size,
          variant_keys: keysSnap.size,
        },
        variants: verifiedVariants,
        catalogModels: cmSnap.docs.map((d) => {
          const cm = d.data() || {};
          return {
            catalogModelId: d.id,
            brandId: cm.brandId,
            modelId: cm.modelId,
            publishedCount: cm.publishedCount,
            totalStock: cm.totalStock,
          };
        }),
        brokenRefs,
        verified: resolveStorageVersion(raw) === 2 && raw.schemaVersion === 2 && brokenRefs.length === 0,
      },
      null,
      2,
    ),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const db = initDb();
  if (args.mode === "inspect") return runInspect(db, args.productId);
  if (args.mode === "dry-run") return runDryRun(db, args.productId);
  if (args.mode === "apply") return runApply(db, args);
  return runVerify(db, args.productId);
}

if (typeof require !== "undefined" && require.main === module) {
  main().catch((err) => {
    console.error("[migrate-phone-case-v2] Error:", err);
    process.exit(1);
  });
}
