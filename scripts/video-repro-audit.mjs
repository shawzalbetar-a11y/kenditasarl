import { chromium } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:3000';
const OUT_DIR = path.resolve('docs/video-repro');
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function runReproAudit() {
  console.log('=============================================================');
  console.log('   KENDIN TASARLA — VIDEO REPRO AUDIT (ISSUES A & B)         ');
  console.log('=============================================================\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  try {
    // =========================================================================
    // ISSUE A: Measure Product Page -> Design Studio Latency
    // =========================================================================
    console.log('--- [ISSUE A] Product Page to Design Studio Entry Latency ---');
    {
      const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
      const page = await context.newPage();

      // Measure 3 runs: 1 cold (or warm load) and 2 warm navigations
      for (let run = 1; run <= 3; run++) {
        console.log(`\nRun ${run}: Navigating to Product Page: ${BASE_URL}/ar/products/phase09a3-mugs`);
        await page.goto(`${BASE_URL}/ar/products/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);

        // Find the "صمم بنفسك الآن" CTA
        const ctaBtn = page.locator('a[href*="/design-studio/phase09a3-mugs"]').last();
        await ctaBtn.waitFor({ state: 'visible', timeout: 10000 });

        const tClick = Date.now();
        console.log(`[T0] CTA clicked at: ${tClick}`);
        await ctaBtn.click();

        // 1. Time to "openingStudio" feedback / aria-busy
        let tBusy = null;
        try {
          await page.waitForSelector('[aria-busy="true"], :has-text("جاري فتح المحرر"), :has-text("Açılıyor")', { timeout: 3000 });
          tBusy = Date.now();
          console.log(`[T1] Button busy state visible: +${tBusy - tClick}ms`);
        } catch {
          console.log(`[T1] Button busy state not caught within 3s`);
        }

        // 2. Time to URL change (design-studio)
        await page.waitForURL(/design-studio/, { timeout: 30000 });
        const tUrl = Date.now();
        console.log(`[T2] URL changed to design-studio: +${tUrl - tClick}ms`);

        // 3. Time to LoadingFallback / loadingCanvas
        let tFallback = null;
        try {
          const loadingEl = page.locator('text=Tuval hazırlanıyor, text=جاري تجهيز لوحة التصميم, text=loadingCanvas').first();
          if (await loadingEl.isVisible()) {
            tFallback = Date.now();
            console.log(`[T3] Loading canvas fallback displayed: +${tFallback - tClick}ms`);
          }
        } catch { }

        // 4. Time to Canvas upper-canvas visible
        const canvasEl = page.locator('canvas.upper-canvas');
        await canvasEl.waitFor({ state: 'visible', timeout: 30000 });
        const tCanvas = Date.now();
        console.log(`[T4] Fabric upper-canvas visible: +${tCanvas - tClick}ms`);

        // 5. Time to interactive editor readiness (bottom nav + sticky bar ready)
        await page.locator('[data-testid="mobile-bottom-nav"]').waitFor({ state: 'visible', timeout: 10000 });
        const tReady = Date.now();
        console.log(`[T5] Design Studio fully interactive: +${tReady - tClick}ms`);

        await page.screenshot({ path: path.join(OUT_DIR, `issueA_run${run}_ready.png`) });
      }
      await context.close();
    }

    // =========================================================================
    // ISSUE B: Mug Sticker Bounds & Clipping (Before & After Back Face)
    // =========================================================================
    console.log('\n--- [ISSUE B] Mug Sticker Out-of-Bounds & Back Face Behavior ---');
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.goto(`${BASE_URL}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
      await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 20000 });
      await page.waitForTimeout(1500);

      // 1. Inspect initial Mug Studio state
      const initialStudioState = await page.evaluate(() => {
        const c = window.__testCanvas || window.fabric?.Canvas?.activeInstance;
        return {
          windowHref: window.location.href,
        };
      });
      console.log('Studio initial state:', initialStudioState);

      // Select Tek Yüz (Single Face) or Çift Yüz (Two Faces)
      console.log('Clicking "Tek Yüz" (Single Face) mode if available...');
      const tekYuzBtn = page.locator('button:has-text("Tek Yüz"), button[data-testid="mug-mode-single"]').first();
      if (await tekYuzBtn.isVisible()) {
        await tekYuzBtn.click();
        await page.waitForTimeout(800);
      }

      // Add a sticker
      console.log('Adding first sticker...');
      // Open graphics tab/drawer or click sticker
      const stickersTab = page.locator('#mobileNavStickersBtn, button:has-text("Grafikler"), button:has-text("Stickers")').first();
      if (await stickersTab.isVisible()) {
        await stickersTab.click();
        await page.waitForTimeout(500);
      }

      const firstSticker = page.locator('[data-testid^="sticker-item-"], button:has(img[src*="unsplash"])').first();
      await firstSticker.waitFor({ state: 'visible', timeout: 10000 });
      await firstSticker.click();
      await page.waitForTimeout(1500);

      // Inspect runtime state on canvas BEFORE back face switch
      const beforeBackFaceState = await page.evaluate(() => {
        // Access fabric canvas through DOM or window
        const canvasEl = document.querySelector('canvas.upper-canvas');
        // Find fabric canvas instance
        const container = canvasEl?.closest('.canvas-container');
        // Let's get object info from fabric
        return {
          hasCanvasEl: !!canvasEl,
        };
      });
      console.log('Before back face switch state:', beforeBackFaceState);

      await page.screenshot({ path: path.join(OUT_DIR, 'issueB_01_before_back_initial_sticker.png') });

      // Now drag sticker toward handle (drag left by 250px or right by 250px)
      console.log('Dragging sticker towards mug handle / outside bounds...');
      const canvasBounding = await page.locator('canvas.upper-canvas').boundingBox();
      if (canvasBounding) {
        const startX = canvasBounding.x + canvasBounding.width * 0.5;
        const startY = canvasBounding.y + canvasBounding.height * 0.5;

        // Mouse drag to the right (outside mug print area toward border)
        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX + 220, startY, { steps: 10 });
        await page.mouse.up();
        await page.waitForTimeout(800);
      }

      await page.screenshot({ path: path.join(OUT_DIR, 'issueB_02_before_back_dragged_out.png') });

      // Check if out-of-bounds warning toast is visible
      const warningToast = page.locator('text=Baskı alanı dışında, text=Baskı alanının dışına, text=out of bounds');
      console.log('Warning toast visible before back switch:', await warningToast.count() > 0);

      // Now switch to Back Face
      console.log('Switching to Back Face (Arka Yüz)...');
      const backFaceBtn = page.locator('button:has-text("Arka Yüz"), button:has-text("Arka"), button[data-testid="face-selector-back"]').first();
      if (await backFaceBtn.isVisible()) {
        await backFaceBtn.click();
        await page.waitForTimeout(1000);
        await page.screenshot({ path: path.join(OUT_DIR, 'issueB_03_on_back_face.png') });

        // Now switch back to Front Face
        console.log('Switching back to Front Face (Ön Yüz)...');
        const frontFaceBtn = page.locator('button:has-text("Ön Yüz"), button:has-text("Ön"), button[data-testid="face-selector-front"]').first();
        await frontFaceBtn.click();
        await page.waitForTimeout(1000);
        await page.screenshot({ path: path.join(OUT_DIR, 'issueB_04_after_back_return_to_front.png') });
      } else {
        console.log('Back face button not directly visible on desktop; checking available face controls...');
      }

      await context.close();
    }
  } catch (err) {
    console.error('Repro audit error:', err);
  } finally {
    await browser.close();
    console.log('\nRepro audit completed.');
  }
}

runReproAudit().catch(console.error);
