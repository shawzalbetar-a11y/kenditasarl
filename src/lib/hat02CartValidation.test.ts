import assert from "node:assert/strict";
import { artwork, check, CheckoutError, digest, priceCustom, settings } from "./server/checkoutArt";
import { serializeEditorFace, templateRevision } from "./faceCoordinates";
import { resolveProductPlacements } from "./printPlacementConfig";
import { placementBounds } from "./placementBounds";
import { syncHatAllowedPlacements } from "../../kenditasarl-admin/src/lib/customizationConfig";

console.log("Running HAT-02 Multi-Face Cart Validation 15-Combination & Negative Tests...");

// Exact real Baseball Cap (81b769e8-e80e-427b-90ad-66835d2dfb30) config shape:
// 4 enabled & calibrated faces, stale allowedPlacements=["hat_front_crown"], mixed front DTF & back/side Sublimation.
const baseballCapProduct: Record<string, any> = {
  id: "81b769e8-e80e-427b-90ad-66835d2dfb30",
  category: "hats",
  category_id: "hats",
  is_active: true,
  base_price: 150,
  print_strategy: "customer_choice",
  default_print_method: "Sublimation",
  images: [
    {
      id: "img_1795547092131",
      type: "blank",
      face: "front",
      colorHex: "#ffffff",
      url: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795547089/products/gallery/hm3qiv2xxl9wjwgjvhtc.png",
    },
    {
      id: "img_1795549304504",
      type: "blank",
      face: "back",
      colorHex: "#ffffff",
      url: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549301/products/gallery/auypfgpo5iorui3b0pdo.png",
    },
    {
      id: "img_1795549325811",
      type: "blank",
      face: "right_shoulder",
      colorHex: "#ffffff",
      url: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549323/products/gallery/yayucvaowrzy1zaduovf.png",
    },
    {
      id: "img_1795549344262",
      type: "blank",
      face: "left_shoulder",
      colorHex: "#ffffff",
      url: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549341/products/gallery/tyx8suwh7fnnpgarzo51.png",
    },
  ],
  customization_config: {
    enabled: true,
    garmentType: "hat",
    productType: "hats",
    allowedPrintMethods: ["DTF", "Sublimation"],
    allowedPlacements: ["hat_front_crown"], // stale v1 list
    calibratedPlacements: {
      hat_front_crown: { placementId: "hat_front_crown", x: 271, y: 300, width: 458, height: 306, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5 },
      hat_back_arch: { placementId: "hat_back_arch", x: 340, y: 395.42, width: 320, height: 120, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3 },
      hat_right_side: { placementId: "hat_right_side", x: 225.44, y: 480.5, width: 320.5, height: 124.58, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8.01, physicalHeightCm: 3.11 },
      hat_left_side: { placementId: "hat_left_side", x: 516.49, y: 508.67, width: 318.89, height: 134.24, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 7.97, physicalHeightCm: 3.36 },
    },
    faces: {
      front: { enabled: true, name: "FRONT", printArea: { id: "front", name: "FRONT", width: 458, height: 306, top: 300, left: 271, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5, targetDPI: 300, printMethod: "DTF", bleed: 3 } },
      back: { enabled: true, name: "BACK", printArea: { id: "back", name: "BACK", width: 320, height: 120, top: 395.42, left: 340, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
      right_shoulder: { enabled: true, name: "RIGHT_SHOULDER", printArea: { id: "right_shoulder", name: "RIGHT_SHOULDER", width: 320.5, height: 124.58, top: 480.5, left: 225.44, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8.01, physicalHeightCm: 3.11, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
      left_shoulder: { enabled: true, name: "LEFT_SHOULDER", printArea: { id: "left_shoulder", name: "LEFT_SHOULDER", width: 318.89, height: 134.24, top: 508.67, left: 516.49, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 7.97, physicalHeightCm: 3.36, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
    },
    image_geometries: {
      img_1795547092131: { imageId: "img_1795547092131", imageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795547089/products/gallery/hm3qiv2xxl9wjwgjvhtc.png", faceId: "front", nativeWidth: 1000, nativeHeight: 1000, printArea: { id: "front", name: "FRONT", width: 458, height: 306, top: 300, left: 271, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5, targetDPI: 300, printMethod: "DTF", bleed: 3 } },
      img_1795549304504: { imageId: "img_1795549304504", imageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549301/products/gallery/auypfgpo5iorui3b0pdo.png", faceId: "back", nativeWidth: 1000, nativeHeight: 1000, printArea: { id: "back", name: "BACK", width: 320, height: 120, top: 395.42, left: 340, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
      img_1795549325811: { imageId: "img_1795549325811", imageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549323/products/gallery/yayucvaowrzy1zaduovf.png", faceId: "right_shoulder", nativeWidth: 1000, nativeHeight: 1000, printArea: { id: "right_shoulder", name: "RIGHT_SHOULDER", width: 320.5, height: 124.58, top: 480.5, left: 225.44, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8.01, physicalHeightCm: 3.11, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
      img_1795549344262: { imageId: "img_1795549344262", imageUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1795549341/products/gallery/tyx8suwh7fnnpgarzo51.png", faceId: "left_shoulder", nativeWidth: 1000, nativeHeight: 1000, printArea: { id: "left_shoulder", name: "LEFT_SHOULDER", width: 318.89, height: 134.24, top: 508.67, left: 516.49, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 7.97, physicalHeightCm: 3.36, targetDPI: 300, printMethod: "Sublimation", bleed: 3 } },
    },
  },
};

const variant = { id: "284f3208-89e0-4337-b9fe-0331b9a6eb6f", hex: "#ffffff", colorName_en: "white", sizes: { Standard: 9 } };
const pricingCfg = settings({
  customization: {
    base_includes_first_face: true,
    placement_rules: { include_first_placement_free: true, extra_placement_same_face_price: 55, free_mode_fee: 150 },
    placement_prices: { hat_front_crown: 0, hat_back_arch: 20, hat_right_side: 20, hat_left_side: 20 },
  },
});

const FACE_META = [
  { face: "front", placementId: "hat_front_crown" },
  { face: "back", placementId: "hat_back_arch" },
  { face: "right_shoulder", placementId: "hat_right_side" },
  { face: "left_shoulder", placementId: "hat_left_side" },
] as const;

const mockResolveAsset = async (obj: Record<string, any>) => {
  const ref = obj.originalAssetId || obj.assetId;
  if (ref === "unauthorized_asset") {
    check(false, "NEEDS_REVIEW", 409, { checkName: "unauthorized_asset_mock" });
  }
  return {
    id: String(ref || "3qphvNVUVJo1TH3Jl11G"),
    url: String(obj.src || "https://res.cloudinary.com/rzrq1go8/image/upload/v1788117960/stickers/unhbrpatfhuil5etsinl.svg"),
    price: 10,
    upload: false,
  };
};

// Replicates checkout.ts Firestore budget formula (verified against add/prepare)
function isItemWithinBudget(item: Record<string, any>) {
  const jsonBytes = Buffer.byteLength(JSON.stringify(item));
  const unescapedRawBytes =
    Buffer.byteLength(JSON.stringify({ ...item, canvas_json: null, production_snapshot: null })) +
    Buffer.byteLength(String(item.canvas_json ?? "")) +
    Buffer.byteLength(String(item.production_snapshot ?? ""));
  return unescapedRawBytes < 850000 && jsonBytes < 980000;
}

async function buildDesignForCombo(combo: ReadonlyArray<{ face: string; placementId: string }>, svgPaddingBytes = 0) {
  const rev = await templateRevision(baseballCapProduct.customization_config);
  const selectedIds = combo.map((c) => c.placementId);
  const specs = resolveProductPlacements({
    garmentType: "hat",
    config: { ...baseballCapProduct.customization_config, printStrategy: baseballCapProduct.print_strategy },
    rawImages: baseballCapProduct.images,
    availableFaces: ["front", "back", "right_shoulder", "left_shoulder"],
    selectedColor: "#ffffff",
    printMethod: "Sublimation",
  });

  const canvasEntries: Record<string, string> = {};
  const printAreas: Record<string, any> = {};
  for (const [k, v] of Object.entries(baseballCapProduct.customization_config.faces)) {
    printAreas[k] = (v as any).printArea;
  }

  for (const { face, placementId } of combo) {
    const spec = specs.find((s) => s.id === placementId)!;
    const bounds = placementBounds(spec, baseballCapProduct.customization_config, "hat", face, 1000, 1000, false);
    // Simulate heavy SVG sticker group (~145KB across 80 vector paths)
    const longPathCmd = Array.from({ length: 80 }, (_, p) => ["L", p, p % 10] as const);
    const extraPaths = svgPaddingBytes > 0
      ? Array.from({ length: 80 }, (_, idx) => ({
          type: "path",
          left: 0,
          top: 0,
          width: 10,
          height: 10,
          path: [["M", idx, 0], ...longPathCmd],
        }))
      : null;
    const obj: Record<string, any> = extraPaths
      ? {
          type: "group",
          name: "sticker",
          originalAssetId: "3qphvNVUVJo1TH3Jl11G",
          originalAssetUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1788117960/stickers/unhbrpatfhuil5etsinl.svg",
          src: "https://res.cloudinary.com/rzrq1go8/image/upload/v1788117960/stickers/unhbrpatfhuil5etsinl.svg",
          assignedPlacementId: placementId,
          left: bounds.fabricLeft + bounds.fabricWidth / 2,
          top: bounds.fabricTop + bounds.fabricHeight / 2,
          width: 20,
          height: 20,
          scaleX: 1,
          scaleY: 1,
          originX: "center",
          originY: "center",
          objects: extraPaths,
          clipPath: {
            type: "rect",
            absolutePositioned: true,
            originX: "left",
            originY: "top",
            left: bounds.fabricLeft,
            top: bounds.fabricTop,
            width: bounds.fabricWidth,
            height: bounds.fabricHeight,
          },
        }
      : {
          type: "image",
          name: "sticker",
          originalAssetId: "9OcYnxjokfujX6Sdfjiq",
          originalAssetUrl: "https://res.cloudinary.com/rzrq1go8/image/upload/v1787774848/prints/kg.jpg",
          src: "https://res.cloudinary.com/rzrq1go8/image/upload/v1787774848/prints/kg.jpg",
          assignedPlacementId: placementId,
          left: bounds.fabricLeft + bounds.fabricWidth / 2,
          top: bounds.fabricTop + bounds.fabricHeight / 2,
          width: 20,
          height: 20,
          scaleX: 1,
          scaleY: 1,
          originX: "center",
          originY: "center",
          clipPath: {
            type: "rect",
            absolutePositioned: true,
            originX: "left",
            originY: "top",
            left: bounds.fabricLeft,
            top: bounds.fabricTop,
            width: bounds.fabricWidth,
            height: bounds.fabricHeight,
          },
        };

    const facePayload = serializeEditorFace(
      { version: "5.3.0", objects: [obj] },
      { face, panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 },
      { revision: rev, config: baseballCapProduct.customization_config, family: "hat", garment: "hats", selected: selectedIds, free: false, method: "Sublimation" },
    );
    canvasEntries[`#ffffff:::${face}`] = JSON.stringify(facePayload);
  }

  return {
    user_id: "user_1",
    product_id: baseballCapProduct.id,
    color: "#ffffff",
    variant_id: "#ffffff_Standard",
    placement_mode: "standard",
    print_method: "Sublimation",
    selected_placement_ids: selectedIds,
    placements_by_color: { "#ffffff": selectedIds },
    sync_placements_across_colors: false,
    canvas_json: JSON.stringify(canvasEntries),
    production_snapshot: JSON.stringify({
      snapshotVersion: 1,
      editorVersion: 1,
      customization_config: baseballCapProduct.customization_config,
      printAreas,
    }),
  };
}

async function run() {
  // 1. All 15 non-empty combinations (single, pairs, triples, all 4) must pass with BOTH normal & heavy ~150KB SVG stickers per face!
  let comboCount = 0;
  for (let mask = 1; mask < 16; mask++) {
    const combo = FACE_META.filter((_, idx) => (mask & (1 << idx)) !== 0);
    comboCount++;

    for (const svgBytes of [0, 145000]) {
      const design = await buildDesignForCombo(combo, svgBytes);
      const { art, flat, sourceKeys } = await artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset);
      assert.deepEqual(Object.keys(sourceKeys).sort(), combo.map((c) => c.face).sort());
      const price = priceCustom(15000, flat, art, pricingCfg, "hat", "en");
      assert.ok(price.minor >= 15000);
      const cartItem = {
        schema_version: 1,
        product_id: baseballCapProduct.id,
        variant_id: "#ffffff_Standard",
        canvas_json: art.canvas_json,
        production_snapshot: art.production_snapshot,
        selected_placement_ids: art.selected_placement_ids,
        breakdown: price.parts,
        art_version: digest(art),
      };
      assert.equal(isItemWithinBudget(cartItem), true, `Item exceeded Firestore budget for combo ${combo.map((c) => c.face).join("+")} (svg=${svgBytes})`);
    }
  }
  assert.equal(comboCount, 15, "Must verify all 15 non-empty face combinations");
  console.log("✓ All 15 Hat face combinations (including Front+Side, Back+Side, and heavy 4-face SVG stickers) passed.");

  // 2. Invalid inputs are rejected or normalized to the trusted print geometry.
  // Case A: Disabled placement/face in Admin
  {
    const disabledRightProduct = structuredClone(baseballCapProduct);
    disabledRightProduct.customization_config.faces.right_shoulder.enabled = false;
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    await assert.rejects(
      () => artwork(design, variant, "#ffffff", disabledRightProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409 && err.message === "NEEDS_REVIEW",
      "Disabled right_shoulder face must fail with 409 NEEDS_REVIEW"
    );
  }

  // Case B: Uncalibrated placement (missing right_shoulder calibration + printArea)
  {
    const uncalibratedProduct = structuredClone(baseballCapProduct);
    delete uncalibratedProduct.customization_config.faces.right_shoulder;
    delete uncalibratedProduct.customization_config.calibratedPlacements.hat_right_side;
    uncalibratedProduct.images = uncalibratedProduct.images.filter((i: any) => i.face !== "right_shoulder");
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    await assert.rejects(
      () => artwork(design, variant, "#ffffff", uncalibratedProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409 && err.message === "NEEDS_REVIEW",
      "Uncalibrated face must fail with 409 NEEDS_REVIEW"
    );
  }

  // Case C: Mismatched calibration in production_snapshot
  {
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    const snap = JSON.parse(design.production_snapshot);
    snap.printAreas.right_shoulder.width = 999;
    design.production_snapshot = JSON.stringify(snap);
    await assert.rejects(
      () => artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409 && err.message === "NEEDS_REVIEW",
      "Tampered snapshot printArea must fail with 409 NEEDS_REVIEW"
    );
  }

  // Case D: Placement ID on wrong face (hat_front_crown placed on right_shoulder)
  {
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    const raw = JSON.parse(design.canvas_json);
    const rightFace = JSON.parse(raw["#ffffff:::right_shoulder"]);
    rightFace.objects[0].assignedPlacementId = "hat_front_crown";
    raw["#ffffff:::right_shoulder"] = JSON.stringify(rightFace);
    design.canvas_json = JSON.stringify(raw);
    await assert.rejects(
      () => artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409 && err.message === "NEEDS_REVIEW",
      "Cross-face placement assignment must fail with 409 NEEDS_REVIEW"
    );
  }

  // Case E: MATCHING-03A5D replaces a client clip with the calibrated print zone.
  {
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    const calibrated = await artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset);
    const raw = JSON.parse(design.canvas_json);
    const rightFace = JSON.parse(raw["#ffffff:::right_shoulder"]);
    rightFace.objects[0].clipPath.left = 10;
    raw["#ffffff:::right_shoulder"] = JSON.stringify(rightFace);
    design.canvas_json = JSON.stringify(raw);
    const normalized = await artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset);
    assert.equal(normalized.art.canvas_json, calibrated.art.canvas_json,
      "An altered client clip must produce exactly the calibrated artwork");
  }

  // Case F: Invalid placement ID
  {
    const design = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    design.selected_placement_ids = ["hat_front_crown", "fake_placement"];
    design.placements_by_color = { "#ffffff": design.selected_placement_ids };
    await assert.rejects(
      () => artwork(design, variant, "#ffffff", baseballCapProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409 && err.message === "NEEDS_REVIEW",
      "Unknown placement ID must fail with 409 NEEDS_REVIEW"
    );
  }

  // Case G: Unauthorized asset & disallowed print method & oversized item rejection
  {
    const designBadAsset = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    const raw = JSON.parse(designBadAsset.canvas_json);
    const rightFace = JSON.parse(raw["#ffffff:::right_shoulder"]);
    rightFace.objects[0].originalAssetId = "unauthorized_asset";
    raw["#ffffff:::right_shoulder"] = JSON.stringify(rightFace);
    designBadAsset.canvas_json = JSON.stringify(raw);
    await assert.rejects(
      () => artwork(designBadAsset, variant, "#ffffff", baseballCapProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409,
      "Unauthorized asset must fail"
    );

    const subOnlyProduct = structuredClone(baseballCapProduct);
    subOnlyProduct.customization_config.allowedPrintMethods = ["Sublimation"];
    const dtfDesign = await buildDesignForCombo([FACE_META[0], FACE_META[2]]);
    dtfDesign.print_method = "DTF";
    await assert.rejects(
      () => artwork(dtfDesign, variant, "#ffffff", subOnlyProduct, mockResolveAsset),
      (err: any) => err instanceof CheckoutError && err.status === 409,
      "Disallowed print method must fail"
    );

    const hugeItem = { canvas_json: "x".repeat(900000), production_snapshot: "{}" };
    assert.equal(isItemWithinBudget(hugeItem), false, "Item > 850KB must be rejected by Firestore budget guard");
  }
  console.log("✓ All 7 hat validation cases passed.");

  // 3. Admin future-save allowedPlacements sync check
  {
    const synced4 = syncHatAllowedPlacements(
      baseballCapProduct.customization_config,
      baseballCapProduct.images as any
    );
    assert.deepEqual(synced4, ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"]);

    const disabledSideCfg = structuredClone(baseballCapProduct.customization_config);
    disabledSideCfg.faces.left_shoulder.enabled = false;
    const synced3 = syncHatAllowedPlacements(disabledSideCfg, baseballCapProduct.images as any);
    assert.deepEqual(synced3, ["hat_front_crown", "hat_back_arch", "hat_right_side"]);
    console.log("✓ Admin future-save syncHatAllowedPlacements parity passed.");
  }

  console.log("ALL HAT-02 MULTI-FACE CART VALIDATION TESTS PASSED!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
