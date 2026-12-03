import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  editorFrame,
  faceCoordinates,
  serializeEditorFace,
  templateRevision,
} from "../../src/lib/faceCoordinates";
import { artwork, digest } from "../../src/lib/server/checkoutArt";
import {
  HAT_FACE_TO_PLACEMENT as STORE_HAT_MAP,
  getHatFaceForPlacement,
  getHatPlacementForFace,
} from "../../src/lib/printPlacementConfig";
import { HAT_FACE_TO_PLACEMENT as ADMIN_HAT_MAP } from "../../kenditasarl-admin/src/lib/printPlacementConfig";
import { productionPlan } from "../../kenditasarl-admin/src/lib/production-plan";
import { diagnoseProductionItem } from "../../kenditasarl-admin/src/lib/production-labels";
import {
  frozenTemplateRevision,
  itemFingerprint,
  reviewReceipt,
  sha256,
} from "../../kenditasarl-admin/src/lib/coordinate-review";

const dependencies = createRequire(new URL("../firestore/package.json", import.meta.url));
const { chromium } = dependencies("playwright-core");
const { build } = dependencies("esbuild");
const sharp = createRequire(new URL("../../package.json", import.meta.url))("sharp");

function makeBaseballCapProduct() {
  const mkPa = (
    face: string,
    placementId: string,
    left: number,
    top: number,
    width: number,
    height: number,
    physicalWidthCm: number,
    physicalHeightCm: number,
  ) => ({
    id: face,
    name: face.toUpperCase(),
    placementId,
    left,
    top,
    width,
    height,
    nativeWidth: 1000,
    nativeHeight: 1000,
    physicalWidthCm,
    physicalHeightCm,
    targetDPI: 300,
    printMethod: "Sublimation",
    bleed: 0,
    safeMarginMm: 3,
    outputBleedMm: 0,
    mirrorHorizontal: false,
    mirrorMode: "NONE",
    mirrorByMethod: { DTF: "NONE", Sublimation: "NONE" },
  });

  const frontPa = mkPa("front", "hat_front_crown", 273, 379, 454, 227, 11, 5.5);
  const backPa = mkPa("back", "hat_back_arch", 338.39, 406.69, 320, 120, 8, 3);
  const rightPa = mkPa("right_shoulder", "hat_right_side", 206.37, 495.96, 322, 125, 8.01, 3.11);
  const leftPa = mkPa("left_shoulder", "hat_left_side", 516.49, 508.67, 325, 137, 7.97, 3.36);

  return {
    id: "81b769e8-e80e-427b-90ad-66835d2dfb30",
    category: "hats",
    print_strategy: "customer_choice",
    default_print_method: "Sublimation",
    images: [
      { id: "img_front", type: "blank", face: "front", colorHex: "#ffffff", url: "https://hat-fixture.invalid/front.png" },
      { id: "img_back", type: "blank", face: "back", colorHex: "#ffffff", url: "https://hat-fixture.invalid/back.png" },
      { id: "img_right", type: "blank", face: "right_shoulder", colorHex: "#ffffff", url: "https://hat-fixture.invalid/right.png" },
      { id: "img_left", type: "blank", face: "left_shoulder", colorHex: "#ffffff", url: "https://hat-fixture.invalid/left.png" },
    ],
    customization_config: {
      enabled: true,
      garmentType: "hat",
      productType: "hats",
      printStrategy: "customer_choice",
      defaultPrintMethod: "Sublimation",
      allowedPrintMethods: ["DTF", "Sublimation"],
      allowedPlacements: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
      defaultPlacementId: "hat_front_crown",
      calibratedPlacements: {
        hat_front_crown: { placementId: "hat_front_crown", x: 273, y: 379, width: 454, height: 227, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5, offsetFromCollarCm: 0 },
        hat_back_arch: { placementId: "hat_back_arch", x: 338.39, y: 406.69, width: 320, height: 120, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3, offsetFromCollarCm: 0 },
        hat_right_side: { placementId: "hat_right_side", x: 206.37, y: 495.96, width: 322, height: 125, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8.01, physicalHeightCm: 3.11, offsetFromCollarCm: 0 },
        hat_left_side: { placementId: "hat_left_side", x: 516.49, y: 508.67, width: 325, height: 137, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 7.97, physicalHeightCm: 3.36, offsetFromCollarCm: 0 },
      },
      faces: {
        front: { name: "FRONT", enabled: true, printArea: frontPa },
        back: { name: "BACK", enabled: true, printArea: backPa },
        right_shoulder: { name: "RIGHT_SHOULDER", enabled: true, printArea: rightPa },
        left_shoulder: { name: "LEFT_SHOULDER", enabled: true, printArea: leftPa },
      },
    },
  };
}

test("Task 4: Unified hat face-to-placement mappings are identical in Store and Admin", () => {
  assert.deepEqual(STORE_HAT_MAP, ADMIN_HAT_MAP);
  assert.deepEqual(STORE_HAT_MAP, {
    front: "hat_front_crown",
    back: "hat_back_arch",
    right_shoulder: "hat_right_side",
    left_shoulder: "hat_left_side",
  });
  assert.equal(getHatPlacementForFace("front"), "hat_front_crown");
  assert.equal(getHatPlacementForFace("left"), "hat_left_side");
  assert.equal(getHatPlacementForFace("right_sleeve"), "hat_right_side");
  assert.equal(getHatFaceForPlacement("hat_left_side"), "left_shoulder");
});

test("Task 5 & 8: Checkout strictly enforces complete coordinateFaces on all printable faces and skips empty preview-only faces", async () => {
  const product = makeBaseballCapProduct();
  const rev = await templateRevision(product.customization_config);
  const variant = { id: "v_white", hex: "#ffffff", colorName_en: "white", sizes: { Standard: 10 } };
  const resolveAsset = async (o: any) => ({ id: "art-1", url: o.src, price: 0, upload: false });

  const makeFaceDoc = (face: string, placementId: string, withObjects = true) => {
    const area = (product.customization_config.faces as any)[face].printArea;
    return serializeEditorFace(
      {
        objects: withObjects
          ? [
              {
                type: "image",
                src: "https://hat-fixture.invalid/asym.png",
                originalAssetId: "art-1",
                width: 200,
                height: 100,
                scaleX: 0.5,
                scaleY: 0.5,
                left: area.left + 20,
                top: area.top + 10,
                assignedPlacementId: placementId,
              },
            ]
          : [],
      },
      { face, panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 },
      {
        revision: rev,
        config: product.customization_config,
        family: "hat",
        garment: "hats",
        selected: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
        free: false,
        method: "Sublimation",
      },
    );
  };

  // 1. Valid 4-face cap passes Checkout with all 4 coordinateFaces intact
  const fullCanvas = {
    "#ffffff:::front": JSON.stringify(makeFaceDoc("front", "hat_front_crown")),
    "#ffffff:::back": JSON.stringify(makeFaceDoc("back", "hat_back_arch")),
    "#ffffff:::right_shoulder": JSON.stringify(makeFaceDoc("right_shoulder", "hat_right_side")),
    "#ffffff:::left_shoulder": JSON.stringify(makeFaceDoc("left_shoulder", "hat_left_side")),
  };
  const validDesign = {
    color: "#ffffff",
    print_method: "Sublimation",
    placement_mode: "standard",
    selected_placement_ids: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
    canvas_json: JSON.stringify(fullCanvas),
    production_snapshot: JSON.stringify({ snapshotVersion: 1, customization_config: product.customization_config }),
  };

  const { art } = await artwork(validDesign, variant, "#ffffff", product, resolveAsset);
  const snap = JSON.parse(art.production_snapshot);
  assert.deepEqual(Object.keys(snap.coordinateFaces).sort(), ["back", "front", "left_shoulder", "right_shoulder"]);

  // Save & Reopen: re-running artwork() on frozen art or saved design reproduces identical coordinateFaces & passes productionPlan
  const orderItem = {
    id: "ord-new-4face",
    schema_version: 1,
    is_immutable_snapshot: true,
    art_version: digest(art),
    product_id: product.id,
    design_id: "des-new-4face",
    variant_id: "#ffffff_Standard",
    snapshot_version: 1,
    ...art,
  };
  const plan = productionPlan(orderItem);
  assert.equal(plan.length, 4);
  assert.equal(diagnoseProductionItem(orderItem, "ar").every((d) => d.status === "READY"), true);

  // 2. Empty/preview-only face alongside 2 designed faces produces ONLY 2 printable faces (never forces empty files)
  const partialCanvas = {
    "#ffffff:::front": JSON.stringify(makeFaceDoc("front", "hat_front_crown", true)),
    "#ffffff:::back": JSON.stringify(makeFaceDoc("back", "hat_back_arch", true)),
    "#ffffff:::left_shoulder": JSON.stringify(makeFaceDoc("left_shoulder", "hat_left_side", false)),
  };
  const partialArt = await artwork(
    {
      ...validDesign,
      selected_placement_ids: ["hat_front_crown", "hat_back_arch"],
      canvas_json: JSON.stringify(partialCanvas),
    },
    variant,
    "#ffffff",
    product,
    resolveAsset,
  );
  const partialSnap = JSON.parse(partialArt.art.production_snapshot);
  assert.deepEqual(Object.keys(partialSnap.coordinateFaces).sort(), ["back", "front"]);

  // 3. Reproducing ORD-1086 failure: missing `coordinates` on `front` MUST FAIL BEFORE order creation!
  const ord1086BrokenDoc = JSON.parse(fullCanvas["#ffffff:::front"]);
  delete ord1086BrokenDoc.coordinates;
  await assert.rejects(
    artwork(
      {
        ...validDesign,
        canvas_json: JSON.stringify({
          ...fullCanvas,
          "#ffffff:::front": JSON.stringify(ord1086BrokenDoc),
        }),
      },
      variant,
      "#ffffff",
      product,
      resolveAsset,
    ),
    (err: any) => err?.message === "NEEDS_REVIEW" && err?.status === 409,
  );

  // 4. Stale saved design after Admin recalibration MUST FAIL Checkout BEFORE order creation!
  const recalibratedProduct = structuredClone(product);
  recalibratedProduct.customization_config.faces.front.printArea.safeMarginMm = 4;
  await assert.rejects(
    artwork(validDesign, variant, "#ffffff", recalibratedProduct, resolveAsset),
    (err: any) => err?.message === "NEEDS_REVIEW" && err?.status === 409,
  );

  // 5. Mismatched printMethod inside inactive face coordinates MUST FAIL Checkout
  const wrongMethodFront = JSON.parse(fullCanvas["#ffffff:::front"]);
  wrongMethodFront.coordinates.printMethod = "DTF";
  await assert.rejects(
    artwork(
      {
        ...validDesign,
        canvas_json: JSON.stringify({
          ...fullCanvas,
          "#ffffff:::front": JSON.stringify(wrongMethodFront),
        }),
      },
      variant,
      "#ffffff",
      product,
      resolveAsset,
    ),
    (err: any) => err?.message === "NEEDS_REVIEW" && err?.status === 409,
  );
});

test("Task 7, 8 & 9: ORD-1086 diagnostics distinguish snapshot calibration vs missing coordinateFaces, unset vs zero fields, and audited recovery + Chromium ZIP export", async () => {
  const product = makeBaseballCapProduct();
  const rev = await templateRevision(product.customization_config);

  const mkObj = (face: string, placementId: string) => {
    const area = (product.customization_config.faces as any)[face].printArea;
    return {
      type: "image",
      src: "https://hat-fixture.invalid/asym.png",
      originalAssetId: "art-1",
      width: 200,
      height: 100,
      scaleX: 0.5,
      scaleY: 0.5,
      left: area.left + 20,
      top: area.top + 10,
      assignedPlacementId: placementId,
    };
  };

  const makeTrustedCoords = (face: string) =>
    faceCoordinates(
      editorFrame(face, false, 1000, 1000, rev)!,
      product.customization_config,
      "hat",
      "hats",
      ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
      false,
      "Sublimation",
    )!;

  // Exact structural replica of ORD-1086 (front & left_shoulder missing coordinateFaces & doc.coordinates, printAreas present)
  const ord1086Replica: Record<string, any> = {
    id: "6b1g3KpgDxL99VJEtPBe",
    product_id: product.id,
    variant_id: "#ffffff_Standard",
    print_method: "Sublimation",
    placement_mode: "standard",
    selected_placement_ids: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
    schema_version: 1,
    snapshot_version: 1,
    is_immutable_snapshot: true,
    art_version: "c09e274f82e6a7031986a345a3da5a468c825aa40cb0bf30cf3fc85d87d1c309",
    canvas_json: JSON.stringify({
      left_shoulder: JSON.stringify({ width: 1000, height: 1000, objects: [mkObj("left_shoulder", "hat_left_side")] }),
      front: JSON.stringify({ width: 1000, height: 1000, objects: [mkObj("front", "hat_front_crown")] }),
      back: JSON.stringify({ width: 1000, height: 1000, coordinates: makeTrustedCoords("back"), objects: [mkObj("back", "hat_back_arch")] }),
      right_shoulder: JSON.stringify({ width: 1000, height: 1000, coordinates: makeTrustedCoords("right_shoulder"), objects: [mkObj("right_shoulder", "hat_right_side")] }),
    }),
    production_snapshot: JSON.stringify({
      snapshotVersion: 1,
      editorVersion: 1,
      customization_config: product.customization_config,
      printAreas: Object.fromEntries(
        Object.entries(product.customization_config.faces).map(([k, v]: [string, any]) => [k, v.printArea]),
      ),
      coordinateFaces: {
        back: makeTrustedCoords("back"),
        right_shoulder: makeTrustedCoords("right_shoulder"),
      },
      selectedPlacementIds: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
    }),
  };

  // Before Admin review: productionPlan strictly blocks ORD-1086 replica with NEEDS_REVIEW
  assert.throws(() => productionPlan(ord1086Replica), /NEEDS_REVIEW/);

  // Diagnostics MUST preserve printAreas Safe=3mm, OutBleed=0mm, expectedMirror="NONE", and propose deterministic recovery
  const diags = diagnoseProductionItem(ord1086Replica, "ar");
  const frontD = diags.find((d) => d.face === "front")!;
  const leftD = diags.find((d) => d.face === "left_shoulder")!;
  const backD = diags.find((d) => d.face === "back")!;
  assert.equal(backD.status, "READY");
  assert.equal(frontD.status, "NEEDS_REVIEW");
  assert.equal(leftD.status, "NEEDS_REVIEW");
  assert.equal(frontD.safeMarginMm, 3);
  assert.equal(frontD.outputBleedMm, 0);
  assert.equal(frontD.safeMarginUnset, false);
  assert.equal(frontD.outputBleedUnset, false);
  assert.equal(frontD.expectedMirror, "NONE");
  assert.ok(frontD.issues.some((i) => i.code === "NEEDS_REVIEW" && i.message.includes("printAreas")));
  assert.ok(frontD.recoveryPreview?.proposedCoordinates);
  assert.ok(leftD.recoveryPreview?.proposedCoordinates);

  // Unset Safe Margin / Output Bleed / Mirror MUST report Unset flags rather than masking missing values as 0mm
  const unsetSnap = JSON.parse(ord1086Replica.production_snapshot);
  delete unsetSnap.customization_config.faces.front.printArea.safeMarginMm;
  delete unsetSnap.customization_config.faces.front.printArea.outputBleedMm;
  delete unsetSnap.customization_config.faces.front.printArea.bleed;
  delete unsetSnap.customization_config.faces.front.printArea.mirrorMode;
  delete unsetSnap.customization_config.faces.front.printArea.mirrorByMethod;
  delete unsetSnap.customization_config.faces.front.printArea.mirrorHorizontal;
  unsetSnap.printAreas.front = unsetSnap.customization_config.faces.front.printArea;
  const unsetDiag = diagnoseProductionItem(
    { ...ord1086Replica, production_snapshot: JSON.stringify(unsetSnap) },
    "en",
  ).find((d) => d.face === "front")!;
  assert.equal(unsetDiag.safeMarginUnset, true);
  assert.equal(unsetDiag.outputBleedUnset, true);
  assert.equal(unsetDiag.expectedMirror, null);

  // Audited reviewReceipt recovery for front + left_shoulder enables 4-face productionPlan WITHOUT mutating ord1086Replica!
  const beforeJson = JSON.stringify(ord1086Replica);
  const fp = await itemFingerprint(ord1086Replica);
  const revFromCfg = await frozenTemplateRevision(product.customization_config);
  const reviewedFaces: Record<string, any> = {};
  for (const fd of [frontD, leftD]) {
    const proposed = structuredClone(fd.recoveryPreview!.proposedCoordinates!);
    if (!proposed.frame.templateRevision) proposed.frame.templateRevision = revFromCfg;
    const receipt = reviewReceipt(
      ord1086Replica,
      {
        face: fd.face,
        fingerprint: fp,
        coordinates: proposed,
        evidence: `Verified ${fd.face} coordinate ref from immutable ORD-1086 printAreas`,
        evidenceDigest: "c".repeat(64),
      },
      fp,
      "admin@kendintasarl",
      "2026-11-26T12:00:00Z",
    );
    reviewedFaces[fd.face] = receipt.coordinates;
  }
  assert.equal(JSON.stringify(ord1086Replica), beforeJson, "Original order item must never be mutated");
  assert.equal(productionPlan(ord1086Replica, reviewedFaces).length, 4);

  // Actual Chromium PNG & ZIP build for BOTH new checkout 4-face item AND reviewed ORD-1086 replica!
  const imgBuf = await sharp({
    create: { width: 200, height: 100, channels: 4, background: { r: 210, g: 40, b: 40, alpha: 1 } },
  }).png().toBuffer();

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await page.route(/^https?:/, (r: any) => r.abort());
    await page.route("https://hat-fixture.invalid/", (r: any) => r.fulfill({ contentType: "text/html", body: "<html></html>" }));
    await page.route("https://hat-fixture.invalid/asym.png", (r: any) =>
      r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: imgBuf }),
    );
    await page.goto("https://hat-fixture.invalid/");

    const bundle = await build({
      stdin: {
        contents: `
          import { buildPackage } from "./production-job";
          import JSZip from "jszip";
          Object.assign(window, { buildPackage, JSZip });
        `,
        resolveDir: fileURLToPath(new URL("../../kenditasarl-admin/src/lib/", import.meta.url)),
      },
      bundle: true,
      write: false,
      platform: "browser",
    });
    await page.addScriptTag({ content: "window.__name = (fn) => fn;" });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });

    // Prepare new clean 4-face item from real Checkout artwork()
    const cleanRes = await artwork(
      {
        color: "#ffffff",
        print_method: "Sublimation",
        placement_mode: "standard",
        selected_placement_ids: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"],
        canvas_json: JSON.stringify({
          "#ffffff:::front": JSON.stringify(serializeEditorFace({ objects: [mkObj("front", "hat_front_crown")] }, { face: "front", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 }, { revision: rev, config: product.customization_config, family: "hat", garment: "hats", selected: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"], free: false, method: "Sublimation" })),
          "#ffffff:::back": JSON.stringify(serializeEditorFace({ objects: [mkObj("back", "hat_back_arch")] }, { face: "back", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 }, { revision: rev, config: product.customization_config, family: "hat", garment: "hats", selected: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"], free: false, method: "Sublimation" })),
          "#ffffff:::right_shoulder": JSON.stringify(serializeEditorFace({ objects: [mkObj("right_shoulder", "hat_right_side")] }, { face: "right_shoulder", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 }, { revision: rev, config: product.customization_config, family: "hat", garment: "hats", selected: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"], free: false, method: "Sublimation" })),
          "#ffffff:::left_shoulder": JSON.stringify(serializeEditorFace({ objects: [mkObj("left_shoulder", "hat_left_side")] }, { face: "left_shoulder", panorama: false, nativeWidth: 1000, nativeHeight: 1000, canvasWidth: 1000, canvasHeight: 1000 }, { revision: rev, config: product.customization_config, family: "hat", garment: "hats", selected: ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"], free: false, method: "Sublimation" })),
        }),
        production_snapshot: JSON.stringify({ snapshotVersion: 1, customization_config: product.customization_config }),
      },
      { id: "v_white", hex: "#ffffff", colorName_en: "white", sizes: { Standard: 10 } },
      "#ffffff",
      product,
      async (o: any) => ({ id: "art-1", url: o.src, price: 0, upload: false }),
    );
    const cleanItem = {
      id: "clean-item-1",
      schema_version: 1,
      is_immutable_snapshot: true,
      art_version: digest(cleanRes.art),
      product_id: product.id,
      design_id: "clean-design-1",
      variant_id: "#ffffff_Standard",
      snapshot_version: 1,
      ...cleanRes.art,
    };

    const reviewBundle = {
      order: "ORD-1086-REV",
      line: ord1086Replica.id,
      fingerprint: fp,
      faces: reviewedFaces,
      refs: Object.fromEntries(
        await Promise.all(
          Object.keys(reviewedFaces).map(async (f) => [
            f,
            await sha256(JSON.stringify(["ORD-1086-REV", ord1086Replica.id, fp, f])),
          ]),
        ),
      ),
    };
    const out = await page.evaluate(async ({ cleanItem, ord1086Replica, reviewBundle }: any) => {
      const w = window as any;
      const runPkg = async (id: string, item: any, revBundle?: any) => {
        const { zip, files } = await w.buildPackage(id, item, revBundle);
        const z = await w.JSZip.loadAsync(await zip.arrayBuffer());
        const m = JSON.parse(await z.file("production-info.json").async("string"));
        return {
          fileCount: files.length,
          faces: files.map((f: any) => f.face).sort(),
          zipEntries: Object.keys(z.files).sort(),
          manifestFaces: m.files.map((x: any) => ({
            face: x.face,
            w: x.pixelWidth,
            h: x.pixelHeight,
            dpi: x.coordinates?.targetDPI,
            safeMarginMm: x.safeMarginMm,
            outputBleedMm: x.outputBleedMm,
            mirror: x.coordinates?.mirror,
          })),
        };
      };
      return {
        clean: await runPkg("ORD-CLEAN", cleanItem),
        recovered1086: await runPkg("ORD-1086-REV", ord1086Replica, reviewBundle),
      };
    }, { cleanItem, ord1086Replica, reviewBundle });

    assert.equal(out.clean.fileCount, 4);
    assert.deepEqual(out.clean.faces, ["back", "front", "left_shoulder", "right_shoulder"]);
    assert.equal(out.recovered1086.fileCount, 4);
    assert.deepEqual(out.recovered1086.faces, ["back", "front", "left_shoulder", "right_shoulder"]);
    for (const mf of [...out.clean.manifestFaces, ...out.recovered1086.manifestFaces]) {
      assert.equal(mf.dpi, 300);
      assert.equal(mf.safeMarginMm, 3);
      assert.equal(mf.outputBleedMm, 0);
      assert.equal(mf.mirror, "NONE");
    }
  } finally {
    await browser.close();
  }
});
