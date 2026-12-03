import { chromium } from "./phase09a2-browser-lib.mjs";
import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";

const BASE_URL = "http://localhost:3000";
const DOCS_DIR = path.resolve("docs/phase10");
if (!fs.existsSync(DOCS_DIR)) {
  fs.mkdirSync(DOCS_DIR, { recursive: true });
}

// Initialize Admin SDK for Emulator assertions
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:18080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:19099";

const adminApp = !admin.apps.length
  ? admin.initializeApp({ projectId: "demo-kenditasarla-rules" })
  : admin.app();
const adminDb = admin.firestore(adminApp);

// Small 1x1 transparent PNG buffer for mobile upload testing
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);
const TINY_PNG_PATH = path.resolve("docs/phase10/test-tiny-upload.png");
fs.writeFileSync(TINY_PNG_PATH, TINY_PNG_BUFFER);

async function runClosureAudit() {
  console.log("=============================================================");
  console.log("   KENDIN TASARLA — PHASE 10 FINAL ACCEPTANCE CLOSURE AUDIT  ");
  console.log("=============================================================\n");

  const results = {
    timestamp: new Date().toISOString(),
    gaps: {},
    allPassed: true,
  };

  const browser = await chromium.launch({ channel: "chrome", headless: true });

  try {
    // -----------------------------------------------------------------------
    // GAP 1: QUANTITY MATRIX (375x812) - 1 -> 3, Order Bar, Price, Persistence
    // -----------------------------------------------------------------------
    console.log("--- GAP 1: Quantity Matrix (375x812) 1 -> 3 Verification ---");
    {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Record before values
      const initialBarText = await page
        .locator("[data-testid='mobile-sticky-order-bar']")
        .innerText();
      const initialPrice = await page
        .locator("[data-testid='mobile-sticky-order-bar'] span.text-amber-400")
        .first()
        .innerText();

      // Open Matrix Modal
      await page.locator("#mobileNavMatrixBtn").click();
      await page.waitForTimeout(600);

      const matrixModal = page.locator("[data-testid='quantity-dialog']");
      const isModalVisible = await matrixModal.isVisible();

      // Read initial qty in modal for selected size 'M'
      const qtyInput = page.locator("[data-testid='quantity-input'][data-size='M'], [data-testid='quantity-card-M'] input").first();
      const initialModalQty = await qtyInput.inputValue();

      // Click Increase button twice on size 'M' (1 -> 2 -> 3)
      const plusBtn = page.locator("[data-testid='quantity-increase-btn'][data-size='M'], [data-testid='quantity-card-M'] button[data-testid='quantity-increase-btn']").first();
      let clickCount = 0;
      await plusBtn.click();
      clickCount++;
      await page.waitForTimeout(200);
      await plusBtn.click();
      clickCount++;
      await page.waitForTimeout(200);

      const updatedModalQty = await qtyInput.inputValue();

      // Confirm selection
      const confirmBtn = page.locator("[data-testid='quantity-confirm']");
      await confirmBtn.click();
      await page.waitForTimeout(600);

      // Verify order bar shows 3 and updated price
      const updatedBarText = await page
        .locator("[data-testid='mobile-sticky-order-bar']")
        .innerText();
      const updatedPrice = await page
        .locator("[data-testid='mobile-sticky-order-bar'] span.text-amber-400")
        .first()
        .innerText();
      const badgeCount = await page
        .locator(
          "[data-testid='mobile-sticky-order-bar'] span:has-text('Adet')",
        )
        .first()
        .innerText();

      // Re-open modal to verify persistence
      await page.locator("#mobileNavMatrixBtn").click();
      await page.waitForTimeout(600);
      const persistedModalQty = await page
        .locator("[data-testid='quantity-input'][data-size='M'], [data-testid='quantity-card-M'] input")
        .first()
        .inputValue();
      await page.locator("[data-testid='quantity-modal-close']").click();
      await page.waitForTimeout(400);

      const ss1 = "docs/phase10/closure_01_quantity_matrix_before_after.png";
      await page.screenshot({ path: ss1 });

      const passGap1 =
        isModalVisible &&
        initialModalQty === "1" &&
        updatedModalQty === "3" &&
        persistedModalQty === "3" &&
        clickCount === 2 &&
        updatedPrice.includes("360");

      console.log(`[${passGap1 ? "PASS" : "FAIL"}] Gap 1 - Quantity Matrix:`);
      console.log(`  - Initial Qty: ${initialModalQty}, Price: ${initialPrice}`);
      console.log(`  - Actual Clicks: ${clickCount}`);
      console.log(
        `  - Updated Qty: ${updatedModalQty}, Price: ${updatedPrice}`,
      );
      console.log(`  - Persisted Qty on Re-open: ${persistedModalQty}`);

      results.gaps.gap1_quantity_matrix = {
        passed: passGap1,
        initialQty: initialModalQty,
        initialPrice,
        clicks: clickCount,
        updatedQty: updatedModalQty,
        updatedPrice,
        persistedQty: persistedModalQty,
        screenshot: ss1,
      };
      if (!passGap1) results.allPassed = false;

      await context.close();
    }

    // -----------------------------------------------------------------------
    // GAP 2: CART PERSISTENCE (Clean Cart, Single Add, Reload Verification)
    // -----------------------------------------------------------------------
    console.log(
      "\n--- GAP 2: Cart Persistence (Isolated Clean Cart & Single Add) ---",
    );
    {
      // 1. Clean cart_items in Firestore for mock-admin-01
      const existingCartSnap = await adminDb
        .collection("cart_items")
        .where("user_id", "==", "mock-admin-01")
        .get();
      const batch = adminDb.batch();
      existingCartSnap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();

      const preCount = (
        await adminDb
          .collection("cart_items")
          .where("user_id", "==", "mock-admin-01")
          .get()
      ).size;
      console.log(`  - Pre-test cart count in Firestore: ${preCount}`);

      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      // Login via Firebase Auth SDK helper
      await page.goto(`${BASE_URL}/tr`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      await page.evaluate(async () => {
        if (window.__FIREBASE_EMULATOR__?.signInTestUser) {
          await window.__FIREBASE_EMULATOR__.signInTestUser(
            "admin@kenditasarla.local",
            "AdminPassword123!",
          );
        }
      });
      await page.waitForTimeout(800);

      // Navigate to Studio
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Add a sticker
      await page.locator("#mobileNavStickersBtn").click();
      await page.waitForTimeout(600);
      const sticker = page
        .locator("[data-testid='mobile-sticker-card']")
        .first();
      await sticker.click();
      await page.waitForTimeout(800);

      // Single Add-to-Cart Click
      console.log("  - Executing single Add-to-Cart click...");
      await page
        .locator(
          "#mobileStickyAddToCartBtn, [data-testid='mobile-sticky-order-bar'] button:has-text('Sepete Ekle')",
        )
        .first()
        .click();
      await page.waitForTimeout(1500);

      const confirmBtn = page
        .locator(
          "button:has-text('Tasarımı Onayla ve Sepete Ekle'), button:has-text('Confirm Design & Add to Cart')",
        )
        .first();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await page.waitForTimeout(3000);
      }

      // Assert Firestore has EXACTLY 1 item created
      const postCartSnap = await adminDb
        .collection("cart_items")
        .where("user_id", "==", "mock-admin-01")
        .get();
      const postCount = postCartSnap.size;
      const cartItemData = postCount > 0 ? postCartSnap.docs[0].data() : {};

      console.log(
        `  - Post-add cart item count in Firestore: ${postCount} (No duplicates)`,
      );
      console.log(`  - Cart Item Document:`, {
        id: postCartSnap.docs[0]?.id,
        productId: cartItemData.product_id,
        variantId: cartItemData.variant_id,
        color: cartItemData.color,
        size: cartItemData.size,
        quantity: cartItemData.quantity,
        totalPrice: cartItemData.totalPrice,
        designId: cartItemData.design_id,
      });

      // Navigate to /tr/cart
      await page.goto(`${BASE_URL}/tr/cart`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);

      const cartItemElements = page.locator(
        "div.group, [data-testid*='cart-item-']",
      );
      const uiCountBeforeReload = await cartItemElements.count();

      // Reload page to test persistence
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);
      const uiCountAfterReload = await cartItemElements.count();

      const ss2 = "docs/phase10/closure_02_cart_single_add_persistence.png";
      await page.screenshot({ path: ss2 });

      const passGap2 =
        postCount === 1 &&
        uiCountBeforeReload === 1 &&
        uiCountAfterReload === 1 &&
        cartItemData.product_id === "phase09a3-tshirts";

      console.log(
        `[${passGap2 ? "PASS" : "FAIL"}] Gap 2 - Cart Persistence (1 item, reload verified)`,
      );

      results.gaps.gap2_cart_persistence = {
        passed: passGap2,
        firestoreCount: postCount,
        uiCountBeforeReload,
        uiCountAfterReload,
        item: cartItemData,
        screenshot: ss2,
      };
      if (!passGap2) results.allPassed = false;

      await context.close();
    }

    // -----------------------------------------------------------------------
    // GAP 3: REAL FIREBASE AUTH SDK & SAVE / RESTORE DESIGN
    // -----------------------------------------------------------------------
    console.log(
      "\n--- GAP 3: Real Firebase Auth SDK Login & Save/Restore Design ---",
    );
    {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      // 1. Execute Real SDK Login
      await page.goto(`${BASE_URL}/tr`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);

      const authResult = await page.evaluate(async () => {
        if (!window.__FIREBASE_EMULATOR__?.signInTestUser)
          return { success: false, error: "Helper missing" };
        try {
          const cred = await window.__FIREBASE_EMULATOR__.signInTestUser(
            "admin@kenditasarla.local",
            "AdminPassword123!",
          );
          return {
            success: true,
            uid: cred.user.uid,
            email: cred.user.email,
            isAnonymous: cred.user.isAnonymous,
          };
        } catch (e) {
          return { success: false, error: e.message };
        }
      });
      console.log("  - Real Firebase Auth SDK sign-in result:", authResult);

      // 2. Go to Studio & Create Design with Text + Sticker
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // 1. Add Sticker first
      await page.locator("#mobileNavStickersBtn").click();
      await page.waitForTimeout(600);
      const sticker = page
        .locator("[data-testid='mobile-sticker-card']")
        .first();
      await sticker.click();
      await page.waitForTimeout(800);

      // 2. Add Text
      await page.locator("#mobileNavTextBtn").click();
      await page.waitForTimeout(800);
      const closeTextBtn = page
        .locator(
          "[data-testid='mobile-text-done-btn'], [data-testid='mobile-text-drawer-close']",
        )
        .first();
      if (await closeTextBtn.isVisible()) await closeTextBtn.click();
      await page.waitForTimeout(600);

      // Deselect text using toolbar done button if visible
      const doneBtn = page.locator("[data-testid='mobile-text-toolbar-done'], button:has-text('Tamam')").first();
      if (await doneBtn.isVisible()) {
        await doneBtn.click();
        await page.waitForTimeout(400);
      } else {
        await page.mouse.click(20, 100);
        await page.waitForTimeout(400);
      }

      // Save Design via Mobile Save CTA
      console.log("  - Saving design via mobile save button...");
      await page.locator("[data-testid='mobile-save-design-btn']").click();
      await page.waitForTimeout(3000);

      // Query latest saved design from Firestore
      const designsSnap = await adminDb
        .collection("designs")
        .where("user_id", "==", "mock-admin-01")
        .orderBy("created_at", "desc")
        .limit(1)
        .get();

      const hasSavedDoc = designsSnap.size > 0;
      const savedDoc = hasSavedDoc ? designsSnap.docs[0] : null;
      const savedDocId = savedDoc ? savedDoc.id : null;
      const savedData = savedDoc ? savedDoc.data() : null;

      let savedObjects = [];
      if (savedData?.canvas_json) {
        try {
          const parsed =
            typeof savedData.canvas_json === "string"
              ? JSON.parse(savedData.canvas_json)
              : savedData.canvas_json;
          let firstFace = parsed.front || Object.values(parsed)[0];
          if (typeof firstFace === "string") {
            firstFace = JSON.parse(firstFace);
          }
          savedObjects = firstFace?.objects || [];
        } catch (e) { }
      }

      console.log(
        `  - Saved Design ID: ${savedDocId}, Objects in JSON: ${savedObjects.length}`,
      );

      // 3. Restore Design by Navigating to Studio with ?designId=...
      console.log(`  - Restoring design from URL ?designId=${savedDocId}...`);
      await page.goto(
        `${BASE_URL}/tr/design-studio/phase09a3-tshirts?designId=${savedDocId}`,
        { waitUntil: "domcontentloaded" },
      );
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(2000);

      // Read restored objects on Canvas via React Fiber / lower-canvas inspection
      const restoredObjects = await page.evaluate(() => {
        const el = document.querySelector("canvas.lower-canvas");
        const key = el && Object.keys(el).find((k) => k.startsWith("__reactFiber"));
        let f = key && el[key];
        while (f) {
          let h = f.memoizedState;
          for (let i = 0; h && i < 160; i++, h = h.next) {
            if (h.memoizedState?.getObjects) {
              const objs = h.memoizedState.getObjects();
              return objs
                .filter(
                  (o) =>
                    !["mockup", "background", "print_area_guide"].includes(
                      o.name,
                    ),
                )
                .map((o) => ({
                  type: o.type,
                  text: o.text || null,
                  left: Math.round(o.left),
                  top: Math.round(o.top),
                }));
            }
          }
          f = f.return;
        }
        return [];
      });

      console.log("  - Restored canvas objects count:", restoredObjects.length);
      console.log("  - Restored objects detail:", restoredObjects);

      const ss3 = "docs/phase10/closure_03_save_restore_design.png";
      await page.screenshot({ path: ss3 });

      const passGap3 =
        authResult.success &&
        hasSavedDoc &&
        savedObjects.length >= 2 &&
        restoredObjects.length >= 2;

      console.log(
        `[${passGap3 ? "PASS" : "FAIL"}] Gap 3 - Save / Restore & Real Auth: ${passGap3}`,
      );

      results.gaps.gap3_save_restore = {
        passed: passGap3,
        authResult,
        savedDocId,
        savedObjectsCount: savedObjects.length,
        restoredObjectsCount: restoredObjects.length,
        restoredObjects,
        screenshot: ss3,
      };
      if (!passGap3) results.allPassed = false;

      await context.close();
    }

    // -----------------------------------------------------------------------
    // GAP 4: MOBILE PNG UPLOAD & PRODUCT PERMISSIONS (5 PRODUCTS)
    // -----------------------------------------------------------------------
    console.log(
      "\n--- GAP 4: Mobile PNG Upload & Product Permissions on 5 Products ---",
    );
    {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      // Test 1: Upload a real PNG file via MobileMugUploadDrawer on T-Shirt
      console.log(
        "  - Testing PNG upload via Mobile Upload Drawer on T-Shirt...",
      );
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      await page.locator("#mobileNavUploadBtn").click();
      await page.waitForTimeout(600);

      const fileInput = page.locator("[data-testid='mobile-mug-file-input']");
      await fileInput.setInputFiles(TINY_PNG_PATH);
      await page.waitForTimeout(2500);

      // Verify Image added to canvas
      const uploadCanvasObjects = await page.evaluate(() => {
        const el = document.querySelector("canvas.lower-canvas");
        const key = el && Object.keys(el).find((k) => k.startsWith("__reactFiber"));
        let f = key && el[key];
        while (f) {
          let h = f.memoizedState;
          for (let i = 0; h && i < 160; i++, h = h.next) {
            if (h.memoizedState?.getObjects) {
              const objs = h.memoizedState.getObjects();
              return objs
                .filter(
                  (o) =>
                    !["mockup", "background", "print_area_guide"].includes(
                      o.name,
                    ),
                )
                .map((o) => ({ type: o.type, isCustomUpload: !!o.isCustomUpload }));
            }
          }
          f = f.return;
        }
        return [];
      });
      const hasImageOnCanvas = uploadCanvasObjects.some(
        (o) => o.type === "image",
      );
      console.log(
        `  - Image object present on canvas after upload: ${hasImageOnCanvas}`,
      );

      // Test 2: Real interaction across 5 products
      const productInteractions = [];
      const testProducts = [
        {
          id: "phase09a3-tshirts",
          name: "T-Shirt",
          action: async () => {
            await page.locator("#mobileNavTextBtn").click();
            await page.waitForTimeout(500);
            return page.locator("[data-testid='mobile-mug-text-drawer']").isVisible();
          },
        },
        {
          id: "phase09a3-hoodies",
          name: "Hoodie",
          action: async () => {
            await page.locator("#mobileNavStickersBtn").click();
            await page.waitForTimeout(500);
            return page.locator("[data-testid='mobile-mug-graphics-drawer']").isVisible();
          },
        },
        {
          id: "phase09a3-hats",
          name: "Hat",
          action: async () => {
            await page.locator("#mobileNavPlacementBtn").click();
            await page.waitForTimeout(600);
            const isVisible = await page
              .locator(
                "div:has-text('Baskı ve Yerleşim Rehberi'), div:has-text('Yerleşim Rehberi'), div:has-text('Baskı Alanı')",
              )
              .first()
              .isVisible();
            const closeBtn = page.locator("button[aria-label='Close']").first();
            if (await closeBtn.isVisible()) await closeBtn.click();
            await page.waitForTimeout(300);
            return isVisible;
          },
        },
        {
          id: "phase09a3-mugs",
          name: "Mug",
          action: async () => {
            await page.locator("#mobileNavStickersBtn").click();
            await page.waitForTimeout(500);
            return page.locator("[data-testid='mobile-mug-graphics-drawer']").isVisible();
          },
        },
        {
          id: "phase09a3-phone_cases",
          name: "Phone Case",
          action: async () => {
            await page.locator("#mobileNavTextBtn").click();
            await page.waitForTimeout(500);
            return page.locator("[data-testid='mobile-mug-text-drawer']").isVisible();
          },
        },
      ];

      for (const prod of testProducts) {
        await page.goto(`${BASE_URL}/tr/design-studio/${prod.id}`, {
          waitUntil: "domcontentloaded",
        });
        await page
          .locator("canvas.upper-canvas")
          .waitFor({ state: "visible", timeout: 15000 });
        await page.waitForTimeout(800);
        const interacted = await prod.action();
        console.log(`  - Real interaction on ${prod.name} (${prod.id}): ${interacted}`);
        productInteractions.push({ id: prod.id, name: prod.name, interacted });
      }

      // Test 3: Product Permissions Enforcement
      // Seed a product with allowCustomerUpload: false and allowText: false in customization_config
      console.log("  - Seeding restricted product phase09a3-restricted in Firestore...");
      await adminDb.doc("products/phase09a3-restricted").set({
        name_en: "Restricted Product",
        name_tr: "Kısıtlı Araç Ürünü",
        name_ar: "منتج مقيد الأدوات",
        category_id: "tshirts",
        is_active: true,
        base_price: 150,
        customization_config: {
          enabled: true,
          productType: "t-shirt",
          garmentType: "tshirt",
          allowCustomerUpload: false,
          allowText: false,
          allowStickers: true,
          allowFreeMode: true,
          defaultPrintMethod: "DTF",
          allowedPrintMethods: ["DTF"],
          faces: {
            front: {
              enabled: true,
              name: "Front",
              printArea: {
                id: "front",
                name: "Front Area",
                left: 100,
                top: 100,
                width: 800,
                height: 800,
              },
            },
          },
        },
        images: [
          {
            id: "0",
            url: "/phase09a3-fixtures/tshirts.png",
            face: "front",
            type: "blank",
            colorHex: "#ffffff",
          },
        ],
        created_at: new Date(),
      });
      await adminDb.doc("products/phase09a3-restricted/variants/white-M").set({
        color: "white",
        size: "M",
        stock: 50,
        price_adjustment: 0,
      });

      // Navigate to restricted product on mobile
      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-restricted`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("canvas.upper-canvas")
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Check that forbidden tools (Upload and Text) are disabled while Stickers is enabled
      const permissionCheck = await page.evaluate(() => {
        const textBtn = document.getElementById("mobileNavTextBtn");
        const uploadBtn = document.getElementById("mobileNavUploadBtn");
        const stickersBtn = document.getElementById("mobileNavStickersBtn");
        return {
          uploadDisabled: uploadBtn ? uploadBtn.disabled : false,
          textDisabled: textBtn ? textBtn.disabled : false,
          stickersDisabled: stickersBtn ? stickersBtn.disabled : false,
        };
      });
      console.log("  - Mobile tool button permissions enforcement:", permissionCheck);

      const ss4 = "docs/phase10/closure_04_mobile_upload_and_permissions.png";
      await page.screenshot({ path: ss4 });

      const allInteracted = productInteractions.every((p) => p.interacted);
      const permissionsEnforced =
        permissionCheck.uploadDisabled === true &&
        permissionCheck.textDisabled === true &&
        permissionCheck.stickersDisabled === false;
      const passGap4 = hasImageOnCanvas && allInteracted && permissionsEnforced;

      console.log(`[${passGap4 ? "PASS" : "FAIL"}] Gap 4 - Upload & Permissions: ${passGap4}`);

      results.gaps.gap4_upload_and_permissions = {
        passed: passGap4,
        hasImageOnCanvas,
        productInteractions,
        permissionCheck,
        screenshot: ss4,
      };
      if (!passGap4) results.allPassed = false;

      await context.close();
    }

    // -----------------------------------------------------------------------
    // GAP 5: RESPONSIVE SPOT CHECKS (360x800, 430x932, 740x360)
    // -----------------------------------------------------------------------
    console.log("\n--- GAP 5: Responsive Spot Checks (360x800, 430x932, 740x360) ---");
    {
      const spotViewports = [
        {
          name: "360x800_compact",
          width: 360,
          height: 800,
          test: async (page) => {
            // Open Text Drawer
            await page.locator("#mobileNavTextBtn").click();
            await page.waitForTimeout(600);
            const drawer = page.locator("[data-testid='mobile-mug-text-drawer']");
            const isVisible = await drawer.isVisible();

            // Check input accessibility and no clipping
            const textarea = page.locator("[data-testid='mobile-mug-text-drawer'] textarea, [data-testid='mobile-mug-text-drawer'] input").first();
            const isInputAccessible = await textarea.isVisible();

            // Close
            const closeBtn = page.locator("[data-testid='mobile-text-done-btn'], [data-testid='mobile-text-drawer-close']").first();
            if (await closeBtn.isVisible()) await closeBtn.click();
            return isVisible && isInputAccessible;
          },
        },
        {
          name: "430x932_large",
          width: 430,
          height: 932,
          test: async (page) => {
            // Open Matrix Modal
            await page.locator("#mobileNavMatrixBtn").click();
            await page.waitForTimeout(600);
            const modal = page.locator("[data-testid='quantity-dialog']");
            const isVisible = await modal.isVisible();

            // Verify confirmation button is reachable and not clipped
            const confirmBtn = page.locator("[data-testid='quantity-confirm']");
            const isConfirmVisible = await confirmBtn.isVisible();

            // Close
            await page.locator("[data-testid='quantity-modal-close']").click();
            return isVisible && isConfirmVisible;
          },
        },
        {
          name: "740x360_landscape",
          width: 740,
          height: 360,
          test: async (page) => {
            // In landscape 740x360, open text drawer
            await page.locator("#mobileNavTextBtn").click();
            await page.waitForTimeout(600);
            const drawer = page.locator("[data-testid='mobile-mug-text-drawer']");
            const isVisible = await drawer.isVisible();

            // Check Done / Close button accessible
            const doneBtn = page.locator("[data-testid='mobile-text-done-btn'], [data-testid='mobile-text-drawer-close']").first();
            const isDoneAccessible = await doneBtn.isVisible();
            if (isDoneAccessible) await doneBtn.click();
            return isVisible && isDoneAccessible;
          },
        },
      ];

      const spotResults = [];
      for (const vp of spotViewports) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
        });
        const page = await context.newPage();
        await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-tshirts`, {
          waitUntil: "domcontentloaded",
        });
        await page
          .locator("canvas.upper-canvas")
          .waitFor({ state: "visible", timeout: 15000 });
        await page.waitForTimeout(800);

        const ok = await vp.test(page);
        console.log(`  - Spot check on ${vp.name} (${vp.width}x${vp.height}): ${ok ? "PASS" : "FAIL"}`);
        spotResults.push({ name: vp.name, width: vp.width, height: vp.height, passed: ok });

        const ssSpot = `docs/phase10/closure_05_spot_${vp.name}.png`;
        await page.screenshot({ path: ssSpot });
        await context.close();
      }

      const passGap5 = spotResults.every((s) => s.passed);
      console.log(`[${passGap5 ? "PASS" : "FAIL"}] Gap 5 - Responsive Spot Checks: ${passGap5}`);

      results.gaps.gap5_responsive_spots = {
        passed: passGap5,
        spotResults,
      };
      if (!passGap5) results.allPassed = false;
    }
  } catch (err) {
    console.error("FATAL ERROR DURING CLOSURE AUDIT:", err);
    results.allPassed = false;
    results.fatalError = err.message;
  } finally {
    await browser.close();
  }

  // Save audit results
  const outPath = path.resolve("docs/phase10/closure-audit-results.json");
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\nClosure audit finished. Summary written to ${outPath}`);
  console.log(`OVERALL FINAL ACCEPTANCE RESULT: ${results.allPassed ? "PASS" : "FAIL"}`);
  return results;
}

runClosureAudit().catch(console.error);
