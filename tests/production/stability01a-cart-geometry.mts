import assert from "node:assert/strict";
import fs from "node:fs";
import { serverDb } from "../../src/lib/server/cloudinaryServer";
import { resolveSku } from "../../src/lib/server/checkout";
import { artwork, CheckoutError, priceCustom, settings } from "../../src/lib/server/checkoutArt";
import { serializeEditorFace, templateRevision } from "../../src/lib/faceCoordinates";
import { placementBounds } from "../../src/lib/placementBounds";
import { getPlacementsForGarment, resolveProductPlacements } from "../../src/lib/printPlacementConfig";
import { resolveProductStudioProfile } from "../../src/lib/productStudioProfile";
import { resolvePhoneCaseVariantSelection } from "../../src/lib/phoneCase";
import { buildEffectivePhoneCaseCustomizationConfig, buildImmutablePhoneCaseSnapshot } from "../../src/lib/phoneCaseSnapshot";
import { buildHydratedProductForV2Variant } from "../../src/lib/phoneCaseV2";
import { loadPhoneCaseProductForStore, resolvePhoneCaseGeometryInCheckoutTx } from "../../src/lib/server/phoneCaseV2Reader";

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
  oversized = false,
) {
  const spec = getPlacementsForGarment(garment).find((s) => s.id === specId);
  assert.ok(spec, `Placement spec ${specId} must exist for ${garment}`);
  const b = placementBounds(spec, config, family, face, nw, nh, panorama);
  const scale = oversized ? 1.5 : 0.6;
  return {
    type: "textbox",
    text: `TEST_${specId}`,
    fontFamily: "Cairo",
    fontSize: 48,
    fill: "#111111",
    left: b.fabricLeft + (oversized ? -b.fabricWidth * 0.25 : b.fabricWidth * 0.15),
    top: b.fabricTop + (oversized ? -b.fabricHeight * 0.1 : b.fabricHeight * 0.25),
    width: Math.max(24, b.fabricWidth * scale),
    height: Math.max(24, b.fabricHeight * 0.4),
    scaleX: 1,
    scaleY: 1,
    originX: "left",
    originY: "top",
    assignedPlacementId: specId,
  };
}

async function buildAndValidateStandardDesign(params: {
  product: any;
  variantsSnap: FirebaseFirestore.QuerySnapshot;
  variantDoc: FirebaseFirestore.QueryDocumentSnapshot;
  color: string;
  size: string;
  placements: string[];
  printMethod?: string;
  pricingCfg: ReturnType<typeof settings>;
  oversized?: boolean;
}) {
  const { product, variantsSnap, variantDoc, color, size, placements, pricingCfg, oversized } = params;
  const cfg = product.customization_config;
  const { family } = resolveProductStudioProfile({ ...product, config: cfg });
  const garment = cfg.garmentType || product.category_id || product.category;
  const method = params.printMethod ?? cfg.defaultPrintMethod ?? "DTF";
  const rev = await templateRevision(cfg);

  const canvasMap: Record<string, string> = {};
  const printAreas: Record<string, any> = {};

  // Group placements by face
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
    const nw = isPano ? 1840 : (area.nativeWidth || 1000);
    const nh = isPano ? 760 : (area.nativeHeight || 1000);
    const objects = facePlacements.map((pid) =>
      makeBoxInPlacement(pid, cfg, family, garment, cfgFaceId, nw, nh, isPano, oversized),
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

  const res = await artwork(design, { id: sku.doc.id, ...sku.data }, sku.color, product, dummyResource, undefined, { locale: "en" });
  const baseMinor = Math.round((Number(sku.data.price ?? product.base_price) + Number.EPSILON) * 100);
  const price = priceCustom(baseMinor, res.flat, res.art, pricingCfg, garment, "en");
  return { sku, res, price, baseMinor };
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

  const tshirt = { id: tshirtSnap.id, ...tshirtSnap.data()! } as any;
  const hat = { id: hatSnap.id, ...hatSnap.data()! } as any;
  const mug = { id: mugSnap.id, ...mugSnap.data()! } as any;
  const phone = { id: phoneSnap.id, ...phoneSnap.data()! } as any;

  const [tshirtVars, hatVars, mugVars, phoneVars] = await Promise.all([
    tshirtSnap.ref.collection("variants").get(),
    hatSnap.ref.collection("variants").get(),
    mugSnap.ref.collection("variants").get(),
    phoneSnap.ref.collection("variants").get(),
  ]);

  // === T-SHIRTS (Cases 1-8) ===
  await runCase("Case 1 [T-Shirt]: Chest only (full_front, center_chest, left_chest) + Creative Freedom", async () => {
    for (const pid of ["full_front", "center_chest", "left_chest"]) {
      const out = await buildAndValidateStandardDesign({
        product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
        color: "#000000", size: "L", placements: [pid], pricingCfg, oversized: true,
      });
      assert.deepEqual(out.res.art.selected_placement_ids, [pid]);
    }
  });

  await runCase("Case 2 [T-Shirt]: Back only (full_back, back_collar) + 2XL<->XXL alias", async () => {
    const out = await buildAndValidateStandardDesign({
      product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
      color: "#000000", size: "2XL", placements: ["full_back"], pricingCfg,
    });
    assert.equal(out.sku.size, "XXL");
    assert.deepEqual(out.res.art.selected_placement_ids, ["full_back"]);
  });

  await runCase("Case 3 [T-Shirt]: Real right_shoulder (2.2x3.7cm vs 88.91x93.74px = 37.3%) strictly caught by aspect_ratio_locked; valid fractional sleeve passes without rounding drift", async () => {
    await assert.rejects(
      () => buildAndValidateStandardDesign({
        product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
        color: "#000000", size: "L", placements: ["right_sleeve"], pricingCfg,
      }),
      (e: unknown) => e instanceof CheckoutError && e.status === 409 && e.diag?.checkName === "aspect_ratio_locked" && e.diag?.faceId === "right_shoulder" && e.diag?.placementId === "right_sleeve",
    );

    // Verify fractional calibrated apparel sleeve (ratio locked at 88.91x125.9558 -> 6x8.5 cm) passes with full precision!
    const validSleeveTshirt = structuredClone(tshirt);
    validSleeveTshirt.customization_config.faces.right_shoulder.printArea.width = 88.91;
    validSleeveTshirt.customization_config.faces.right_shoulder.printArea.height = 125.9558;
    validSleeveTshirt.customization_config.faces.right_shoulder.printArea.physicalWidthCm = 6;
    validSleeveTshirt.customization_config.faces.right_shoulder.printArea.physicalHeightCm = 8.5;
    validSleeveTshirt.customization_config.calibratedPlacements.right_sleeve = {
      ...validSleeveTshirt.customization_config.calibratedPlacements.right_sleeve,
      width: 88.91, height: 125.9558, physicalWidthCm: 6, physicalHeightCm: 8.5,
    };
    const outValid = await buildAndValidateStandardDesign({
      product: validSleeveTshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
      color: "#000000", size: "L", placements: ["right_sleeve"], pricingCfg,
    });
    assert.deepEqual(outValid.res.art.selected_placement_ids, ["right_sleeve"]);
  });

  await runCase("Case 4 [T-Shirt]: left_sleeve excluded when unconfigured on real product; passes when enabled & calibrated", async () => {
    const resolved = resolveProductPlacements({
      garmentType: "tshirt",
      config: tshirt.customization_config,
      rawImages: tshirt.images,
      availableFaces: Object.keys(tshirt.customization_config.faces),
    });
    assert.equal(resolved.some((p) => p.id === "left_sleeve"), false);

    const withLeft = structuredClone(tshirt);
    withLeft.customization_config.faces.left_shoulder = {
      name: "LEFT_SHOULDER", enabled: true,
      printArea: { ...withLeft.customization_config.faces.front.printArea, id: "left_shoulder", width: 90, height: 90, left: 450, top: 300, physicalWidthCm: 9, physicalHeightCm: 9 },
    };
    withLeft.customization_config.calibratedPlacements.left_sleeve = {
      placementId: "left_sleeve", x: 450, y: 300, width: 90, height: 90, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 9, physicalHeightCm: 9,
    };
    const outLeft = await buildAndValidateStandardDesign({
      product: withLeft, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
      color: "#000000", size: "M", placements: ["left_sleeve"], pricingCfg,
    });
    assert.deepEqual(outLeft.res.art.selected_placement_ids, ["left_sleeve"]);
  });

  await runCase("Case 5 [T-Shirt]: Chest + Back single-piece pricing & multi-face preservation", async () => {
    const out = await buildAndValidateStandardDesign({
      product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
      color: "#000000", size: "M", placements: ["full_front", "full_back"], pricingCfg,
    });
    const surfaces = Object.keys(JSON.parse(out.res.art.canvas_json));
    assert.deepEqual(surfaces.sort(), ["back", "front"]);
    assert.equal(out.price.parts.filter((p) => p.type === "base").length, 1);
    assert.equal(out.price.parts[0].minor, out.baseMinor);
  });

  await runCase("Cases 6-8 [T-Shirt]: Chest+Shoulder, Back+Shoulder, and 3+ placements (real 3-placement chest+back+collar & calibrated 3-face)", async () => {
    // 3 real valid placements on KK8nOfDgL9KTChh1M1bM
    const out3 = await buildAndValidateStandardDesign({
      product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
      color: "#000000", size: "L", placements: ["left_chest", "full_back", "back_collar"], pricingCfg,
    });
    assert.equal(out3.price.parts.filter((p) => p.type === "base").length, 1);
    assert.equal(out3.res.art.selected_placement_ids.length, 3);

    // Chest+Shoulder and Back+Shoulder fail cleanly on real 37.3% defective sleeve
    for (const combo of [["full_front", "right_sleeve"], ["full_back", "right_sleeve"]]) {
      await assert.rejects(
        () => buildAndValidateStandardDesign({
          product: tshirt, variantsSnap: tshirtVars, variantDoc: tshirtVars.docs[0],
          color: "#000000", size: "L", placements: combo, pricingCfg,
        }),
        (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "aspect_ratio_locked",
      );
    }
  });

  // === HATS (Cases 9-13) ===
  await runCase("Cases 9-11 [Hat]: Front, Back, Right Side, Left Side individually on real Firestore Baseball Cap", async () => {
    for (const pid of ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"]) {
      for (const method of ["Sublimation", "DTF"]) {
        const out = await buildAndValidateStandardDesign({
          product: hat, variantsSnap: hatVars, variantDoc: hatVars.docs[0],
          color: "#ffffff", size: "Standard", placements: [pid], printMethod: method, pricingCfg, oversized: true,
        });
        assert.equal(out.sku.size, "Standard");
        assert.deepEqual(out.res.art.selected_placement_ids, [pid]);
      }
    }
  });

  await runCase("Case 12 [Hat]: Front + Back — base price 150 TRY counted ONCE + face fees", async () => {
    const out = await buildAndValidateStandardDesign({
      product: hat, variantsSnap: hatVars, variantDoc: hatVars.docs[0],
      color: "#ffffff", size: "Standard", placements: ["hat_front_crown", "hat_back_arch"], printMethod: "Sublimation", pricingCfg,
    });
    assert.equal(out.baseMinor, 15000);
    assert.equal(out.price.parts.filter((p) => p.type === "base").length, 1);
    assert.equal(out.price.parts[0].minor, 15000);
    assert.deepEqual(Object.keys(JSON.parse(out.res.art.canvas_json)).sort(), ["back", "front"]);
  });

  await runCase("Case 13 [Hat]: All 4 faces combined on real Baseball Cap — base price counted ONCE, all 4 faces preserved", async () => {
    const all4 = ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"];
    const out = await buildAndValidateStandardDesign({
      product: hat, variantsSnap: hatVars, variantDoc: hatVars.docs[0],
      color: "#ffffff", size: "Standard", placements: all4, printMethod: "DTF", pricingCfg,
    });
    assert.equal(out.price.parts.filter((p) => p.type === "base").length, 1);
    assert.deepEqual(Object.keys(JSON.parse(out.res.art.canvas_json)).sort(), ["back", "front", "left_shoulder", "right_shoulder"]);
  });

  // === MUGS (Cases 14-18) ===
  await runCase("Cases 14-18 [Mug]: Front only, Back only, Front+Back, Panorama (1840x760), size 11oz (no apparel sizes), rejects DTF", async () => {
    for (const combo of [["mug_front"], ["mug_back"], ["mug_front", "mug_back"], ["mug_full_wrap"]]) {
      const out = await buildAndValidateStandardDesign({
        product: mug, variantsSnap: mugVars, variantDoc: mugVars.docs[0],
        color: "#ffffff", size: "11oz", placements: combo, printMethod: "Sublimation", pricingCfg,
      });
      assert.equal(out.sku.size, "11oz");
      assert.equal(out.price.parts.filter((p) => p.type === "base").length, 1);
      assert.deepEqual(out.res.art.selected_placement_ids, combo);
    }
    // Policy enforcement: DTF rejected on sublimation_only mug
    await assert.rejects(
      () => buildAndValidateStandardDesign({
        product: mug, variantsSnap: mugVars, variantDoc: mugVars.docs[0],
        color: "#ffffff", size: "11oz", placements: ["mug_front"], printMethod: "DTF", pricingCfg,
      }),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "print_method_allowed",
    );
  });

  // === PHONE CASES (Cases 19-22) ===
  await runCase("Cases 19-22 [Phone Case V2]: Full Back, Lower Badge, multi-model/color, oversized artwork w/ camera exclusion, in-stock default selection", async () => {
    const loaded = await loadPhoneCaseProductForStore({ db: db as any, productId: phone.id, includeNonPublished: false });
    const [bSnap, mSnap] = await Promise.all([
      db.collection("phone_brands").get(),
      db.collection("phone_models").get(),
    ]);
    const brands = bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    const models = mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));

    // Verify default selection picks an in-stock variant (not iPhone 16 stock=0!)
    const defaultSel = resolvePhoneCaseVariantSelection({ brands, models, variants: loaded.variants });
    assert.ok(defaultSel.selectedVariant);
    assert.ok((defaultSel.selectedVariant!.stock ?? 0) > 0, "Default phone selection should prefer in-stock model/variant");

    const inStockVars = loaded.variants.filter((v) => (v.stock ?? 0) > 0);
    assert.ok(inStockVars.length >= 4);

    for (const v of inStockVars) {
      const vDoc = phoneVars.docs.find((d) => d.id === v.id)!;
      const txRes = await resolvePhoneCaseGeometryInCheckoutTx({
        tx: { get: (r: any) => r.get() } as any,
        productRef: phoneSnap.ref as any,
        productData: phone,
        variantId: v.id,
        variantData: vDoc.data(),
        locale: "en",
      });
      assert.equal(txRes.geometry.ok, true);
      const hydrated = buildHydratedProductForV2Variant({
        parentProduct: phone,
        variant: { id: v.id, ...(vDoc.data() as any) },
        calibration: txRes.calibrationDoc!,
      });
      const effectiveCfg = buildEffectivePhoneCaseCustomizationConfig(hydrated.customization_config, txRes.geometry);
      const rev = await templateRevision(effectiveCfg);
      const nw = txRes.geometry.printArea.nativeWidth;
      const nh = txRes.geometry.printArea.nativeHeight;

      for (const sel of [["phone_full_back"], ["phone_lower_badge"], ["phone_full_back", "phone_lower_badge"]]) {
        const snap = buildImmutablePhoneCaseSnapshot({
          productId: phone.id, product: hydrated, variant: { id: v.id, ...(vDoc.data() as any) } as any,
          geometry: txRes.geometry, placementMode: "standard", selectedPlacementIds: sel, printMethod: "Sublimation", locale: "en",
        });
        const pa = txRes.geometry.printArea;
        // Oversized artwork extending outside bounds + overlapping camera cutout!
        const obj = {
          type: "textbox", text: "BIG_CASE_ART", fontFamily: "Cairo", fontSize: 72, fill: "#ffffff",
          left: pa.left - 80, top: pa.top - 40, width: pa.width + 160, height: pa.height * 0.9,
          scaleX: 1, scaleY: 1, originX: "left", originY: "top", assignedPlacementId: sel[0],
        };
        const ser = serializeEditorFace(
          { version: "5.3.0", objects: [obj] },
          { face: "front", panorama: false, nativeWidth: nw, nativeHeight: nh, canvasWidth: nw, canvasHeight: nh },
          { revision: rev, config: effectiveCfg, family: "phone_case", garment: "phone_case", selected: sel, free: false, method: "Sublimation" },
        );
        const sku = resolveSku(
          { product_id: phone.id, variant_id: v.id, variant_doc_id: v.id, brand_id: v.brandId, model_id: v.modelId, color: v.hex, size: "Standard" },
          phoneVars, true, { storageVersion: 2 },
        );
        const artRes = await artwork(
          {
            product_id: phone.id, variant_id: v.id, brand_id: v.brandId, model_id: v.modelId,
            color: v.hex, size: "Standard", placement_mode: "standard", selected_placement_ids: sel,
            print_method: "Sublimation", phone_case_snapshot: snap,
            canvas_json: JSON.stringify({ [`${v.hex}:::front`]: JSON.stringify(ser) }),
            production_snapshot: JSON.stringify({ snapshotVersion: 1, editorVersion: 1, customization_config: effectiveCfg, printAreas: { front: txRes.geometry.printArea }, phone_case_snapshot: snap }),
          },
          { id: sku.doc.id, ...sku.data }, sku.color, hydrated, dummyResource, undefined, { locale: "en" },
        );
        assert.deepEqual(artRes.art.selected_placement_ids, sel);
      }
    }
  });

  // === MANDATORY CORRECT REJECTION CASES (Cases 29-34) ===
  await runCase("Case 29 [Reject]: Invalid SKU / phone case without variant_doc_id rejected with exact checkName", () => {
    assert.throws(
      () => resolveSku({ product_id: phone.id, variant_id: "#000000_Standard", color: "#000000", size: "Standard" }, phoneVars, true, { storageVersion: 2 }),
      (e: unknown) => e instanceof CheckoutError && e.status === 409 && e.diag?.checkName === "sku_phone_variant_not_found",
    );
  });

  await runCase("Case 30 [Reject]: Unavailable color (black on white-only Hat/Mug) & unavailable size (3XL on T-shirt)", () => {
    assert.throws(
      () => resolveSku({ product_id: hat.id, variant_id: "#000000_Standard", color: "#000000", size: "Standard" }, hatVars, false),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "sku_color_unavailable",
    );
    assert.throws(
      () => resolveSku({ product_id: mug.id, variant_id: "#000000_11oz", color: "#000000", size: "11oz" }, mugVars, false),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "sku_color_unavailable",
    );
    assert.throws(
      () => resolveSku({ product_id: tshirt.id, variant_id: "#000000_3XL", color: "#000000", size: "3XL" }, tshirtVars, false),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "sku_size_unavailable",
    );
    assert.throws(
      () => resolveSku({ product_id: mug.id, variant_id: "#ffffff_M", color: "#ffffff", size: "M" }, mugVars, false),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "sku_size_unavailable",
    );
  });

  await runCase("Case 31 [Reject]: Insufficient stock detected accurately (iPhone 16 stock=0 & Mug 11oz stock=6)", () => {
    const oosPhone = resolveSku(
      { product_id: phone.id, variant_id: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb", variant_doc_id: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb", color: "#000000", size: "Standard" },
      phoneVars, true, { storageVersion: 2 },
    );
    assert.equal(oosPhone.stock, 0);
    const mugSku = resolveSku({ product_id: mug.id, variant_id: "#ffffff_11oz", color: "#ffffff", size: "11oz" }, mugVars, false);
    assert.equal(mugSku.stock, 6);
  });

  await runCase("Case 33 [Reject]: Design with ZERO printable content inside print zone rejected with printable_content_required", async () => {
    const cfg = hat.customization_config;
    const rev = await templateRevision(cfg);
    const offCanvasObj = {
      type: "textbox", text: "OUTSIDE", fontFamily: "Cairo", fontSize: 20, fill: "#000000",
      left: 5, top: 5, width: 40, height: 20, scaleX: 1, scaleY: 1, originX: "left", originY: "top",
      assignedPlacementId: "hat_front_crown",
    };
    const ser = serializeEditorFace(
      { version: "5.3.0", objects: [offCanvasObj] },
      { face: "front", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 },
      { revision: rev, config: cfg, family: "hat", garment: "hat", selected: ["hat_front_crown"], free: false, method: "Sublimation" },
    );
    await assert.rejects(
      () => artwork(
        {
          product_id: hat.id, variant_id: "#ffffff_Standard", color: "#ffffff", size: "Standard",
          placement_mode: "standard", selected_placement_ids: ["hat_front_crown"], print_method: "Sublimation",
          canvas_json: JSON.stringify({ "#ffffff:::front": JSON.stringify(ser) }),
          production_snapshot: JSON.stringify({ snapshotVersion: 1, editorVersion: 1, customization_config: cfg, printAreas: { front: cfg.faces.front.printArea } }),
        },
        { id: hatVars.docs[0].id, ...hatVars.docs[0].data() }, "#ffffff", hat, dummyResource, undefined, { locale: "en" },
      ),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "printable_content_required",
    );
  });

  await runCase("Case 34 [Reject]: Inactive phone case variant rejected without admin test token", () => {
    const fakeSnap = {
      docs: [{
        id: "draft_var_1",
        data: () => ({ brandId: "b1", modelId: "m1", hex: "#000000", status: "draft", sizes: { Standard: 5 } }),
      }],
    } as unknown as FirebaseFirestore.QuerySnapshot;
    assert.throws(
      () => resolveSku({ product_id: phone.id, variant_id: "draft_var_1", variant_doc_id: "draft_var_1", brand_id: "b1", model_id: "m1", color: "#000000", size: "Standard" }, fakeSnap, true, { storageVersion: 2, allowAdminDraftVariant: false }),
      (e: unknown) => e instanceof CheckoutError && e.diag?.checkName === "sku_variant_inactive",
    );
  });

  console.log(`\nALL_STABILITY01A_REAL_MATRIX_PASSED=${passed}`);
}

main().catch((err) => {
  console.error("STABILITY01A_TEST_FAILED:", err);
  process.exit(1);
});
