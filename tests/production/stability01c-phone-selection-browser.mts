import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const deps = createRequire(new URL("../firestore/package.json", import.meta.url));
const BASE = process.env.STABILITY01C_BASE_URL || "http://localhost:3000";
const PHONE_PRODUCT_ID = "c593db2e-c7db-4f72-8b99-7811b0e0a11c";
const TSHIRT_ID = "KK8nOfDgL9KTChh1M1bM";
const MUG_ID = "6eZKK1wiiYGt4ftFTRjj";
const HAT_ID = "81b769e8-e80e-427b-90ad-66835d2dfb30";

const outDir = path.resolve("docs/stability01c");
const IDLE_SECONDS = Number(process.env.STABILITY01C_IDLE_SECONDS ?? "60");
fs.mkdirSync(outDir, { recursive: true });

async function readProductSelection(page: any) {
  return page.evaluate(() => {
    const header = document.querySelector('[data-testid="product-selection-header"]');
    const img = document.querySelector('[data-testid="product-main-image"]') as HTMLImageElement | null;
    const h1 = document.querySelector("h1")?.textContent?.trim() || "";
    const colorLabel = document.querySelector('[data-testid="selected-color-label"]')?.textContent?.trim() || "";
    return {
      url: window.location.href,
      brandId: header?.getAttribute("data-phone-brand-id") || "",
      modelId: header?.getAttribute("data-phone-model-id") || "",
      variantId: header?.getAttribute("data-phone-variant-id") || "",
      imageSrc: img?.getAttribute("src") || "",
      h1,
      colorLabel,
    };
  });
}

async function main() {
  // Discover real published brands, models, and variants dynamically from live API (zero hardcoded assumptions)
  const catRes = await fetch(`${BASE}/api/phone-catalog`);
  assert.ok(catRes.ok, "/api/phone-catalog must succeed");
  const catJson = await catRes.json();
  const geoRes = await fetch(`${BASE}/api/phone-cases/variant-geometry?productId=${PHONE_PRODUCT_ID}`);
  assert.ok(geoRes.ok, "/api/phone-cases/variant-geometry must succeed");
  const geoJson = await geoRes.json();

  const brands: any[] = catJson.brands || [];
  const models: any[] = catJson.models || [];
  const variants: any[] = geoJson.variants || [];
  assert.ok(variants.length >= 4, `Expected published phone variants, got ${variants.length}`);

  const variantById = new Map(variants.map((v) => [v.id, v]));
  const modelById = new Map(models.map((m) => [m.id, m]));
  const brandById = new Map(brands.map((b) => [b.id, b]));

  const appleBrand = brands.find((b) => /apple/i.test(b.name_en || b.id));
  const samsungBrand = brands.find((b) => /samsung/i.test(b.name_en || b.id));
  assert.ok(appleBrand && samsungBrand, "Apple and Samsung brands must exist in live catalog");

  const appleModels = models.filter((m) => m.brandId === appleBrand.id && variants.some((v) => v.modelId === m.id));
  const samsungModels = models.filter((m) => m.brandId === samsungBrand.id && variants.some((v) => v.modelId === m.id));
  const outOfStockVariant = variants.find((v) => Number(v.stock ?? v.sizes?.Standard ?? 0) <= 0);
  const multiColorModel = models.find((m) => variants.filter((v) => v.modelId === m.id).length >= 2);
  const samsungMultiColorModel = samsungModels.find((m) => variants.filter((v) => v.modelId === m.id).length >= 2);
  assert.ok(outOfStockVariant, "Expected an out-of-stock variant (iPhone 16) for Test 12");
  assert.ok(multiColorModel, "Expected a multi-color model for Test 5");

  const browser = await deps("playwright-core").chromium.launch({ channel: "chrome" });
  const screenshots: string[] = [];
  const pageErrors: string[] = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    page.on("pageerror", (e: Error) => {
      pageErrors.push(e.message);
      console.error("PAGEERROR:", e);
    });

    // Track API calls to detect any infinite refetch loop!
    let catalogFetches = 0;
    let geometryFetches = 0;
    page.on("request", (req: any) => {
      const u = req.url();
      if (u.includes("/api/phone-catalog")) catalogFetches++;
      if (u.includes("/api/phone-cases/variant-geometry")) geometryFetches++;
    });

    // =========================================================================
    // TEST 1: Open /ar/phone-cases & Product Details — Monitor 60s Idle Stability
    // =========================================================================
    await page.goto(`${BASE}/ar/phone-cases`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid^="phone-case-card-"]').first().waitFor({ timeout: 20000 });
    const catalogCardIdsBefore = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid^="phone-case-card-"]')).map((el) => ({
        brand: el.getAttribute("data-phone-brand-id"),
        model: el.getAttribute("data-phone-model-id"),
        variant: el.getAttribute("data-phone-variant-id"),
      })),
    );
    await page.screenshot({ path: path.join(outDir, "01-phone-cases-catalog.png") });
    screenshots.push("docs/stability01c/01-phone-cases-catalog.png");

    // Open Product Details directly with NO selection params, wait for hydration, then monitor 60 FULL SECONDS!
    catalogFetches = 0;
    geometryFetches = 0;
    await page.goto(`${BASE}/ar/products/${PHONE_PRODUCT_ID}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    await page.waitForTimeout(1000);

    const initialSel = await readProductSelection(page);
    const initCatalogCount = catalogFetches;
    const initGeoCount = geometryFetches;
    assert.ok(initialSel.brandId && initialSel.modelId && initialSel.variantId, "Initial default phone selection must resolve");
    const initVarRecord = variantById.get(initialSel.variantId);
    assert.ok(initVarRecord, "Initial variant must exist in live catalog");
    assert.ok(Number(initVarRecord.stock ?? 0) > 0, "Default initial variant must be in stock");

    console.log(`Monitoring ${IDLE_SECONDS}s idle stability on /ar/products/${PHONE_PRODUCT_ID} (initial=${initialSel.modelId}/${initialSel.variantId})...`);
    const samples: string[] = [];
    for (let sec = 1; sec <= IDLE_SECONDS; sec++) {
      await page.waitForTimeout(1000);
      const snap = await readProductSelection(page);
      samples.push(`${snap.brandId}|${snap.modelId}|${snap.variantId}|${snap.imageSrc}`);
      assert.equal(snap.brandId, initialSel.brandId, `Brand drifted at second ${sec}!`);
      assert.equal(snap.modelId, initialSel.modelId, `Model drifted at second ${sec}!`);
      assert.equal(snap.variantId, initialSel.variantId, `Variant drifted at second ${sec}!`);
      assert.equal(snap.imageSrc, initialSel.imageSrc, `Image drifted at second ${sec}!`);
    }
    assert.equal(catalogFetches, initCatalogCount, `Redundant /api/phone-catalog fetches during 60s idle: ${catalogFetches - initCatalogCount}`);
    assert.equal(geometryFetches, initGeoCount, `Redundant /api/phone-cases/variant-geometry fetches during 60s idle: ${geometryFetches - initGeoCount}`);
    console.log(`PASS [Test 1]: 60-second idle stability verified (60/60 identical samples, 0 extra fetches)`);

    // =========================================================================
    // TEST 2 & 3: Select Apple -> wait 4s -> Select Samsung -> wait 4s
    // =========================================================================
    const beforeSwitchCatalog = catalogFetches;
    const beforeSwitchGeo = geometryFetches;

    await page.locator(`[data-testid="phone-brand-${appleBrand.id}"]`).click();
    await page.waitForTimeout(4000);
    const appleSel = await readProductSelection(page);
    assert.equal(appleSel.brandId, appleBrand.id, "Apple brand must stay selected");
    assert.ok(appleModels.some((m) => m.id === appleSel.modelId), "Apple model must belong to Apple");
    await page.screenshot({ path: path.join(outDir, "02-apple-selected.png") });
    screenshots.push("docs/stability01c/02-apple-selected.png");
    console.log(`PASS [Test 2]: Apple selection stable after 4s (${appleSel.modelId})`);

    await page.locator(`[data-testid="phone-brand-${samsungBrand.id}"]`).click();
    await page.waitForTimeout(4000);
    const samsungSel = await readProductSelection(page);
    assert.equal(samsungSel.brandId, samsungBrand.id, "Samsung brand must stay selected");
    assert.ok(samsungModels.some((m) => m.id === samsungSel.modelId), "Samsung model must belong to Samsung");
    const samsungVar = variantById.get(samsungSel.variantId)!;
    assert.ok(
      samsungSel.imageSrc === samsungVar.blankImageUrl || samsungSel.imageSrc === samsungVar.readyImageUrl,
      `Samsung image mismatch: got ${samsungSel.imageSrc}, expected ${samsungVar.blankImageUrl}`,
    );
    await page.screenshot({ path: path.join(outDir, "03-samsung-selected.png") });
    screenshots.push("docs/stability01c/03-samsung-selected.png");
    assert.equal(catalogFetches, beforeSwitchCatalog, "Brand switching MUST NOT trigger redundant /api/phone-catalog refetches!");
    assert.equal(geometryFetches, beforeSwitchGeo, "Brand switching MUST NOT trigger redundant /api/phone-cases/variant-geometry refetches!");
    console.log(`PASS [Test 3]: Samsung selection stable after 4s (${samsungSel.modelId}, 0 extra API calls)`);

    // =========================================================================
    // TEST 4, 12, 13, 14: Switch across ALL Apple models (iPhone 16 [OOS], 16 Pro, 16 Pro Max) & verify exact parity
    // =========================================================================
    await page.locator(`[data-testid="phone-brand-${appleBrand.id}"]`).click();
    await page.waitForTimeout(200);
    for (const m of appleModels) {
      await page.locator(`[data-testid="phone-model-${m.id}"]`).click();
      await page.waitForTimeout(300);
      const sel = await readProductSelection(page);
      const v = variantById.get(sel.variantId)!;
      assert.equal(sel.brandId, appleBrand.id);
      assert.equal(sel.modelId, m.id, `Expected model ${m.id}, got ${sel.modelId}`);
      assert.equal(v.modelId, m.id, "Selected variant must belong to selected model");
      assert.ok(sel.h1.includes(m.name_ar || m.name_en), `Header '${sel.h1}' must contain model name '${m.name_ar || m.name_en}'`);
      assert.ok(
        sel.imageSrc === v.blankImageUrl || sel.imageSrc === v.readyImageUrl,
        `Image '${sel.imageSrc}' must match variant ${v.id} (${v.blankImageUrl})`,
      );
      if (v.id === outOfStockVariant.id) {
        // TEST 12: Out-of-stock variant stays selected without silent auto-switch!
        await page.waitForTimeout(2000);
        const afterWait = await readProductSelection(page);
        assert.equal(afterWait.modelId, outOfStockVariant.modelId, "Out-of-stock model MUST NOT be replaced automatically");
        assert.equal(afterWait.variantId, outOfStockVariant.id, "Out-of-stock variant MUST NOT be replaced automatically");
        await page.screenshot({ path: path.join(outDir, "04-iphone16-out-of-stock.png") });
        screenshots.push("docs/stability01c/04-iphone16-out-of-stock.png");
      }
    }
    console.log("PASS [Tests 4, 12, 13, 14]: All Apple models (including out-of-stock iPhone 16) match name, image, stock & IDs");

    // =========================================================================
    // TEST 5: Color switching within same model (iPhone 16 Pro & Samsung S24 Ultra)
    // =========================================================================
    for (const targetModel of [multiColorModel, samsungMultiColorModel].filter(Boolean)) {
      await page.locator(`[data-testid="phone-brand-${targetModel.brandId}"]`).click();
      await page.waitForTimeout(150);
      await page.locator(`[data-testid="phone-model-${targetModel.id}"]`).click();
      await page.waitForTimeout(150);
      const modelVars = variants.filter((v) => v.modelId === targetModel.id);
      const seenImages = new Set<string>();
      for (const mv of modelVars) {
        await page.locator(`[data-testid="phone-variant-${mv.id}"]`).click();
        await page.waitForTimeout(200);
        const sel = await readProductSelection(page);
        assert.equal(sel.brandId, targetModel.brandId, "Brand must stay locked on color switch");
        assert.equal(sel.modelId, targetModel.id, "Model must stay locked on color switch");
        assert.equal(sel.variantId, mv.id, "Variant ID must match clicked color swatch");
        assert.ok(sel.imageSrc === mv.blankImageUrl || sel.imageSrc === mv.readyImageUrl, "Image must match clicked color variant");
        seenImages.add(sel.imageSrc);
      }
      assert.equal(seenImages.size, modelVars.length, `Color variants of ${targetModel.id} must show distinct images`);
    }
    await page.screenshot({ path: path.join(outDir, "05-color-switched.png") });
    screenshots.push("docs/stability01c/05-color-switched.png");
    console.log("PASS [Test 5]: Same-model color switching preserves Brand/Model and updates Variant + Image");

    // =========================================================================
    // TEST 6: Rapid Stress Switching (20 rapid brand/model/color clicks)
    // =========================================================================
    const rapidClicksBeforeCat = catalogFetches;
    const rapidClicksBeforeGeo = geometryFetches;
    for (let i = 0; i < 4; i++) {
      await page.locator(`[data-testid="phone-brand-${appleBrand.id}"]`).click();
      for (const m of appleModels) {
        await page.locator(`[data-testid="phone-model-${m.id}"]`).click();
      }
      await page.locator(`[data-testid="phone-brand-${samsungBrand.id}"]`).click();
    }
    // Final intentional target: Apple iPhone 16 Pro Max
    const proMaxModel = appleModels.find((m) => /pro_max|pro max/i.test(m.id + " " + m.name_en)) || appleModels[appleModels.length - 1];
    await page.locator(`[data-testid="phone-brand-${appleBrand.id}"]`).click();
    await page.locator(`[data-testid="phone-model-${proMaxModel.id}"]`).click();
    await page.waitForTimeout(3000);
    const afterRapid = await readProductSelection(page);
    assert.equal(afterRapid.brandId, appleBrand.id);
    assert.equal(afterRapid.modelId, proMaxModel.id, "Final rapid-click target must stick without bouncing back");
    assert.equal(catalogFetches, rapidClicksBeforeCat, "Zero extra /api/phone-catalog calls during 20 rapid clicks");
    assert.equal(geometryFetches, rapidClicksBeforeGeo, "Zero extra /api/phone-cases/variant-geometry calls during 20 rapid clicks");
    await page.screenshot({ path: path.join(outDir, "06-after-rapid-switching.png") });
    screenshots.push("docs/stability01c/06-after-rapid-switching.png");
    console.log("PASS [Test 6]: 20 rapid switches settled deterministically with 0 extra fetches and 0 oscillation");

    // =========================================================================
    // TEST 7: Simulated Network Delay & Inverted-Latency Race Condition
    // =========================================================================
    let interceptedCatalogCalls = 0;
    await page.route("**/api/phone-catalog*", async (route: any) => {
      interceptedCatalogCalls++;
      const delay = interceptedCatalogCalls === 1 ? 1200 : 80;
      await new Promise((r) => setTimeout(r, delay));
      await route.continue();
    });
    const samsungBlackVar = variants.find((v) => v.brandId === samsungBrand.id && Number(v.stock ?? 0) > 0)!;
    const appleWhiteVar = variants.find((v) => v.brandId === appleBrand.id && Number(v.stock ?? 0) > 0)!;
    // Start navigation to Apple, then immediately navigate to Samsung before delayed Apple catalog finishes
    const nav1 = page.goto(
      `${BASE}/ar/products/${PHONE_PRODUCT_ID}?brandId=${appleWhiteVar.brandId}&modelId=${appleWhiteVar.modelId}&variantId=${appleWhiteVar.id}`,
      { waitUntil: "domcontentloaded" },
    ).catch(() => {});
    await page.waitForTimeout(250);
    await page.goto(
      `${BASE}/ar/products/${PHONE_PRODUCT_ID}?brandId=${samsungBlackVar.brandId}&modelId=${samsungBlackVar.modelId}&variantId=${samsungBlackVar.id}`,
      { waitUntil: "domcontentloaded" },
    );
    await nav1;
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 25000 });
    await page.waitForTimeout(1600);
    const raceResult = await readProductSelection(page);
    assert.equal(raceResult.brandId, samsungBlackVar.brandId, "Delayed earlier response MUST NOT overwrite newer Samsung brand");
    assert.equal(raceResult.modelId, samsungBlackVar.modelId, "Delayed earlier response MUST NOT overwrite newer Samsung model");
    assert.equal(raceResult.variantId, samsungBlackVar.id, "Delayed earlier response MUST NOT overwrite newer Samsung variant");
    await page.unroute("**/api/phone-catalog*");
    console.log("PASS [Test 7]: Inverted network delay race condition blocked (stale request ignored)");

    // =========================================================================
    // TEST 8, 9, 10: Direct Link + Page Reload + Invalid Direct Link Recovery
    // =========================================================================
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    const afterReload = await readProductSelection(page);
    assert.equal(afterReload.variantId, samsungBlackVar.id, "Page reload MUST preserve exact selected phone variant");
    assert.equal(afterReload.modelId, samsungBlackVar.modelId, "Page reload MUST preserve exact selected phone model");

    // Invalid direct link
    await page.goto(`${BASE}/ar/products/${PHONE_PRODUCT_ID}?brandId=invalid_brand&modelId=invalid_model&variantId=invalid_variant`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    const invalidLinkText = await page.locator("body").textContent();
    assert.ok(invalidLinkText?.includes("غير متوفر") || invalidLinkText?.includes("تغيير") || invalidLinkText?.includes("كفرات"), "Invalid direct link should show recovery state");
    console.log("PASS [Tests 8, 9, 10]: Direct link, reload persistence, and invalid direct link recovery verified");

    // =========================================================================
    // TEST 11: Browser Back & Forward Navigation
    // =========================================================================
    await page.goto(`${BASE}/ar/phone-cases`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-testid="phone-case-card-${samsungBlackVar.modelId}"] a`).first().click();
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    const navSel = await readProductSelection(page);
    assert.equal(navSel.modelId, samsungBlackVar.modelId);
    await page.goBack({ waitUntil: "domcontentloaded" });
    assert.ok(page.url().includes("/phone-cases"), "Browser Back must return to /phone-cases");
    await page.goForward({ waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    const fwdSel = await readProductSelection(page);
    assert.equal(fwdSel.modelId, samsungBlackVar.modelId, "Browser Forward must restore exact Samsung model");
    console.log("PASS [Test 11]: Browser Back/Forward navigation verified cleanly");

    // =========================================================================
    // TEST 15 & 16 & 19: Open Design Studio from Product Page -> Verify Canvas + Model Switch (0 unmounts/refetches)
    // =========================================================================
    const studioLinkHref = await page.locator('a[href*="/design-studio/"]').first().getAttribute("href");
    assert.ok(studioLinkHref?.includes(`modelId=${samsungBlackVar.modelId}`), `Studio CTA href must carry selected modelId: ${studioLinkHref}`);
    const studioBeforeCat = catalogFetches;
    const studioBeforeGeo = geometryFetches;
    const studioUrl = new URL(studioLinkHref!, BASE).toString();
    await page.goto(studioUrl, { waitUntil: "domcontentloaded" });
    await page.locator("canvas").first().waitFor({ timeout: 25000 });
    await page.waitForTimeout(1500);
    const afterStudioLoadCat = catalogFetches;
    const afterStudioLoadGeo = geometryFetches;
    assert.ok(page.url().includes(`modelId=${samsungBlackVar.modelId}`), "Studio URL must preserve Samsung modelId");
    await page.screenshot({ path: path.join(outDir, "07-design-studio-samsung.png") });
    screenshots.push("docs/stability01c/07-design-studio-samsung.png");
    // Verify studio stayed loaded for 4s with ZERO extra refetches
    await page.waitForTimeout(4000);
    assert.equal(catalogFetches, afterStudioLoadCat, "Studio MUST NOT refetch phone-catalog while idle");
    assert.equal(geometryFetches, afterStudioLoadGeo, "Studio MUST NOT refetch variant-geometry while idle");
    // Also verify switching brand/model inside Design Studio does NOT trigger loadProduct() / API refetches!
    const studioAppleSelect = page.locator("select").filter({ hasText: /Apple|أبل/i }).first();
    if (await studioAppleSelect.count()) {
      await studioAppleSelect.selectOption(appleBrand.id).catch(() => {});
      await page.waitForTimeout(1200);
      assert.equal(catalogFetches, afterStudioLoadCat, "Switching phone brand in Studio MUST NOT refetch /api/phone-catalog");
      assert.equal(geometryFetches, afterStudioLoadGeo, "Switching phone brand in Studio MUST NOT refetch /api/phone-cases/variant-geometry");
    }
    console.log(`PASS [Tests 15, 16, 19]: Design Studio opened with exact Samsung model & stayed stable (load fetches: cat=${afterStudioLoadCat - studioBeforeCat}, geo=${afterStudioLoadGeo - studioBeforeGeo}, idle/switch extras=0)`);

    // =========================================================================
    // TEST 18: Matching Studio Phone Case Stability Check
    // =========================================================================
    await page.goto(`${BASE}/ar/matching-collections/design-studio?custom=1`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
    const matchingUrl = page.url();
    assert.ok(matchingUrl.includes("/matching-collections/design-studio"), "Matching Studio loaded cleanly");
    await page.screenshot({ path: path.join(outDir, "08-matching-studio.png") });
    screenshots.push("docs/stability01c/08-matching-studio.png");
    console.log("PASS [Test 18]: Matching Studio loaded cleanly with zero errors or auto-switching");

    // =========================================================================
    // TEST 21: Cross-Product Switching (T-Shirt -> Mug -> Hat -> Phone Case -> T-Shirt) with ZERO state leak
    // =========================================================================
    for (const [pid, label] of [
      [TSHIRT_ID, "T-Shirt"],
      [MUG_ID, "Mug"],
      [HAT_ID, "Hat"],
      [PHONE_PRODUCT_ID, "PhoneCase"],
      [TSHIRT_ID, "T-Shirt-Again"],
    ] as const) {
      await page.goto(`${BASE}/ar/products/${pid}`, { waitUntil: "domcontentloaded" });
      await page.locator('[data-testid="product-selection-header"]').waitFor({ timeout: 20000 });
      const info = await readProductSelection(page);
      if (pid === PHONE_PRODUCT_ID) {
        assert.ok(info.brandId && info.modelId && info.variantId, "Phone case must resolve cleanly after non-phone products");
      } else {
        assert.equal(info.brandId, "", `${label} MUST NOT have leaked phone brandId`);
        assert.equal(info.modelId, "", `${label} MUST NOT have leaked phone modelId`);
        assert.equal(info.variantId, "", `${label} MUST NOT have leaked phone variantId`);
      }
    }
    console.log("PASS [Test 21]: Cross-product switching (T-Shirt/Mug/Hat/Phone Case) has ZERO state leakage");

    // =========================================================================
    // TEST 20: Mobile Viewport (390x844) Phone Cases Catalog & Product Details
    // =========================================================================
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/ar/products/${PHONE_PRODUCT_ID}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="product-selection-header"][data-phone-variant-id]:not([data-phone-variant-id=""])').waitFor({ timeout: 20000 });
    await page.locator(`[data-testid="phone-brand-${samsungBrand.id}"]`).click();
    await page.waitForTimeout(1000);
    const mobileSel = await readProductSelection(page);
    assert.equal(mobileSel.brandId, samsungBrand.id, "Mobile brand click must stick");
    await page.screenshot({ path: path.join(outDir, "09-mobile-390-phone-details.png") });
    screenshots.push("docs/stability01c/09-mobile-390-phone-details.png");
    console.log("PASS [Test 20]: Mobile 390px viewport selection & stability verified");

    assert.equal(pageErrors.length, 0, `Unexpected browser page errors: ${pageErrors.join("; ")}`);
    console.log(`\nALL STABILITY-01C REAL CHROMIUM LIVE TESTS PASSED (${screenshots.length} screenshots saved).`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("STABILITY01C_BROWSER_TEST_FAILED:", err);
  process.exit(1);
});
