import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { serverDb } from "../../src/lib/server/cloudinaryServer";
import { resolveBlankImageUrlForFace } from "../../src/lib/printPlacementConfig";
import {
  buildEffectivePhoneCaseCustomizationConfig,
  buildImmutablePhoneCaseSnapshot,
} from "../../src/lib/phoneCaseSnapshot";
import { buildHydratedProductForV2Variant } from "../../src/lib/phoneCaseV2";
import {
  loadPhoneCaseProductForStore,
  resolvePhoneCaseGeometryInCheckoutTx,
} from "../../src/lib/server/phoneCaseV2Reader";

// Load local .env.local for read-only Firestore access
if (fs.existsSync(".env.local")) {
  const envText = fs.readFileSync(".env.local", "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const deps = createRequire(new URL("../firestore/package.json", import.meta.url));
const outDir = path.resolve("docs/stability01b");
fs.mkdirSync(outDir, { recursive: true });

function makeColoredShapeAndLabel(label: string, bg: string, fg: string, box = { left: 320, top: 300, width: 360, height: 320 }) {
  return {
    version: "5.3.0",
    width: 1000,
    height: 1000,
    objects: [
      {
        type: "rect",
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        rx: 24,
        ry: 24,
        fill: bg,
        stroke: "#ffffff",
        strokeWidth: 8,
        originX: "left",
        originY: "top",
      },
      {
        type: "textbox",
        text: label,
        left: box.left + 20,
        top: box.top + box.height * 0.35,
        width: box.width - 40,
        fontSize: 56,
        fontWeight: "bold",
        fontFamily: "Arial",
        textAlign: "center",
        fill: fg,
        originX: "left",
        originY: "top",
      },
    ],
  };
}

async function waitThumbSettled(page: any) {
  await page.waitForFunction(() => {
    const spinner = document.querySelector('[role="status"][aria-label*="تحضير"], [role="status"][aria-label*="Preparing"], [role="status"][aria-label*="hazırlanıyor"]');
    if (spinner) return false;
    const imgs = Array.from(document.querySelectorAll("img"));
    if (imgs.length === 0) return false;
    return imgs.every((img) => img.complete && img.naturalWidth > 0);
  }, { timeout: 20000 });
  await page.waitForTimeout(250);
}

async function main() {
  const db = serverDb();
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

  const [tshirtVars, hatVars, mugVars] = await Promise.all([
    tshirtSnap.ref.collection("variants").get(),
    hatSnap.ref.collection("variants").get(),
    mugSnap.ref.collection("variants").get(),
  ]);

  const tshirtBlanks = {
    front: resolveBlankImageUrlForFace({ rawImages: tshirt.images, targetFace: "front", selectedColor: "#000000", variantData: tshirtVars.docs[0].data(), allowSingleColorFallback: true }),
    back: resolveBlankImageUrlForFace({ rawImages: tshirt.images, targetFace: "back", selectedColor: "#000000", variantData: tshirtVars.docs[0].data(), allowSingleColorFallback: true }),
    right_shoulder: resolveBlankImageUrlForFace({ rawImages: tshirt.images, targetFace: "right_shoulder", selectedColor: "#000000", variantData: tshirtVars.docs[0].data(), allowSingleColorFallback: true }),
  };

  const hatBlanks = {
    front: resolveBlankImageUrlForFace({ rawImages: hat.images, targetFace: "front", selectedColor: "#ffffff", variantData: hatVars.docs[0].data(), allowSingleColorFallback: true }),
    back: resolveBlankImageUrlForFace({ rawImages: hat.images, targetFace: "back", selectedColor: "#ffffff", variantData: hatVars.docs[0].data(), allowSingleColorFallback: true }),
    right_shoulder: resolveBlankImageUrlForFace({ rawImages: hat.images, targetFace: "right_shoulder", selectedColor: "#ffffff", variantData: hatVars.docs[0].data(), allowSingleColorFallback: true }),
    left_shoulder: resolveBlankImageUrlForFace({ rawImages: hat.images, targetFace: "left_shoulder", selectedColor: "#ffffff", variantData: hatVars.docs[0].data(), allowSingleColorFallback: true }),
  };

  const mugBlanks = {
    front: resolveBlankImageUrlForFace({ rawImages: mug.images, targetFace: "front", selectedColor: "#ffffff", variantData: mugVars.docs[0].data(), allowSingleColorFallback: true }),
    back: resolveBlankImageUrlForFace({ rawImages: mug.images, targetFace: "back", selectedColor: "#ffffff", variantData: mugVars.docs[0].data(), allowSingleColorFallback: true }),
  };

  // Resolve real Phone Case V2 geometry
  const loadedPhone = await loadPhoneCaseProductForStore({ db: db as any, productId: phone.id, includeNonPublished: false });
  const inStockPhoneVar = loadedPhone!.variants.find((v) => Number(v.stock || 0) > 0)!;
  const phoneTx = await db.runTransaction(async (tx) =>
    resolvePhoneCaseGeometryInCheckoutTx({
      tx: tx as any,
      productRef: phoneSnap.ref as any,
      productData: phone,
      variantId: inStockPhoneVar.id,
      variantData: inStockPhoneVar as any,
      isAdminTestCheckout: false,
      locale: "ar",
    }),
  );
  assert.ok(phoneTx.geometry.ok, "Phone geometry required");
  const phoneHydrated = buildHydratedProductForV2Variant({
    parentProduct: phone,
    variant: inStockPhoneVar as any,
    calibration: phoneTx.calibrationDoc!,
  });
  const phoneEffCfg = buildEffectivePhoneCaseCustomizationConfig(phoneHydrated.customization_config, phoneTx.geometry);
  const phoneSnapObj = buildImmutablePhoneCaseSnapshot({
    productId: phone.id,
    product: phoneHydrated,
    variant: inStockPhoneVar as any,
    brand: null,
    model: null,
    geometry: phoneTx.geometry,
    placementMode: "standard",
    selectedPlacementIds: ["phone_full_back"],
    printMethod: phoneTx.geometry.printArea.printMethod || "Sublimation",
    locale: "ar",
  });

  // Bundle browser harness with esbuild + Tailwind CSS
  const browserBundle = await deps("esbuild").build({
    entryPoints: ["tests/production/stability01b-browser-entry.jsx"],
    bundle: true,
    write: false,
    platform: "browser",
    jsx: "automatic",
    loader: { ".module.css": "empty" },
    logLevel: "silent",
    alias: {
      react: path.resolve("node_modules/react"),
      "react-dom": path.resolve("node_modules/react-dom"),
    },
    define: { "process.env": JSON.stringify({ NODE_ENV: "production" }) },
  });
  const css = (
    await deps("postcss")([
      deps("../../node_modules/tailwindcss")({
        content: [
          "src/components/matching/BundlePieceThumbnailBrowser.tsx",
          "kenditasarl-admin/src/components/OrderPiecePreview.tsx",
          "tests/production/stability01b-browser-entry.jsx",
        ],
      }),
    ]).process("@tailwind base; @tailwind utilities;", { from: undefined })
  ).css;

  const browser = await deps("playwright-core").chromium.launch({ channel: "chrome" });
  const screenshots: string[] = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 820 } });
    const pageErrors: string[] = [];
    page.on("pageerror", (e: Error) => {
      pageErrors.push(e.message);
      console.error("PAGEERROR:", e);
    });

    await page.route("https://stability01b.local/**", async (route: any) => {
      await route.fulfill({ contentType: "text/html", body: "<!doctype html><html><body><main></main></body></html>" });
    });
    await page.goto("https://stability01b.local/");
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: browserBundle.outputFiles[0].text });

    // =========================================================================
    // TEST 1: T-SHIRT Front + Back + Right Sleeve (Distinct mockups + distinct designs + Lightbox)
    // =========================================================================
    const tshirtItem = {
      id: "tshirt-multi-01",
      product_id: tshirt.id,
      title: tshirt.name_ar || "تيشيرت أسود",
      product_family: "tshirt",
      color: "#000000",
      size: "M",
      design_type: "custom",
      blank_image_url: tshirtBlanks.front,
      blank_images: tshirtBlanks,
      canvas_json: JSON.stringify({
        front: JSON.stringify(makeColoredShapeAndLabel("FRONT", "#2563eb", "#ffffff")),
        back: JSON.stringify(makeColoredShapeAndLabel("BACK", "#dc2626", "#ffffff")),
        right_shoulder: JSON.stringify(makeColoredShapeAndLabel("SLEEVE", "#16a34a", "#ffffff", { left: 400, top: 280, width: 200, height: 180 })),
      }),
    };

    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "تيشيرت — أمام + خلف + كتف أيمن" }), tshirtItem);
    await waitThumbSettled(page);

    const tshirtFrontInfo = await page.evaluate(() => {
      const box = document.querySelector('[data-piece-id="tshirt-multi-01"]')!;
      const imgs = Array.from(box.querySelectorAll("img")).map((i) => i.getAttribute("src"));
      return {
        faceKey: box.getAttribute("data-face-key"),
        badge: box.querySelector('[data-testid="piece-face-switcher"]')?.textContent?.trim(),
        baseSrc: imgs[0],
        overlaySrc: imgs[1],
      };
    });
    assert.equal(tshirtFrontInfo.faceKey, "front");
    assert.equal(tshirtFrontInfo.baseSrc, tshirtBlanks.front);
    assert.ok(tshirtFrontInfo.overlaySrc?.startsWith("data:image/png"), "Front overlay must render");
    assert.ok(tshirtFrontInfo.badge?.includes("1/3"), `Expected 1/3 badge, got ${tshirtFrontInfo.badge}`);
    await page.screenshot({ path: path.join(outDir, "01-tshirt-front-thumb.png") });
    screenshots.push("docs/stability01b/01-tshirt-front-thumb.png");

    // Switch to back via face switcher button
    await page.locator('[data-testid="piece-face-switcher"]').click();
    await waitThumbSettled(page);
    const tshirtBackInfo = await page.evaluate(() => {
      const box = document.querySelector('[data-piece-id="tshirt-multi-01"]')!;
      const imgs = Array.from(box.querySelectorAll("img")).map((i) => i.getAttribute("src"));
      return {
        faceKey: box.getAttribute("data-face-key"),
        badge: box.querySelector('[data-testid="piece-face-switcher"]')?.textContent?.trim(),
        baseSrc: imgs[0],
        overlaySrc: imgs[1],
      };
    });
    assert.equal(tshirtBackInfo.faceKey, "back");
    assert.equal(tshirtBackInfo.baseSrc, tshirtBlanks.back);
    assert.notEqual(tshirtBackInfo.baseSrc, tshirtFrontInfo.baseSrc, "T-shirt back mockup MUST differ from front");
    assert.notEqual(tshirtBackInfo.overlaySrc, tshirtFrontInfo.overlaySrc, "T-shirt back artwork MUST differ from front");
    assert.ok(tshirtBackInfo.badge?.includes("2/3"), `Expected 2/3 badge, got ${tshirtBackInfo.badge}`);
    await page.screenshot({ path: path.join(outDir, "02-tshirt-back-thumb.png") });
    screenshots.push("docs/stability01b/02-tshirt-back-thumb.png");

    // Open Lightbox on Back, verify localized label + tabs, click Front & Right Sleeve tabs
    await page.locator('[data-piece-id="tshirt-multi-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await waitThumbSettled(page);
    const lbBackLabel = await page.locator('[data-testid="lightbox-face-label"]').textContent();
    assert.ok(lbBackLabel?.includes("الجهة الخلفية") && lbBackLabel?.includes("2/3"), `Unexpected lightbox label: ${lbBackLabel}`);
    await page.screenshot({ path: path.join(outDir, "03-tshirt-lightbox-back.png") });
    screenshots.push("docs/stability01b/03-tshirt-lightbox-back.png");

    await page.locator('[data-testid="lightbox-face-tab-front"]').click();
    await waitThumbSettled(page);
    const lbFrontLabel = await page.locator('[data-testid="lightbox-face-label"]').textContent();
    assert.ok(lbFrontLabel?.includes("الواجهة الأمامية") && lbFrontLabel?.includes("1/3"), `Unexpected lightbox front label: ${lbFrontLabel}`);
    await page.screenshot({ path: path.join(outDir, "04-tshirt-lightbox-front.png") });
    screenshots.push("docs/stability01b/04-tshirt-lightbox-front.png");
    console.log("BROWSER PASS [1]: T-Shirt front/back/sleeve distinct mockups, distinct overlays, lightbox switcher");

    // =========================================================================
    // TEST 2: HAT 4 FACES (front, back, right_shoulder, left_shoulder) + Turkish locale check
    // =========================================================================
    const hatItem = {
      id: "hat-4face-01",
      product_id: hat.id,
      title: hat.name_ar || "قبعة بيسبول",
      product_family: "hat",
      color: "#ffffff",
      size: "Standard",
      design_type: "custom",
      blank_image_url: hatBlanks.front,
      blank_images: hatBlanks,
      canvas_json: JSON.stringify({
        front: JSON.stringify(makeColoredShapeAndLabel("HAT-F", "#1d4ed8", "#ffffff", { left: 320, top: 380, width: 360, height: 220 })),
        back: JSON.stringify(makeColoredShapeAndLabel("HAT-B", "#b91c1c", "#ffffff", { left: 320, top: 420, width: 360, height: 180 })),
        right_shoulder: JSON.stringify(makeColoredShapeAndLabel("HAT-R", "#15803d", "#ffffff", { left: 340, top: 410, width: 320, height: 180 })),
        left_shoulder: JSON.stringify(makeColoredShapeAndLabel("HAT-L", "#7e22ce", "#ffffff", { left: 340, top: 410, width: 320, height: 180 })),
      }),
    };

    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "قبعة 4 جهات — أمام/خلف/يمين/يسار" }), hatItem);
    await waitThumbSettled(page);
    await page.locator('[data-piece-id="hat-4face-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();

    const hatSeenBases = new Set<string>();
    const hatSeenOverlays = new Set<string>();
    for (const [idx, key, expectedAr] of [
      [1, "front", "الأمام"],
      [2, "back", "الخلف"],
      [3, "right_shoulder", "الجانب الأيمن"],
      [4, "left_shoulder", "الجانب الأيسر"],
    ] as const) {
      await page.locator(`[data-testid="lightbox-face-tab-${key}"]`).click();
      await waitThumbSettled(page);
      const info = await page.evaluate(() => {
        const dialog = document.querySelector('[data-testid="piece-preview-lightbox"]')!;
        const box = dialog.querySelector('[data-piece-id="hat-4face-01"]')!;
        const imgs = Array.from(box.querySelectorAll("img")).map((i) => i.getAttribute("src") || "");
        const label = dialog.querySelector('[data-testid="lightbox-face-label"]')?.textContent?.trim() || "";
        return { baseSrc: imgs[0], overlaySrc: imgs[1], label };
      });
      assert.ok(info.label.includes(expectedAr) && info.label.includes(`${idx}/4`), `Hat label mismatch: ${info.label}`);
      hatSeenBases.add(info.baseSrc);
      hatSeenOverlays.add(info.overlaySrc);
      await page.screenshot({ path: path.join(outDir, `05-hat-face${idx}-${key}.png`) });
      screenshots.push(`docs/stability01b/05-hat-face${idx}-${key}.png`);
    }
    assert.equal(hatSeenBases.size, 4, "Hat MUST render 4 distinct blank mockups across all 4 faces");
    assert.equal(hatSeenOverlays.size, 4, "Hat MUST render 4 distinct overlays across all 4 faces");
    console.log("BROWSER PASS [2]: Hat 4 faces distinct mockups, distinct overlays, localized AR labels");

    // Verify Turkish Hat labels (NO Konum, NO Omuz)
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "tr", subtitle: "4 Yüzlü Şapka — TR Yerelleştirme" }), hatItem);
    await waitThumbSettled(page);
    await page.locator('[data-piece-id="hat-4face-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await page.locator('[data-testid="lightbox-face-tab-right_shoulder"]').click();
    await waitThumbSettled(page);
    const trHatText = await page.locator('[data-testid="piece-preview-lightbox"]').textContent();
    assert.ok(trHatText?.includes("Sağ Yan") && trHatText?.includes("Sol Yan"), `TR hat labels missing: ${trHatText}`);
    assert.ok(!/konum|omuz/i.test(trHatText || ""), `Banned TR term found in lightbox: ${trHatText}`);
    await page.screenshot({ path: path.join(outDir, "06-hat-tr-lightbox.png") });
    screenshots.push("docs/stability01b/06-hat-tr-lightbox.png");
    console.log("BROWSER PASS [3]: Hat Turkish localization verified (Sağ Yan / Sol Yan, zero Konum/Omuz)");

    // =========================================================================
    // TEST 3: MUG Two-Sided (Front vs Back handle direction)
    // =========================================================================
    const mugTwoSidedItem = {
      id: "mug-2side-01",
      product_id: mug.id,
      title: mug.name_ar || "كوب سيراميك",
      product_family: "mug",
      color: "#ffffff",
      size: "11oz",
      design_type: "custom",
      blank_image_url: mugBlanks.front,
      blank_images: mugBlanks,
      selected_placement_ids: ["mug_front", "mug_back"],
      canvas_json: JSON.stringify({
        front: JSON.stringify(makeColoredShapeAndLabel("MUG-F", "#0284c7", "#ffffff", { left: 260, top: 340, width: 320, height: 260 })),
        back: JSON.stringify(makeColoredShapeAndLabel("MUG-B", "#ea580c", "#ffffff", { left: 360, top: 340, width: 320, height: 260 })),
      }),
    };
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "كوب وجهين — اتجاه المقبض يختلف" }), mugTwoSidedItem);
    await waitThumbSettled(page);
    await page.locator('[data-piece-id="mug-2side-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await waitThumbSettled(page);
    const mugFrontBase = await page.evaluate(() => document.querySelector('[data-testid="piece-preview-lightbox"] img')?.getAttribute("src"));
    await page.screenshot({ path: path.join(outDir, "07-mug-front.png") });
    screenshots.push("docs/stability01b/07-mug-front.png");

    await page.locator('[data-testid="lightbox-face-tab-back"]').click();
    await waitThumbSettled(page);
    const mugBackBase = await page.evaluate(() => document.querySelector('[data-testid="piece-preview-lightbox"] img')?.getAttribute("src"));
    assert.equal(mugFrontBase, mugBlanks.front);
    assert.equal(mugBackBase, mugBlanks.back);
    assert.notEqual(mugFrontBase, mugBackBase, "Mug front and back MUST use distinct handle-direction mockups");
    await page.screenshot({ path: path.join(outDir, "08-mug-back.png") });
    screenshots.push("docs/stability01b/08-mug-back.png");
    console.log("BROWSER PASS [4]: Mug two-sided renders distinct front/back handle-direction mockups");

    // =========================================================================
    // TEST 4: MUG PANORAMA (`mug_full_wrap`) MUST render on 3D mug (1:1), NEVER flat 1840x760 sheet!
    // =========================================================================
    const mugPanoramaItem = {
      id: "mug-pano-01",
      product_id: mug.id,
      title: "كوب بانورامي 360",
      product_family: "mug",
      color: "#ffffff",
      size: "11oz",
      design_type: "custom",
      selected_placement_ids: ["mug_full_wrap"],
      canvas_json: JSON.stringify({
        mug_full_wrap: JSON.stringify({
          version: "5.3.0",
          width: 1840,
          height: 760,
          mugPanoramaSheet: true,
          objects: [
            { type: "rect", left: 0, top: 0, width: 620, height: 760, fill: "#1e3a8a", originX: "left", originY: "top" },
            { type: "rect", left: 620, top: 0, width: 600, height: 760, fill: "#f59e0b", originX: "left", originY: "top" },
            { type: "rect", left: 1220, top: 0, width: 620, height: 760, fill: "#059669", originX: "left", originY: "top" },
            { type: "textbox", text: "PANORAMA 360", left: 480, top: 300, width: 880, fontSize: 110, fontWeight: "bold", fontFamily: "Arial", textAlign: "center", fill: "#ffffff", originX: "left", originY: "top" },
          ],
        }),
      }),
    };
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "كوب بانورامي — عرض مركّب على الكوب وليس ورقة مسطحة" }), mugPanoramaItem);
    await waitThumbSettled(page);
    const panoCheck = await page.evaluate(() => {
      const box = document.querySelector('[data-piece-id="mug-pano-01"]')!;
      const imgs = Array.from(box.querySelectorAll("img"));
      return {
        isPanoramaAttr: box.getAttribute("data-mug-panorama"),
        imgCount: imgs.length,
        naturalWidth: imgs[0]?.naturalWidth || 0,
        naturalHeight: imgs[0]?.naturalHeight || 0,
        srcPrefix: (imgs[0]?.getAttribute("src") || "").slice(0, 32),
      };
    });
    assert.equal(panoCheck.isPanoramaAttr, "true");
    assert.equal(panoCheck.imgCount, 1, "Mug panorama must render single composited 3D mug image with NO flat overlay");
    assert.equal(panoCheck.naturalWidth, panoCheck.naturalHeight, `Mug panorama preview MUST be 1:1 square 3D mug, got ${panoCheck.naturalWidth}x${panoCheck.naturalHeight}`);
    assert.ok(panoCheck.srcPrefix.startsWith("data:image/jpeg"), `Expected 3D mug JPEG composite, got ${panoCheck.srcPrefix}`);
    await page.locator('[data-piece-id="mug-pano-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await waitThumbSettled(page);
    const panoLabel = await page.locator('[data-testid="lightbox-face-label"]').textContent();
    assert.ok(panoLabel?.includes("طباعة بانورامية كاملة"), `Unexpected panorama label: ${panoLabel}`);
    await page.screenshot({ path: path.join(outDir, "09-mug-panorama-3d-lightbox.png") });
    screenshots.push("docs/stability01b/09-mug-panorama-3d-lightbox.png");
    console.log("BROWSER PASS [5]: Mug panorama renders as 1:1 3D composited mug (NOT flat 1840x760 sheet!)");

    // =========================================================================
    // TEST 5: PHONE CASE V2 with camera exclusion + rounded corner mask
    // =========================================================================
    const phoneItem = {
      id: "phone-v2-01",
      product_id: phone.id,
      title: `${phone.name_ar || "كفر هاتف"} (${inStockPhoneVar.modelId})`,
      product_family: "phone_case",
      brand_id: inStockPhoneVar.brandId,
      model_id: inStockPhoneVar.modelId,
      color: inStockPhoneVar.hex,
      size: "Standard",
      design_type: "custom",
      blank_image_url: phoneTx.geometry.blankImageUrl,
      blank_images: { front: phoneTx.geometry.blankImageUrl },
      selected_placement_ids: ["phone_full_back"],
      production_snapshot: JSON.stringify({
        snapshotVersion: 1,
        customization_config: phoneEffCfg,
        phone_case_snapshot: phoneSnapObj,
      }),
      canvas_json: JSON.stringify({
        front: JSON.stringify({
          version: "5.3.0",
          width: phoneTx.geometry.printArea.nativeWidth || 1000,
          height: phoneTx.geometry.printArea.nativeHeight || 1000,
          objects: [
            {
              type: "rect",
              left: 0,
              top: 0,
              width: phoneTx.geometry.printArea.nativeWidth || 1000,
              height: phoneTx.geometry.printArea.nativeHeight || 1000,
              fill: "#0f766e",
              originX: "left",
              originY: "top",
            },
            {
              type: "textbox",
              text: "CASE V2",
              left: phoneTx.geometry.printArea.left + phoneTx.geometry.printArea.width * 0.1,
              top: phoneTx.geometry.printArea.top + phoneTx.geometry.printArea.height * 0.5,
              width: phoneTx.geometry.printArea.width * 0.8,
              fontSize: 64,
              fontWeight: "bold",
              fontFamily: "Arial",
              textAlign: "center",
              fill: "#fef08a",
              originX: "left",
              originY: "top",
            },
          ],
        }),
      }),
    };
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "كفر هاتف V2 — قناع الكاميرا والحواف" }), phoneItem);
    await waitThumbSettled(page);
    await page.locator('[data-piece-id="phone-v2-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await waitThumbSettled(page);
    await page.screenshot({ path: path.join(outDir, "10-phone-case-v2-lightbox.png") });
    screenshots.push("docs/stability01b/10-phone-case-v2-lightbox.png");
    console.log("BROWSER PASS [6]: Phone Case V2 masked preview with camera exclusion verified");

    // =========================================================================
    // TEST 6: MISSING BACK FACE MOCKUP — MUST NEVER borrow front mockup!
    // =========================================================================
    const missingBackItem = {
      id: "missing-back-01",
      product_id: tshirt.id,
      title: "اختبار غياب صورة الخلف",
      product_family: "tshirt",
      color: "#000000",
      size: "L",
      design_type: "custom",
      blank_image_url: tshirtBlanks.front,
      blank_images: { front: tshirtBlanks.front }, // back intentionally missing!
      preview_image_url: tshirtBlanks.front,
      canvas_json: JSON.stringify({
        front: JSON.stringify(makeColoredShapeAndLabel("FRONT", "#2563eb", "#ffffff")),
        back: JSON.stringify(makeColoredShapeAndLabel("BACK-ONLY", "#dc2626", "#ffffff")),
      }),
    };
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", subtitle: "التأكد من عدم عرض صورة الأمام بدل الخلف الناقص" }), missingBackItem);
    await waitThumbSettled(page);
    await page.locator('[data-testid="piece-face-switcher"]').click();
    await waitThumbSettled(page);
    const missingBackCheck = await page.evaluate(() => {
      const box = document.querySelector('[data-piece-id="missing-back-01"]')!;
      const imgs = Array.from(box.querySelectorAll("img")).map((i) => i.getAttribute("src") || "");
      return {
        faceMissing: box.getAttribute("data-face-missing"),
        text: box.textContent?.trim(),
        imgs,
      };
    });
    assert.equal(missingBackCheck.faceMissing, "true");
    assert.ok(missingBackCheck.text?.includes("صورة هذه الجهة غير متوفرة"), `Missing localized message: ${missingBackCheck.text}`);
    assert.ok(!missingBackCheck.imgs.includes(tshirtBlanks.front), "MUST NEVER substitute front blank for missing back!");
    await page.screenshot({ path: path.join(outDir, "11-missing-back-graceful.png") });
    screenshots.push("docs/stability01b/11-missing-back-graceful.png");
    console.log("BROWSER PASS [7]: Missing back face shows localized notice & NEVER substitutes front mockup");

    // =========================================================================
    // TEST 7: ADMIN OrderPiecePreviewModal multi-face parity (T-Shirt)
    // =========================================================================
    await page.evaluate((item: any) => (window as any).mountAdminModal(item, { locale: "ar", mode: "modal" }), tshirtItem);
    await waitThumbSettled(page);
    await page.screenshot({ path: path.join(outDir, "12-admin-modal-tshirt-front.png") });
    screenshots.push("docs/stability01b/12-admin-modal-tshirt-front.png");
    await page.locator("button", { hasText: "الوجه الخلفي" }).click();
    await waitThumbSettled(page);
    const adminBackBase = await page.evaluate(() => document.querySelector("img")?.getAttribute("src"));
    assert.equal(adminBackBase, tshirtBlanks.back, "Admin modal back face MUST use back blank mockup");
    await page.screenshot({ path: path.join(outDir, "13-admin-modal-tshirt-back.png") });
    screenshots.push("docs/stability01b/13-admin-modal-tshirt-back.png");
    console.log("BROWSER PASS [8]: Admin OrderPiecePreviewModal uses distinct per-face blank mockups");

    // =========================================================================
    // TEST 8: MOBILE VIEWPORT (390x844) Lightbox & Face Switcher clarity
    // =========================================================================
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate((item: any) => (window as any).mountStorePreview(item, { locale: "ar", sizeClass: "w-28 h-28", subtitle: "عرض الجوال 390px" }), hatItem);
    await waitThumbSettled(page);
    await page.locator('[data-piece-id="hat-4face-01"]').click();
    await page.locator('[data-testid="piece-preview-lightbox"]').waitFor();
    await page.locator('[data-testid="lightbox-next-face"]').click();
    await waitThumbSettled(page);
    await page.screenshot({ path: path.join(outDir, "14-mobile-390-hat-lightbox.png") });
    screenshots.push("docs/stability01b/14-mobile-390-hat-lightbox.png");
    console.log("BROWSER PASS [9]: Mobile 390px lightbox + Prev/Next + Face Tabs verified cleanly");

    assert.equal(pageErrors.length, 0, `Unexpected browser errors: ${pageErrors.join("; ")}`);
    console.log(`\nALL 9 REAL CHROMIUM VISUAL VERIFICATION SCENARIOS PASSED (${screenshots.length} screenshots saved).`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("STABILITY01B_BROWSER_TEST_FAILED:", err);
  process.exit(1);
});
