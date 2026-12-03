import assert from "node:assert/strict";
import test from "node:test";
import {
  serializeEditorFace,
  templateRevision,
  editorFrame,
  readSavedFrame,
  faceCoordinates,
} from "./faceCoordinates";
import {
  buildEffectivePhoneCaseCustomizationConfig,
  buildImmutablePhoneCaseSnapshot,
  verifyPhoneCaseDesignAgainstServerVariant,
} from "./phoneCaseSnapshot";
import {
  computeCalibrationRevision,
  computePhoneCaseMaskRevision,
} from "./phoneCaseGeometry";
import {
  resolvePhoneCaseVariantGeometry,
  type PhoneCaseVariantRecord,
  type ResolvedPhoneCaseVariantGeometry,
} from "./phoneCase";
import {
  buildHydratedProductForV2Variant,
  type PhoneCaseCalibrationRevisionDoc,
} from "./phoneCaseV2";
import { artwork, digest, settings } from "./server/checkoutArt";

const parentProductFixture = {
  id: "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
  name: "Custom Phone Case",
  category_id: "phone_cases",
  category: "phone_cases",
  base_price: 199,
  variantStorageVersion: 2,
  phone_case_meta: {
    printTechnology: "2d_sublimation",
    caseType: "hard_2d_sublimation",
  },
  customization_config: {
    enabled: true,
    productType: "phone_cases",
    garmentType: "phone_case",
    printStrategy: "single_surface",
    defaultPrintMethod: "Sublimation",
    allowedPrintMethods: ["Sublimation"],
    allowedPlacements: ["phone_full_back", "phone_lower_badge"],
    defaultPlacementId: "phone_full_back",
    allowCustomerUpload: true,
    allowText: true,
    allowStickers: true,
    allowFreeMode: false,
    faces: {
      front: {
        name: "FRONT",
        enabled: true,
      },
    },
  },
};

const mockBrandApple = {
  id: "apple_iphone_f47831ee",
  name_ar: "أبل",
  name_tr: "Apple",
  name_en: "Apple",
  isActive: true,
  archived: false,
};

const mockBrandSamsung = {
  id: "samsung_02a68bcc",
  name_ar: "سامسونج",
  name_tr: "Samsung",
  name_en: "Samsung",
  isActive: true,
  archived: false,
};

const mockModelIPhone16 = {
  id: "apple_iphone_16_6b034927",
  brandId: mockBrandApple.id,
  name_ar: "آيفون 16",
  name_tr: "iPhone 16",
  name_en: "iPhone 16",
  isActive: true,
  archived: false,
};

const mockModelIPhone16Pro = {
  id: "apple_iphone_16_pro_1efb41cf",
  brandId: mockBrandApple.id,
  name_ar: "آيفون 16 برو",
  name_tr: "iPhone 16 Pro",
  name_en: "iPhone 16 Pro",
  isActive: true,
  archived: false,
};

const mockModelIPhone16ProMax = {
  id: "apple_iphone_16_pro_max_80a50237",
  brandId: mockBrandApple.id,
  name_ar: "آيفون 16 برو ماكس",
  name_tr: "iPhone 16 Pro Max",
  name_en: "iPhone 16 Pro Max",
  isActive: true,
  archived: false,
};

const mockModelS24Ultra = {
  id: "samsung_galaxy_s24_ultra_68fc2d4b",
  brandId: mockBrandSamsung.id,
  name_ar: "سامسونج جالكسي S24 الترا",
  name_tr: "Samsung Galaxy S24 Ultra",
  name_en: "Samsung Galaxy S24 Ultra",
  isActive: true,
  archived: false,
};

function makeFixtureItem(params: {
  variantId: string;
  brand: typeof mockBrandApple;
  model: typeof mockModelIPhone16;
  hex: string;
  colorName: { ar: string; tr: string; en: string };
  calRevId: string;
  maskId: string;
  nativeWidth: number;
  nativeHeight: number;
  space: "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL";
  printRect: { left: number; top: number; width: number; height: number };
  phys: { width: number; height: number };
  exclusions?: any[];
  cornerRadiusPx?: number;
}) {
  const {
    variantId,
    brand,
    model,
    hex,
    colorName,
    calRevId,
    maskId,
    nativeWidth,
    nativeHeight,
    space,
    printRect,
    phys,
    exclusions = [],
    cornerRadiusPx = 42,
  } = params;

  const printArea = {
    id: "front",
    name: "FRONT",
    left: printRect.left,
    top: printRect.top,
    width: printRect.width,
    height: printRect.height,
    nativeWidth,
    nativeHeight,
    physicalWidthCm: phys.width,
    physicalHeightCm: phys.height,
    targetDPI: 300,
    printMethod: "Sublimation",
    safeMarginMm: 2,
    mirrorMode: "NONE" as const,
  };

  const calRev = computeCalibrationRevision(printArea);

  const rawMask: any = {
    id: maskId,
    modelId: model.id,
    variantId,
    kind: "visual_shape",
    outerShape: "rounded_rectangle",
    coordinateSpace: space,
    nativeWidth,
    nativeHeight,
    outerPrintableRect: {
      left: space === "PRINT_AREA_LOCAL" ? 0 : printRect.left,
      top: space === "PRINT_AREA_LOCAL" ? 0 : printRect.top,
      width: printRect.width,
      height: printRect.height,
      cornerRadiusPx,
    },
    exclusions,
  };
  const maskRev = computePhoneCaseMaskRevision(rawMask);
  const mask = { ...rawMask, maskRevision: maskRev };

  const calibration: any = {
    revisionId: calRevId,
    productId: parentProductFixture.id,
    variantId,
    brandId: brand.id,
    modelId: model.id,
    blankImageUrl: `https://res.cloudinary.com/rzrq1go8/image/upload/v1/mock_${variantId}.jpg`,
    approvalStatus: "approved",
    nativeWidth,
    nativeHeight,
    coordinateSpace: space,
    printRect,
    physicalDimensionsCm: phys,
    safeMarginMm: 2,
    targetDPI: 300,
    printMethod: "Sublimation",
    maskId,
    maskRevision: maskRev,
    calibrationRevision: calRev,
    exclusions,
    printArea,
    mask,
  };

  const variant: any = {
    id: variantId,
    brandId: brand.id,
    modelId: model.id,
    hex,
    colorName_ar: colorName.ar,
    colorName_tr: colorName.tr,
    colorName_en: colorName.en,
    caseType: "hard_2d_sublimation",
    material: "polycarbonate",
    stock: 10,
    sizes: { Standard: 10 },
    activeCalibrationRevisionId: calRevId,
    publicationStatus: "published",
    isActive: true,
    archived: false,
    blankImageUrl: calibration.blankImageUrl,
    printMaskId: maskId,
  };

  return { variant, brand, model, calibration };
}

// 6 Published Variants Matrix from Live Firestore
const variantMatrix = [
  makeFixtureItem({
    variantId: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb",
    brand: mockBrandApple,
    model: mockModelIPhone16,
    hex: "#000000",
    colorName: { ar: "أسود", tr: "Siyah", en: "Black" },
    calRevId: "cal_mig_6a6c370f_ce333f5abf785721",
    maskId: "mask_apple_iphone_16_6b034927_6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb",
    nativeWidth: 1024,
    nativeHeight: 1024,
    space: "FULL_MOCKUP_NATIVE",
    printRect: { top: 119.3, left: 325.28, width: 373.01, height: 779.19 },
    phys: { width: 7.5, height: 15.67 },
    cornerRadiusPx: 56,
  }),
  makeFixtureItem({
    variantId: "ddeb8b4e-161a-479d-b106-0170f5b734b9",
    brand: mockBrandApple,
    model: mockModelIPhone16Pro,
    hex: "#000000",
    colorName: { ar: "تيتانيوم أسود", tr: "Siyah Titanyum", en: "Black Titanium" },
    calRevId: "cal_mig_ddeb8b4e_cbcf623b9141cf91",
    maskId: "mask_apple_iphone_16_pro_1efb41cf_ddeb8b4e-161a-479d-b106-0170f5b734b9",
    nativeWidth: 1024,
    nativeHeight: 1024,
    space: "PRINT_AREA_LOCAL",
    printRect: { top: 124, left: 331, width: 362, height: 778 },
    phys: { width: 7.5, height: 16.12 },
    cornerRadiusPx: 49,
  }),
  makeFixtureItem({
    variantId: "a7000f9d-141e-43c3-b8c6-bd1e49cf40ca",
    brand: mockBrandApple,
    model: mockModelIPhone16Pro,
    hex: "#ffffff",
    colorName: { ar: "تيتانيوم أبيض", tr: "Beyaz Titanyum", en: "White Titanium" },
    calRevId: "cal_mig_a7000f9d_dd0aaa6f3ffb1dfb",
    maskId: "mask_apple_iphone_16_pro_1efb41cf_a7000f9d-141e-43c3-b8c6-bd1e49cf40ca",
    nativeWidth: 1024,
    nativeHeight: 1024,
    space: "PRINT_AREA_LOCAL",
    printRect: { top: 142, left: 336, width: 362, height: 746 },
    phys: { width: 7.5, height: 15.47 },
    cornerRadiusPx: 49,
  }),
  makeFixtureItem({
    variantId: "bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c",
    brand: mockBrandApple,
    model: mockModelIPhone16ProMax,
    hex: "#000000",
    colorName: { ar: "تيتانيوم أسود", tr: "Siyah Titanyum", en: "Black Titanium" },
    calRevId: "cal_mig_bb7ef8a5_55d4c1cac99a5f95",
    maskId: "mask_apple_iphone_16_pro_max_80a50237_bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c",
    nativeWidth: 1024,
    nativeHeight: 1024,
    space: "FULL_MOCKUP_NATIVE",
    printRect: { top: 127.07, left: 331.31, width: 359.07, height: 771.51 },
    phys: { width: 7.5, height: 16.11 },
    cornerRadiusPx: 49,
  }),
  makeFixtureItem({
    variantId: "c832cf78-5b21-48c7-a00a-629e70e2ab4e",
    brand: mockBrandSamsung,
    model: mockModelS24Ultra,
    hex: "#111111",
    colorName: { ar: "تيتانيوم أسود", tr: "Siyah Titanyum", en: "Titanium Black" },
    calRevId: "cal_1795795228763_21517c",
    maskId: "mask_samsung_galaxy_s24_ultra_68fc2d4b_c832cf78-5b21-48c7-a00a-629e70e2ab4e",
    nativeWidth: 1000,
    nativeHeight: 1000,
    space: "FULL_MOCKUP_NATIVE",
    printRect: { left: 324.86, top: 117.03, width: 356.54, height: 768.53 },
    phys: { width: 7.5, height: 16.17 },
    cornerRadiusPx: 1,
    exclusions: [
      {
        id: "camera_s24u_blk",
        shape: "rounded_rectangle",
        kind: "camera_hole",
        coordinateSpace: "FULL_MOCKUP_NATIVE",
        x: 345,
        y: 135,
        width: 80,
        height: 180,
        borderRadiusPx: 12,
      },
    ],
  }),
  makeFixtureItem({
    variantId: "8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6",
    brand: mockBrandSamsung,
    model: mockModelS24Ultra,
    hex: "#F5F5F7",
    colorName: { ar: "تيتانيوم رمادي / أبيض", tr: "Gri / Beyaz Titanyum", en: "Titanium Gray" },
    calRevId: "cal_1795795204860_c56aeb",
    maskId: "mask_samsung_galaxy_s24_ultra_68fc2d4b_8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6",
    nativeWidth: 1000,
    nativeHeight: 1000,
    space: "FULL_MOCKUP_NATIVE",
    printRect: { left: 331.08, top: 119.31, width: 345.56, height: 765.97 },
    phys: { width: 7.5, height: 16.62 },
    cornerRadiusPx: 19,
    exclusions: [
      {
        id: "camera_s24u_wht",
        shape: "rounded_rectangle",
        kind: "camera_hole",
        coordinateSpace: "FULL_MOCKUP_NATIVE",
        x: 348,
        y: 137,
        width: 80,
        height: 180,
        borderRadiusPx: 12,
      },
    ],
  }),
];

test("CASE-07E.2: editorFrame accepts null loaded frame and respects loaded frame equality", () => {
  const frame1 = editorFrame("front", false, 1000, 1000, "rev1", null);
  assert.ok(frame1, "editorFrame with loaded=null must return valid frame");
  assert.equal(frame1?.width, 1000);
  assert.equal(frame1?.templateRevision, "rev1");

  const frame2 = editorFrame("front", false, 1000, 1000, "rev1", undefined);
  assert.ok(frame2, "editorFrame with loaded=undefined must return valid frame");
  assert.deepEqual(frame1, frame2);

  const frameMismatch = editorFrame("front", false, 1000, 1000, "rev1", {
    version: 1,
    surface: "front",
    space: "FULL_MOCKUP_NATIVE",
    width: 1024,
    height: 1024,
    templateRevision: "rev1",
  });
  assert.equal(frameMismatch, null, "Dimension mismatch with loaded frame must reject");
});

test("CASE-07E.2: serializeEditorFace preserves coordinates across both 1000x1000 and 1024x1024 workspaces", async () => {
  for (const item of variantMatrix) {
    const { variant, calibration } = item;
    const nw = calibration.nativeWidth;
    const nh = calibration.nativeHeight;

    const hydratedProduct = buildHydratedProductForV2Variant({
      parentProduct: parentProductFixture,
      variant,
      calibration,
    });

    const geo = resolvePhoneCaseVariantGeometry({
      product: hydratedProduct,
      variant,
      locale: "tr",
    });
    assert.equal(geo.ok, true, `Geometry resolution for ${variant.id} must be OK`);

    const effectiveConfig = buildEffectivePhoneCaseCustomizationConfig(
      parentProductFixture.customization_config,
      geo as ResolvedPhoneCaseVariantGeometry,
    );
    const rev = await templateRevision(effectiveConfig);

    const rawCanvas = {
      version: "5.3.0",
      objects: [
        {
          type: "textbox",
          version: "5.3.0",
          left: geo.printArea.left + 20,
          top: geo.printArea.top + 40,
          width: 120,
          height: 35,
          scaleX: 1,
          scaleY: 1,
          text: "DESIGN",
          fontSize: 18,
          fill: "#ffffff",
          assignedPlacementId: "phone_full_back",
        },
      ],
    };

    const serialized = serializeEditorFace(
      rawCanvas,
      {
        face: "front",
        panorama: false,
        nativeWidth: nw,
        nativeHeight: nh,
        canvasWidth: nw,
        canvasHeight: nh,
        loaded: null,
      },
      {
        revision: rev,
        config: effectiveConfig,
        family: "phone_case",
        garment: "phone_case",
        selected: ["phone_full_back"],
        free: false,
        method: "Sublimation",
      },
    );

    assert.ok(serialized.coordinates, `Serialized face for ${variant.modelId} must retain coordinates`);
    assert.equal(serialized.coordinates.frame.templateRevision, rev);
    assert.equal(serialized.coordinates.frame.width, nw);
    assert.equal(serialized.coordinates.frame.height, nh);
    assert.equal(readSavedFrame(serialized)?.templateRevision, rev);
  }
});

test("CASE-07E.2: Studio-to-Server Template Revision Parity across all 6 variants", async () => {
  for (const item of variantMatrix) {
    const { variant, calibration } = item;

    const hydratedProduct = buildHydratedProductForV2Variant({
      parentProduct: parentProductFixture,
      variant,
      calibration,
    });

    const geo = resolvePhoneCaseVariantGeometry({
      product: hydratedProduct,
      variant,
      locale: "tr",
    });
    assert.equal(geo.ok, true);

    // Studio client config
    const studioConfig = buildEffectivePhoneCaseCustomizationConfig(
      parentProductFixture.customization_config,
      geo as ResolvedPhoneCaseVariantGeometry,
    );
    const studioRev = await templateRevision(studioConfig);

    // Server verification config
    const serverConfig = buildEffectivePhoneCaseCustomizationConfig(
      hydratedProduct.customization_config,
      geo as ResolvedPhoneCaseVariantGeometry,
    );
    const serverRev = digest(serverConfig);

    assert.equal(
      studioRev,
      serverRev,
      `Template revision mismatch for ${variant.modelId} (${variant.hex}): client=${studioRev} server=${serverRev}`,
    );
  }
});

test("CASE-07E.2: End-to-end Add-to-Cart artwork() validation succeeds for all 6 variants", async () => {
  for (const item of variantMatrix) {
    const { variant, brand, model, calibration } = item;
    const nw = calibration.nativeWidth;
    const nh = calibration.nativeHeight;

    const hydratedProduct = buildHydratedProductForV2Variant({
      parentProduct: parentProductFixture,
      variant,
      calibration,
    });

    const geo = resolvePhoneCaseVariantGeometry({
      product: hydratedProduct,
      variant,
      locale: "tr",
    });
    assert.equal(geo.ok, true);

    const effectiveConfig = buildEffectivePhoneCaseCustomizationConfig(
      parentProductFixture.customization_config,
      geo as ResolvedPhoneCaseVariantGeometry,
    );
    const rev = await templateRevision(effectiveConfig);

    const rawCanvas = {
      version: "5.3.0",
      objects: [
        {
          type: "textbox",
          version: "5.3.0",
          left: geo.printArea.left + 25,
          top: geo.printArea.top + 60,
          width: 140,
          height: 35,
          scaleX: 1,
          scaleY: 1,
          text: "KENDIN TASARLA",
          fontSize: 18,
          fill: "#ffffff",
          assignedPlacementId: "phone_full_back",
        },
      ],
    };

    const serializedFace = serializeEditorFace(
      rawCanvas,
      {
        face: "front",
        panorama: false,
        nativeWidth: nw,
        nativeHeight: nh,
        canvasWidth: nw,
        canvasHeight: nh,
      },
      {
        revision: rev,
        config: effectiveConfig,
        family: "phone_case",
        garment: "phone_case",
        selected: ["phone_full_back"],
        free: false,
        method: "Sublimation",
      },
    );

    const snapshot = buildImmutablePhoneCaseSnapshot({
      productId: parentProductFixture.id,
      product: hydratedProduct,
      variant,
      brand,
      model,
      geometry: geo as ResolvedPhoneCaseVariantGeometry,
      placementMode: "custom",
      selectedPlacementIds: ["phone_full_back"],
      printMethod: "Sublimation",
      locale: "tr",
    });

    const designDoc = {
      user_id: "test_customer_uid",
      product_id: parentProductFixture.id,
      variant_id: variant.id,
      brand_id: variant.brandId,
      model_id: variant.modelId,
      variant_key: geo.variantKey,
      mask_id: geo.maskId,
      mask_revision: geo.maskRevision,
      calibration_revision: geo.calibrationRevision,
      coordinate_space: geo.studioGeometry.coordinateSpace,
      phone_case_snapshot: snapshot,
      color: variant.hex,
      size: "Standard",
      design_type: "custom",
      canvas_json: JSON.stringify({ front: serializedFace }),
      production_snapshot: JSON.stringify({
        snapshotVersion: 1,
        editorVersion: 1,
        customization_config: effectiveConfig,
        phone_case_snapshot: snapshot,
        printAreas: { front: geo.printArea },
      }),
    };

    const artRes = await artwork(
      designDoc,
      variant,
      variant.hex,
      hydratedProduct,
      async (obj: any) => ({ id: "1", url: String(obj?.src || obj?.url || ""), price: 0, upload: false }),
      undefined,
      {
        brand,
        model,
        locale: "tr",
      },
    );

    assert.ok(artRes.art, `Artwork result for ${variant.modelId} must be produced`);
    const prodSnap = JSON.parse(artRes.art.production_snapshot);
    assert.ok(prodSnap.phone_case_snapshot, `Immutable phone case snapshot must exist for ${variant.modelId}`);
    assert.equal(prodSnap.phone_case_snapshot.productId, parentProductFixture.id);
    assert.equal(prodSnap.phone_case_snapshot.variantId, variant.id);
  }
});

test("CASE-07E.2: Studio Geometry Alignment eliminates 2.4% offset for Samsung and maintains zero offset for iPhone", () => {
  for (const item of variantMatrix) {
    const { variant, calibration } = item;
    const nw = calibration.nativeWidth;
    const nh = calibration.nativeHeight;

    const geo = resolvePhoneCaseVariantGeometry({
      product: buildHydratedProductForV2Variant({
        parentProduct: parentProductFixture,
        variant,
        calibration,
      }),
      variant,
      locale: "tr",
    });
    assert.equal(geo.ok, true);

    // In Studio, nativeWidth is locked to calibration.printArea.nativeWidth
    const studioNativeWidth = geo.printArea.nativeWidth;
    const studioNativeHeight = geo.printArea.nativeHeight;

    assert.equal(studioNativeWidth, nw);
    assert.equal(studioNativeHeight, nh);

    // Scale factors inside SVG overlay:
    const sx = (studioNativeWidth || 0) / Math.max(1, geo.studioGeometry.nativeWidth);
    const sy = (studioNativeHeight || 0) / Math.max(1, geo.studioGeometry.nativeHeight);

    assert.equal(sx, 1, `Horizontal scaling factor must be exactly 1.0 (zero offset) for ${variant.modelId}`);
    assert.equal(sy, 1, `Vertical scaling factor must be exactly 1.0 (zero offset) for ${variant.modelId}`);
  }
});


test("CASE-07E.3: full-back placement preserves exact approved native calibration and decimal precision", async () => {
  for (const {variant,calibration} of variantMatrix) {
    const product=buildHydratedProductForV2Variant({parentProduct:parentProductFixture,variant,calibration});
    const geo=resolvePhoneCaseVariantGeometry({product,variant,locale:'en'});assert.ok(geo.ok);
    const config=buildEffectivePhoneCaseCustomizationConfig(product.customization_config,geo);
    const frame=editorFrame('front',false,calibration.nativeWidth,calibration.nativeHeight,await templateRevision(config))!;
    const c=faceCoordinates(frame,config,'phone_case','phone_case',['phone_full_back'],false,'Sublimation')!;
    const p=c.placements[0],a=geo.printArea;
    assert.deepEqual(p.rect,{left:a.left,top:a.top,width:a.width,height:a.height});
    assert.ok(Math.abs(p.widthCm! / p.heightCm! / (p.rect.width / p.rect.height)-1)<=.001);
  }
});
