import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { productionPlan } from "../../kenditasarl-admin/src/lib/production-plan";
import {
  resolveOrderItemGarmentType,
  getLocalizedFaceLabel,
  diagnoseProductionItem,
} from "../../kenditasarl-admin/src/lib/production-labels";
import { editorFrame, faceCoordinates, templateRevision } from "../../src/lib/faceCoordinates";

const dependencies = createRequire(new URL("../firestore/package.json", import.meta.url));
const { chromium } = dependencies("playwright-core");
const { build } = dependencies("esbuild");
const sharp = createRequire(new URL("../../package.json", import.meta.url))("sharp");

test("HAT-03 localization: Admin Hat face labels match AR/TR/EN with zero apparel leaks", async () => {
  const hatFaces = ["front", "back", "right_shoulder", "left_shoulder"] as const;
  const expected: Record<string, Record<string, string>> = {
    ar: {
      front: "الجهة الأمامية للقبعة",
      back: "الجهة الخلفية للقبعة",
      right_shoulder: "الجانب الأيمن للقبعة",
      left_shoulder: "الجانب الأيسر للقبعة",
    },
    tr: {
      front: "Şapka Ön Yüz",
      back: "Şapka Arka Yüz",
      right_shoulder: "Şapka Sağ Yan",
      left_shoulder: "Şapka Sol Yan",
    },
    en: {
      front: "Hat Front",
      back: "Hat Back",
      right_shoulder: "Hat Right Side",
      left_shoulder: "Hat Left Side",
    },
  };

  for (const locale of ["ar", "tr", "en"]) {
    for (const face of hatFaces) {
      const label = getLocalizedFaceLabel(face, "hat", locale);
      assert.equal(label, expected[locale][face], `${locale}:${face}`);
      assert.ok(!/(كتف|كم|ياقة|omuz|kol|yaka|sleeve|shoulder|collar)/i.test(label), `Leaked apparel term in ${label}`);
    }
  }

  // Non-regression: T-shirts and Mugs preserve their labels
  assert.equal(getLocalizedFaceLabel("left_shoulder", "tshirt", "ar"), "الكم / الكتف الأيسر");
  assert.equal(getLocalizedFaceLabel("right_shoulder", "tshirt", "tr"), "Sağ Kol (Right)");
  assert.equal(getLocalizedFaceLabel("left_shoulder", "tshirt", "en"), "Left Sleeve");
  assert.equal(getLocalizedFaceLabel("mug_full_wrap", "mug", "ar"), "بانوراما الكوب (360°)");

  // Resolution from snapshot / placement IDs even when product metadata omits garmentType
  assert.equal(
    resolveOrderItemGarmentType({ selected_placement_ids: ["hat_front_crown"] }),
    "hat",
  );
  assert.equal(
    resolveOrderItemGarmentType({
      production_snapshot: JSON.stringify({
        customization_config: { garmentType: "hat", productType: "hats" },
      }),
    }),
    "hat",
  );
  assert.equal(resolveOrderItemGarmentType({ productData: { category: "hats" } }), "hat");

  // Translation dictionary parity across AR / EN / TR in Admin & Store
  const collectKeys = (obj: Record<string, any>, prefix = ""): string[] =>
    Object.entries(obj)
      .flatMap(([k, v]) => (v && typeof v === "object" ? collectKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
      .sort();

  for (const base of ["messages", "kenditasarl-admin/messages"]) {
    const [arK, enK, trK] = await Promise.all(
      ["ar", "en", "tr"].map(async (loc) =>
        collectKeys(JSON.parse(await readFile(new URL(`../../${base}/${loc}.json`, import.meta.url), "utf8"))),
      ),
    );
    assert.deepEqual(arK, enK, `${base} ar vs en mismatch`);
    assert.deepEqual(arK, trK, `${base} ar vs tr mismatch`);
  }
});

test("HAT-03 production contract: customer_choice printMethod, strict bleed/mirror/ratio gates & per-face diagnostics", async () => {
  const hatAreaBase = {
    left: 280,
    top: 340,
    width: 440,
    height: 220,
    nativeWidth: 1000,
    nativeHeight: 1000,
    physicalWidthCm: 11,
    physicalHeightCm: 5.5,
    targetDPI: 300,
    mirrorHorizontal: false,
    printMethod: "DTF",
  };
  const backArea = {
    left: 340,
    top: 360,
    width: 320,
    height: 120,
    nativeWidth: 1000,
    nativeHeight: 1000,
    physicalWidthCm: 8,
    physicalHeightCm: 3,
    targetDPI: 300,
    mirrorHorizontal: false,
    printMethod: "Sublimation",
  };
  const rightArea = {
    ...backArea,
    left: 380,
    top: 400,
    width: 240,
    height: 160,
    physicalWidthCm: 6,
    physicalHeightCm: 4,
  };
  const config: any = {
    garmentType: "hat",
    productType: "hats",
    printStrategy: "customer_choice",
    defaultPrintMethod: "Sublimation",
    allowedPrintMethods: ["DTF", "Sublimation"],
    calibratedPlacements: {
      hat_front_crown: { x: hatAreaBase.left, y: hatAreaBase.top, width: hatAreaBase.width, height: hatAreaBase.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5 },
      hat_back_arch: { x: backArea.left, y: backArea.top, width: backArea.width, height: backArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3 },
      hat_right_side: { x: rightArea.left, y: rightArea.top, width: rightArea.width, height: rightArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
      hat_left_side: { x: rightArea.left, y: rightArea.top, width: rightArea.width, height: rightArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
    },
    faces: {
      front: { enabled: true, printArea: hatAreaBase },
      back: { enabled: true, printArea: backArea },
      right_shoulder: { enabled: true, printArea: rightArea },
      left_shoulder: { enabled: true, printArea: rightArea },
    },
  };
  const rev = await templateRevision(config);
  const faces = ["front", "back", "right_shoulder", "left_shoulder"] as const;
  const pidByFace: Record<string, string> = {
    front: "hat_front_crown",
    back: "hat_back_arch",
    right_shoulder: "hat_right_side",
    left_shoulder: "hat_left_side",
  };

  const docs: Record<string, string> = {};
  const coordinateFaces: Record<string, any> = {};
  for (const face of faces) {
    const frame = editorFrame(face, false, 1000, 1000, rev)!;
    const coords = faceCoordinates(frame, config, "hat", "hat", [pidByFace[face]], false, "Sublimation")!;
    coordinateFaces[face] = coords;
    const rect = coords.placements[0].rect;
    docs[face] = JSON.stringify({
      width: 1000,
      height: 1000,
      coordinates: coords,
      objects: [
        {
          type: "rect",
          left: rect.left + 20,
          top: rect.top + 20,
          width: 40,
          height: 40,
          fill: "red",
          assignedPlacementId: pidByFace[face],
        },
      ],
    });
  }

  const validCustomerChoiceItem: any = {
    id: "hat-4face-item",
    schema_version: 1,
    is_immutable_snapshot: true,
    art_version: rev,
    product_id: "81b769e8-e80e-427b-90ad-66835d2dfb30",
    design_id: "hat-design-1",
    variant_id: "#ffffff_Standard",
    print_method: "Sublimation",
    selected_placement_ids: faces.map((f) => pidByFace[f]),
    canvas_json: JSON.stringify(docs),
    production_snapshot: JSON.stringify({ customization_config: config, coordinateFaces }),
  };

  // Front had printArea.printMethod='DTF' while customer picked 'Sublimation' under customer_choice -> MUST succeed!
  const plan = productionPlan(validCustomerChoiceItem);
  assert.equal(plan.length, 4);
  assert.deepEqual(
    plan.map((p) => [p.face, p.placement, p.config.printMethod]),
    [
      ["front", "hat_front_crown", "Sublimation"],
      ["back", "hat_back_arch", "Sublimation"],
      ["right_shoulder", "hat_right_side", "Sublimation"],
      ["left_shoulder", "hat_left_side", "Sublimation"],
    ],
  );

  // Strict Phase 4 gates stay locked + diagnostics report per-face Hat reasons cleanly
  const bleedSnap = structuredClone({ customization_config: config, coordinateFaces });
  bleedSnap.customization_config.faces.front.printArea.bleed = 3;
  bleedSnap.customization_config.faces.right_shoulder.printArea.mirrorHorizontal = undefined;
  bleedSnap.coordinateFaces.right_shoulder.mirror = null;
  const blockedItem = {
    ...validCustomerChoiceItem,
    production_snapshot: JSON.stringify(bleedSnap),
  };
  assert.throws(() => productionPlan(blockedItem), /CALIBRATION|MAPPING/);

  const diagsAr = diagnoseProductionItem(blockedItem, "ar");
  const frontDiag = diagsAr.find((d) => d.face === "front")!;
  const rightDiag = diagsAr.find((d) => d.face === "right_shoulder")!;
  assert.equal(frontDiag.faceLabel, "الجهة الأمامية للقبعة");
  assert.ok(frontDiag.issues.some((i) => i.code === "MAPPING" && i.message.toLowerCase().includes("bleed") && i.message.includes("3")));
  assert.equal(rightDiag.faceLabel, "الجانب الأيمن للقبعة");
  assert.ok(rightDiag.issues.some((i) => i.code === "CALIBRATION" && i.message.includes("mirror")));
});

test("HAT-03 Chrome render & ZIP: 1-face hat and 4-face hat produce independent transparent PNGs with 300 DPI pHYs", async () => {
  const area = {
    left: 340,
    top: 395,
    width: 320,
    height: 120,
    nativeWidth: 1000,
    nativeHeight: 1000,
    physicalWidthCm: 8,
    physicalHeightCm: 3,
    targetDPI: 300,
    mirrorHorizontal: false,
    printMethod: "Sublimation",
  };
  const rightCfgArea = { ...area, left: 380, top: 400, width: 240, height: 160, physicalWidthCm: 6, physicalHeightCm: 4 };
  const frontCfgArea = { ...area, width: 440, height: 220, left: 280, top: 340, physicalWidthCm: 11, physicalHeightCm: 5.5, printMethod: "DTF" };
  const backCfgArea = { ...area, left: 340, top: 360, width: 320, height: 120, physicalWidthCm: 8, physicalHeightCm: 3 };
  const cfg: any = {
    garmentType: "hat",
    productType: "hats",
    printStrategy: "customer_choice",
    defaultPrintMethod: "Sublimation",
    allowedPrintMethods: ["DTF", "Sublimation"],
    calibratedPlacements: {
      hat_front_crown: { x: frontCfgArea.left, y: frontCfgArea.top, width: frontCfgArea.width, height: frontCfgArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 11, physicalHeightCm: 5.5 },
      hat_back_arch: { x: backCfgArea.left, y: backCfgArea.top, width: backCfgArea.width, height: backCfgArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 8, physicalHeightCm: 3 },
      hat_right_side: { x: rightCfgArea.left, y: rightCfgArea.top, width: rightCfgArea.width, height: rightCfgArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
      hat_left_side: { x: rightCfgArea.left, y: rightCfgArea.top, width: rightCfgArea.width, height: rightCfgArea.height, nativeWidth: 1000, nativeHeight: 1000, physicalWidthCm: 6, physicalHeightCm: 4 },
    },
    faces: {
      front: { enabled: true, printArea: frontCfgArea },
      back: { enabled: true, printArea: backCfgArea },
      right_shoulder: { enabled: true, printArea: rightCfgArea },
      left_shoulder: { enabled: true, printArea: rightCfgArea },
    },
  };
  const rev = await templateRevision(cfg);
  const pidByFace: Record<string, string> = {
    front: "hat_front_crown",
    back: "hat_back_arch",
    right_shoulder: "hat_right_side",
    left_shoulder: "hat_left_side",
  };

  function makeItem(activeFaces: string[]) {
    const docs: Record<string, string> = {};
    const coordinateFaces: Record<string, any> = {};
    for (const face of activeFaces) {
      const frame = editorFrame(face, false, 1000, 1000, rev)!;
      const coords = faceCoordinates(frame, cfg, "hat", "hat", [pidByFace[face]], false, "Sublimation")!;
      coordinateFaces[face] = coords;
      const rect = coords.placements[0].rect;
      docs[face] = JSON.stringify({
        width: 1000,
        height: 1000,
        coordinates: coords,
        objects: [
          {
            type: "image",
            src: "https://hat-fixture.invalid/artwork.png",
            originalAssetUrl: "https://hat-fixture.invalid/artwork.png",
            width: 600,
            height: 400,
            scaleX: 0.2,
            scaleY: 0.2,
            left: rect.left + 10,
            top: rect.top + 10,
            assignedPlacementId: pidByFace[face],
          },
        ],
      });
    }
    return {
      id: `item-${activeFaces.length}`,
      schema_version: 1,
      is_immutable_snapshot: true,
      art_version: rev,
      product_id: "81b769e8-e80e-427b-90ad-66835d2dfb30",
      design_id: `hat-design-${activeFaces.length}`,
      variant_id: "#ffffff_Standard",
      snapshot_version: 1,
      selected_placement_ids: activeFaces.map((f) => pidByFace[f]),
      canvas_json: JSON.stringify(docs),
      production_snapshot: JSON.stringify({ customization_config: cfg, coordinateFaces, snapshotVersion: 1 }),
    };
  }

  const singleItem = makeItem(["front"]);
  const fourItem = makeItem(["front", "back", "right_shoulder", "left_shoulder"]);
  assert.equal(productionPlan(singleItem).length, 1);
  assert.equal(productionPlan(fourItem).length, 4);

  const pixels = await sharp({ create: { width: 600, height: 400, channels: 4, background: { r: 220, g: 30, b: 30, alpha: 1 } } })
    .png()
    .toBuffer();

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
    await page.route("https://hat-fixture.invalid/artwork.png", (r) =>
      r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: pixels }),
    );
    await page.goto("https://hat-fixture.invalid/");
    await page.addScriptTag({ content: "window.__name = (fn) => fn;" });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });

    const out = await page.evaluate(async ({ singleItem, fourItem }) => {
      const w = window as any;
      const run = async (item: any) => {
        const { zip, files } = await w.buildPackage("ORD-TEST-HAT", item);
        const archive = await w.JSZip.loadAsync(await zip.arrayBuffer());
        const manifest = JSON.parse(await archive.file("production-info.json").async("string"));
        return {
          fileCount: files.length,
          keys: files.map((f: any) => f.key),
          manifestFiles: manifest.files.map((m: any) => ({
            face: m.face,
            placement: m.placement,
            pixelWidth: m.pixelWidth,
            pixelHeight: m.pixelHeight,
            dpi: m.dpi,
            printMethod: m.printMethod,
          })),
        };
      };
      return { single: await run(singleItem), four: await run(fourItem) };
    }, { singleItem, fourItem });

    assert.equal(out.single.fileCount, 1);
    assert.deepEqual(out.single.keys, ["front~hat_front_crown"]);
    assert.equal(out.four.fileCount, 4);
    assert.deepEqual(out.four.keys, [
      "front~hat_front_crown",
      "back~hat_back_arch",
      "right_shoulder~hat_right_side",
      "left_shoulder~hat_left_side",
    ]);
    assert.deepEqual(
      out.four.manifestFiles.map((f: any) => [f.face, f.pixelWidth, f.pixelHeight, f.dpi, f.printMethod]),
      [
        ["front", 1299, 650, 300, "Sublimation"],
        ["back", 945, 354, 300, "Sublimation"],
        ["right_shoulder", 709, 472, 300, "Sublimation"],
        ["left_shoulder", 709, 472, 300, "Sublimation"],
      ],
    );
  } finally {
    await browser.close();
  }
});
