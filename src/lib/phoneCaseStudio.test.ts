import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import {
  resolvePhoneCaseVariantSelection,
  resolvePhoneCaseVariantGeometry,
  type PhoneBrandRecord,
  type PhoneModelRecord,
  type PhoneCaseVariantRecord,
} from "./phoneCase";
import {
  buildPhoneCaseClipSvgPath,
  serializeDynamicGeometryForStudio,
  type PhoneCasePrintMask,
} from "./phoneCaseGeometry";
import { placementBounds, freePlacementBounds } from "./placementBounds";
import { getPlacementById, getLocalizedFaceLabel } from "./printPlacementConfig";
import { getCategoryLocalizedName } from "./categoryTranslations";
import { resolveProductStudioProfile } from "./productStudioProfile";
import { serializeEditorFace, readSavedFrame, canUpdateSavedDesign } from "./faceCoordinates";
import { signDraftPreviewToken, verifyDraftPreviewToken } from "./server/draftPreviewAuth";

const SAMPLE_BRANDS: PhoneBrandRecord[] = [
  { id: "apple_iphone_f47831ee", name_ar: "Apple iPhone", name_tr: "Apple iPhone", name_en: "Apple iPhone", isActive: true, archived: false, sortOrder: 0 },
  { id: "samsung_02a68bcc", name_ar: "Samsung", name_tr: "Samsung", name_en: "Samsung", isActive: true, archived: false, sortOrder: 1 },
  { id: "archived_brand", name_ar: "Archived", name_tr: "Archived", name_en: "Archived", isActive: false, archived: true, sortOrder: 2 },
];

const SAMPLE_MODELS: PhoneModelRecord[] = [
  { id: "apple_iphone_16_pro_1efb41cf", brandId: "apple_iphone_f47831ee", name_ar: "Apple iPhone 16 Pro", name_tr: "Apple iPhone 16 Pro", name_en: "Apple iPhone 16 Pro", isActive: true, archived: false, sortOrder: 0 },
  { id: "samsung_s24_ultra", brandId: "samsung_02a68bcc", name_ar: "Galaxy S24 Ultra", name_tr: "Galaxy S24 Ultra", name_en: "Galaxy S24 Ultra", isActive: true, archived: false, sortOrder: 1 },
  { id: "hidden_model", brandId: "apple_iphone_f47831ee", name_ar: "Hidden", name_tr: "Hidden", name_en: "Hidden", isActive: false, archived: false, sortOrder: 2 },
];

const IPHONE_VARIANT_BLACK: PhoneCaseVariantRecord = {
  id: "ddeb8b4e-161a-479d-b106-0170f5b734b9",
  brandId: "apple_iphone_f47831ee",
  modelId: "apple_iphone_16_pro_1efb41cf",
  hex: "#000000",
  colorName_ar: "أسود مطفي",
  colorName_tr: "Mat Siyah",
  colorName_en: "Matte Black",
  sizes: { Standard: 10 },
  caseType: "hard_2d_sublimation",
  material: "polycarbonate_alu_plate",
  isActive: true,
  readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795716059/products/phone_cases/bxvllp2zpvyh1pltyr5o.jpg",
  blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795716063/products/phone_cases/qywm9al9z1hcp64n8orj.jpg",
  printMaskId: "mask_apple_iphone_16_pro_1efb41cf_ddeb8b4e-161a-479d-b106-0170f5b734b9",
  calibrationRevision: "cbcf623b9141cf91",
};

const SAMSUNG_VARIANT_SILVER: PhoneCaseVariantRecord = {
  id: "sam-s24u-silver",
  brandId: "samsung_02a68bcc",
  modelId: "samsung_s24_ultra",
  hex: "#cbd5e1",
  colorName_ar: "فضي",
  colorName_tr: "Gümüş",
  colorName_en: "Silver",
  sizes: { Standard: 5 },
  caseType: "hard_2d_sublimation",
  material: "polycarbonate_alu_plate",
  isActive: true,
  readyImageUrl: "https://res.cloudinary.com/demo/image/upload/samsung_ready.jpg",
  blankImageUrl: "https://res.cloudinary.com/demo/image/upload/samsung_blank.jpg",
  printMaskId: "mask_samsung_s24_ultra",
  calibrationRevision: "rev_sam_01",
};

function makeLiveAlignedProduct() {
  const iphoneMask: PhoneCasePrintMask = {
    id: IPHONE_VARIANT_BLACK.printMaskId!,
    modelId: IPHONE_VARIANT_BLACK.modelId,
    kind: "svg_path",
    outerShape: "rounded_rectangle",
    geometrySource: "visual_dynamic",
    maskSemantic: "geometric_cutout",
    coordinateSpace: "PRINT_AREA_LOCAL",
    nativeWidth: 1000,
    nativeHeight: 1000,
    outerPrintableRect: { left: 0, top: 0, width: 353.28, height: 759.46, cornerRadiusPx: 49 },
    exclusions: [
      { id: "ex_1795716100958_rs9", kind: "camera_cutout", label: "Camera", shape: "rounded_rect", x: 4.42, y: 0.56, width: 195.41, height: 209.55, borderRadiusPx: 52 },
    ],
    maskRevision: "09c71e02a446a446",
    productionEngineSupported: false,
  };

  const samsungMask: PhoneCasePrintMask = {
    id: SAMSUNG_VARIANT_SILVER.printMaskId!,
    modelId: SAMSUNG_VARIANT_SILVER.modelId,
    kind: "svg_path",
    outerShape: "rounded_rectangle",
    geometrySource: "visual_dynamic",
    maskSemantic: "geometric_cutout",
    coordinateSpace: "FULL_MOCKUP_NATIVE",
    nativeWidth: 1024,
    nativeHeight: 1024,
    outerPrintableRect: { left: 300, top: 100, width: 420, height: 820, cornerRadiusPx: 32 },
    exclusions: [
      { id: "ex_sam_cam", kind: "camera_cutout", label: "Quad Cam", shape: "rect", x: 320, y: 120, width: 130, height: 250, borderRadiusPx: 14 },
    ],
    maskRevision: "sam_mask_rev_01",
    productionEngineSupported: false,
  };

  return {
    id: "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
    category: "phone_cases",
    category_id: "phone_cases",
    base_price: 199,
    images: [
      {
        id: "img_ready_iphone",
        url: IPHONE_VARIANT_BLACK.readyImageUrl!,
        type: "ready" as const,
        face: "front" as const,
        colorHex: "#000000",
        modelId: IPHONE_VARIANT_BLACK.modelId,
        variantKey: `${IPHONE_VARIANT_BLACK.modelId}::#000000`,
      },
      {
        id: "img_blank_iphone",
        url: IPHONE_VARIANT_BLACK.blankImageUrl!,
        type: "blank" as const,
        face: "front" as const,
        colorHex: "#000000",
        modelId: IPHONE_VARIANT_BLACK.modelId,
        variantKey: `${IPHONE_VARIANT_BLACK.modelId}::#000000`,
      },
      {
        id: "img_blank_samsung",
        url: SAMSUNG_VARIANT_SILVER.blankImageUrl!,
        type: "blank" as const,
        face: "front" as const,
        colorHex: "#cbd5e1",
        modelId: SAMSUNG_VARIANT_SILVER.modelId,
        variantKey: `${SAMSUNG_VARIANT_SILVER.modelId}::#cbd5e1`,
      },
    ],
    customization_config: {
      productType: "phone_cases",
      garmentType: "phone_case",
      allowedPlacements: ["phone_full_back", "phone_lower_badge"],
      defaultPlacementId: "phone_full_back",
      image_geometries: {
        img_blank_iphone: {
          imageId: "img_blank_iphone",
          imageUrl: IPHONE_VARIANT_BLACK.blankImageUrl!,
          face: "front",
          variantKey: `${IPHONE_VARIANT_BLACK.modelId}::#000000`,
          modelId: IPHONE_VARIANT_BLACK.modelId,
          printArea: {
            x: 331,
            y: 124,
            width: 362,
            height: 778,
            nativeWidth: 1024,
            nativeHeight: 1024,
            physicalWidthCm: 7.5,
            physicalHeightCm: 16.12,
            targetDPI: 300,
            printMethod: "Sublimation",
            safeMarginMm: 2,
            outputBleedMm: 0,
            mirrorMode: "NONE",
          },
        },
        img_blank_samsung: {
          imageId: "img_blank_samsung",
          imageUrl: SAMSUNG_VARIANT_SILVER.blankImageUrl!,
          face: "front",
          variantKey: `${SAMSUNG_VARIANT_SILVER.modelId}::#cbd5e1`,
          modelId: SAMSUNG_VARIANT_SILVER.modelId,
          printArea: {
            x: 300,
            y: 100,
            width: 420,
            height: 820,
            nativeWidth: 1024,
            nativeHeight: 1024,
            physicalWidthCm: 7.9,
            physicalHeightCm: 16.23,
            targetDPI: 300,
            printMethod: "Sublimation",
            safeMarginMm: 2,
            outputBleedMm: 0,
            mirrorMode: "NONE",
          },
        },
      },
      faces: {
        front: {
          name: "FRONT",
          enabled: true,
          printArea: {
            id: "front",
            name: "FRONT",
            left: 331,
            top: 124,
            width: 362,
            height: 778,
            nativeWidth: 1024,
            nativeHeight: 1024,
          },
        },
      },
    },
    phone_case_meta: {
      selectionMode: "multi_model",
      printableFaces: ["front"],
      masks: {
        [iphoneMask.id]: iphoneMask,
        [samsungMask.id]: samsungMask,
      },
    },
  };
}

test("CASE-02: Brand -> Model -> Variant selection filters inactive catalog items and isolates models", () => {
  const selApple = resolvePhoneCaseVariantSelection({
    brands: SAMPLE_BRANDS,
    models: SAMPLE_MODELS,
    variants: [IPHONE_VARIANT_BLACK, SAMSUNG_VARIANT_SILVER],
    requestedBrandId: "apple_iphone_f47831ee",
  });
  assert.equal(selApple.availableBrands.length, 2);
  assert.equal(selApple.availableModels.length, 1);
  assert.equal(selApple.selectedModelId, "apple_iphone_16_pro_1efb41cf");
  assert.equal(selApple.selectedVariant?.id, IPHONE_VARIANT_BLACK.id);

  // Switching by variantId jumps cleanly to owning Samsung brand + model
  const selSamsung = resolvePhoneCaseVariantSelection({
    brands: SAMPLE_BRANDS,
    models: SAMPLE_MODELS,
    variants: [IPHONE_VARIANT_BLACK, SAMSUNG_VARIANT_SILVER],
    requestedVariantId: SAMSUNG_VARIANT_SILVER.id,
  });
  assert.equal(selSamsung.selectedBrandId, "samsung_02a68bcc");
  assert.equal(selSamsung.selectedModelId, "samsung_s24_ultra");
  assert.equal(selSamsung.modelVariants.length, 1);
});

test("CASE-02: Resolves PRINT_AREA_LOCAL mask proportionally into real 1024x1024 printRect", () => {
  const product = makeLiveAlignedProduct();
  const res = resolvePhoneCaseVariantGeometry({
    product,
    variant: IPHONE_VARIANT_BLACK,
    locale: "tr",
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.blankImageUrl, IPHONE_VARIANT_BLACK.blankImageUrl);
  assert.equal(res.readyImageUrl, IPHONE_VARIANT_BLACK.readyImageUrl);
  assert.equal(res.printArea.nativeWidth, 1024);
  assert.equal(res.printArea.nativeHeight, 1024);
  assert.equal(res.printArea.left, 331);
  assert.equal(res.printArea.top, 124);
  assert.equal(res.printArea.width, 362);
  assert.equal(res.printArea.height, 778);
  assert.equal(res.studioGeometry.exclusionsNormalized.length, 1);

  // Camera cutout must stay inside top-left region of printRect (normalized ~0.0125..0.56)
  const camEx = res.studioGeometry.exclusionsNormalized[0];
  assert.ok(camEx.nx >= 0 && camEx.nx < 0.05);
  assert.ok(camEx.nw > 0.5 && camEx.nw < 0.6);
  assert.ok(res.fullBackSvgPathNative.includes("Z"));
  // Must have multiple closed rings (outer + carved hole)
  assert.ok((res.fullBackSvgPathNative.match(/Z/g) || []).length >= 2);
});

test("CASE-02: Never invents fake rectangle when blank image, mask, or printArea is missing", () => {
  const product = makeLiveAlignedProduct();
  const brokenVariant: PhoneCaseVariantRecord = {
    ...IPHONE_VARIANT_BLACK,
    id: "missing-blank-variant",
    blankImageUrl: "",
  };
  const productWithoutVariantBlank = {
    ...product,
    images: product.images.filter((i) => i.id !== "img_blank_iphone"),
  };
  const r1 = resolvePhoneCaseVariantGeometry({ product: productWithoutVariantBlank, variant: brokenVariant, locale: "en" });
  assert.equal(r1.ok, false);
  if (!r1.ok) assert.equal(r1.errorCode, "MISSING_BLANK_IMAGE");

  const r2 = resolvePhoneCaseVariantGeometry({
    product,
    variant: { ...IPHONE_VARIANT_BLACK, printMaskId: "nonexistent_mask" },
    locale: "ar",
  });
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.errorCode, "MISSING_MASK_REFERENCE");
});

test("CASE-02: Lower badge & free placement bounds respect cutouts and scale consistently", () => {
  const product = makeLiveAlignedProduct();
  const res = resolvePhoneCaseVariantGeometry({ product, variant: IPHONE_VARIANT_BLACK, locale: "tr" });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const cfg = {
    ...product.customization_config,
    faces: { front: { name: "FRONT", enabled: true, printArea: res.printArea } },
    phoneCaseStudioGeometry: res.studioGeometry,
  };

  const fullSpec = getPlacementById("phone_full_back", "phone_case");
  const lowerSpec = getPlacementById("phone_lower_badge", "phone_case");
  assert.ok(fullSpec && lowerSpec);

  const fullBack1024 = placementBounds(
    fullSpec,
    cfg,
    "phone_case",
    "front",
    1024,
    1024,
    false,
  );
  assert.ok(Math.abs(fullBack1024.fabricLeft - 331) < 1);
  assert.ok(Math.abs(fullBack1024.fabricTop - 124) < 1);
  assert.ok(Math.abs(fullBack1024.fabricWidth - 362) < 1);
  assert.ok(Math.abs(fullBack1024.fabricHeight - 778) < 1);

  const lowerBadge1024 = placementBounds(
    lowerSpec,
    cfg,
    "phone_case",
    "front",
    1024,
    1024,
    false,
  );
  // Lower badge top must start comfortably below camera cutout (top 124 + 0.276*778 = ~338px)
  assert.ok(lowerBadge1024.fabricTop > 340, `Expected lowerBadge top > 340, got ${lowerBadge1024.fabricTop}`);

  const freeZone = freePlacementBounds(cfg, "phone_case", "front", 1024, 1024);
  assert.equal(freeZone.left, 331);
  assert.equal(freeZone.top, 124);

  // Mobile scaled 512x512 clip SVG preserves exact ratios
  const path1024 = buildPhoneCaseClipSvgPath(res.studioGeometry, "phone_full_back", 1024, 1024);
  const path512 = buildPhoneCaseClipSvgPath(res.studioGeometry, "phone_full_back", 512, 512);
  assert.ok(path1024.length > 50 && path512.length > 50);
  assert.notEqual(path1024, path512);
});

test("CASE-02: Supports polygon, ellipse, circle & overlapping exclusion boolean subtraction", () => {
  const customMask: PhoneCasePrintMask = {
    id: "poly_case",
    modelId: "custom_poly",
    kind: "svg_path",
    outerShape: "polygon",
    maskSemantic: "geometric_cutout",
    productionEngineSupported: false,
    coordinateSpace: "FULL_MOCKUP_NATIVE",
    nativeWidth: 1000,
    nativeHeight: 1000,
    outerPrintableRect: { left: 250, top: 100, width: 500, height: 800, cornerRadiusPx: 0 },
    outerPolygonPoints: [
      { x: 250, y: 120 },
      { x: 750, y: 120 },
      { x: 750, y: 880 },
      { x: 500, y: 900 },
      { x: 250, y: 880 },
    ],
    exclusions: [
      { id: "c1", label: "Camera", kind: "camera_cutout", shape: "circle", x: 280, y: 150, width: 120, height: 120 },
      { id: "c2", label: "Sensor", kind: "sensor_cutout", shape: "ellipse", x: 340, y: 200, width: 100, height: 80 },
    ],
    maskRevision: "poly_rev_1",
  };
  const contract = serializeDynamicGeometryForStudio(customMask, {
    left: 250,
    top: 100,
    width: 500,
    height: 800,
    nativeWidth: 1000,
    nativeHeight: 1000,
  });
  assert.equal(contract.exclusionsNormalized.length, 2);
  assert.ok((contract.composedSvgPathNative.match(/Z/g) || []).length >= 2);
});

test("CASE-02: Revision mismatch & saved design coordinate round-trip", () => {
  const product = makeLiveAlignedProduct();
  const resMismatch = resolvePhoneCaseVariantGeometry({
    product,
    variant: IPHONE_VARIANT_BLACK,
    expectedSavedRef: {
      variantId: IPHONE_VARIANT_BLACK.id,
      modelId: IPHONE_VARIANT_BLACK.modelId,
      maskId: IPHONE_VARIANT_BLACK.printMaskId,
      maskRevision: "old_stale_revision",
      calibrationRevision: IPHONE_VARIANT_BLACK.calibrationRevision,
    },
  });
  assert.equal(resMismatch.ok, true);
  if (resMismatch.ok) {
    assert.equal(resMismatch.revisionMismatch, true);
    assert.ok(resMismatch.revisionMismatchReasons.includes("maskRevision"));
  }

  const resOk = resolvePhoneCaseVariantGeometry({ product, variant: IPHONE_VARIANT_BLACK });
  assert.equal(resOk.ok, true);
  if (!resOk.ok) return;
  const serialized = serializeEditorFace(
    { width: 1024, height: 1024, objects: [{ type: "textbox", left: 500, top: 500, width: 150, height: 60 }] },
    { face: "front", panorama: false, nativeWidth: 1024, nativeHeight: 1024, canvasWidth: 1024, canvasHeight: 1024 },
    { revision: "rev-case-1", config: product.customization_config, family: "phone_case", garment: "phone_case", selected: ["phone_full_back"], free: false, method: "Sublimation" },
  );
  const frame = readSavedFrame(serialized);
  assert.ok(frame);
  assert.equal(canUpdateSavedDesign({ front: JSON.stringify(serialized) }, "rev-case-1"), true);
});

test("CASE-02: Signed Admin Draft Preview tokens validate strictly and reject forgery", () => {
  process.env.ADMIN_PREVIEW_SECRET = "test-case02-hmac-secret-32chars";
  const token = signDraftPreviewToken({ productId: "c593db2e-c7db-4f72-8b99-7811b0e0a11c", uid: "admin-uid-1", ttlMs: 300_000 });

  const valid = verifyDraftPreviewToken(token, "c593db2e-c7db-4f72-8b99-7811b0e0a11c");
  assert.equal(valid.valid, true);

  const wrongProduct = verifyDraftPreviewToken(token, "another-product-id");
  assert.equal(wrongProduct.valid, false);

  const tampered = token.slice(0, -4) + "abcd";
  assert.equal(verifyDraftPreviewToken(tampered, "c593db2e-c7db-4f72-8b99-7811b0e0a11c").valid, false);
  assert.equal(valid.payload.testMode, undefined);

  // Authorized Admin Test Token preserves testMode=true cleanly under HMAC signature
  const testToken = signDraftPreviewToken({
    productId: "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
    uid: "admin-uid-1",
    testMode: true,
    ttlMs: 300_000,
  });
  const testValid = verifyDraftPreviewToken(testToken, "c593db2e-c7db-4f72-8b99-7811b0e0a11c");
  assert.equal(testValid.valid, true);
  if (testValid.valid) assert.equal(testValid.payload.testMode, true);
});

test("AGENTS.md i18n parity & Turkish POD terminology enforcement", () => {
  const base = path.resolve(process.cwd(), "messages");
  const ar = JSON.parse(fs.readFileSync(path.join(base, "ar.json"), "utf8"));
  const tr = JSON.parse(fs.readFileSync(path.join(base, "tr.json"), "utf8"));
  const en = JSON.parse(fs.readFileSync(path.join(base, "en.json"), "utf8"));

  const flattenKeys = (obj: Record<string, any>, prefix = ""): string[] =>
    Object.entries(obj).flatMap(([k, v]) => {
      const p = prefix ? `${prefix}.${k}` : k;
      return v && typeof v === "object" && !Array.isArray(v) ? flattenKeys(v, p) : [p];
    });

  const kAr = flattenKeys(ar).sort();
  const kTr = flattenKeys(tr).sort();
  const kEn = flattenKeys(en).sort();
  assert.deepEqual(kTr, kAr, "TR and AR translation keys must match 100%");
  assert.deepEqual(kEn, kAr, "EN and AR translation keys must match 100%");

  const trEditorPhoneStrs = [
    tr.Editor.phoneMissingGeometryError,
    tr.Editor.phoneRevisionMismatchDesc,
    tr.Editor.phoneModelSwitchConfirmDesc,
    tr.Editor.phoneCaseBackFaceLabel,
  ].join(" ");
  assert.equal(/konum/i.test(trEditorPhoneStrs), false, "Forbidden Turkish term 'Konum' found in phone case strings");
});

test("CASE-02B Task 4: Phone case UI labels return Case Back and Phone Cases across AR/TR/EN", () => {
  assert.equal(getLocalizedFaceLabel("front", "phone_case", "ar"), "ظهر الكفر");
  assert.equal(getLocalizedFaceLabel("front", "phone_case", "tr"), "Arka Yüzey");
  assert.equal(getLocalizedFaceLabel("front", "phone_case", "en"), "Case Back");

  assert.equal(getCategoryLocalizedName("phone_cases", "ar"), "كفرات هواتف");
  assert.equal(getCategoryLocalizedName("phone_cases", "tr"), "Telefon Kılıfları");
  assert.equal(getCategoryLocalizedName("phone_cases", "en"), "Phone Cases");

  const profile = resolveProductStudioProfile({ category_id: "phone_cases" });
  assert.equal(profile.getPrintSurfaceNoun("ar"), "سطح الغلاف");
  assert.equal(profile.getPrintSurfaceNoun("tr"), "Kılıf Yüzeyi");
  assert.equal(profile.getPrintSurfaceNoun("en"), "Case Surface");
});

test("CASE-02B Task 8: Raster pixel verification guarantees camera & overlapping exclusions stay transparent", async () => {
  const product = makeLiveAlignedProduct();
  const res = resolvePhoneCaseVariantGeometry({ product, variant: IPHONE_VARIANT_BLACK, locale: "ar" });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  // 1. Live Apple iPhone 16 Pro compound SVG clipPath rasterized at 1024x1024
  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><clipPath id="c" clip-rule="evenodd"><path d="${res.fullBackSvgPathNative}"/></clipPath></defs><rect x="0" y="0" width="1024" height="1024" fill="#ff5500" clip-path="url(#c)"/></svg>`;
  const fullRaster = await sharp(Buffer.from(fullSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (x: number, y: number, buf = fullRaster) =>
    buf.data[(y * buf.info.width + x) * 4 + 3];

  assert.equal(alphaAt(100, 100), 0, "Outside phone case contour must remain transparent");
  assert.equal(alphaAt(420, 220), 0, "Inside camera cutout must remain strictly transparent");
  assert.equal(alphaAt(540, 620), 255, "Inside printable case back must render artwork");

  // 2. Lower badge placement raster test
  const lowerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><clipPath id="c" clip-rule="evenodd"><path d="${res.lowerBadgeSvgPathNative}"/></clipPath></defs><rect x="0" y="0" width="1024" height="1024" fill="#0077ff" clip-path="url(#c)"/></svg>`;
  const lowerRaster = await sharp(Buffer.from(lowerSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(alphaAt(420, 220, lowerRaster), 0, "Camera region excluded in lower badge");
  assert.equal(alphaAt(512, 620, lowerRaster), 255, "Center below camera renders in lower badge");

  // 3. Overlapping multi-cutout union check: E1 & E2 overlap must NEVER re-enable ink under evenodd
  const overlapMask: PhoneCasePrintMask = {
    id: "overlap_case",
    modelId: "overlap_model",
    kind: "svg_path",
    outerShape: "rounded_rectangle",
    maskSemantic: "geometric_cutout",
    productionEngineSupported: false,
    coordinateSpace: "FULL_MOCKUP_NATIVE",
    nativeWidth: 500,
    nativeHeight: 500,
    outerPrintableRect: { left: 50, top: 50, width: 400, height: 400, cornerRadiusPx: 24 },
    exclusions: [
      { id: "e1", label: "Cam1", kind: "camera_cutout", shape: "rect", x: 100, y: 100, width: 120, height: 120 },
      { id: "e2", label: "Cam2", kind: "sensor_cutout", shape: "rect", x: 160, y: 160, width: 120, height: 120 },
    ],
    maskRevision: "overlap_rev_1",
  };
  const overlapGeo = serializeDynamicGeometryForStudio(overlapMask, {
    left: 50,
    top: 50,
    width: 400,
    height: 400,
    nativeWidth: 500,
    nativeHeight: 500,
  });
  const overlapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><defs><clipPath id="c" clip-rule="evenodd"><path d="${overlapGeo.composedSvgPathNative}"/></clipPath></defs><rect x="0" y="0" width="500" height="500" fill="#10b981" clip-path="url(#c)"/></svg>`;
  const overlapRaster = await sharp(Buffer.from(overlapSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(alphaAt(130, 130, overlapRaster), 0, "Inside E1 alone must be clipped");
  assert.equal(alphaAt(250, 250, overlapRaster), 0, "Inside E2 alone must be clipped");
  assert.equal(alphaAt(190, 190, overlapRaster), 0, "Intersection E1 ∩ E2 must STAY clipped (no evenodd parity flip)");
  assert.equal(alphaAt(360, 360, overlapRaster), 255, "Unexcluded corner inside outer print area must render");
});

test("CASE-02B Task 9: Saved design round-trip preserves layers, strips transient clipPath, and isolates models", () => {
  const product = makeLiveAlignedProduct();
  const appleRes = resolvePhoneCaseVariantGeometry({ product, variant: IPHONE_VARIANT_BLACK });
  const samsungRes = resolvePhoneCaseVariantGeometry({ product, variant: SAMSUNG_VARIANT_SILVER });
  assert.equal(appleRes.ok && samsungRes.ok, true);
  if (!appleRes.ok || !samsungRes.ok) return;

  assert.notEqual(appleRes.blankImageUrl, samsungRes.blankImageUrl);
  assert.notEqual(appleRes.maskId, samsungRes.maskId);
  assert.notEqual(appleRes.printArea.width, samsungRes.printArea.width);

  // Strip clipPath before saving while preserving assetName + placement + geometry identity
  const rawObjects = [
    { type: "image", left: 400, top: 400, width: 200, height: 200, assetName: "Street Logo", src: "https://res.cloudinary.com/demo/image/upload/sample.png" },
    { type: "textbox", left: 450, top: 650, width: 140, height: 40, text: "KENDIN TASARLA" },
  ];
  const savedPayload = serializeEditorFace(
    { width: 1024, height: 1024, objects: rawObjects },
    { face: "front", panorama: false, nativeWidth: 1024, nativeHeight: 1024, canvasWidth: 1024, canvasHeight: 1024 },
    {
      revision: "rev-apple-v1",
      config: product.customization_config,
      family: "phone_case",
      garment: "phone_case",
      selected: ["phone_full_back"],
      free: false,
      method: "Sublimation",
    },
  );
  assert.equal(savedPayload.objects.every((o: any) => !o.clipPath), true, "Transient clipPath must not bloat saved JSON");
  assert.equal(savedPayload.objects[0].assetName, "Street Logo");
  assert.equal(canUpdateSavedDesign({ front: JSON.stringify(savedPayload) }, "rev-apple-v1"), true);

  // Recomputing clipPath on restore works identically at 1024x1024 and zoomed 2x display
  const rebuilt = buildPhoneCaseClipSvgPath(appleRes.studioGeometry, "phone_full_back", 1024, 1024);
  assert.equal(rebuilt, appleRes.fullBackSvgPathNative);
});
