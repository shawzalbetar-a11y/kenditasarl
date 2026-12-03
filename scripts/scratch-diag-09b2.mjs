import { chromium, isolate } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';

fs.mkdirSync('docs/phase09b2', { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  
  console.log('=== TEST 1: LANDSCAPE DRAWERS 812x375 ===');
  {
    const context = await browser.newContext({
      viewport: { width: 812, height: 375 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await isolate(page);
    await page.goto('http://localhost:3000/tr/design-studio?product=phase09a3-mugs', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    // Open Text Drawer
    const textNavBtn = page.locator('#mobileNavTextBtn');
    console.log('Clicking #mobileNavTextBtn...');
    await textNavBtn.click();
    await page.waitForTimeout(600);

    await page.screenshot({ path: 'docs/phase09b2/diag_01_text_drawer_812x375.png' });

    // Check Text Drawer bounding box and header
    const textDrawer = page.locator('[data-testid="mobile-mug-text-drawer"]');
    const isTextDrawerVis = await textDrawer.isVisible();
    const textDrawerBox = isTextDrawerVis ? await textDrawer.boundingBox() : null;
    console.log('Text drawer box:', textDrawerBox);

    // Find the title element in text drawer
    const textTitle = textDrawer.locator('h3:has-text("Metni Düzenle"), h3:has-text("Metin")').first();
    const isTextTitleVis = await textTitle.isVisible();
    const textTitleBox = isTextTitleVis ? await textTitle.boundingBox() : null;
    console.log('Text title box:', textTitleBox);

    // Check what element is at textTitle position
    if (textTitleBox) {
      const topElement = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x + 5, y + 5);
        return el ? { tagName: el.tagName, className: el.className, id: el.id, testId: el.dataset?.testid } : null;
      }, { x: textTitleBox.x, y: textTitleBox.y });
      console.log('Element at text title point:', topElement);
    }

    // Close text drawer
    const closeTextBtn = page.locator('[data-testid="mobile-text-drawer-close"]').first();
    if (await closeTextBtn.isVisible()) {
      await closeTextBtn.click();
      await page.waitForTimeout(400);
    }

    // Open Graphics Drawer
    const stickersNavBtn = page.locator('#mobileNavStickersBtn');
    console.log('Clicking #mobileNavStickersBtn...');
    await stickersNavBtn.click();
    await page.waitForTimeout(600);

    await page.screenshot({ path: 'docs/phase09b2/diag_02_graphics_drawer_812x375.png' });

    const graphicsDrawer = page.locator('[data-testid="mobile-mug-graphics-drawer"]');
    const isGraphicsDrawerVis = await graphicsDrawer.isVisible();
    const graphicsDrawerBox = isGraphicsDrawerVis ? await graphicsDrawer.boundingBox() : null;
    console.log('Graphics drawer box:', graphicsDrawerBox);

    const graphicsTitle = graphicsDrawer.locator('h3').first();
    const isGraphicsTitleVis = await graphicsTitle.isVisible();
    const graphicsTitleBox = isGraphicsTitleVis ? await graphicsTitle.boundingBox() : null;
    console.log('Graphics title box:', graphicsTitleBox);

    if (graphicsTitleBox) {
      const topElement = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x + 5, y + 5);
        return el ? { tagName: el.tagName, className: el.className, id: el.id, testId: el.dataset?.testid } : null;
      }, { x: graphicsTitleBox.x, y: graphicsTitleBox.y });
      console.log('Element at graphics title point:', topElement);
    }

    await context.close();
  }

  console.log('\n=== TEST 2: LAYERS MANAGEMENT IN 375x812 ===');
  {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await isolate(page);
    await page.goto('http://localhost:3000/tr/design-studio?product=phase09a3-mugs', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    // 1. Add sticker
    console.log('Adding sticker...');
    await page.locator('#mobileNavStickersBtn').click();
    await page.waitForTimeout(500);
    const stickerCard = page.locator('[data-testid="mobile-sticker-card"]').first();
    if (await stickerCard.isVisible()) {
      await stickerCard.click();
      await page.waitForTimeout(600);
    }

    // 2. Add text
    console.log('Adding text...');
    await page.locator('#mobileNavTextBtn').click();
    await page.waitForTimeout(500);
    // Type some text
    const textInput = page.locator('[data-testid="mobile-text-input"]');
    if (await textInput.isVisible()) {
      await textInput.fill('Phase 09B2 Test');
      await page.waitForTimeout(400);
    }
    // Close text drawer
    const closeTextBtn = page.locator('[data-testid="mobile-text-drawer-close"]').first();
    if (await closeTextBtn.isVisible()) {
      await closeTextBtn.click();
      await page.waitForTimeout(400);
    }

    // Inspect canvas objects before opening layers
    const canvasObjects = await page.evaluate(() => {
      const c = window.__fabricCanvas || (window.document.querySelector('canvas.lower-canvas')?.__fabric);
      if (!c) {
        // try finding fabric on window
        const el = document.querySelector('canvas.lower-canvas');
        return el ? 'found canvas element' : 'no canvas';
      }
      return c.getObjects().map(o => ({
        type: o.type,
        name: o.name,
        text: o.text,
        visible: o.visible,
        isLocked: o.isLocked,
        selectable: o.selectable
      }));
    });
    console.log('Canvas objects before layers:', canvasObjects);

    // 3. Open layers drawer
    console.log('Opening layers drawer...');
    await page.locator('#mobileNavLayersBtn').click();
    await page.waitForTimeout(600);

    await page.screenshot({ path: 'docs/phase09b2/diag_03_layers_drawer_375x812.png' });

    const layersDrawer = page.locator('[data-testid="mobile-mug-layers-drawer"]');
    const isLayersVis = await layersDrawer.isVisible();
    console.log('Layers drawer visible:', isLayersVis);

    const layerItems = layersDrawer.locator('[data-testid^="mobile-layer-item-"]');
    const layerCount = await layerItems.count();
    console.log('Layer items count in drawer:', layerCount);

    const drawerText = await layersDrawer.innerText();
    console.log('Drawer text preview:', drawerText.replace(/\n+/g, ' | ').slice(0, 300));

    await context.close();
  }

  await browser.close();
}

run().catch(console.error);
