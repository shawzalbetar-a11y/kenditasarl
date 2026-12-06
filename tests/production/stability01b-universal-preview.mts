import assert from "node:assert/strict";
import fs from "node:fs";
import { serverDb } from "../../src/lib/server/cloudinaryServer";
import { resolveSku } from "../../src/lib/server/checkout";
import { artwork, CheckoutError, priceCustom, settings } from "../../src/lib/server/checkoutArt";
import { serializeEditorFace, templateRevision } from "../../src/lib/faceCoordinates";
import { placementBounds } from "../../src/lib/placementBounds";
import {
  getLocalizedFaceLabel,
  getPlacementsForGarment,
  resolveBlankImageUrlForFace,
} from "../../src/lib/printPlacementConfig";
import {
  extractMugMetaFromItem,
  isMugPanoramaFace,
  parseCanvasJsonFaces,
  resolveItemFaceBlankUrl,
  resolveItemFacePreviewUrl,
  resolveItemProductFamily,
  stripFaceColorPrefix,
} from "../../src/lib/bundlePreview";
import { resolveProductStudioProfile } from "../../src/lib/productStudioProfile";
import { resolvePhoneCaseVariantSelection } from "../../src/lib/phoneCase";
import {
  buildEffectivePhoneCaseCustomizationConfig,
  buildImmutablePhoneCaseSnapshot,
} from "../../src/lib/phoneCaseSnapshot";
import { buildHydratedProductForV2Variant } from "../../src/lib/phoneCaseV2";
import {
  loadPhoneCaseProductForStore,
  resolvePhoneCaseGeometryInCheckoutTx,
} from "../../src/lib/server/phoneCaseV2Reader";

// Load local .env.local for real Firestore read-only tests (never prints secrets)
if (fs.existsSync(".env.local")) {
  const envText = fs.readFileSync(".env.local", "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const dummyResource = async (obj: any) => ({
  id: obj.originalAssetId || obj.src || "asset",
  url: obj.src || obj.originalAssetUrl || "https://res.cloudinary.com/rzrq1go8/image/upload/v1/test.png",
  price: 0,
  upload: false,
});

function makeBoxInPlacement(
  specId: string,
  config: any,
  family: string,
  garment: string,
  face: string,
  nw: number,
  nh: number,
  panorama = false,
) {
  const spec = getPlacementsForGarment(garment).find((s) => s.id === specId);
  assert.ok(spec, `Placement spec ${specId} must exist for ${garment}`);
  const b = placementBounds(spec, config, family, face, nw, nh, panorama);
  return {
    type: "textbox",
    text: `TEST_${specId}`,
    fontFamily: "Cairo",
    fontSize: 48,
    fill: "#111111",
    left: b.fabricLeft + b.fabricWidth * 0.15,
    top: b.fabricTop + b.fabricHeight * 0.25,
    width: Math.max(24, b.fabricWidth * 0.6),
    height: Math.max(24, b.fabricHeight * 0.4),
    scaleX: 1,
    scaleY: 1,
    originX: "left",
    originY: "top",
    assignedPlacementId: specId,
  };
}

async function buildAndValidateDesign(params: {
  product: any;
  variantsSnap: FirebaseFirestore.QuerySnapshot;
  variantDoc: FirebaseFirestore.QueryDocumentSnapshot;
  color: string;
  size: string;
  placements: string[];
  pricingCfg: ReturnType<typeof settings>;
}) {
  const { product, variantsSnap, variantDoc, color, size, placements, pricingCfg } = params;
  const cfg = product.customization_config;
  const { family } = resolveProductStudioProfile({ ...product, config: cfg });
  const garment = cfg.garmentType || product.category_id || product.category;
  const method = cfg.defaultPrintMethod ?? "DTF";
  const rev = await templateRevision(cfg);

  const canvasMap: Record<string, string> = {};
  const printAreas: Record<string, any> = {};
  const byFace = new Map<string, string[]>();

  for (const pid of placements) {
    const isPano = pid === "mug_full_wrap";
    const spec = getPlacementsForGarment(garment).find((s) => s.id === pid);
    assert.ok(spec, `Unknown placement ${pid}`);
    const canonical = isPano ? "front" : spec.targetFace;
    const faceId =
      Object.keys(cfg.faces || {}).find(
        (f) =>
          f === canonical ||
          (canonical === "left" && f === "left_shoulder") ||
          (canonical === "right" && f === "right_shoulder") ||
          (canonical === "left_shoulder" && f === "left") ||
          (canonical === "right_shoulder" && f === "right"),
      ) || canonical;
    const keyFace = isPano ? "mug_full_wrap" : faceId;
    byFace.set(keyFace, [...(byFace.get(keyFace) || []), pid]);
  }

  for (const [keyFace, facePlacements] of Array.from(byFace.entries())) {
    const isPano = keyFace === "mug_full_wrap";
    const cfgFaceId = isPano ? "front" : keyFace;
    const area = cfg.faces?.[cfgFaceId]?.printArea;
    assert.ok(area, `Missing printArea for face ${cfgFaceId}`);
    printAreas[cfgFaceId] = area;
    const nw = isPano ? 1840 : area.nativeWidth || 1000;
    const nh = isPano ? 760 : area.nativeHeight || 1000;
    const objects = facePlacements.map((pid) =>
      makeBoxInPlacement(pid, cfg, family, garment, cfgFaceId, nw, nh, isPano),
    );
    const serialized = serializeEditorFace(
      { version: "5.3.0", objects },
      { face: keyFace, panorama: isPano, nativeWidth: nw, nativeHeight: nh, canvasWidth: nw, canvasHeight: nh },
      { revision: rev, config: cfg, family, garment, selected: placements, free: false, method },
    );
    canvasMap[`${color}:::${keyFace}`] = JSON.stringify(serialized);
  }

  const sku = resolveSku(
    {
      product_id: product.id,
      variant_id: `${color}_${size}`,
      variant_doc_id: variantDoc.id,
      color,
      size,
    },
    variantsSnap,
    false,
  );

  const design = {
    product_id: product.id,
    variant_id: `${color}_${size}`,
    color,
    size,
    placement_mode: "standard",
    selected_placement_ids: placements,
    print_method: method,
    canvas_json: JSON.stringify(canvasMap),
    production_snapshot: JSON.stringify({
      snapshotVersion: 1,
      editorVersion: 1,
      customization_config: cfg,
      printAreas,
    }),
  };

  const res = await artwork(
    design,
    { id: sku.doc.id, ...sku.data },
    sku.color,
    product,
    dummyResource,
    undefined,
    { locale: "ar" },
  );
  const baseMinor = Math.round((Number(sku.data.price ?? product.base_price) + Number.EPSILON) * 100);
  const price = priceCustom(baseMinor, res.flat, res.art, pricingCfg, garment, "ar");
  return { sku, res, price };
}

let passed = 0;
async function runCase(label: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${label}`);
}

async function main() {
  const db = serverDb();
  const pricingCfg = settings((await db.doc("settings/pricing").get()).data() || {});

  const [tshirtSnap, hatSnap, mugSnap, phoneSnap] = await Promise.all([
    db.collection("products").doc("KK8nOfDgL9KTChh1M1bM").get(),
    db.collection("products").doc("81b769e8-e80e-427b-90ad-66835d2dfb30").get(),
    db.collection("products").doc("6eZKK1wiiYGt4ftFTRjj").get(),
    db.collection("products").doc("c593db2e-c7db-4f72-8b99-7811b0e0a11c").get(),
  ]);

  const tshirt = { id: tshirtSnap.id, ...(tshirtSnap.data() as any) };
  const hat = { id: hatSnap.id, ...(hatSnap.data() as any) };
  const mug = { id: mugSnap.id, ...(mugSnap.data() as any) };
  const phone = { id: phoneSnap.id, ...(phoneSnap.data() as any) };

  const [tshirtVars, hatVars, mugVars, phoneVars] = await Promise.all([
    tshirtSnap.ref.collection("variants").get(),
    hatSnap.ref.collection("variants").get(),
    mugSnap.ref.collection("variants").get(),
    phoneSnap.ref.collection("variants").get(),
  ]);

  // 1. T-Shirt per-face blank images must be 3 distinct URLs (front, back, right_shoulder)
  await runCase("T-Shirt resolves 3 distinct blank mockups (front, back, right_shoulder) and empty for missing left_shoulder", () => {
    const vData = tshirtVars.docs[0].data();
    const front = resolveBlankImageUrlForFace({
      rawImages: tshirt.images,
      targetFace: "front",
      selectedColor: vData.hex || "#000000",
      variantData: vData,
      allowSingleColorFallback: tshirtVars.size <= 1,
    });
    const back = resolveBlankImageUrlForFace({
      rawImages: tshirt.images,
      targetFace: "back",
      selectedColor: vData.hex || "#000000",
      variantData: vData,
      allowSingleColorFallback: tshirtVars.size <= 1,
    });
    const right = resolveBlankImageUrlForFace({
      rawImages: tshirt.images,
      targetFace: "right_shoulder",
      selectedColor: vData.hex || "#000000",
      variantData: vData,
      allowSingleColorFallback: tshirtVars.size <= 1,
    });
    const missingLeft = resolveBlankImageUrlForFace({
      rawImages: tshirt.images,
      targetFace: "left_shoulder",
      selectedColor: vData.hex || "#000000",
      variantData: vData,
      allowSingleColorFallback: tshirtVars.size <= 1,
    });
    assert.ok(front.startsWith("https://"), "front blank URL required");
    assert.ok(back.startsWith("https://"), "back blank URL required");
    assert.ok(right.startsWith("https://"), "right_shoulder blank URL required");
    assert.equal(new Set([front, back, right]).size, 3, "T-shirt faces must have 3 distinct blank URLs");
    assert.equal(missingLeft, "", "Missing left_shoulder must return empty string (NEVER front fallback)");
  });

  // 2. Hat resolves 4 distinct blank mockups (front, back, right_shoulder, left_shoulder)
  await runCase("Hat resolves 4 distinct blank mockups across all 4 faces", () => {
    const vData = hatVars.docs[0].data();
    const urls = ["front", "back", "right_shoulder", "left_shoulder"].map((face) =>
      resolveBlankImageUrlForFace({
        rawImages: hat.images,
        targetFace: face,
        selectedColor: vData.hex || "#ffffff",
        variantData: vData,
        allowSingleColorFallback: hatVars.size <= 1,
      }),
    );
    for (const u of urls) assert.ok(u.startsWith("https://"), `Hat blank URL missing: ${u}`);
    assert.equal(new Set(urls).size, 4, "Hat must have 4 distinct blank mockup URLs");
  });

  // 3. Mug resolves distinct front/back/other blank mockups (with single-variant fallback) & empty for mug_full_wrap
  await runCase("Mug resolves distinct front/back/other blank mockups and empty for mug_full_wrap", () => {
    const vData = mugVars.docs[0].data();
    const front = resolveBlankImageUrlForFace({
      rawImages: mug.images,
      targetFace: "front",
      selectedColor: vData.hex || "#ffffff",
      variantData: vData,
      allowSingleColorFallback: mugVars.size <= 1,
    });
    const back = resolveBlankImageUrlForFace({
      rawImages: mug.images,
      targetFace: "back",
      selectedColor: vData.hex || "#ffffff",
      variantData: vData,
      allowSingleColorFallback: mugVars.size <= 1,
    });
    const other = resolveBlankImageUrlForFace({
      rawImages: mug.images,
      targetFace: "other",
      selectedColor: vData.hex || "#ffffff",
      variantData: vData,
      allowSingleColorFallback: mugVars.size <= 1,
    });
    const pano = resolveBlankImageUrlForFace({
      rawImages: mug.images,
      targetFace: "mug_full_wrap",
      selectedColor: vData.hex || "#ffffff",
      variantData: vData,
      allowSingleColorFallback: mugVars.size <= 1,
    });
    assert.ok(front.startsWith("https://"), "Mug front blank required");
    assert.ok(back.startsWith("https://"), "Mug back blank required");
    assert.ok(other.startsWith("https://"), "Mug other blank required");
    assert.equal(new Set([front, back, other]).size, 3, "Mug front/back/other must be 3 distinct mockups");
    assert.equal(pano, "", "mug_full_wrap must not map to a flat garment blank image");
  });

  // 4. Item face resolvers NEVER borrow front blank/preview for back or side faces
  await runCase("resolveItemFaceBlankUrl and resolveItemFacePreviewUrl never borrow front image for back", () => {
    const mockItem = {
      blank_image_url: "https://example.com/front-blank.png",
      preview_image_url: "https://example.com/front-preview.jpg",
      blank_images: { front: "https://example.com/front-blank.png" },
      preview_images: { front: "https://example.com/front-preview.jpg" },
    };
    assert.equal(resolveItemFaceBlankUrl(mockItem, "front"), "https://example.com/front-blank.png");
    assert.equal(resolveItemFaceBlankUrl(mockItem, "#000000:::front"), "https://example.com/front-blank.png");
    assert.equal(resolveItemFaceBlankUrl(mockItem, "back"), "");
    assert.equal(resolveItemFaceBlankUrl(mockItem, "#000000:::back"), "");
    assert.equal(resolveItemFaceBlankUrl(mockItem, "right_shoulder"), "");
    assert.equal(resolveItemFacePreviewUrl(mockItem, "front"), "https://example.com/front-preview.jpg");
    assert.equal(resolveItemFacePreviewUrl(mockItem, "back"), "");
    assert.equal(resolveItemFacePreviewUrl(mockItem, "left_shoulder"), "");
  });

  // 5. parseCanvasJsonFaces preserves canonical ordering and detects mug_full_wrap independent of active face
  await runCase("parseCanvasJsonFaces orders faces canonically and detects mug panorama independently", () => {
    const multiHat = parseCanvasJsonFaces(
      JSON.stringify({
        "#ffffff:::left_shoulder": JSON.stringify({ width: 1000, height: 1000, objects: [{ type: "textbox", text: "L" }] }),
        "#ffffff:::back": JSON.stringify({ width: 1000, height: 1000, objects: [{ type: "textbox", text: "B" }] }),
        "#ffffff:::right_shoulder": JSON.stringify({ width: 1000, height: 1000, objects: [{ type: "textbox", text: "R" }] }),
        "#ffffff:::front": JSON.stringify({ width: 1000, height: 1000, objects: [{ type: "textbox", text: "F" }] }),
      }),
    );
    assert.deepEqual(
      multiHat.map((f) => f.normalizedFaceKey),
      ["front", "back", "right_shoulder", "left_shoulder"],
    );

    const panoFaces = parseCanvasJsonFaces(
      JSON.stringify({
        "#ffffff:::mug_full_wrap": JSON.stringify({
          width: 1840,
          height: 760,
          mugPanoramaSheet: true,
          objects: [{ type: "textbox", text: "WRAP" }],
        }),
      }),
    );
    assert.equal(panoFaces.length, 1);
    assert.equal(isMugPanoramaFace(panoFaces[0]), true);
    assert.equal(stripFaceColorPrefix("#ffffff:::mug_full_wrap"), "mug_full_wrap");
    assert.equal(resolveItemProductFamily({ selected_placement_ids: ["mug_full_wrap"] }), "mug");
    assert.equal(extractMugMetaFromItem({ mug_meta: { mugStyle: "magic" } }).mugStyle, "magic");
  });

  // 6. Localized face labels in AR/TR/EN obey AGENTS.md Turkish POD rules (NO "Konum", NO "Omuz")
  await runCase("Localized face labels across AR/TR/EN obey AGENTS.md rules", () => {
    const trLabels = [
      getLocalizedFaceLabel("front", "tshirt", "tr"),
      getLocalizedFaceLabel("back", "tshirt", "tr"),
      getLocalizedFaceLabel("right_shoulder", "tshirt", "tr"),
      getLocalizedFaceLabel("left_shoulder", "tshirt", "tr"),
      getLocalizedFaceLabel("front", "hat", "tr"),
      getLocalizedFaceLabel("back", "hat", "tr"),
      getLocalizedFaceLabel("right_shoulder", "hat", "tr"),
      getLocalizedFaceLabel("left_shoulder", "hat", "tr"),
      getLocalizedFaceLabel("mug_full_wrap", "mug", "tr"),
      getLocalizedFaceLabel("#000000:::back", "tshirt", "tr"),
    ];
    for (const label of trLabels) {
      assert.ok(!/konum/i.test(label), `Banned word 'Konum' found in TR label: ${label}`);
      assert.ok(!/omuz/i.test(label), `Banned word 'Omuz' found in TR label: ${label}`);
    }
    assert.equal(getLocalizedFaceLabel("right_shoulder", "tshirt", "tr"), "Sağ Kol");
    assert.equal(getLocalizedFaceLabel("left_shoulder", "tshirt", "tr"), "Sol Kol");
    assert.equal(getLocalizedFaceLabel("right_shoulder", "hat", "ar"), "الجانب الأيمن");
    assert.equal(getLocalizedFaceLabel("left_shoulder", "hat", "ar"), "الجانب الأيسر");
    assert.equal(getLocalizedFaceLabel("mug_full_wrap", "mug", "ar"), "طباعة بانورامية كاملة");
    assert.equal(getLocalizedFaceLabel("front", "phone_case", "ar"), "ظهر الكفر");
  });

  // 7. Live T-Shirt multi-face validation (full_front + full_back + right_sleeve)
  await runCase("Live T-Shirt multi-face (full_front + full_back + right_sleeve) passes checkout artwork lock", async () => {
    const vDoc = tshirtVars.docs[0];
    const { res } = await buildAndValidateDesign({
      product: tshirt,
      variantsSnap: tshirtVars,
      variantDoc: vDoc,
      color: vDoc.data().hex || "#000000",
      size: "M",
      placements: ["full_front", "full_back", "right_sleeve"],
      pricingCfg,
    });
    const lockedFaces = parseCanvasJsonFaces(res.art.canvas_json);
    assert.deepEqual(
      lockedFaces.map((f) => f.normalizedFaceKey),
      ["front", "back", "right_shoulder"],
    );
  });

  // 8. Live Hat 4-face validation
  await runCase("Live Hat 4-face (front + back + right + left) passes checkout artwork lock", async () => {
    const vDoc = hatVars.docs[0];
    const { res } = await buildAndValidateDesign({
      product: hat,
      variantsSnap: hatVars,
      variantDoc: vDoc,
      color: vDoc.data().hex || "#ffffff",
      size: "Standard",
      placements: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
      pricingCfg,
    });
    const lockedFaces = parseCanvasJsonFaces(res.art.canvas_json);
    assert.deepEqual(
      lockedFaces.map((f) => f.normalizedFaceKey),
      ["front", "back", "right_shoulder", "left_shoulder"],
    );
  });

  // 9. Live Mug two-sided + panoramic validation
  await runCase("Live Mug two-sided and panoramic wrap both lock cleanly", async () => {
    const vDoc = mugVars.docs[0];
    const twoSided = await buildAndValidateDesign({
      product: mug,
      variantsSnap: mugVars,
      variantDoc: vDoc,
      color: vDoc.data().hex || "#ffffff",
      size: "11oz",
      placements: ["mug_front", "mug_back"],
      pricingCfg,
    });
    assert.deepEqual(
      parseCanvasJsonFaces(twoSided.res.art.canvas_json).map((f) => f.normalizedFaceKey),
      ["front", "back"],
    );

    const pano = await buildAndValidateDesign({
      product: mug,
      variantsSnap: mugVars,
      variantDoc: vDoc,
      color: vDoc.data().hex || "#ffffff",
      size: "11oz",
      placements: ["mug_full_wrap"],
      pricingCfg,
    });
    const panoFaces = parseCanvasJsonFaces(pano.res.art.canvas_json);
    assert.equal(panoFaces.length, 1);
    assert.equal(panoFaces[0].normalizedFaceKey, "mug_full_wrap");
    assert.equal(panoFaces[0].width, 1840);
    assert.equal(panoFaces[0].height, 760);
    assert.equal(isMugPanoramaFace(panoFaces[0]), true);
  });

  // 10. Live Phone Case V2 validation & strict blank URL
  await runCase("Live Phone Case V2 resolves verified blank URL and passes checkout lock", async () => {
    const loaded = await loadPhoneCaseProductForStore({ db: db as any, productId: phone.id, includeNonPublished: false });
    assert.ok(loaded && loaded.variants.length > 0, "Phone V2 product must load");
    const inStockVar = loaded.variants.find((v) => Number(v.stock || 0) > 0);
    assert.ok(inStockVar, "In-stock phone variant required");
    const txRes = await db.runTransaction(async (tx) =>
      resolvePhoneCaseGeometryInCheckoutTx({
        tx: tx as any,
        productRef: phoneSnap.ref as any,
        productData: phone,
        variantId: inStockVar.id,
        variantData: inStockVar as any,
        isAdminTestCheckout: false,
        locale: "ar",
      }),
    );
    assert.ok(txRes.geometry.ok, "Phone geometry must resolve");
    const geo = txRes.geometry;
    const blankUrl = resolveBlankImageUrlForFace({
      rawImages: phone.images,
      targetFace: "front",
      isPhoneCase: true,
      phoneBlankUrl: geo.blankImageUrl,
    });
    assert.equal(blankUrl, geo.blankImageUrl);
    const mismatchedBlank = resolveBlankImageUrlForFace({
      rawImages: phone.images,
      targetFace: "front",
      isPhoneCase: true,
      phoneBlankUrl: null,
    });
    assert.equal(mismatchedBlank, "", "Phone case without verified blankUrl must return empty");

    const hydrated = buildHydratedProductForV2Variant({
      parentProduct: phone,
      variant: inStockVar as any,
      calibration: txRes.calibrationDoc!,
    });
    const effCfg = buildEffectivePhoneCaseCustomizationConfig(hydrated.customization_config, geo);
    const rev = await templateRevision(effCfg);
    const snap = buildImmutablePhoneCaseSnapshot({
      productId: phone.id,
      product: hydrated,
      variant: inStockVar as any,
      brand: null,
      model: null,
      geometry: geo,
      placementMode: "standard",
      selectedPlacementIds: ["phone_full_back"],
      printMethod: geo.printArea.printMethod || "Sublimation",
      locale: "ar",
    });
    const sel = resolvePhoneCaseVariantSelection(loaded.variants, inStockVar.modelId, inStockVar.hex);
    assert.ok(sel, "Phone variant selection must resolve");
    const nw = geo.printArea.nativeWidth || 1000;
    const nh = geo.printArea.nativeHeight || 1000;
    const serialized = serializeEditorFace(
      {
        version: "5.3.0",
        objects: [
          {
            type: "textbox",
            text: "PHONE_CASE_TEST",
            fontFamily: "Cairo",
            fontSize: 42,
            fill: "#ffffff",
            left: geo.printArea.left + geo.printArea.width * 0.2,
            top: geo.printArea.top + geo.printArea.height * 0.45,
            width: geo.printArea.width * 0.6,
            height: geo.printArea.height * 0.15,
            scaleX: 1,
            scaleY: 1,
            originX: "left",
            originY: "top",
            assignedPlacementId: "phone_full_back",
          },
        ],
      },
      { face: "front", panorama: false, nativeWidth: nw, nativeHeight: nh, canvasWidth: nw, canvasHeight: nh },
      {
        revision: rev,
        config: effCfg,
        family: "phone_case",
        garment: "phone_case",
        selected: ["phone_full_back"],
        free: false,
        method: geo.printArea.printMethod || "Sublimation",
      },
    );
    const sku = resolveSku(
      {
        product_id: phone.id,
        variant_id: inStockVar.id,
        variant_doc_id: inStockVar.id,
        brand_id: inStockVar.brandId,
        model_id: inStockVar.modelId,
        color: inStockVar.hex,
        size: "Standard",
      },
      phoneVars,
      true,
      { storageVersion: 2 },
    );
    const res = await artwork(
      {
        product_id: phone.id,
        variant_id: inStockVar.id,
        color: inStockVar.hex,
        size: "Standard",
        placement_mode: "standard",
        selected_placement_ids: ["phone_full_back"],
        print_method: geo.printArea.printMethod || "Sublimation",
        canvas_json: JSON.stringify({ [`${inStockVar.hex}:::front`]: JSON.stringify(serialized) }),
        production_snapshot: JSON.stringify({
          snapshotVersion: 1,
          editorVersion: 1,
          customization_config: effCfg,
          phone_case_snapshot: snap,
          printAreas: { front: geo.printArea },
        }),
      },
      { id: sku.doc.id, ...sku.data },
      sku.color,
      hydrated,
      dummyResource,
      undefined,
      { locale: "ar" },
    );
    assert.ok(res.art.canvas_json.includes("PHONE_CASE_TEST"));
  });

  // 11. Defective right_shoulder calibration MUST still be rejected with aspect_ratio_locked + faceId: right_shoulder
  await runCase("Defective right_shoulder calibration (37.31% ratio delta) still rejects with aspect_ratio_locked & faceId=right_shoulder", async () => {
    const vDoc = tshirtVars.docs[0];
    const defectiveTshirt = structuredClone(tshirt);
    defectiveTshirt.customization_config.calibratedPlacements.right_sleeve = {
      ...defectiveTshirt.customization_config.calibratedPlacements.right_sleeve,
      width: 88.91,
      height: 93.74,
      physicalWidthCm: 2.2,
      physicalHeightCm: 3.7,
    };
    let caught: any = null;
    try {
      await buildAndValidateDesign({
        product: defectiveTshirt,
        variantsSnap: tshirtVars,
        variantDoc: vDoc,
        color: vDoc.data().hex || "#000000",
        size: "M",
        placements: ["right_sleeve"],
        pricingCfg,
      });
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof CheckoutError, "Must throw CheckoutError");
    assert.equal(caught.status, 409);
    assert.equal(caught.diag?.checkName, "aspect_ratio_locked");
    assert.equal(caught.diag?.faceId, "right_shoulder");
    assert.equal(caught.diag?.placementId, "right_sleeve");
  });

  console.log(`\nALL ${passed} STABILITY-01B UNIVERSAL PREVIEW TESTS PASSED.`);
}

main().catch((err) => {
  console.error("STABILITY01B_TEST_FAILED:", err);
  process.exit(1);
});
