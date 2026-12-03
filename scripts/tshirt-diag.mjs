import { chromium } from './phase09a2-browser-lib.mjs';

async function testTshirt() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', msg => console.log('T-SHIRT LOG:', msg.text()));
  try {
    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-tshirts');
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(1000);

    const sticker = page.locator('#sidebarStickerGrid > div, #sidebarStickerGrid div[role="button"]').first();
    console.log('Sticker visible:', await sticker.isVisible());
    await sticker.click();
    await page.waitForTimeout(1500);

    const modalVisible = await page.locator('[role="dialog"], [aria-modal="true"]').count();
    console.log('Modal visible count:', modalVisible);

    const res = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      return {
        allObjs: c?.getObjects().map(o => ({ name: o.name, type: o.type, left: o.left, top: o.top }))
      };
    });
    console.log('Canvas state:', JSON.stringify(res, null, 2));
  } finally {
    await browser.close();
  }
}

testTshirt().catch(console.error);
