import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09b1a';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function auditLandscape() {
  console.log('=== AUDITING SHORT LANDSCAPE (812x375) MODE ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 812, height: 375 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(35000);

  const results = {};

  try {
    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1200);

    // 1. Initial Landscape Studio Overview
    const studioMetrics = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="mobile-mug-studio-header"]');
      const stage = document.querySelector('[data-testid="canvas-stage-wrapper"]');
      const bottomNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      const orderBar = document.querySelector('[data-testid="mobile-sticky-order-bar"]');

      const hRect = header ? header.getBoundingClientRect() : null;
      const sRect = stage ? stage.getBoundingClientRect() : null;
      const nRect = bottomNav ? bottomNav.getBoundingClientRect() : null;
      const oRect = orderBar ? orderBar.getBoundingClientRect() : null;

      return {
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        header: hRect ? { h: hRect.height, visible: hRect.top >= 0 && hRect.bottom <= window.innerHeight } : null,
        stage: sRect ? { w: sRect.width, h: sRect.height, aspect: (sRect.width / sRect.height).toFixed(3) } : null,
        bottomNav: nRect ? { visible: nRect.bottom <= window.innerHeight } : null,
        orderBar: oRect ? { visible: oRect.bottom <= window.innerHeight } : null
      };
    });

    console.log('Landscape Studio Metrics:', JSON.stringify(studioMetrics, null, 2));
    const shotStudio = path.join(OUT_DIR, '05_LANDSCAPE_812x375_STUDIO.png');
    await page.screenshot({ path: shotStudio });
    console.log(`Saved screenshot: ${shotStudio}`);
    results['LANDSCAPE_STUDIO'] = { pass: studioMetrics.stage.h > 80 && studioMetrics.orderBar.visible, shot: shotStudio };

    // 2. Text Drawer in Landscape
    console.log('Testing Text Drawer in Landscape...');
    await page.locator('#mobileNavTextBtn').click();
    await page.waitForTimeout(600);
    const textDrawer = page.getByTestId('mobile-mug-text-drawer');
    const isTextDrawerVisible = await textDrawer.isVisible();
    const shotText = path.join(OUT_DIR, '06_LANDSCAPE_812x375_TEXT_DRAWER.png');
    await page.screenshot({ path: shotText });
    console.log(`Text drawer visible: ${isTextDrawerVisible}, screenshot: ${shotText}`);
    results['LANDSCAPE_TEXT_DRAWER'] = { pass: isTextDrawerVisible, shot: shotText };
    // Close text drawer
    const closeTextBtn = page.getByTestId('mobile-text-drawer-close');
    if (await closeTextBtn.isVisible()) {
      await closeTextBtn.click();
      await page.waitForTimeout(400);
    }

    // 3. Graphics Drawer in Landscape
    console.log('Testing Graphics Drawer in Landscape...');
    await page.locator('#mobileNavStickersBtn').click();
    await page.waitForTimeout(600);
    const gfxDrawer = page.getByTestId('mobile-mug-graphics-drawer');
    const isGfxDrawerVisible = await gfxDrawer.isVisible();
    const shotGfx = path.join(OUT_DIR, '07_LANDSCAPE_812x375_GRAPHICS_DRAWER.png');
    await page.screenshot({ path: shotGfx });
    console.log(`Graphics drawer visible: ${isGfxDrawerVisible}, screenshot: ${shotGfx}`);
    results['LANDSCAPE_GRAPHICS_DRAWER'] = { pass: isGfxDrawerVisible, shot: shotGfx };
    const closeGfxBtn = page.getByTestId('mobile-graphics-drawer-close');
    if (await closeGfxBtn.isVisible()) {
      await closeGfxBtn.click();
      await page.waitForTimeout(400);
    }

    // 4. Quantity Modal in Landscape
    console.log('Testing Quantity Confirmation Modal in Landscape...');
    await page.locator('#mobileNavMatrixBtn').click();
    await page.waitForTimeout(600);
    const qModal = page.getByTestId('quantity-dialog');
    const isQModalVisible = await qModal.isVisible();
    const qConfirmBtn = page.getByTestId('quantity-confirm');
    const isQConfirmClickable = await qConfirmBtn.isVisible() && await qConfirmBtn.isEnabled();
    const shotQ = path.join(OUT_DIR, '08_LANDSCAPE_812x375_QUANTITY_MODAL.png');
    await page.screenshot({ path: shotQ });
    console.log(`Quantity modal visible: ${isQModalVisible}, confirm clickable: ${isQConfirmClickable}, screenshot: ${shotQ}`);
    results['LANDSCAPE_QUANTITY_MODAL'] = { pass: isQModalVisible && isQConfirmClickable, shot: shotQ };
    // Close modal via close button
    const closeQBtn = page.getByTestId('quantity-modal-close');
    if (await closeQBtn.isVisible()) {
      await closeQBtn.click();
      await page.waitForTimeout(600);
    } else {
      await qConfirmBtn.click();
      await page.waitForTimeout(600);
    }

    // 5. 3D Preview Modal in Landscape
    console.log('Testing 3D Preview Modal in Landscape...');
    const btn3d = page.getByTestId('mobile-mug-3d-preview-btn');
    await btn3d.scrollIntoViewIfNeeded();
    await btn3d.click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1000);
    const modal3d = page.getByTestId('mug-3d-preview-modal');
    const is3DVisible = await modal3d.isVisible();
    const shot3D = path.join(OUT_DIR, '09_LANDSCAPE_812x375_3D_MODAL.png');
    await page.screenshot({ path: shot3D });
    console.log(`3D modal visible: ${is3DVisible}, screenshot: ${shot3D}`);
    results['LANDSCAPE_3D_MODAL'] = { pass: is3DVisible, shot: shot3D };
    const close3DBtn = page.locator('[data-testid="mug-3d-modal-close"]:visible').first();
    if (await close3DBtn.isVisible()) {
      await close3DBtn.click();
      await page.waitForTimeout(400);
    }

    // 6. Add to Cart button reachability in Landscape
    console.log('Testing Add to Cart button reachability in Landscape...');
    const orderBar = page.getByTestId('mobile-sticky-order-bar');
    const cartBtn = orderBar.locator('button:has-text("Sepete Ekle"), button:has-text("Add to Cart")').first();
    const isCartClickable = await cartBtn.isVisible() && await cartBtn.isEnabled();
    console.log(`Cart button clickable in landscape: ${isCartClickable}`);
    results['LANDSCAPE_ADD_TO_CART'] = { pass: isCartClickable };

  } finally {
    await browser.close();
  }

  return results;
}

auditLandscape().then(r => {
  console.log('\nLandscape Audit Results:');
  console.table(r);
  const allPass = Object.values(r).every(x => x.pass);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
