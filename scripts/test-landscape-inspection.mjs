import { chromium, isolate } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';

fs.mkdirSync('docs/phase09b2', { recursive: true });

async function inspectLandscape(width, height, label) {
  console.log(`=== INSPECTING LANDSCAPE ${width}x${height} (${label}) ===`);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  // no isolate to allow data/blob
  // await isolate(page);

  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1000);

  // Take initial studio screenshot
  await page.screenshot({ path: `docs/phase09b2/01_${label}_studio.png` });

  // 1. Text Drawer
  console.log(`[${label}] Opening Text Drawer...`);
  await page.locator('#mobileNavTextBtn').click();
  await page.waitForTimeout(600);

  const textDrawer = page.locator('[data-testid="mobile-mug-text-drawer"]');
  const textInfo = await page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="mobile-mug-text-drawer"]');
    if (!drawer) return { found: false };
    const rect = drawer.getBoundingClientRect();
    const title = drawer.querySelector('h3');
    const titleRect = title ? title.getBoundingClientRect() : null;
    const input = drawer.querySelector('input[type="text"], textarea');
    const inputRect = input ? input.getBoundingClientRect() : null;
    const closeBtn = drawer.querySelector('[data-testid="mobile-text-drawer-close"]');
    const closeRect = closeBtn ? closeBtn.getBoundingClientRect() : null;

    // Check all elements overlapping the drawer
    const samplePoints = [
      { name: 'drawerTopLeft', x: rect.left + 10, y: rect.top + 10 },
      { name: 'titleStart', x: titleRect ? titleRect.left + 2 : 0, y: titleRect ? titleRect.top + 2 : 0 },
      { name: 'closeBtn', x: closeRect ? closeRect.left + 5 : 0, y: closeRect ? closeRect.top + 5 : 0 },
    ];
    const elementsAtPoints = samplePoints.map(p => {
      const el = document.elementFromPoint(p.x, p.y);
      return {
        point: p.name,
        coords: { x: p.x, y: p.y },
        element: el ? { tag: el.tagName, id: el.id, class: el.className, testid: el.dataset?.testid } : null
      };
    });

    return {
      found: true,
      drawerRect: rect,
      titleRect,
      inputRect,
      closeRect,
      elementsAtPoints,
      windowSize: { w: window.innerWidth, h: window.innerHeight }
    };
  });
  console.log(`[${label}] Text Drawer Info:`, JSON.stringify(textInfo, null, 2));
  await page.screenshot({ path: `docs/phase09b2/02_${label}_text_drawer.png` });

  // Close text drawer
  const closeTextBtn = page.locator('[data-testid="mobile-text-drawer-close"]').first();
  if (await closeTextBtn.isVisible()) {
    await closeTextBtn.click();
    await page.waitForTimeout(400);
  }

  // 2. Graphics Drawer
  console.log(`[${label}] Opening Graphics Drawer...`);
  await page.locator('#mobileNavStickersBtn').click();
  await page.waitForTimeout(600);

  const gfxDrawer = page.locator('[data-testid="mobile-mug-graphics-drawer"]');
  const gfxInfo = await page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="mobile-mug-graphics-drawer"]');
    if (!drawer) return { found: false };
    const rect = drawer.getBoundingClientRect();
    const title = drawer.querySelector('h3');
    const titleRect = title ? title.getBoundingClientRect() : null;
    const searchInput = drawer.querySelector('input');
    const searchRect = searchInput ? searchInput.getBoundingClientRect() : null;
    const filterTabs = Array.from(drawer.querySelectorAll('button')).slice(0, 5).map(b => ({
      text: b.innerText,
      rect: b.getBoundingClientRect()
    }));
    const cards = Array.from(drawer.querySelectorAll('[data-testid="mobile-sticker-card"]')).map(c => ({
      assetId: c.dataset?.assetId,
      rect: c.getBoundingClientRect()
    }));

    return {
      found: true,
      drawerRect: rect,
      titleRect,
      searchRect,
      filterTabsCount: filterTabs.length,
      cardsCount: cards.length,
      windowSize: { w: window.innerWidth, h: window.innerHeight }
    };
  });
  console.log(`[${label}] Graphics Drawer Info:`, JSON.stringify(gfxInfo, null, 2));
  await page.screenshot({ path: `docs/phase09b2/03_${label}_graphics_drawer.png` });

  await browser.close();
}

async function main() {
  await inspectLandscape(812, 375, 'landscape_812x375');
  await inspectLandscape(740, 360, 'landscape_740x360');
}

main().catch(console.error);
