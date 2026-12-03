import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09b1a';
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: '360x800', width: 360, height: 800, file: '02_MOBILE_360x800_SPACE.png' },
  { name: '375x812', width: 375, height: 812, file: '03_MOBILE_375x812_SPACE.png' },
  { name: '430x932', width: 430, height: 932, file: '04_MOBILE_430x932_SPACE.png' }
];

async function auditMobileSpace() {
  console.log('=== AUDITING MOBILE SPACE & STAGE OPTIMIZATION ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = {};

  try {
    for (const vp of VIEWPORTS) {
      console.log(`\n--- Testing Viewport: ${vp.name} ---`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
        isMobile: true,
        hasTouch: true
      });
      const page = await context.newPage();
      page.setDefaultTimeout(35000);

      await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
      await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
      await page.waitForTimeout(1200);

      const metrics = await page.evaluate(() => {
        const stageWrapper = document.querySelector('[data-testid="canvas-stage-wrapper"]');
        const stageBox = document.querySelector('.studio-mockup-stage-box');
        const header = document.querySelector('[data-testid="mobile-mug-studio-header"]');
        const bottomNav = document.querySelector('[data-testid="mobile-bottom-nav"]');
        const orderBar = document.querySelector('[data-testid="mobile-sticky-order-bar"]');
        const bottomControls = document.querySelector('[data-testid="mobile-mug-bottom-controls"]');

        const stageRect = stageWrapper ? stageWrapper.getBoundingClientRect() : null;
        const boxRect = stageBox ? stageBox.getBoundingClientRect() : null;
        const headerRect = header ? header.getBoundingClientRect() : null;
        const navRect = bottomNav ? bottomNav.getBoundingClientRect() : null;
        const orderRect = orderBar ? orderBar.getBoundingClientRect() : null;
        const ctrlRect = bottomControls ? bottomControls.getBoundingClientRect() : null;

        const w = stageRect ? Math.round(stageRect.width) : 0;
        const h = stageRect ? Math.round(stageRect.height) : 0;
        const area = w * h;
        const aspect = h > 0 ? (w / h).toFixed(4) : '0';

        // Dead space above and below the stage inside stage box
        const deadSpaceTop = stageRect && boxRect ? Math.max(0, stageRect.top - boxRect.top) : 0;
        const deadSpaceBottom = stageRect && boxRect ? Math.max(0, boxRect.bottom - stageRect.bottom) : 0;

        return {
          viewportW: window.innerWidth,
          viewportH: window.innerHeight,
          stage: {
            width: w,
            height: h,
            area,
            aspect,
            expectedAspect: (1840 / 760).toFixed(4),
            aspectRatioPreserved: Math.abs(parseFloat(aspect) - (1840 / 760)) < 0.05
          },
          deadSpace: { top: Math.round(deadSpaceTop), bottom: Math.round(deadSpaceBottom), total: Math.round(deadSpaceTop + deadSpaceBottom) },
          headerHeight: headerRect ? Math.round(headerRect.height) : 0,
          bottomControlsHeight: ctrlRect ? Math.round(ctrlRect.height) : 0,
          bottomNavVisible: navRect ? navRect.bottom <= window.innerHeight : false,
          orderBarVisible: orderRect ? orderRect.bottom <= window.innerHeight : false
        };
      });

      console.log(`Viewport ${vp.name} metrics:`, JSON.stringify(metrics, null, 2));

      // Test Zoom In on Mobile
      const zoomInBtn = page.getByTestId('mobile-mug-bottom-controls').locator('button').last();
      let zoomLevelAfter = '100%';
      if (await zoomInBtn.isVisible()) {
        await zoomInBtn.click();
        await page.waitForTimeout(400);
        await zoomInBtn.click();
        await page.waitForTimeout(400);
        zoomLevelAfter = await page.getByTestId('mobile-mug-bottom-controls').getByTestId('canvas-zoom-value').innerText();
        console.log(`Zoom after 2 clicks: ${zoomLevelAfter}`);
      }

      const shotPath = path.join(OUT_DIR, vp.file);
      await page.screenshot({ path: shotPath });
      console.log(`Saved screenshot: ${shotPath}`);

      results[vp.name] = {
        pass: metrics.stage.aspectRatioPreserved && metrics.bottomNavVisible && metrics.orderBarVisible && metrics.stage.width > 300,
        metrics,
        zoomTested: zoomLevelAfter !== '100%',
        screenshot: shotPath
      };

      await context.close();
    }
  } finally {
    await browser.close();
  }

  return results;
}

auditMobileSpace().then(r => {
  console.log('\nMobile Space Audit Results:');
  console.table(r);
  const allPass = Object.values(r).every(x => x.pass);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
