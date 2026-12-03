import assert from "node:assert/strict";
import { artwork, CheckoutError, digest, priceCustom, settings } from "./server/checkoutArt";
import { resolveSku } from "./server/checkout";
import { serializeEditorFace, templateRevision } from "./faceCoordinates";
import {
  buildEffectivePhoneCaseCustomizationConfig,
  buildImmutablePhoneCaseSnapshot,
  isPhoneCaseProductData,
  verifyPhoneCaseDesignAgainstServerVariant,
} from "./phoneCaseSnapshot";
import {
  computeCalibrationRevision,
  computePhoneCaseMaskRevision,
  type PhoneCasePrintMask,
} from "./phoneCaseGeometry";
import {
  makePhoneCaseVariantKey,
  resolvePhoneCaseVariantGeometry,
  resolvePhoneCaseVariantSelection,
} from "./phoneCase";
import { resolveProductStudioProfile } from "./productStudioProfile";

console.log("Running CASE-03 Phone Case Checkout, Validation & Immutable Snapshot Tests...");

const pricingCfg = settings({
  customization: {
    base_includes_first_face: true,
    placement_prices: {
      phone_full_back: 0,
      phone_lower_badge: 25,
    },
    extra_text_price: 15,
    custom_upload_image_price: 30,
  },
});

const appleBrand = {
  id: "apple_iphone_f47831ee",
  name_ar: "أبل",
  name_tr: "Apple",
  name_en: "Apple",
  isActive: true,
  archived: false,
  sortOrder: 1,
};

const iphone16ProModel = {
  id: "apple_iphone_16_pro_1efb41cf",
  brandId: appleBrand.id,
  name_ar: "آيفون 16 برو",
  name_tr: "iPhone 16 Pro",
  name_en: "iPhone 16 Pro",
  isActive: true,
  archived: false,
  sortOrder: 1,
};

const galaxyS24Model = {
  id: "samsung_s24_ultra_9911aa22",
  brandId: "samsung_11223344",
  name_ar: "جالاكسي S24 ألترا",
  name_tr: "Galaxy S24 Ultra",
  name_en: "Galaxy S24 Ultra",
  isActive: true,
  archived: false,
  sortOrder: 2,
};

function makeMask(opts: {
  id: string;
  modelId: string;
  variantId?: string;
  cornerRadiusPx?: number;
  withCameraCutout?: boolean;
}): PhoneCasePrintMask {
  const base: Omit<PhoneCasePrintMask, "maskRevision"> = {
    id: opts.id,
    modelId: opts.modelId,
    ...(opts.variantId ? { variantId: opts.variantId } : {}),
    kind: "svg_path",
    coordinateSpace: "PRINT_AREA_LOCAL",
    nativeWidth: 1024,
    nativeHeight: 1024,
    outerShape: "rounded_rectangle",
    outerPrintableRect: {
      left: 0,
      top: 0,
      width: 400,
      height: 800,
      cornerRadiusPx: opts.cornerRadiusPx ?? 64,
    },
    maskSemantic: "geometric_cutout",
    geometrySource: "visual_dynamic",
    productionEngineSupported: false,
    exclusions:
      opts.withCameraCutout !== false
        ? [
            {
              id: "cam_1",
              label: "Camera",
              kind: "camera_cutout",
              shape: "rounded_rect",
              x: 20,
              y: 32,
              width: 168,
              height: 224,
              borderRadiusPx: 28,
            },
          ]
        : [],
  };
  return {
    ...base,
    maskRevision: computePhoneCaseMaskRevision(base),
  };
}

const iphonePrintArea = {
  id: "front",
  name: "FRONT",
  x: 312,
  y: 112,
  left: 312,
  top: 112,
  width: 400,
  height: 800,
  nativeWidth: 1024,
  nativeHeight: 1024,
  space: "FULL_MOCKUP_NATIVE" as const,
  physicalWidthCm: 7.5,
  physicalHeightCm: 15.0,
  targetDPI: 300,
  printMethod: "Sublimation",
  safeMarginMm: 2,
  outputBleedMm: 0,
  mirrorMode: "NONE" as const,
  mirrorByMethod: {
    Sublimation: "NONE" as const,
  },
};

const s24PrintArea = {
  id: "front",
  name: "FRONT",
  x: 300,
  y: 100,
  left: 300,
  top: 100,
  width: 420,
  height: 840,
  nativeWidth: 1024,
  nativeHeight: 1024,
  space: "FULL_MOCKUP_NATIVE" as const,
  physicalWidthCm: 7.9,
  physicalHeightCm: 15.8,
  targetDPI: 300,
  printMethod: "Sublimation",
  safeMarginMm: 2,
  outputBleedMm: 0,
  mirrorMode: "OUTPUT_HORIZONTAL" as const,
};

const iphoneMask = makeMask({
  id: "mask_apple_iphone_16_pro_1efb41cf_ddeb8b4e-161a-479d-b106-0170f5b734b9",
  modelId: iphone16ProModel.id,
  variantId: "ddeb8b4e-161a-479d-b106-0170f5b734b9",
});

const s24Mask = makeMask({
  id: "mask_samsung_s24_ultra_s24var",
  modelId: galaxyS24Model.id,
  variantId: "s24_black_var",
  cornerRadiusPx: 18,
});

const iphoneCalRev = computeCalibrationRevision(iphonePrintArea);
const s24CalRev = computeCalibrationRevision(s24PrintArea);

const iphoneVariant: any = {
  id: "ddeb8b4e-161a-479d-b106-0170f5b734b9",
  brandId: appleBrand.id,
  modelId: iphone16ProModel.id,
  hex: "#000000",
  colorName_ar: "أسود",
  colorName_tr: "Siyah",
  colorName_en: "Black",
  caseType: "hard_2d_sublimation",
  material: "polycarbonate_alu_plate",
  price: 199,
  sizes: { Standard: 10 },
  isActive: true,
  readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/phone_cases/ready/iphone16_black.png",
  blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/phone_cases/blank/iphone16_black.png",
  printMaskId: iphoneMask.id,
  calibrationRevision: iphoneCalRev,
};

const s24Variant: any = {
  id: "s24_black_var",
  brandId: "samsung_11223344",
  modelId: galaxyS24Model.id,
  hex: "#000000",
  colorName_ar: "أسود",
  colorName_tr: "Siyah",
  colorName_en: "Black",
  caseType: "hard_2d_sublimation",
  material: "polycarbonate_alu_plate",
  price: 229,
  sizes: { Standard: 5 },
  isActive: true,
  readyImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/phone_cases/ready/s24_black.png",
  blankImageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/phone_cases/blank/s24_black.png",
  printMaskId: s24Mask.id,
  calibrationRevision: s24CalRev,
};

function makeProduct(): Record<string, any> {
  return {
    id: "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
    category_id: "phone_cases",
    category: "phone_cases",
    is_active: true,
    base_price: 199,
    images: [
      {
        id: "img_iphone_blank",
        type: "blank",
        face: "front",
        colorHex: "#000000",
        modelId: iphone16ProModel.id,
        variantKey: makePhoneCaseVariantKey(iphone16ProModel.id, "#000000"),
        url: iphoneVariant.blankImageUrl,
        printArea: structuredClone(iphonePrintArea),
      },
      {
        id: "img_s24_blank",
        type: "blank",
        face: "front",
        colorHex: "#000000",
        modelId: galaxyS24Model.id,
        variantKey: makePhoneCaseVariantKey(galaxyS24Model.id, "#000000"),
        url: s24Variant.blankImageUrl,
        printArea: structuredClone(s24PrintArea),
      },
    ],
    phone_case_meta: {
      schemaVersion: 1,
      selectionMode: "multi_model",
      caseType: "hard_2d_sublimation",
      material: "polycarbonate_alu_plate",
      printTechnology: "2d_sublimation",
      printableFaces: ["front"],
      brandIds: [appleBrand.id, "samsung_11223344"],
      modelIds: [iphone16ProModel.id, galaxyS24Model.id],
      masks: {
        [iphoneMask.id]: structuredClone(iphoneMask),
        [s24Mask.id]: structuredClone(s24Mask),
      },
      variantMetadata: {
        [iphoneVariant.id]: {
          variantId: iphoneVariant.id,
          brandId: iphoneVariant.brandId,
          modelId: iphoneVariant.modelId,
          caseType: iphoneVariant.caseType,
          material: iphoneVariant.material,
          hex: iphoneVariant.hex,
          printMaskId: iphoneMask.id,
          calibrationRevision: iphoneCalRev,
        },
        [s24Variant.id]: {
          variantId: s24Variant.id,
          brandId: s24Variant.brandId,
          modelId: s24Variant.modelId,
          caseType: s24Variant.caseType,
          material: s24Variant.material,
          hex: s24Variant.hex,
          printMaskId: s24Mask.id,
          calibrationRevision: s24CalRev,
        },
      },
    },
    customization_config: {
      enabled: true,
      garmentType: "phone_case",
      productType: "phone_case",
      defaultPrintMethod: "Sublimation",
      allowedPrintMethods: ["Sublimation"],
      allowedPlacements: ["phone_full_back", "phone_lower_badge"],
      defaultPlacementId: "phone_full_back",
      faces: {
        front: {
          name: "FRONT",
          enabled: true,
          printArea: structuredClone(iphonePrintArea),
        },
      },
      image_geometries: {
        img_iphone_blank: {
          imageId: "img_iphone_blank",
          imageUrl: iphoneVariant.blankImageUrl,
          modelId: iphone16ProModel.id,
          variantKey: makePhoneCaseVariantKey(iphone16ProModel.id, "#000000"),
          nativeWidth: 1024,
          nativeHeight: 1024,
          printArea: structuredClone(iphonePrintArea),
        },
        img_s24_blank: {
          imageId: "img_s24_blank",
          imageUrl: s24Variant.blankImageUrl,
          modelId: galaxyS24Model.id,
          variantKey: makePhoneCaseVariantKey(galaxyS24Model.id, "#000000"),
          nativeWidth: 1024,
          nativeHeight: 1024,
          printArea: structuredClone(s24PrintArea),
        },
      },
    },
  };
}

async function buildSavedPhoneDesign(opts: {
  product: Record<string, any>;
  variant: any;
  model: any;
  brand: any;
  mask: PhoneCasePrintMask;
  calRev: string;
  placementId?: "phone_full_back" | "phone_lower_badge";
  objects?: any[];
  printMethod?: string;
  stripRef?: boolean;
}) {
  const placementId = opts.placementId || "phone_full_back";
  const geoRes = resolvePhoneCaseVariantGeometry({
    product: opts.product,
    variant: opts.variant,
    locale: "en",
  });
  assert.equal(geoRes.ok, true);
  if (!geoRes.ok) throw new Error("Geometry resolution failed in test fixture");
  const area = geoRes.printArea;
  const effectiveCfg = buildEffectivePhoneCaseCustomizationConfig(
    opts.product.customization_config,
    geoRes,
  );
  const rev = await templateRevision(effectiveCfg);
  const method = opts.printMethod || area.printMethod || "UV_DTF";
  const serializedFace = serializeEditorFace(
    {
      version: "5.3.0",
      objects: opts.objects ?? [
        {
          type: "textbox",
          text: "KENDIN TASARLA",
          fontFamily: "Cairo",
          left: area.left + 40,
          top: area.top + 350,
          width: 240,
          height: 60,
          scaleX: 1,
          scaleY: 1,
          assignedPlacementId: placementId,
        },
      ],
    },
    {
      face: "front",
      panorama: false,
      nativeWidth: 1024,
      nativeHeight: 1024,
      canvasWidth: 1024,
      canvasHeight: 1024,
    },
    {
      revision: rev,
      config: effectiveCfg,
      family: "phone_case",
      garment: "phone_cases",
      selected: [placementId],
      free: false,
      method,
    },
  );

  const phoneSnapshotRef = opts.stripRef
    ? null
    : {
        variantId: opts.variant.id,
        brandId: opts.brand.id,
        modelId: opts.model.id,
        variantKey: makePhoneCaseVariantKey(opts.model.id, opts.variant.hex),
        maskId: opts.mask.id,
        maskRevision: opts.mask.maskRevision,
        calibrationRevision: opts.calRev,
        coordinateSpace: "FULL_MOCKUP_NATIVE",
        printArea: area,
      };

  return {
    product_id: opts.product.id,
    variant_id: opts.variant.id,
    ...(opts.stripRef
      ? {}
      : {
          brand_id: opts.brand.id,
          model_id: opts.model.id,
          variant_key: makePhoneCaseVariantKey(opts.model.id, opts.variant.hex),
          mask_id: opts.mask.id,
          mask_revision: opts.mask.maskRevision,
          calibration_revision: opts.calRev,
          coordinate_space: "FULL_MOCKUP_NATIVE",
          phone_case_snapshot: phoneSnapshotRef,
        }),
    color: opts.variant.hex,
    size: "Standard",
    design_type: "custom",
    placement_mode: "standard",
    selected_placement_ids: [placementId],
    print_method: method,
    canvas_json: JSON.stringify({
      [`${opts.variant.hex}:::front`]: JSON.stringify(serializedFace),
    }),
    production_snapshot: JSON.stringify({
      snapshotVersion: 1,
      editorVersion: 1,
      customization_config: effectiveCfg,
      ...(phoneSnapshotRef ? { phone_case_snapshot: phoneSnapshotRef } : {}),
      printAreas: { front: area },
    }),
  };
}

const dummyResource = async (obj: any) => ({
  id: String(obj.assetId || "sticker_paid_1"),
  url: String(obj.src || "https://res.cloudinary.com/rzrq1go8/image/upload/v1/assets/s.png"),
  price: Number(obj.assetPrice || 0),
  upload: false,
});

async function runTests() {
  const product = makeProduct();

  // 1. Product family detection
  assert.equal(isPhoneCaseProductData(product), true);
  assert.equal(resolveProductStudioProfile(product).family, "phone_case");

  // 2. Valid Phone Case model + variant succeeds through server artwork() & embeds complete immutable phone_case_snapshot
  const validDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    printMethod: "Sublimation",
  });

  const { art, flat } = await artwork(
    validDesign,
    iphoneVariant,
    iphoneVariant.hex,
    product,
    dummyResource,
    undefined,
    { brand: appleBrand, model: iphone16ProModel, locale: "ar" },
  );

  const parsedSnap = JSON.parse(art.production_snapshot);
  assert.ok(parsedSnap.phone_case_snapshot, "Expected phone_case_snapshot in production_snapshot");
  const pcs = parsedSnap.phone_case_snapshot;
  assert.equal(pcs.schemaVersion, 1);
  assert.equal(pcs.productId, product.id);
  assert.equal(pcs.variantId, iphoneVariant.id);
  assert.equal(pcs.brandId, appleBrand.id);
  assert.equal(pcs.modelId, iphone16ProModel.id);
  assert.equal(pcs.brandName_ar, "أبل");
  assert.equal(pcs.modelName_en, "iPhone 16 Pro");
  assert.equal(pcs.color, "#000000");
  assert.equal(pcs.caseType, "hard_2d_sublimation");
  assert.equal(pcs.material, "polycarbonate_alu_plate");
  assert.equal(pcs.maskId, iphoneMask.id);
  assert.equal(pcs.maskRevision, iphoneMask.maskRevision);
  assert.equal(pcs.calibrationRevision, iphoneCalRev);
  assert.equal(pcs.coordinateSpace, "FULL_MOCKUP_NATIVE");
  assert.deepEqual(pcs.physicalDimensionsCm, { width: 7.5, height: 15 });
  assert.equal(pcs.targetDPI, 300);
  assert.equal(pcs.outerShape, "rounded_rectangle");
  assert.equal(pcs.cornerRadiusPx, 64);
  assert.equal(pcs.exclusions.length, 1);
  assert.equal(pcs.exclusions[0].id, "cam_1");
  assert.ok(pcs.exclusions[0].nativeRect.width > 0);
  assert.equal(pcs.exclusions[0].normalizedInPrintRect.width, 0.42);
  assert.equal(pcs.mirrorMode, "NONE");
  assert.equal(pcs.safeMarginMm, 2);
  assert.equal(pcs.outputBleedMm, 0);
  assert.equal(pcs.outputPolicy, "2d_sublimation_clipped");
  assert.equal(pcs.maskCoordinateSpace, "PRINT_AREA_LOCAL");
  assert.equal(pcs.nonRectangularMask, true);
  assert.equal(pcs.productionEngineSupported, true);
  assert.equal(pcs.productionRendererPending, false);

  // 2B. Reject unsupported print methods (UV_DTF / DTF) & unsupported technology (3d_full_wrap / uv_printing) per CASE-04 TASK 5 & TASK 11
  const uvDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    printMethod: "UV_DTF",
  });
  await assert.rejects(
    artwork(uvDesign, iphoneVariant, iphoneVariant.hex, product, dummyResource, undefined, {
      brand: appleBrand,
      model: iphone16ProModel,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );
  const uvProduct = makeProduct();
  uvProduct.phone_case_meta.printTechnology = "uv_printing";
  const uvTechCheck = verifyPhoneCaseDesignAgainstServerVariant({
    productId: uvProduct.id,
    product: uvProduct,
    variant: iphoneVariant,
    design: validDesign,
    brand: appleBrand,
    model: iphone16ProModel,
  });
  assert.equal(uvTechCheck.ok, false);
  if (!uvTechCheck.ok) assert.equal(uvTechCheck.code, "PHONE_UNSUPPORTED_PRINT_TECHNOLOGY");

  // 2C. Phone case allows scaled full-bleed cover image extending past printRect bounds (TASK 11) while still rejecting 0-overlap off-canvas objects
  const fullBleedDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    printMethod: "Sublimation",
    objects: [
      {
        type: "image",
        src: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/assets/cover.png",
        assetId: "cover_bg_1",
        assetPrice: 0,
        left: 200,
        top: 50,
        width: 650,
        height: 920,
        scaleX: 1,
        scaleY: 1,
        assignedPlacementId: "phone_full_back",
      },
    ],
  });
  const fullBleedRes = await artwork(
    fullBleedDesign,
    iphoneVariant,
    iphoneVariant.hex,
    product,
    dummyResource,
    undefined,
    { brand: appleBrand, model: iphone16ProModel, locale: "en" },
  );
  assert.ok(JSON.parse(fullBleedRes.art.production_snapshot).assets?.length === 1);

  const offCanvasDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    printMethod: "Sublimation",
    objects: [
      {
        type: "image",
        src: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/assets/off.png",
        assetId: "off_1",
        assetPrice: 0,
        left: 0,
        top: 0,
        width: 100,
        height: 100,
        scaleX: 1,
        scaleY: 1,
        assignedPlacementId: "phone_full_back",
      },
    ],
  });
  await assert.rejects(
    artwork(offCanvasDesign, iphoneVariant, iphoneVariant.hex, product, dummyResource, undefined, {
      brand: appleBrand,
      model: iphone16ProModel,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );

  // 3. Reject design from Model A submitted for Model B (cross-model geometry rejection)
  await assert.rejects(
    artwork(validDesign, s24Variant, s24Variant.hex, product, dummyResource, undefined, {
      brand: { ...appleBrand, id: "samsung_11223344", name_en: "Samsung" },
      model: galaxyS24Model,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );

  // 4. Reject stale maskRevision when mask was edited in Admin after design save
  const mutatedProductMask = makeProduct();
  mutatedProductMask.phone_case_meta.masks[iphoneMask.id] = makeMask({
    id: iphoneMask.id,
    modelId: iphone16ProModel.id,
    variantId: iphoneVariant.id,
    cornerRadiusPx: 92, // triggers new maskRevision!
  });
  const staleMaskCheck = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product: mutatedProductMask,
    variant: iphoneVariant,
    design: validDesign,
    brand: appleBrand,
    model: iphone16ProModel,
  });
  assert.equal(staleMaskCheck.ok, false);
  if (!staleMaskCheck.ok) assert.ok(staleMaskCheck.code.includes("maskRevision"));
  await assert.rejects(
    artwork(validDesign, iphoneVariant, iphoneVariant.hex, mutatedProductMask, dummyResource, undefined, {
      brand: appleBrand,
      model: iphone16ProModel,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );

  // 5. Reject stale calibrationRevision when Admin re-calibrates printArea
  const mutatedVariantCal = { ...iphoneVariant, calibrationRevision: "stale_cal_999999" };
  const staleCalCheck = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product,
    variant: mutatedVariantCal,
    design: validDesign,
    brand: appleBrand,
    model: iphone16ProModel,
  });
  assert.equal(staleCalCheck.ok, false);
  if (!staleCalCheck.ok) assert.ok(staleCalCheck.code.includes("calibrationRevision"));
  await assert.rejects(
    artwork(validDesign, mutatedVariantCal, mutatedVariantCal.hex, product, dummyResource, undefined, {
      brand: appleBrand,
      model: iphone16ProModel,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );

  // 6. Reject disabled variant, inactive/archived brand or model
  const resDisabledVar = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product,
    variant: { ...iphoneVariant, isActive: false },
    design: validDesign,
    brand: appleBrand,
    model: iphone16ProModel,
  });
  assert.equal(resDisabledVar.ok, false);
  if (!resDisabledVar.ok) assert.equal(resDisabledVar.code, "PHONE_VARIANT_DISABLED");

  const resArchivedBrand = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product,
    variant: iphoneVariant,
    design: validDesign,
    brand: { ...appleBrand, archived: true },
    model: iphone16ProModel,
  });
  assert.equal(resArchivedBrand.ok, false);
  if (!resArchivedBrand.ok) assert.equal(resArchivedBrand.code, "PHONE_BRAND_INACTIVE");

  const resDisabledModel = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product,
    variant: iphoneVariant,
    design: validDesign,
    brand: appleBrand,
    model: { ...iphone16ProModel, isActive: false },
  });
  assert.equal(resDisabledModel.ok, false);
  if (!resDisabledModel.ok) assert.equal(resDisabledModel.code, "PHONE_MODEL_INACTIVE");

  // 7. Reject phone case design missing calibrated coordinate/mask references
  const uncalibratedDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    stripRef: true,
  });
  const missingRefCheck = verifyPhoneCaseDesignAgainstServerVariant({
    productId: product.id,
    product,
    variant: iphoneVariant,
    design: uncalibratedDesign,
    brand: appleBrand,
    model: iphone16ProModel,
  });
  assert.equal(missingRefCheck.ok, false);
  if (!missingRefCheck.ok) assert.equal(missingRefCheck.code, "PHONE_MISSING_SAVED_COORDINATE_REF");
  await assert.rejects(
    artwork(uncalibratedDesign, iphoneVariant, iphoneVariant.hex, product, dummyResource, undefined, {
      brand: appleBrand,
      model: iphone16ProModel,
      locale: "en",
    }),
    (err: any) => err instanceof CheckoutError && err.status === 409,
  );

  // 8. Server-side pricing check: base 199 + lower_badge (25) + paid sticker (30) + extra text (15)
  const pricedDesign = await buildSavedPhoneDesign({
    product,
    variant: iphoneVariant,
    model: iphone16ProModel,
    brand: appleBrand,
    mask: iphoneMask,
    calRev: iphoneCalRev,
    placementId: "phone_lower_badge",
    objects: [
      {
        type: "textbox",
        text: "Text 1",
        fontFamily: "Cairo",
        left: 360,
        top: 660,
        width: 140,
        height: 40,
        scaleX: 1,
        scaleY: 1,
        assignedPlacementId: "phone_lower_badge",
      },
      {
        type: "textbox",
        text: "Text 2 (extra)",
        fontFamily: "Cairo",
        left: 360,
        top: 720,
        width: 140,
        height: 40,
        scaleX: 1,
        scaleY: 1,
        assignedPlacementId: "phone_lower_badge",
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/assets/paid.png",
        assetId: "paid_sticker_1",
        assetPrice: 30,
        left: 360,
        top: 520,
        width: 100,
        height: 100,
        scaleX: 1,
        scaleY: 1,
        assignedPlacementId: "phone_lower_badge",
      },
    ],
  });
  const pricedArtwork = await artwork(
    pricedDesign,
    iphoneVariant,
    iphoneVariant.hex,
    product,
    async () => ({
      id: "paid_sticker_1",
      url: "https://res.cloudinary.com/rzrq1go8/image/upload/v1/assets/paid.png",
      price: 30,
      upload: false,
    }),
    undefined,
    { brand: appleBrand, model: iphone16ProModel, locale: "tr" },
  );
  const priceResult = priceCustom(
    19900,
    pricedArtwork.flat,
    pricedArtwork.art,
    pricingCfg,
    "phone_case",
    "tr",
  );
  // 199 base + 25 placement + 30 (2x15 texts) + 30 paid asset = 284 TL (28400 minor)
  assert.equal(priceResult.minor, 28400);

  // Free default placement (`phone_full_back` = 0, no upload = 0) + 1 textbox (15 extra_text_price) -> 214 TL (21400 minor)
  const basePriceResult = priceCustom(19900, flat, art, pricingCfg, "phone_case", "en");
  assert.equal(basePriceResult.minor, 21400);

  // 9. Cart SKU separation for same color #000000 across different phone models
  const iphoneSkuKey = digest([product.id, iphoneVariant.id, "Standard"]);
  const s24SkuKey = digest([product.id, s24Variant.id, "Standard"]);
  assert.notEqual(iphoneSkuKey, s24SkuKey);

  // 10. Selection keeps incompatible model variants isolated & picks exact model variant
  const sel = resolvePhoneCaseVariantSelection({
    brands: [
      appleBrand,
      { ...appleBrand, id: "samsung_11223344", name_ar: "سامسونج", name_tr: "Samsung", name_en: "Samsung" },
    ],
    models: [iphone16ProModel, galaxyS24Model],
    variants: [iphoneVariant, s24Variant],
    requestedBrandId: "samsung_11223344",
    requestedModelId: galaxyS24Model.id,
    requestedColor: "#000000",
  });
  assert.equal(sel.selectedVariant?.id, s24Variant.id);
  assert.equal(sel.modelVariants.length, 1);

  // 11. Immutable Order Snapshot resilience: mutating live product/mask AFTER generation does NOT mutate captured snapshot
  const snapBeforeMutation = JSON.stringify(parsedSnap.phone_case_snapshot);
  product.phone_case_meta.masks[iphoneMask.id].exclusions = [];
  product.base_price = 999;
  const parsedAfter = JSON.parse(art.production_snapshot);
  assert.equal(JSON.stringify(parsedAfter.phone_case_snapshot), snapBeforeMutation);
  assert.equal(parsedAfter.phone_case_snapshot.exclusions.length, 1);

  // 12. Direct snapshot helper check
  const builtDirectly = buildImmutablePhoneCaseSnapshot({
    productId: product.id,
    product: makeProduct(),
    variant: iphoneVariant,
    brand: appleBrand,
    model: iphone16ProModel,
    geometry: {
      ok: true,
      variant: iphoneVariant,
      variantKey: makePhoneCaseVariantKey(iphone16ProModel.id, "#000000"),
      brandId: appleBrand.id,
      modelId: iphone16ProModel.id,
      readyImageUrl: iphoneVariant.readyImageUrl,
      blankImageUrl: iphoneVariant.blankImageUrl,
      galleryImageUrls: [],
      printArea: iphonePrintArea,
      physicalDimensionsCm: { width: 7.5, height: 15 },
      mirrorMode: "NONE",
      safeMarginMm: 2,
      outputBleedMm: 0,
      mask: iphoneMask,
      maskId: iphoneMask.id,
      maskRevision: iphoneMask.maskRevision,
      calibrationRevision: iphoneCalRev,
      studioGeometry: {
        coordinateSpace: "FULL_MOCKUP_NATIVE",
        nativeWidth: 1024,
        nativeHeight: 1024,
        printRect: { left: 312, top: 112, width: 400, height: 800 },
        physicalDimensionsCm: { width: 7.5, height: 15 },
        outerShape: "rounded_rectangle",
        cornerRadiusNormalizedX: 0,
        cornerRadiusNormalizedY: 0,
        exclusionsNormalized: [],
        composedSvgPathNative: "M0,0",
        composedSvgPathNormalized: "M0,0",
      } as any,
      fullBackSvgPathNative: "M0,0",
      lowerBadgeBounds: {
        left: 332,
        top: 660,
        width: 360,
        height: 220,
        physicalWidthCm: 6.75,
        physicalHeightCm: 4.125,
      },
      lowerBadgeSvgPathNative: "M0,0",
      revisionMismatch: false,
      revisionMismatchReasons: [],
    },
    selectedPlacementIds: ["phone_full_back"],
    locale: "tr",
  });
  assert.equal(builtDirectly.brandName, "Apple");
  assert.equal(builtDirectly.modelName, "iPhone 16 Pro");

  // 13. Server resolveSku strict Phone Case isolation (color+Standard alone MUST NOT match!)
  const fakeVariantsSnap: any = {
    docs: [
      { id: iphoneVariant.id, data: () => ({ ...iphoneVariant }) },
      { id: s24Variant.id, data: () => ({ ...s24Variant }) },
      {
        id: "disabled_var_id",
        data: () => ({ ...iphoneVariant, id: "disabled_var_id", isActive: false }),
      },
    ],
  };

  const resolvedIphone = resolveSku(
    {
      product_id: product.id,
      variant_id: iphoneVariant.id,
      variant_doc_id: iphoneVariant.id,
      brand_id: appleBrand.id,
      model_id: iphone16ProModel.id,
      color: "#000000",
      size: "Standard",
    },
    fakeVariantsSnap,
    true,
  );
  assert.equal(resolvedIphone.doc.id, iphoneVariant.id);
  assert.equal(resolvedIphone.stock, 10);

  // Ambiguous legacy "#000000_Standard" without variant_doc_id MUST fail for phone_case
  assert.throws(
    () =>
      resolveSku(
        {
          product_id: product.id,
          variant_id: "#000000_Standard",
          color: "#000000",
          size: "Standard",
        },
        fakeVariantsSnap,
        true,
      ),
    (err: any) => err instanceof CheckoutError,
  );

  // Wrong model_id paired with iphoneVariant variant_doc_id MUST fail
  assert.throws(
    () =>
      resolveSku(
        {
          product_id: product.id,
          variant_id: iphoneVariant.id,
          variant_doc_id: iphoneVariant.id,
          model_id: galaxyS24Model.id,
          color: "#000000",
          size: "Standard",
        },
        fakeVariantsSnap,
        true,
      ),
    (err: any) => err instanceof CheckoutError,
  );

  // Disabled phone case variant MUST fail
  assert.throws(
    () =>
      resolveSku(
        {
          product_id: product.id,
          variant_id: "disabled_var_id",
          variant_doc_id: "disabled_var_id",
          color: "#000000",
          size: "Standard",
        },
        fakeVariantsSnap,
        true,
      ),
    (err: any) => err instanceof CheckoutError,
  );

  console.log("PASS: All CASE-03 Phone Case Checkout, Pricing, Isolation & Snapshot tests passed!");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
