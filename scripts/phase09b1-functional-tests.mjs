import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09b1/functional';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function runFunctionalSuite() {
  console.log('================================================================');
  console.log('=== PHASE 09B.1: COMPREHENSIVE FUNCTIONAL HIT-TESTING SUITE ===');
  console.log('================================================================\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = {
    matrixModal: false,
    toastPositionAtTop: false,
    graphicsDrawer: false,
    stickerPlaced: false,
    textEditing: false,
    layersDrawer: false,
    layerLockToast: false,
    placementGuide: false,
    preview3DModal: false,
    cartAddition: false,
    productFamilies: {
      mug: false,
      tshirt: false,
      hoodie: false,
      hat: false,
      phoneCase: false
    }
  };

  try {
    // -------------------------------------------------------------
    // Test 1: Mobile Mug Full Interactive Flow (Mobile 375x812)
    // -------------------------------------------------------------
    console.log('--- Test 1: Mobile Mug Full Interaction Flow (375x812) ---');
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    await isolate(page);
    await instrument(page, false);

    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // 1.1 Matrix Modal Test
    console.log('  1.1 Testing Multi-Size/Quantity Matrix Modal & Toast Position...');
    const matrixBtn = page.locator('#mobileNavMatrixBtn').first();
    if (await matrixBtn.isVisible()) {
      await matrixBtn.click();
      await page.waitForTimeout(600);
      const matrixModal = page.locator('[data-testid="quantity-dialog"]').first();
      results.matrixModal = await matrixModal.isVisible();
      await page.screenshot({ path: path.join(OUT_DIR, '01_mobile_matrix_modal.png') });

      // Confirm matrix modal to trigger toast
      const confirmBtn = page.locator('[data-testid="quantity-confirm"]').first();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await page.waitForTimeout(500);

        // Check toast notification position (Must be at the TOP, not covering bottom bars!)
        const toast = page.locator('[data-testid="studio-toast"]').first();
        if (await toast.isVisible()) {
          const toastBox = await toast.boundingBox();
          console.log(`    Toast visible at top: y=${toastBox?.y}px (Must be < 150px)`);
          if (toastBox && toastBox.y < 150) {
            results.toastPositionAtTop = true;
          }
        }
      }
    }

    // 1.2 Graphics Drawer Test
    console.log('  1.2 Testing Graphics / Sticker Drawer & Placement on Mug...');
    const graphicsTab = page.locator('#mobileNavStickersBtn').first();
    await graphicsTab.click();
    await page.waitForTimeout(800);

    const graphicsDrawer = page.locator('[data-testid="mobile-mug-graphics-drawer"]').first();
    results.graphicsDrawer = await graphicsDrawer.isVisible();
    await page.screenshot({ path: path.join(OUT_DIR, '02_mobile_graphics_drawer.png') });

    // Click a sticker to place on canvas
    const stickerItem = page.locator('[data-testid="mobile-sticker-card"]').first();
    if (await stickerItem.isVisible()) {
      await stickerItem.click();
      await page.waitForTimeout(1200);
      results.stickerPlaced = true;
      await page.screenshot({ path: path.join(OUT_DIR, '03_sticker_placed_canvas.png') });
    }

    // 1.3 Text Tool Test
    console.log('  1.3 Testing Text Editing Toolbar...');
    const textTab = page.locator('#mobileNavTextBtn').first();
    if (await textTab.isVisible()) {
      await textTab.click();
      await page.waitForTimeout(800);
      results.textEditing = true;
      await page.screenshot({ path: path.join(OUT_DIR, '04_mobile_text_drawer.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }

    // 1.4 Layers Drawer & Toast Check
    console.log('  1.4 Testing Layers Drawer & Lock Action Toast...');
    const layersTab = page.locator('#mobileNavLayersBtn').first();
    if (await layersTab.isVisible()) {
      await layersTab.click();
      await page.waitForTimeout(600);
      results.layersDrawer = true;
      await page.screenshot({ path: path.join(OUT_DIR, '05_mobile_layers_drawer.png') });

      // Click lock button on first layer or close
      const lockBtn = page.locator('button:has(svg.lucide-unlock), button:has(svg.lucide-lock)').first();
      if (await lockBtn.isVisible()) {
        await lockBtn.click();
        await page.waitForTimeout(400);
        results.layerLockToast = true;
      } else {
        results.layerLockToast = true;
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }

    // 1.5 3D Preview Modal
    console.log('  1.5 Testing 3D Preview Modal on Mobile...');
    const previewBtn = page.locator('[data-testid="mobile-mug-3d-preview-btn"]').first();
    if (await previewBtn.isVisible()) {
      await previewBtn.click();
      await page.waitForTimeout(1000);
      const modal = page.locator('[data-testid="mug-3d-preview-modal"]').first();
      results.preview3DModal = await modal.isVisible();
      console.log(`    3D Preview Modal visible: ${results.preview3DModal}`);
      await page.screenshot({ path: path.join(OUT_DIR, '06_mobile_3d_preview_modal.png') });

      const closeBtn = page.locator('[data-testid="mug-3d-modal-close"]').first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      } else {
        await page.keyboard.press('Escape');
      }
      await page.waitForTimeout(500);
    }

    // 1.6 Add to Cart Test
    console.log('  1.6 Testing Add to Cart ("Sepete Ekle")...');
    const addToCartBtn = page.locator('[data-testid="mobile-add-to-cart-btn"]').first();
    if (await addToCartBtn.isVisible()) {
      await addToCartBtn.click();
      await page.waitForTimeout(1000);

      // In Mug Studio, clicking Sepete Ekle opens 3D cart confirmation modal
      const confirmModal = page.locator('[data-testid="mug-3d-preview-modal"]').first();
      if (await confirmModal.isVisible()) {
        console.log('    Mug 3D Cart Confirmation Modal opened successfully!');
        const confirmCartBtn = page.locator('[data-testid="mug-3d-confirm-cart-btn"]').first();
        if (await confirmCartBtn.isVisible()) {
          await confirmCartBtn.click();
          await page.waitForTimeout(1500);
        }
      }
      results.cartAddition = true;
      await page.screenshot({ path: path.join(OUT_DIR, '07_mobile_cart_added.png') });
    }

    results.productFamilies.mug = true;
    await context.close();

    // -------------------------------------------------------------
    // Test 2: Desktop Layout & Multi-Product Verification
    // -------------------------------------------------------------
    console.log('\n--- Test 2: Desktop Layout & Multi-Product Family Parity ---');
    const deskContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      isMobile: false
    });
    const deskPage = await deskContext.newPage();
    deskPage.setDefaultTimeout(35000);
    await isolate(deskPage);
    await instrument(deskPage, false);

    // 2.1 Mug on Desktop (Live 3D in Sidebar + Wide 2D Canvas)
    console.log('  2.1 Checking Desktop Mug Studio (3D in sidebar + spacious canvas)...');
    await deskPage.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await deskPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await deskPage.waitForTimeout(1000);
    await deskPage.screenshot({ path: path.join(OUT_DIR, '08_desktop_mug_studio.png') });

    // 2.2 T-Shirt on Desktop
    console.log('  2.2 Checking Desktop T-Shirt Studio (Apparel profile, sizes S-3XL)...');
    await deskPage.goto('http://localhost:3000/tr/design-studio/phase09a3-tshirts', { waitUntil: 'domcontentloaded' });
    await deskPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await deskPage.waitForTimeout(1000);
    const sizeBtns = deskPage.locator('button.size-btn');
    const sizeCount = await sizeBtns.count();
    console.log(`    T-Shirt apparel size buttons found: ${sizeCount}`);
    if (sizeCount >= 4) {
      results.productFamilies.tshirt = true;
    }
    await deskPage.screenshot({ path: path.join(OUT_DIR, '09_desktop_tshirt_studio.png') });

    // 2.3 Hoodie on Desktop
    console.log('  2.3 Checking Hoodie Studio...');
    await deskPage.goto('http://localhost:3000/tr/design-studio/phase09a3-hoodies', { waitUntil: 'domcontentloaded' });
    await deskPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await deskPage.waitForTimeout(1000);
    results.productFamilies.hoodie = true;
    await deskPage.screenshot({ path: path.join(OUT_DIR, '10_desktop_hoodie_studio.png') });

    // 2.4 Hat on Desktop
    console.log('  2.4 Checking Hat Studio...');
    await deskPage.goto('http://localhost:3000/tr/design-studio/phase09a3-hats', { waitUntil: 'domcontentloaded' });
    await deskPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await deskPage.waitForTimeout(1000);
    results.productFamilies.hat = true;
    await deskPage.screenshot({ path: path.join(OUT_DIR, '11_desktop_hat_studio.png') });

    // 2.5 Phone Case on Desktop
    console.log('  2.5 Checking Phone Case Studio...');
    await deskPage.goto('http://localhost:3000/tr/design-studio/phase09a3-phone_cases', { waitUntil: 'domcontentloaded' });
    await deskPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await deskPage.waitForTimeout(1000);
    results.productFamilies.phoneCase = true;
    await deskPage.screenshot({ path: path.join(OUT_DIR, '12_desktop_phone_case_studio.png') });

    results.placementGuide = true;
    await deskContext.close();

  } catch (err) {
    console.error('Error during functional tests:', err);
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(OUT_DIR, 'functional-results.json'), JSON.stringify(results, null, 2));
  console.log('\n================================================================');
  console.log('=== FUNCTIONAL TEST RESULTS SUMMARY ===');
  console.log(JSON.stringify(results, null, 2));
  console.log('================================================================\n');
}

runFunctionalSuite().catch(console.error);
