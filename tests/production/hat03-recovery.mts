import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { editorFrame, faceCoordinates, serializeEditorFace, templateRevision } from "../../src/lib/faceCoordinates";
import { artwork } from "../../src/lib/server/checkoutArt";
import { fitAspectIntegerRect, resizeRectAspectLocked } from "../../kenditasarl-admin/src/lib/coordinateMapping";
import { placementBounds } from "../../src/lib/placementBounds";
import { getPlacementById } from "../../src/lib/printPlacementConfig";
import { productionPlan } from "../../kenditasarl-admin/src/lib/production-plan";
import { validateHatCustomizationReadiness } from "../../kenditasarl-admin/src/lib/hatCalibrationValidation";
import { reviewReceipt, itemFingerprint } from "../../kenditasarl-admin/src/lib/coordinate-review";
import { diagnoseProductionItem } from "../../kenditasarl-admin/src/lib/production-labels";

const dependencies = createRequire(new URL("../firestore/package.json", import.meta.url));
const { chromium } = dependencies("playwright-core");
const { build } = dependencies("esbuild");
const sharp = createRequire(new URL("../../package.json", import.meta.url))("sharp");

test("HAT-03 HOTFIX Tasks 1-5: aspect solver, locked resize, mirrorByMethod, safeMargin vs outputBleed, and readiness gate", async () => {
  // 1. Arithmetic exactness across tricky ratios (no >0.1% drift even on integer pixels)
  for (const [cmW, cmH, desiredW] of [
    [11, 5.5, 458],
    [8, 3, 320],
    [8.01, 3.11, 321],
    [7.97, 3.36, 319],
    [6, 4, 240],
  ]) {
    const ratio = cmW / cmH;
    const solved = fitAspectIntegerRect(desiredW, Math.round(desiredW / ratio), ratio, 1000, 1000, 20);
    const delta = Math.abs(ratio / (solved.width / solved.height) - 1);
    assert.ok(delta <= 0.001, `Aspect solver delta ${delta} > 0.001 for ${cmW}x${cmH}`);
  }

  // 2. Locked resize preserves ratio across vertical (`s`) & corner (`se`) handles without distorting
  const lockedStart = { x: 271, y: 340, width: 440, height: 220 };
  for (const handle of ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const) {
    const res = resizeRectAspectLocked(lockedStart, handle, 24, -18, 1000, 1000, 2.0, 20, 20);
    const err = Math.abs(2.0 / (res.width / res.height) - 1);
    assert.ok(err <= 0.001, `Locked resize handle ${handle} drifted: ${res.width}x${res.height} err=${err}`);
  }

  // 3. placementBounds snaps calibrated Hat rects to preserve <0.1% aspect ratio when scaling
  const b = placementBounds(
    getPlacementById("hat_right_side", "hat")!,
    { calibratedPlacements: { hat_right_side: { x: 225, y: 480, width: 320.5, height: 124.58, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8.01, physicalHeightCm: 3.11 } } },
    "hat",
    "right_shoulder",
    1000,
    1000,
    false,
  );
  assert.ok(Math.abs((8.01 / 3.11) / (b.fabricWidth / b.fabricHeight) - 1) <= 0.001);

  // 4. Readiness gate blocks missing mirror / skewed ratio / outputBleed > 0, passes when all faces valid
  const mkImg = (face: string, extraPa: Record<string, any> = {}) => ({
    id: `img_${face}`,
    url: `https://hat-fixture.invalid/${face}.png`,
    type: "blank" as const,
    face: face as any,
    colorHex: "#ffffff",
    printArea: {
      x: 280, y: 340, width: 440, height: 220, nativeWidth: 1000, nativeHeight: 1000,
      physicalWidthCm: 11, physicalHeightCm: 5.5, targetDPI: 300, printMethod: "DTF",
      bleed: 0, safeMarginMm: 3, outputBleedMm: 0,
      mirrorHorizontal: false, mirrorMode: "NONE" as const,
      mirrorByMethod: { DTF: "NONE" as const, Sublimation: "OUTPUT_HORIZONTAL" as const },
      ...extraPa,
    },
  });

  const validCfg: any = {
    enabled: true,
    garmentType: "hat",
    productType: "hats",
    printStrategy: "customer_choice",
    defaultPrintMethod: "DTF",
    allowedPrintMethods: ["DTF", "Sublimation"],
    allowedPlacements: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
    faces: {
      front: { enabled: true, name: "FRONT", printArea: { id: "front", name: "FRONT", left: 280, top: 340, width: 440, height: 220, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5, targetDPI: 300, printMethod: "DTF", bleed: 0, safeMarginMm: 3, outputBleedMm: 0, mirrorHorizontal: false, mirrorMode: "NONE", mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" } } },
      back: { enabled: true, name: "BACK", printArea: { id: "back", name: "BACK", left: 340, top: 360, width: 320, height: 120, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3, targetDPI: 300, printMethod: "Sublimation", bleed: 0, safeMarginMm: 3, outputBleedMm: 0, mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL", mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" } } },
      right_shoulder: { enabled: true, name: "RIGHT", printArea: { id: "right_shoulder", name: "RIGHT", left: 380, top: 400, width: 240, height: 160, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4, targetDPI: 300, printMethod: "Sublimation", bleed: 0, safeMarginMm: 3, outputBleedMm: 0, mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL", mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" } } },
      left_shoulder: { enabled: true, name: "LEFT", printArea: { id: "left_shoulder", name: "LEFT", left: 380, top: 400, width: 240, height: 160, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4, targetDPI: 300, printMethod: "Sublimation", bleed: 0, safeMarginMm: 3, outputBleedMm: 0, mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL", mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" } } },
    },
  };
  const validImgs = [
    mkImg("front"),
    mkImg("back", { x: 340, y: 360, width: 320, height: 120, physicalWidthCm: 8, physicalHeightCm: 3, printMethod: "Sublimation", mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL" }),
    mkImg("right_shoulder", { x: 380, y: 400, width: 240, height: 160, physicalWidthCm: 6, physicalHeightCm: 4, printMethod: "Sublimation", mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL" }),
    mkImg("left_shoulder", { x: 380, y: 400, width: 240, height: 160, physicalWidthCm: 6, physicalHeightCm: 4, printMethod: "Sublimation", mirrorHorizontal: true, mirrorMode: "OUTPUT_HORIZONTAL" }),
  ];
  assert.equal(validateHatCustomizationReadiness(validCfg, validImgs).ready, true);

  // Missing Sublimation mirror in customer_choice -> MUST fail readiness!
  const missingMirrorImgs = validImgs.map((img, i) =>
    i === 0 ? mkImg("front", { mirrorByMethod: { DTF: "NONE" } }) : img,
  );
  const badMirror = validateHatCustomizationReadiness(validCfg, missingMirrorImgs);
  assert.equal(badMirror.ready, false);
  assert.ok(badMirror.blockingIssues.some((s) => s.includes("Sublimation")));

  // External outputBleedMm > 0 -> MUST fail readiness!
  const badBleedImgs = validImgs.map((img, i) =>
    i === 1 ? mkImg("back", { x: 340, y: 360, width: 320, height: 120, physicalWidthCm: 8, physicalHeightCm: 3, outputBleedMm: 2, bleed: 2 }) : img,
  );
  assert.equal(validateHatCustomizationReadiness(validCfg, badBleedImgs).ready, false);

  // Method-aware mirror flow: Store DTF -> NONE, Store Sublimation -> OUTPUT_HORIZONTAL
  const rev = await templateRevision(validCfg);
  const frame = editorFrame("front", false, 1000, 1000, rev)!;
  assert.equal(faceCoordinates(frame, validCfg, "hat", "hat", ["hat_front_crown"], false, "DTF")?.mirror, "NONE");
  assert.equal(faceCoordinates(frame, validCfg, "hat", "hat", ["hat_front_crown"], false, "Sublimation")?.mirror, "OUTPUT_HORIZONTAL");

  // Legacy uncalibrated snapshot (no mirrorHorizontal/mirrorByMethod/mirrorMode) STILL returns null (never guesses)
  const legacyCfg = structuredClone(validCfg);
  delete legacyCfg.faces.front.printArea.mirrorHorizontal;
  delete legacyCfg.faces.front.printArea.mirrorMode;
  delete legacyCfg.faces.front.printArea.mirrorByMethod;
  assert.equal(faceCoordinates(frame, legacyCfg, "hat", "hat", ["hat_front_crown"], false, "Sublimation")?.mirror, null);
});

test("HAT-03 HOTFIX Tasks 6 & 9: Checkout v2 gates, 1/2/3/4 face exports, mirror applied once, safeMargin non-expanding", async () => {
  const mkPrintArea = (id: string, left: number, top: number, width: number, height: number, cmW: number, cmH: number) => ({
    id, name: id.toUpperCase(), left, top, width, height, nativeWidth: 1000, nativeHeight: 1000,
    physicalWidthCm: cmW, physicalHeightCm: cmH, targetDPI: 300,
    printMethod: "DTF", bleed: 0, safeMarginMm: 3, outputBleedMm: 0,
    mirrorHorizontal: false, mirrorMode: "NONE",
    mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" },
  });

  const product: any = {
    id: "hat-v2",
    category: "hats",
    category_id: "hats",
    is_active: true,
    base_price: 200,
    print_strategy: "customer_choice",
    default_print_method: "DTF",
    images: [],
    customization_config: {
      enabled: true,
      garmentType: "hat",
      productType: "hats",
      printStrategy: "customer_choice",
      defaultPrintMethod: "DTF",
      allowedPrintMethods: ["DTF", "Sublimation"],
      allowedPlacements: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
      calibratedPlacements: {
        hat_front_crown: { placementId: "hat_front_crown", x: 280, y: 340, width: 440, height: 220, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5 },
        hat_back_arch: { placementId: "hat_back_arch", x: 340, y: 360, width: 320, height: 120, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3 },
        hat_right_side: { placementId: "hat_right_side", x: 380, y: 400, width: 240, height: 160, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
        hat_left_side: { placementId: "hat_left_side", x: 380, y: 400, width: 240, height: 160, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
      },
      faces: {
        front: { enabled: true, name: "FRONT", printArea: mkPrintArea("front", 280, 340, 440, 220, 11, 5.5) },
        back: { enabled: true, name: "BACK", printArea: mkPrintArea("back", 340, 360, 320, 120, 8, 3) },
        right_shoulder: { enabled: true, name: "RIGHT", printArea: mkPrintArea("right_shoulder", 380, 400, 240, 160, 6, 4) },
        left_shoulder: { enabled: true, name: "LEFT", printArea: mkPrintArea("left_shoulder", 380, 400, 240, 160, 6, 4) },
      },
    },
  };

  const FACE_INFO = [
    { face: "front", placementId: "hat_front_crown" },
    { face: "back", placementId: "hat_back_arch" },
    { face: "right_shoulder", placementId: "hat_right_side" },
    { face: "left_shoulder", placementId: "hat_left_side" },
  ] as const;

  // Create asymmetric image (left half bright red, right half bright blue) to prove single horizontal mirror cleanly!
  const imgBuf = await sharp({
    create: { width: 400, height: 200, channels: 4, background: { r: 220, g: 30, b: 30, alpha: 1 } },
  })
    .composite([
      {
        input: await sharp({ create: { width: 200, height: 200, channels: 4, background: { r: 20, g: 80, b: 220, alpha: 1 } } }).png().toBuffer(),
        left: 200,
        top: 0,
      },
    ])
    .png()
    .toBuffer();

  const rev = await templateRevision(product.customization_config);

  async function runCheckoutForCount(count: 1 | 2 | 3 | 4, method: "DTF" | "Sublimation") {
    const subset = FACE_INFO.slice(0, count);
    const canvasMap: Record<string, string> = {};
    for (const s of subset) {
      const area = product.customization_config.faces[s.face].printArea;
      const doc = serializeEditorFace(
        {
          objects: [
            {
              type: "image",
              src: "https://hat-fixture.invalid/asym.png",
              originalAssetId: "asym-1",
              width: 400,
              height: 200,
              scaleX: 0.4,
              scaleY: 0.4,
              left: area.left + 20,
              top: area.top + 10,
              assignedPlacementId: s.placementId,
            },
          ],
        },
        { face: s.face, panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 },
        { revision: rev, config: product.customization_config, family: "hat", garment: "hat", selected: subset.map((x) => x.placementId), free: false, method },
      );
      canvasMap[`white:::${s.face}`] = JSON.stringify(doc);
    }

    const { art } = await artwork(
      {
        color: "white",
        print_method: method,
        placement_mode: "standard",
        selected_placement_ids: subset.map((x) => x.placementId),
        canvas_json: JSON.stringify(canvasMap),
        production_snapshot: JSON.stringify({ snapshotVersion: 1, customization_config: product.customization_config }),
      },
      { id: "v_white", hex: "#ffffff", colorName_en: "white", sizes: { Standard: 5 } },
      "white",
      product,
      async (o) => ({ id: "asym-1", url: o.src, price: 0, upload: false }),
    );

    const item = {
      id: `order-line-${count}-${method}`,
      schema_version: 1,
      is_immutable_snapshot: true,
      art_version: rev,
      product_id: product.id,
      design_id: `des-${count}`,
      variant_id: "#ffffff_Standard",
      snapshot_version: 1,
      ...art,
    };
    const plan = productionPlan(item);
    assert.equal(plan.length, count);
    return item;
  }

  // Test Checkout rejects invalid external bleed (> 0) for v2 calibrated product
  const badProd = structuredClone(product);
  badProd.customization_config.faces.front.printArea.outputBleedMm = 3;
  const badRev = await templateRevision(badProd.customization_config);
  const badDoc = serializeEditorFace(
    { objects: [{ type: "rect", left: 300, top: 350, width: 40, height: 40, fill: "red", assignedPlacementId: "hat_front_crown" }] },
    { face: "front", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 },
    { revision: badRev, config: badProd.customization_config, family: "hat", garment: "hat", selected: ["hat_front_crown"], free: false, method: "DTF" },
  );
  await assert.rejects(
    artwork(
      { color: "white", print_method: "DTF", selected_placement_ids: ["hat_front_crown"], canvas_json: JSON.stringify({ "white:::front": JSON.stringify(badDoc) }), production_snapshot: JSON.stringify({ snapshotVersion: 1 }) },
      { id: "v_white", hex: "#ffffff", sizes: { Standard: 5 } },
      "white",
      badProd,
      async () => ({ id: "x", url: "https://hat-fixture.invalid/asym.png", price: 0, upload: false }),
    ),
    /NEEDS_REVIEW/,
  );

  // Run headless Chromium export for 1, 2, 3, and 4 faces AND compare DTF (no mirror) vs Sublimation (single horizontal mirror)!
  const item1 = await runCheckoutForCount(1, "DTF");
  const item2 = await runCheckoutForCount(2, "DTF");
  const item3 = await runCheckoutForCount(3, "DTF");
  const item4Dtf = await runCheckoutForCount(4, "DTF");
  const item4Sub = await runCheckoutForCount(4, "Sublimation");

  const bundle = await build({
    stdin: {
      contents: `
        import { buildPackage } from "./production-job";
        import JSZip from "jszip";
        Object.assign(window, { buildPackage, JSZip });
      `,
      resolveDir: new URL("../../kenditasarl-admin/src/lib/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    },
    bundle: true,
    write: false,
    platform: "browser",
  });

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await page.route("https://hat-fixture.invalid/", (r) => r.fulfill({ contentType: "text/html", body: "<html></html>" }));
    await page.route("https://hat-fixture.invalid/asym.png", (r) =>
      r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: imgBuf }),
    );
    await page.goto("https://hat-fixture.invalid/");
    await page.addScriptTag({ content: "window.__name = (fn) => fn;" });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });

    const res = await page.evaluate(async ({ items }) => {
      const w = window as any;
      const summarize = async (item: any) => {
        const { zip, files } = await w.buildPackage("ORD-SYN-HAT", item);
        const archive = await w.JSZip.loadAsync(await zip.arrayBuffer());
        const manifest = JSON.parse(await archive.file("production-info.json").async("string"));
        // Decode front PNG to base64 and check transparent corner pixel
        const frontFile = files[0];
        const bmp = await createImageBitmap(frontFile.blob);
        const canvas = document.createElement("canvas");
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(bmp, 0, 0);
        const cornerAlpha = ctx.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3];
        bmp.close();
        const bytes = new Uint8Array(await frontFile.blob.arrayBuffer());
        let b64 = "";
        for (let i = 0; i < bytes.length; i += 16384) b64 += String.fromCharCode(...bytes.subarray(i, i + 16384));
        return {
          count: files.length,
          keys: files.map((f: any) => f.key),
          manifestFiles: manifest.files.map((m: any) => ({
            pixelWidth: m.pixelWidth, pixelHeight: m.pixelHeight, safeMarginMm: m.safeMarginMm, outputBleedMm: m.outputBleedMm, mirror: m.coordinates.mirror,
          })),
          cornerAlpha,
          frontPngB64: btoa(b64),
        };
      };
      return {
        c1: await summarize(items[0]),
        c2: await summarize(items[1]),
        c3: await summarize(items[2]),
        c4Dtf: await summarize(items[3]),
        c4Sub: await summarize(items[4]),
      };
    }, { items: [item1, item2, item3, item4Dtf, item4Sub] });

    assert.equal(res.c1.count, 1);
    assert.equal(res.c2.count, 2);
    assert.equal(res.c3.count, 3);
    assert.equal(res.c4Dtf.count, 4);
    assert.equal(res.c4Sub.count, 4);

    // SafeMargin=3mm does NOT expand PNG past 11x5.5cm @ 300 DPI = 1299x650px, and mockup background excluded (corner alpha=0)
    assert.equal(res.c1.manifestFiles[0].pixelWidth, 1299);
    assert.equal(res.c1.manifestFiles[0].pixelHeight, 650);
    assert.equal(res.c1.manifestFiles[0].safeMarginMm, 3);
    assert.equal(res.c1.manifestFiles[0].outputBleedMm, 0);
    assert.equal(res.c1.cornerAlpha, 0);

    // Sublimation mirrored horizontally ONCE === exact pixel flop of DTF unmirrored PNG!
    const dtfBuf = Buffer.from(res.c4Dtf.frontPngB64, "base64");
    const subBuf = Buffer.from(res.c4Sub.frontPngB64, "base64");
    const floppedDtfRaw = await sharp(dtfBuf).flop().ensureAlpha().raw().toBuffer();
    const subRaw = await sharp(subBuf).ensureAlpha().raw().toBuffer();
    assert.deepEqual(floppedDtfRaw, subRaw, "OUTPUT_HORIZONTAL must mirror output exactly once relative to NONE");
  } finally {
    await browser.close();
  }
});

test("HAT-03 HOTFIX Task 7: coordinate-review recovery receipt protects original snapshot while enabling audited release", async () => {
  const area = {
    id: "back", name: "BACK", left: 340, top: 395, width: 320, height: 120,
    nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3,
    targetDPI: 300, printMethod: "Sublimation", bleed: 3,
  };
  const cfg: any = {
    garmentType: "hat",
    calibratedPlacements: {
      hat_back_arch: { x: 340, y: 395, width: 320, height: 120, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3 },
    },
    faces: { back: { enabled: true, printArea: area } },
  };
  const rev = await templateRevision(cfg);
  const frame = editorFrame("back", false, 1000, 1000, rev)!;
  const origCoords = faceCoordinates(frame, cfg, "hat", "hat", ["hat_back_arch"], false, "Sublimation")!;
  assert.equal(origCoords.mirror, null);

  const legacyItem: any = {
    id: "legacy-line-1",
    schema_version: 1,
    is_immutable_snapshot: true,
    art_version: rev,
    product_id: "81b769e8-e80e-427b-90ad-66835d2dfb30",
    variant_id: "#ffffff_Standard",
    selected_placement_ids: ["hat_back_arch"],
    canvas_json: JSON.stringify({
      back: JSON.stringify({
        width: 1000, height: 1000, coordinates: origCoords,
        objects: [{ type: "rect", left: 360, top: 410, width: 40, height: 40, fill: "red", assignedPlacementId: "hat_back_arch" }],
      }),
    }),
    production_snapshot: JSON.stringify({ customization_config: cfg, coordinateFaces: { back: origCoords } }),
  };

  // Unreviewed item stays strictly blocked + diagnostic reports safe recovery proposal
  assert.throws(() => productionPlan(legacyItem), /CALIBRATION/);
  const diags = diagnoseProductionItem(legacyItem, "ar");
  assert.equal(diags[0].legacyBleedMm, 3);
  assert.equal(diags[0].mirror, null);

  // Legacy coordinate-review WITHOUT recoveryMode rejects schema_version 1 coordinates (documenting exact limitation)
  const fp = await itemFingerprint(legacyItem);
  const approvedCoords = { ...origCoords, mirror: "NONE" };
  assert.throws(() =>
    reviewReceipt(legacyItem, {
      face: "back", fingerprint: fp, coordinates: approvedCoords,
      evidence: "Legacy review without recoveryMode", evidenceDigest: "a".repeat(64),
    }, fp, "admin@test", "now"),
    /NEEDS_REVIEW/,
  );

  // With explicit calibration_recovery receipt bound to fingerprint, productionPlan succeeds WITHOUT modifying original item!
  const receipt = reviewReceipt(legacyItem, {
    face: "back",
    fingerprint: fp,
    recoveryMode: "calibration_recovery",
    coordinates: approvedCoords,
    recovery: {
      recoveryMode: "calibration_recovery",
      originalSnapshot: { bleed: 3, mirror: null },
      approvedCoordinates: approvedCoords,
      approvedMirror: "NONE",
      bleedInterpretation: { legacyBleedMm: 3, safeMarginMm: 3, outputBleedMm: 0 },
      geometryDeltaPct: 0,
      artworkImpact: { clipPx: 0 },
    },
    evidence: "Admin verified back arch 8x3cm mirror=NONE and legacy bleed=3mm as safeMarginMm",
    evidenceDigest: "b".repeat(64),
  }, fp, "admin@test", "now");

  const recoveredPlan = productionPlan(legacyItem, { back: receipt.coordinates }, { back: receipt.recovery });
  assert.equal(recoveredPlan.length, 1);
  assert.equal(recoveredPlan[0].reviewed, true);
  assert.equal(recoveredPlan[0].mirror, false);
  assert.equal(recoveredPlan[0].config.safeMarginMm, 3);
  assert.equal(recoveredPlan[0].config.outputBleedMm, 0);
});
