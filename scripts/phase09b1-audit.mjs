import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = process.argv[2] || 'docs/phase09b1/before';
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop_1440x900', width: 1440, height: 900, isMobile: false },
  { name: 'desktop_1280x800', width: 1280, height: 800, isMobile: false },
  { name: 'tablet_768x1024', width: 768, height: 1024, isMobile: true },
  { name: 'mobile_430x932', width: 430, height: 932, isMobile: true },
  { name: 'mobile_375x812', width: 375, height: 812, isMobile: true },
  { name: 'mobile_360x800', width: 360, height: 800, isMobile: true },
  { name: 'landscape_812x375', width: 812, height: 375, isMobile: true }
];

async function runVisualAudit() {
  console.log('================================================================');
  console.log('=== PHASE 09B.1: VISUAL UX & RESPONSIVE AUDIT (BEFORE) ===');
  console.log('================================================================\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const auditReport = [];

  for (const vp of VIEWPORTS) {
    console.log(`\n--- Auditing ${vp.name} (${vp.width}x${vp.height}) ---`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await isolate(page);
    await instrument(page, false);

    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // Initial Shot
    const initialShot = path.join(OUT_DIR, `${vp.name}_01_initial.png`);
    await page.screenshot({ path: initialShot });

    // Measure Layout Metrics & Overflows
    const metrics = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth;
      const scrollW = document.documentElement.scrollWidth;
      const bodyW = document.body.scrollWidth;
      const hasHorizontalOverflow = scrollW > docW || bodyW > docW;

      // Find any elements overflowing horizontally
      const overflowEls = [];
      document.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.right > docW + 2) {
          overflowEls.push({
            tag: el.tagName,
            id: el.id,
            className: (el.className || '').toString().slice(0, 60),
            right: Math.round(r.right),
            docW
          });
        }
      });

      // Canvas dimensions
      const upperCanvas = document.querySelector('canvas.upper-canvas');
      const canvasRect = upperCanvas ? upperCanvas.getBoundingClientRect() : null;

      // Header, Toolbar, Order Bar
      const header = document.querySelector('header');
      const orderBar = document.querySelector('[data-testid="mobile-sticky-order-bar"]');

      return {
        hasHorizontalOverflow,
        scrollW,
        docW,
        overflowCount: overflowEls.length,
        firstOverflow: overflowEls[0] || null,
        canvasRect: canvasRect ? {
          width: Math.round(canvasRect.width),
          height: Math.round(canvasRect.height),
          top: Math.round(canvasRect.top)
        } : null,
        headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
        orderBarHeight: orderBar ? Math.round(orderBar.getBoundingClientRect().height) : 0
      };
    });

    console.log(`  Metrics: docW=${metrics.docW}, scrollW=${metrics.scrollW}, H-Overflow=${metrics.hasHorizontalOverflow}`);
    if (metrics.canvasRect) {
      console.log(`  Canvas size: ${metrics.canvasRect.width}x${metrics.canvasRect.height} (top: ${metrics.canvasRect.top})`);
    }

    // Capture Text Drawer Shot (if mobile)
    if (vp.isMobile && vp.width < 1024) {
      const textBtn = page.locator('#mobileNavTextBtn');
      if (await textBtn.isVisible()) {
        await textBtn.click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(OUT_DIR, `${vp.name}_02_text_drawer.png`) });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }

      // Capture Graphics Drawer Shot
      const stickersBtn = page.locator('#mobileNavStickersBtn');
      if (await stickersBtn.isVisible()) {
        await stickersBtn.click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(OUT_DIR, `${vp.name}_03_graphics_drawer.png`) });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
    }

    // 3D Preview Modal Shot
    const previewBtn = vp.width >= 1024
      ? page.locator('#desktopPreview3DBtn, button:has-text("3D Önizleme")').first()
      : page.getByTestId('mobile-mug-3d-preview-btn');
    if (await previewBtn.isVisible()) {
      await previewBtn.click();
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT_DIR, `${vp.name}_04_3d_modal.png`) });
      const closeBtn = page.locator('[data-testid="mug-3d-modal-close"]:visible').first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
        await page.waitForTimeout(300);
      } else {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
    }

    auditReport.push({ viewport: vp, metrics });
    await context.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT_DIR, 'audit-results.json'), JSON.stringify(auditReport, null, 2));
  console.log('\n✓ Visual audit completed! Results saved to docs/phase09b1/before/audit-results.json');
}

runVisualAudit().catch(err => {
  console.error('Audit error:', err);
  process.exit(1);
});
