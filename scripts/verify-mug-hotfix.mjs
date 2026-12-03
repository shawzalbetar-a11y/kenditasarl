import { chromium, isolate } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/mug-hotfix';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function runVerification() {
  console.log('==================================================================');
  console.log('=== KENDIN TASARLA: MUG CLIPPING & 3D PREVIEW HOTFIX TEST SUITE ===');
  console.log('==================================================================\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = {
    issue01_natural_clipping: {},
    issue02_large_3d_preview: {},
    apparel_non_regression: {},
  };

  try {
    // =========================================================================
    // TEST 1: ISSUE 01 - NATURAL MUG STICKER CLIPPING & FREE MOVEMENT
    // =========================================================================
    console.log('>>> [TEST 1] ISSUE 01: Natural Mug Sticker Clipping & Free Movement (Desktop 1280x800)...');
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    await isolate(page);

    await page.goto('http://localhost:3000/ar/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // Switch to Tek Yüz (Single Face)
    console.log('Switching to Single Face (Tek Yüz / وجه واحد)...');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && (b.textContent.includes('وجه واحد') || b.textContent.includes('Tek Yüz'))
      );
      if (btn) btn.click();
    });
    await page.waitForTimeout(600);

    // Add first sticker from sticker grid
    console.log('Adding sticker to canvas...');
    const stickerBtn = page.locator('#sidebarStickerGrid > div, #sidebarStickerGrid div[role="button"]').first();
    await stickerBtn.click();
    await page.waitForTimeout(800);

    // Check initial position and placement clipping
    const initialProps = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      if (!c) return null;
      const obj = c.getActiveObject() || c.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (!obj) return null;
      const br = obj.getBoundingRect(true, true);
      return {
        left: obj.left,
        top: obj.top,
        width: obj.getScaledWidth(),
        height: obj.getScaledHeight(),
        br,
        hasClipPath: !!obj.clipPath,
        clipRect: obj.clipPath ? {
          left: obj.clipPath.left,
          top: obj.clipPath.top,
          width: obj.clipPath.width,
          height: obj.clipPath.height,
          absolutePositioned: obj.clipPath.absolutePositioned
        } : null,
      };
    });
    console.log('Initial sticker props:', initialProps);

    // 1.1 DRAG STICKER BEYOND PRINT BOUNDS (Right edge of mug_front is 340 + 380 = 720)
    console.log('Dragging sticker so it extends beyond right print boundary (x > 720)...');
    const dragResult = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      const obj = c.getActiveObject() || c.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (!obj) return { error: 'No object found' };

      // Set position so right edge extends far past 720
      obj.set({ left: 620, top: 400 });
      obj.setCoords();
      c.fire('object:moving', { target: obj });
      c.fire('object:modified', { target: obj });
      c.renderAll();

      const br = obj.getBoundingRect(true, true);
      return {
        left: obj.left,
        top: obj.top,
        brRight: br.left + br.width,
        isPast720: (br.left + br.width) > 720,
        hasClipPath: !!obj.clipPath,
        clipWidth: obj.clipPath?.width,
        clipHeight: obj.clipPath?.height,
      };
    });
    console.log('Drag result beyond bounds:', dragResult);

    await page.waitForTimeout(400);

    // Check if outOfBounds warning is displayed in DOM
    const isNoticeVisible = await page.locator('[data-testid="out-of-bounds-live-notice"]').isVisible();
    console.log('Out of bounds banner visible in DOM:', isNoticeVisible);

    await page.screenshot({ path: path.join(OUT_DIR, '01_single_face_clipped_drag.png') });

    results.issue01_natural_clipping['single_face_drag_beyond_bounds'] = {
      pass: dragResult.isPast720 && dragResult.left >= 600 && dragResult.hasClipPath,
      left: dragResult.left,
      brRight: dragResult.brRight,
      isPast720: dragResult.isPast720,
      hasClipPath: dragResult.hasClipPath,
      noticeVisible: isNoticeVisible,
    };

    // 1.2 RESTORE INSIDE BOUNDS
    console.log('Moving sticker back fully inside bounds...');
    await page.evaluate(() => {
      const c = window.__fabricCanvas;
      const obj = c.getActiveObject() || c.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (obj) {
        obj.set({ left: 530, top: 510 });
        obj.setCoords();
        c.fire('object:moving', { target: obj });
        c.fire('object:modified', { target: obj });
        c.renderAll();
      }
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, '02_single_face_restored_inside.png') });

    // 1.3 SCALE LARGER THAN PRINT AREA (No forced downscaling)
    console.log('Scaling sticker larger than placement box (width > 380px)...');
    const scaleResult = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      const obj = c.getActiveObject() || c.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (!obj) return { error: 'No object' };

      // Scale to large width
      const targetScale = 500 / (obj.width || 100);
      obj.scale(targetScale);
      obj.setCoords();
      c.fire('object:scaling', { target: obj });
      c.fire('object:modified', { target: obj });
      c.renderAll();

      const scaledW = obj.getScaledWidth();
      const scaledH = obj.getScaledHeight();
      return {
        scaledW,
        scaledH,
        isLargerThanPrintArea: scaledW > 380,
        hasClipPath: !!obj.clipPath,
      };
    });
    console.log('Scale result:', scaleResult);

    await page.screenshot({ path: path.join(OUT_DIR, '03_scale_larger_clipped.png') });

    results.issue01_natural_clipping['scale_beyond_bounds_no_downscale'] = {
      pass: scaleResult.isLargerThanPrintArea && scaleResult.hasClipPath,
      scaledW: scaleResult.scaledW,
      scaledH: scaleResult.scaledH,
    };

    // 1.4 TWO FACES (Çift Yüz) - SWITCH FACE AND CLIPPING PARITY
    console.log('Switching to Two Faces (Çift Yüz / وجهين)...');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && (b.textContent.includes('وجهين') || b.textContent.includes('Çift Yüz'))
      );
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);

    // Switch to Back face
    console.log('Switching to Back face (Arka)...');
    const backBtn = page.locator('button[data-testid="face-switcher-back"], button:has-text("الخلف"), button:has-text("Arka")').first();
    if (await backBtn.isVisible()) {
      await backBtn.click();
      await page.waitForTimeout(800);
    }

    // Add sticker on Back face
    console.log('Adding sticker to Back face...');
    await stickerBtn.click();
    await page.waitForTimeout(800);

    // Check Back face clipping and position
    const backResult = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      const obj = c.getActiveObject() || c.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (!obj) return { error: 'No back obj' };

      // Drag to right edge
      obj.set({ left: 630, top: 450 });
      obj.setCoords();
      c.fire('object:moving', { target: obj });
      c.fire('object:modified', { target: obj });
      c.renderAll();

      const br = obj.getBoundingRect(true, true);
      return {
        left: obj.left,
        brRight: br.left + br.width,
        isPast720: (br.left + br.width) > 720,
        hasClipPath: !!obj.clipPath,
        clipRect: obj.clipPath ? {
          left: obj.clipPath.left,
          top: obj.clipPath.top,
          width: obj.clipPath.width,
          height: obj.clipPath.height
        } : null,
      };
    });
    console.log('Back face sticker result:', backResult);
    await page.screenshot({ path: path.join(OUT_DIR, '04_two_face_back_clipped.png') });

    results.issue01_natural_clipping['two_face_back_clipping'] = {
      pass: backResult.isPast720 && backResult.hasClipPath,
      left: backResult.left,
      clipRect: backResult.clipRect,
    };

    // =========================================================================
    // TEST 2: ISSUE 02 - LARGE MUG 3D PREVIEW DISPLAY
    // =========================================================================
    console.log('\n>>> [TEST 2] ISSUE 02: Large Mug 3D Preview Modal Display...');

    // Find and click the 3D Preview button
    console.log('Clicking 3D Preview button...');
    const t0 = Date.now();
    const previewBtn = page.locator('button:has-text("معاينة 3D"), button:has-text("3D Önizleme"), button:has-text("3D Kupa Önizleme"), button:has-text("معاينة")').first();
    await previewBtn.click();

    // Wait for 3D canvas inside the modal
    const modalCanvas = page.locator('canvas[data-testid="mug-3d-modal-canvas"]');
    await modalCanvas.waitFor({ state: 'visible', timeout: 10000 });
    const openDurationMs = Date.now() - t0;
    console.log(`Large 3D Preview Modal opened in: ${openDurationMs} ms`);

    await page.waitForTimeout(1000); // Allow 3D canvas render
    await page.screenshot({ path: path.join(OUT_DIR, '05_large_3d_preview_modal_open.png') });

    // Inspect the 3D canvas pixel data to ensure it is NOT blank
    const canvasPixels = await page.evaluate(() => {
      const c = document.querySelector('canvas[data-testid="mug-3d-modal-canvas"]');
      if (!c) return { error: 'No 3D canvas element' };
      const ctx = c.getContext('2d');
      if (!ctx) return { error: 'No 2d context on 3D canvas' };

      const w = c.width;
      const h = c.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // Sample center region where mug ceramic and design reside
      let nonWhiteCount = 0;
      let totalSampled = 0;
      let sumR = 0, sumG = 0, sumB = 0;

      const startX = Math.floor(w * 0.3);
      const endX = Math.floor(w * 0.7);
      const startY = Math.floor(h * 0.3);
      const endY = Math.floor(h * 0.7);

      for (let y = startY; y < endY; y += 4) {
        for (let x = startX; x < endX; x += 4) {
          const idx = (y * w + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          totalSampled++;
          sumR += r;
          sumG += g;
          sumB += b;
          // Count pixels that differ from pure white background
          if (r < 240 || g < 240 || b < 240) {
            nonWhiteCount++;
          }
        }
      }

      return {
        width: w,
        height: h,
        totalSampled,
        nonWhiteCount,
        nonWhitePct: Math.round((nonWhiteCount / totalSampled) * 100),
        avgR: Math.round(sumR / totalSampled),
        avgG: Math.round(sumG / totalSampled),
        avgB: Math.round(sumB / totalSampled),
      };
    });
    console.log('3D Canvas pixel inspection:', canvasPixels);

    // 2.2 Rotate 3D mug via mouse drag
    console.log('Testing 360° mouse drag rotation on 3D canvas...');
    const box = await modalCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '06_large_3d_preview_rotated.png') });

    // Check pixels after rotation
    const rotatedPixels = await page.evaluate(() => {
      const c = document.querySelector('canvas[data-testid="mug-3d-modal-canvas"]');
      if (!c) return null;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const data = imgData.data;
      let nonWhite = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] < 240 || data[i+1] < 240 || data[i+2] < 240) nonWhite++;
      }
      return { nonWhiteCount: nonWhite };
    });

    // 2.3 Close modal safely
    console.log('Closing 3D Preview Modal...');
    const closeBtn = page.locator('button[data-testid="mug-3d-modal-close"]:visible, button[data-testid="mug-3d-back-to-editor-btn"]:visible').first();
    await closeBtn.click();
    await modalCanvas.waitFor({ state: 'hidden', timeout: 5000 });
    await page.waitForTimeout(500);

    // Verify editor canvas is still alive
    const editorAlive = await page.evaluate(() => {
      const c = window.__fabricCanvas;
      return !!c && c.getObjects().length > 0;
    });
    console.log('Editor canvas alive and functional after closing 3D modal:', editorAlive);
    await page.screenshot({ path: path.join(OUT_DIR, '07_editor_restored_after_modal_close.png') });

    results.issue02_large_3d_preview = {
      openDurationMs,
      canvasWidth: canvasPixels.width,
      canvasHeight: canvasPixels.height,
      has3DRenderedPixels: canvasPixels.nonWhiteCount > 100,
      nonWhitePct: canvasPixels.nonWhitePct,
      rotationSupported: !!rotatedPixels && rotatedPixels.nonWhiteCount > 100,
      editorRestoredAfterClose: editorAlive,
      pass: openDurationMs < 5000 && canvasPixels.nonWhiteCount > 100 && editorAlive,
    };

    await ctx.close();

    // =========================================================================
    // TEST 3: APPAREL NON-REGRESSION (T-Shirt Multi-Face Carousel)
    // =========================================================================
    console.log('\n>>> [TEST 3] APPAREL NON-REGRESSION (T-Shirt Multi-Face Carousel)...');
    const tshirtCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tshirtPage = await tshirtCtx.newPage();
    tshirtPage.setDefaultTimeout(30000);
    await isolate(tshirtPage);

    await tshirtPage.goto('http://localhost:3000/ar/design-studio/phase09a3-tshirts', { waitUntil: 'domcontentloaded' });
    await tshirtPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await tshirtPage.waitForTimeout(1000);

    // Add sticker to t-shirt
    console.log('Adding sticker to t-shirt...');
    const tshirtSticker = tshirtPage.locator('#sidebarStickerGrid > div, #sidebarStickerGrid div[role="button"]').first();
    if (await tshirtSticker.isVisible()) {
      await tshirtSticker.click();
      await tshirtPage.waitForTimeout(800);
    }

    // Dismiss placement modal if prompted
    const placementOption = tshirtPage.locator('button:has-text("وسط الصدر"), button:has-text("Orta Göğüs"), button:has-text("Center Chest"), div[role="dialog"] button').first();
    if (await placementOption.isVisible()) {
      await placementOption.click();
      await tshirtPage.waitForTimeout(800);
    }

    // Click Preview button
    console.log('Clicking Preview on t-shirt...');
    const tshirtPreviewBtn = tshirtPage.locator('button:has-text("معاينة"), button:has-text("Önizleme"), button:has-text("Preview")').first();
    await tshirtPreviewBtn.click();
    await tshirtPage.waitForTimeout(2000);

    // Check preview modal: verify it opens 2D carousel (not 3D modal)
    const is3DModalOpen = await tshirtPage.locator('canvas[data-testid="mug-3d-modal-canvas"]').isVisible();
    const is2DPreviewOpen = await tshirtPage.locator('img[alt*="Preview"], img[alt*="معاينة"], div[role="dialog"]').isVisible();
    console.log(`T-Shirt Preview check: is3DModal=${is3DModalOpen}, is2DPreview=${is2DPreviewOpen}`);

    await tshirtPage.screenshot({ path: path.join(OUT_DIR, '08_tshirt_preview_non_regression.png') });

    results.apparel_non_regression = {
      is3DModalPresent: is3DModalOpen,
      is2DPreviewWorking: is2DPreviewOpen,
      pass: !is3DModalOpen, // Must NOT show mug 3D modal on apparel!
    };

    await tshirtCtx.close();

  } catch (err) {
    console.error('Test execution failed:', err);
    results.error = err.message;
  } finally {
    await browser.close();
  }

  console.log('\n==================================================================');
  console.log('=== FINAL VERIFICATION RESULTS SUMMARY ===');
  console.log('==================================================================');
  console.log(JSON.stringify(results, null, 2));

  fs.writeFileSync(path.join(OUT_DIR, 'hotfix_results.json'), JSON.stringify(results, null, 2));
  return results;
}

runVerification().catch(console.error);
