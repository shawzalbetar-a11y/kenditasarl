import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09b1a';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function auditDesktopPanel() {
  console.log('=== AUDITING DESKTOP RIGHT PANEL ACCESSIBILITY (1280x800) ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(35000);

  const results = {};

  try {
    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1200);

    // 1. Measure Column 3 layout & Docked Footer
    const panelMetrics = await page.evaluate(() => {
      const aside = document.querySelector('aside.lg\\:w-80, aside.xl\\:w-88');
      const scrollContainer = document.querySelector('[data-testid="desktop-right-panel-scroll"]');
      const checkoutDock = document.querySelector('[data-testid="desktop-checkout-dock"]');
      const ctaBtn = checkoutDock ? checkoutDock.querySelector('button') : null;
      const live3d = document.querySelector('.hidden.lg\\:block canvas');

      const asideRect = aside ? aside.getBoundingClientRect() : null;
      const scrollRect = scrollContainer ? scrollContainer.getBoundingClientRect() : null;
      const dockRect = checkoutDock ? checkoutDock.getBoundingClientRect() : null;
      const ctaRect = ctaBtn ? ctaBtn.getBoundingClientRect() : null;

      return {
        viewportH: window.innerHeight,
        viewportW: window.innerWidth,
        aside: asideRect ? { top: asideRect.top, bottom: asideRect.bottom, height: asideRect.height } : null,
        scroll: scrollRect ? {
          top: scrollRect.top,
          bottom: scrollRect.bottom,
          height: scrollRect.height,
          scrollHeight: scrollContainer?.scrollHeight,
          clientHeight: scrollContainer?.clientHeight,
          isScrollable: (scrollContainer?.scrollHeight || 0) > (scrollContainer?.clientHeight || 0)
        } : null,
        dock: dockRect ? {
          top: dockRect.top,
          bottom: dockRect.bottom,
          height: dockRect.height,
          withinViewport: dockRect.bottom <= window.innerHeight
        } : null,
        cta: ctaRect ? {
          top: ctaRect.top,
          bottom: ctaRect.bottom,
          height: ctaRect.height,
          visible: ctaRect.bottom <= window.innerHeight && ctaRect.top >= 0,
          text: ctaBtn?.textContent?.trim()
        } : null,
        hasLive3D: !!live3d
      };
    });

    console.log('Desktop Panel Metrics:', JSON.stringify(panelMetrics, null, 2));

    // Verify docked CTA is fully within 800px viewport without scrolling
    const dockWithinViewport = panelMetrics.dock && panelMetrics.dock.withinViewport;
    const ctaVisible = panelMetrics.cta && panelMetrics.cta.visible;
    console.log(`Dock within viewport: ${dockWithinViewport}, CTA button visible: ${ctaVisible}`);

    // 2. Test Scrollability inside desktop-right-panel-scroll
    const scrollResult = await page.evaluate(() => {
      const sc = document.querySelector('[data-testid="desktop-right-panel-scroll"]');
      if (!sc) return { success: false, reason: 'No scroll container' };
      const initialScroll = sc.scrollTop;
      sc.scrollTop = 150;
      const scrolled = sc.scrollTop > initialScroll;
      sc.scrollTop = 0;
      return { success: true, scrolled, initialScroll, maxScroll: sc.scrollHeight - sc.clientHeight };
    });
    console.log('Scroll inside panel test:', scrollResult);

    // 3. Test Keyboard Tab Navigation
    await page.evaluate(() => {
      const scrollEl = document.querySelector('[data-testid="desktop-right-panel-scroll"]');
      const focusable = scrollEl ? Array.from(scrollEl.querySelectorAll('button, a, input, select, [tabindex="0"]')) : [];
      if (focusable.length > 0) {
        (focusable[focusable.length - 1]).focus();
      }
    });

    let focusedElementText = '';
    // Press Tab to step from the scroll area into the docked CTA container
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      const curFocus = await page.evaluate(() => {
        const el = document.activeElement;
        return {
          tag: el?.tagName,
          testId: el?.getAttribute('data-testid'),
          text: el?.textContent?.trim()?.slice(0, 35),
          isCTA: el?.closest('[data-testid="desktop-checkout-dock"]') !== null
        };
      });
      if (curFocus.isCTA) {
        focusedElementText = curFocus.text;
        break;
      }
    }
    console.log('Keyboard focus reached dock CTA:', focusedElementText ? `YES (${focusedElementText})` : 'NO');

    // 4. Test Live 3D Toggle in Column 3
    console.log('Testing Live 3D panel collapse/expand toggle in Column 3...');
    const close3dBtn = page.locator('aside button[title="Kapat"], aside button[title="Close"]').first();
    let togglePass = false;
    if (await close3dBtn.isVisible()) {
      await close3dBtn.click();
      await page.waitForTimeout(500);
      const hiddenBanner = page.locator('[data-testid="desktop-3d-hidden-banner"]');
      const bannerVisible = await hiddenBanner.isVisible();
      console.log('3D Hidden banner visible after close:', bannerVisible);
      if (bannerVisible) {
        const showBtn = hiddenBanner.locator('button');
        await showBtn.click();
        await page.waitForTimeout(500);
        const reOpened = await page.locator('.hidden.lg\\:block canvas').count() > 0;
        console.log('3D panel re-opened after clicking Show:', reOpened);
        togglePass = bannerVisible && reOpened;
      }
    }

    // 5. Test Click on CTA button
    console.log('Testing CTA button interaction...');
    const cta = page.locator('[data-testid="desktop-checkout-dock"] button').first();
    const isClickable = await cta.isVisible() && await cta.isEnabled();
    console.log('CTA clickable:', isClickable);

    // Capture screenshot
    const shotPath = path.join(OUT_DIR, '01_DESKTOP_1280x800_DOCK_REACHABLE.png');
    await page.screenshot({ path: shotPath });
    console.log(`Saved screenshot: ${shotPath}`);

    results.DESKTOP_PANEL_ACCESSIBILITY = {
      pass: dockWithinViewport && ctaVisible && isClickable,
      metrics: panelMetrics,
      scrollResult,
      keyboardFocusCTA: !!focusedElementText,
      toggle3DPass: togglePass,
      screenshot: shotPath
    };
  } finally {
    await browser.close();
  }

  return results;
}

auditDesktopPanel().then(r => {
  console.log('\nAudit Result:', JSON.stringify(r, null, 2));
  process.exit(r.DESKTOP_PANEL_ACCESSIBILITY.pass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
