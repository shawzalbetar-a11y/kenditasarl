import { chromium } from './phase09a2-browser-lib.mjs';

async function testLayers() {
  console.log('=== TESTING LAYERS DRAWER IN REAL BROWSER ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
  });

  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs');
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1000);

  // 1. Add Sticker
  console.log('1. Adding sticker...');
  await page.locator('#mobileNavStickersBtn').click();
  await page.waitForTimeout(600);
  const stickerCard = page.locator('[data-testid="mobile-sticker-card"]').first();
  await stickerCard.click();
  await page.waitForTimeout(800);

  // 2. Add Text
  console.log('2. Adding text...');
  await page.locator('#mobileNavTextBtn').click();
  await page.waitForTimeout(600);
  const textInput = page.locator('[data-testid="mobile-text-input"]');
  if (await textInput.isVisible()) {
    await textInput.fill('Layer Test Text');
    await page.waitForTimeout(500);
  }
  const closeTextBtn = page.locator('[data-testid="mobile-text-drawer-close"]').first();
  if (await closeTextBtn.isVisible()) {
    await closeTextBtn.click();
    await page.waitForTimeout(500);
  }

  // 3. Inspect fabric objects on canvas
  const fabricObjs = await page.evaluate(() => {
    // find canvas
    let c = null;
    const lower = document.querySelector('canvas.lower-canvas');
    if (lower) {
      // search react fiber or custom property
      for (const k of Object.keys(lower)) {
        if (lower[k]?.fabric) c = lower[k].fabric;
      }
    }
    // try finding it on window or components
    if (!c && window.__fabricCanvas) c = window.__fabricCanvas;
    if (!c && window.__qaCanvas) c = window.__qaCanvas();
    return c ? c.getObjects().map(o => ({ type: o.type, name: o.name, text: o.text })) : 'no fabric canvas found on window';
  });
  console.log('Fabric Objects:', JSON.stringify(fabricObjs, null, 2));

  // 4. Open Layers Drawer
  console.log('3. Opening layers drawer...');
  await page.locator('#mobileNavLayersBtn').click();
  await page.waitForTimeout(800);

  const drawer = page.locator('[data-testid="mobile-mug-layers-drawer"]');
  const isDrawerVis = await drawer.isVisible();
  console.log('Layers drawer visible:', isDrawerVis);

  const layerItems = drawer.locator('[data-testid^="mobile-layer-item-"]');
  const count = await layerItems.count();
  console.log('Count of [data-testid^="mobile-layer-item-"]:', count);

  for (let i = 0; i < count; i++) {
    const text = await layerItems.nth(i).innerText();
    console.log(`Layer ${i}:`, text.replace(/\n+/g, ' '));
  }

  const drawerText = await drawer.innerText();
  console.log('Full drawer text:\n', drawerText);

  await page.screenshot({ path: 'docs/phase09b2/test_layers_result.png' });
  await browser.close();
}

testLayers().catch(console.error);
