import { chromium } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';

fs.mkdirSync('docs/phase10', { recursive: true });

async function preflightSmoke() {
  console.log('=== PART 1: SMOKE TEST PREFLIGHT ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
  });

  console.log('Opening Design Studio with mug: http://localhost:3000/tr/design-studio/phase09a3-mugs ...');
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });

  // Verify Canvas
  const canvasEl = page.locator('canvas.upper-canvas');
  await canvasEl.waitFor({ state: 'visible', timeout: 20000 });
  console.log('Canvas upper-canvas visible: true');

  // Verify Bottom Nav
  const bottomNav = page.locator('[data-testid="mobile-bottom-nav"]');
  const isNavVis = await bottomNav.isVisible();
  console.log('Mobile bottom nav visible:', isNavVis);

  // Verify Sticky Order Bar
  const orderBar = page.locator('[data-testid="mobile-sticky-order-bar"]');
  const isOrderBarVis = await orderBar.isVisible();
  console.log('Mobile sticky order bar visible:', isOrderBarVis);

  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'docs/phase10/01_preflight_mug_studio.png' });
  console.log('Screenshot saved to docs/phase10/01_preflight_mug_studio.png');

  // Check T-Shirt studio
  console.log('\nOpening Design Studio with t-shirt: http://localhost:3000/tr/design-studio/phase09a3-tshirts ...');
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-tshirts', { waitUntil: 'domcontentloaded' });
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'docs/phase10/02_preflight_tshirt_studio.png' });
  console.log('Screenshot saved to docs/phase10/02_preflight_tshirt_studio.png');

  await browser.close();
  console.log('\nPreflight smoke test PASSED successfully!');
}

preflightSmoke().catch(err => {
  console.error('Smoke preflight error:', err);
  process.exit(1);
});
