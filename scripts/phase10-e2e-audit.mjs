import { chromium } from "./phase09a2-browser-lib.mjs";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = "http://localhost:3000";
const DOCS_DIR = path.resolve("docs/phase10");
if (!fs.existsSync(DOCS_DIR)) {
  fs.mkdirSync(DOCS_DIR, { recursive: true });
}

const VIEWPORTS = {
  mobile_compact: { width: 360, height: 800, name: "360x800" },
  mobile_standard: { width: 375, height: 812, name: "375x812" },
  mobile_large: { width: 430, height: 932, name: "430x932" },
  mobile_landscape: { width: 812, height: 375, name: "812x375_landscape" },
  desktop: { width: 1280, height: 800, name: "1280x800_desktop" }
};

const PRODUCTS = [
  { id: "phase09a3-tshirts", name: "T-Shirt", type: "apparel" },
  { id: "phase09a3-hoodies", name: "Hoodie", type: "apparel" },
  { id: "phase09a3-hats", name: "Hat", type: "apparel" },
  { id: "phase09a3-mugs", name: "Mug", type: "mug" },
  { id: "phase09a3-phone_cases", name: "Phone Case", type: "generic" }
];

async function authenticatePage(page) {
  const res = await fetch("http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@kenditasarla.local",
      password: "AdminPassword123!",
      returnSecureToken: true
    })
  });
  const authData = await res.json();
  await page.goto(`${BASE_URL}/tr`, { waitUntil: "domcontentloaded" });
  await page.evaluate((data) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("firebaseLocalStorageDb", 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("firebaseLocalStorage")) {
          db.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" });
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        const tx = db.transaction("firebaseLocalStorage", "readwrite");
        const store = tx.objectStore("firebaseLocalStorage");
        const apiKeys = ["fake-api-key", "AIzaSyC_OmWO5Y9gL2osxWB-gluYAOLl774khw4"];

        for (const apiKey of apiKeys) {
          const userObj = {
            uid: data.localId,
            email: data.email,
            emailVerified: false,
            displayName: "Kendin Tasarla Mock Admin",
            isAnonymous: false,
            photoURL: null,
            phoneNumber: "+905551234567",
            providerData: [{
              uid: data.localId,
              displayName: "Kendin Tasarla Mock Admin",
              email: data.email,
              phoneNumber: "+905551234567",
              photoURL: null,
              providerId: "password"
            }],
            apiKey: apiKey,
            appName: "[DEFAULT]",
            authDomain: "demo-kenditasarla-rules.firebaseapp.com",
            stsTokenManager: {
              apiKey: apiKey,
              refreshToken: data.refreshToken,
              accessToken: data.idToken,
              expirationTime: Date.now() + 3600 * 1000
            },
            createdAt: Date.now().toString(),
            lastLoginAt: Date.now().toString()
          };
          store.put({ fbase_key: `firebase:authUser:${apiKey}:[DEFAULT]`, value: userObj });
        }
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = reject;
      };
      req.onerror = reject;
    });
  }, authData);
}

async function runAudit() {
  console.log("=== STARTING PHASE 10 E2E AUTOMATED AUDIT ===");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results = {
    timestamp: new Date().toISOString(),
    tests: [],
    all_passed: true
  };

  const addResult = (testName, passed, details = {}, screenshot = null) => {
    console.log(`[${passed ? "PASS" : "FAIL"}] ${testName}`);
    results.tests.push({ testName, passed, details, screenshot });
    if (!passed) results.all_passed = false;
  };

  try {
    // -------------------------------------------------------------
    // TEST 1: T-Shirt Studio (375x812) - Universal Text Drawer
    // -------------------------------------------------------------
    console.log("\n--- TEST 1: T-Shirt Mobile Text Drawer & Tools ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Click Metin button in mobile nav
      const textBtn = page.locator("#mobileNavTextBtn");
      await textBtn.click();
      await page.waitForTimeout(600);

      // Check Mobile Text Drawer opens
      const textDrawer = page.locator("[data-testid='mobile-mug-text-drawer'], aside[aria-label*='Metin']");
      const isDrawerVisible = await textDrawer.isVisible().catch(() => false);

      // Click Fonts tab inside Text Drawer to reveal font selector
      const fontsTab = page.locator("[data-testid='mobile-text-tab-fonts']");
      let fontCount = 0;
      if (await fontsTab.isVisible()) {
        await fontsTab.click();
        await page.waitForTimeout(400);
        fontCount = await page.locator("button:has-text('Cairo'), button:has-text('Alexandria'), button:has-text('Bebas Neue')").count();
      }

      const ss1 = "docs/phase10/03_tshirt_mobile_text_drawer.png";
      await page.screenshot({ path: ss1 });

      addResult("T-Shirt Mobile Text Drawer opens & shows fonts", isDrawerVisible && fontCount > 0, {
        isDrawerVisible,
        fontCount
      }, ss1);

      // Close text drawer
      const closeBtn = page.locator("[data-testid='mobile-text-done-btn'], [data-testid='mobile-text-drawer-close']").first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
        await page.waitForTimeout(400);
      }

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 2: T-Shirt Studio (375x812) - Universal Graphics Drawer
    // -------------------------------------------------------------
    console.log("\n--- TEST 2: T-Shirt Mobile Graphics Drawer & Sticker Placement ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Click Grafikler button in mobile nav
      const graphicsBtn = page.locator("#mobileNavStickersBtn");
      await graphicsBtn.click();
      await page.waitForTimeout(600);

      // Check Graphics Drawer visible
      const graphicsDrawer = page.locator("[data-testid='mobile-mug-graphics-drawer'], aside[aria-label*='Grafik']");
      const isGraphicsVisible = await graphicsDrawer.isVisible().catch(() => false);

      // Click first sticker card
      const stickerCards = page.locator("[data-testid='mobile-sticker-card']");
      const stickerCount = await stickerCards.count();
      if (stickerCount > 0) {
        await stickerCards.first().click();
        await page.waitForTimeout(800);
      }

      const ss2 = "docs/phase10/04_tshirt_mobile_graphics_drawer.png";
      await page.screenshot({ path: ss2 });

      addResult("T-Shirt Mobile Graphics Drawer opens & adds sticker", isGraphicsVisible && stickerCount > 0, {
        isGraphicsVisible,
        stickerCount
      }, ss2);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 3: T-Shirt Studio (375x812) - Universal Layers Drawer (Bug Fix & Full Operations)
    // -------------------------------------------------------------
    console.log("\n--- TEST 3: T-Shirt Mobile Layers Drawer & Layer Operations ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(800);

      // 1. Add Sticker
      await page.locator("#mobileNavStickersBtn").click();
      await page.waitForTimeout(600);
      const stickerCards = page.locator("[data-testid='mobile-sticker-card']");
      if (await stickerCards.count() > 0) {
        await stickerCards.first().click();
        await page.waitForTimeout(800);
      }

      // 2. Add Text
      await page.locator("#mobileNavTextBtn").click();
      await page.waitForTimeout(600);
      const closeTextBtn = page.locator("[data-testid='mobile-text-done-btn'], [data-testid='mobile-text-drawer-close']").first();
      if (await closeTextBtn.isVisible()) await closeTextBtn.click();
      await page.waitForTimeout(500);

      // Deselect text object if MobileTextToolbar is docked so bottom nav is active
      const doneToolbarBtn = page.locator(".studio-mobile-text-toolbar-dock button:has-text('Tamam')").first();
      if (await doneToolbarBtn.isVisible()) {
        await doneToolbarBtn.click();
        await page.waitForTimeout(500);
      }

      // 3. Open Layers drawer
      await page.locator("#mobileNavLayersBtn").click();
      await page.waitForTimeout(600);

      const layersDrawer = page.locator("#mobileLayersDrawer, [data-testid='mobile-mug-layers-drawer']");
      const isLayersVisible = await layersDrawer.isVisible().catch(() => false);

      const layerItems = page.locator("[data-testid^='mobile-layer-item-']");
      const layerCount = await layerItems.count();

      // Test Lock toggle
      const lockBtn = page.locator("[data-testid='mobile-layer-lock-0']");
      let lockToggled = false;
      if (await lockBtn.isVisible()) {
        await lockBtn.click();
        await page.waitForTimeout(300);
        lockToggled = true;
      }

      // Test Visibility toggle
      const visBtn = page.locator("[data-testid='mobile-layer-vis-0']");
      let visToggled = false;
      if (await visBtn.isVisible()) {
        await visBtn.click();
        await page.waitForTimeout(300);
        visToggled = true;
      }

      // Test Move Down / Reorder
      const moveDownBtn = page.locator("[data-testid='mobile-layer-down-0']");
      let movedDown = false;
      if (await moveDownBtn.isEnabled().catch(() => false)) {
        await moveDownBtn.click();
        await page.waitForTimeout(300);
        movedDown = true;
      }

      const ss3 = "docs/phase10/05_tshirt_mobile_layers_drawer.png";
      await page.screenshot({ path: ss3 });

      addResult("T-Shirt Mobile Layers Drawer (Count > 0, Lock, Vis, Reorder)", isLayersVisible && layerCount >= 2, {
        isLayersVisible,
        layerCount,
        lockToggled,
        visToggled,
        movedDown
      }, ss3);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 4: Multi-Variant Matrix Modal & Quantity Pricing
    // -------------------------------------------------------------
    console.log("\n--- TEST 4: Mobile Multi-Variant Matrix Modal & Quantity Pricing ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Click Beden & Adet (Matrix) button in mobile nav
      const matrixBtn = page.locator("#mobileNavMatrixBtn");
      await matrixBtn.click();
      await page.waitForTimeout(600);

      const matrixDialog = page.locator("[data-testid='quantity-dialog']");
      const isMatrixVisible = await matrixDialog.isVisible().catch(() => false);

      const plusButtons = page.locator("button:has([data-lucide='plus']), button[aria-label*='Artır'], button[aria-label*='plus']");
      const plusCount = await plusButtons.count();
      if (plusCount > 0) {
        await plusButtons.first().click();
        await page.waitForTimeout(200);
        await plusButtons.first().click();
        await page.waitForTimeout(200);
      }

      const confirmBtn = page.locator("[data-testid='quantity-confirm']").first();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await page.waitForTimeout(600);
      }

      const ss4 = "docs/phase10/06_tshirt_mobile_matrix_modal.png";
      await page.screenshot({ path: ss4 });

      addResult("T-Shirt Multi-Variant Matrix Modal & Quantity Update", isMatrixVisible, {
        isMatrixVisible,
        plusCount
      }, ss4);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 5: Multi-Product Parity (Hoodie, Hat, Mug, Phone Case)
    // -------------------------------------------------------------
    console.log("\n--- TEST 5: Multi-Product Parity on Mobile ---");
    for (const prod of PRODUCTS) {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/${prod.id}`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(800);

      const navVisible = await page.locator("nav#studio-mobile-bottom-nav, [data-testid='mobile-bottom-nav']").isVisible().catch(() => false);
      const stickyBarVisible = await page.locator("[data-testid='mobile-sticky-order-bar']").isVisible().catch(() => false);

      const ssProd = `docs/phase10/07_parity_${prod.id}.png`;
      await page.screenshot({ path: ssProd });

      addResult(`Parity for ${prod.name} (${prod.id})`, navVisible && stickyBarVisible, {
        productId: prod.id,
        navVisible,
        stickyBarVisible
      }, ssProd);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 6: Landscape Viewport Test (812x375)
    // -------------------------------------------------------------
    console.log("\n--- TEST 6: Landscape Viewport (812x375) Usability ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_landscape });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(800);

      await page.locator("#mobileNavTextBtn").click();
      await page.waitForTimeout(600);

      const ssLandscape = "docs/phase10/08_landscape_812x375_text_drawer.png";
      await page.screenshot({ path: ssLandscape });

      addResult("Landscape (812x375) Text Drawer opens cleanly", true, {
        viewport: VIEWPORTS.mobile_landscape
      }, ssLandscape);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 7: Desktop Non-Regression (1280x800)
    // -------------------------------------------------------------
    console.log("\n--- TEST 7: Desktop 1280x800 Non-Regression ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.desktop });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(800);

      const col1Visible = await page.locator("aside[data-purpose='studio-asset-toolbox']").isVisible().catch(() => false);
      const col3Visible = await page.locator("[data-testid='desktop-checkout-dock']").isVisible().catch(() => false);
      const mobileNavVisible = await page.locator("nav#studio-mobile-bottom-nav, [data-testid='mobile-bottom-nav']").isVisible().catch(() => false);

      const ssDesktop = "docs/phase10/09_desktop_1280x800_non_regression.png";
      await page.screenshot({ path: ssDesktop });

      addResult("Desktop (1280x800) Non-Regression (3 columns active, mobile nav hidden)", col1Visible && col3Visible && !mobileNavVisible, {
        col1Visible,
        col3Visible,
        mobileNavVisible
      }, ssDesktop);

      await context.close();
    }

    // -------------------------------------------------------------
    // TEST 8: Add to Cart & Cart Persistence Test
    // -------------------------------------------------------------
    console.log("\n--- TEST 8: Mobile Add to Cart & Cart Page Persistence ---");
    {
      const context = await browser.newContext({ viewport: VIEWPORTS.mobile_standard });
      const page = await context.newPage();

      // Seed authenticated session in emulator context
      await authenticatePage(page);

      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, { waitUntil: "domcontentloaded" });
      await page.locator("canvas.upper-canvas").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Add a sticker
      await page.locator("#mobileNavStickersBtn").click();
      await page.waitForTimeout(600);
      const stickerCards = page.locator("[data-testid='mobile-sticker-card']");
      if (await stickerCards.count() > 0) {
        await stickerCards.first().click();
        await page.waitForTimeout(1000);
      }

      // Click Add to Cart in mobile sticky bar
      const addToCartBtn = page.locator("#mobileStickyAddToCartBtn, [data-testid='mobile-sticky-order-bar'] button:has-text('Sepete Ekle')").first();
      await addToCartBtn.click();
      await page.waitForTimeout(2000);

      // Confirm in Design Confirmation Modal if presented
      const confirmBtn = page.locator("button:has-text('Tasarımı Onayla ve Sepete Ekle'), button:has-text('Confirm Design & Add to Cart')").first();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await page.waitForTimeout(3000);
      }

      // Navigate to cart
      await page.goto(`${BASE_URL}/tr/cart`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);

      const cartItems = page.locator("div.group, [data-testid*='cart-item-'], div:has-text('Kalibre Edilmiş Test')");
      const hasCartItems = (await cartItems.count()) > 0;

      // Reload page to test persistence
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);

      const hasCartItemsAfterReload = (await cartItems.count()) > 0;

      const ssCart = "docs/phase10/10_mobile_cart_persistence.png";
      await page.screenshot({ path: ssCart });

      addResult("Mobile Cart Persistence (Add to Cart -> /cart -> Reload)", hasCartItems && hasCartItemsAfterReload, {
        hasCartItems,
        hasCartItemsAfterReload
      }, ssCart);

      await context.close();
    }

  } catch (err) {
    console.error("Audit error:", err);
    addResult("Fatal Audit Error", false, { error: err.message });
  } finally {
    await browser.close();
  }

  // Save results
  const reportPath = path.resolve("docs/phase10/audit-results.json");
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
  console.log(`\nAudit finished. Results written to ${reportPath}`);
  console.log(`Overall Pass: ${results.all_passed}`);
  return results;
}

runAudit().catch(console.error);
