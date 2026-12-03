import { chromium, isolate } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/video-repro-step2';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function runReproduction() {
  console.log('==================================================================');
  console.log('=== KENDIN TASARLA: STEP 2 VIDEO REPRODUCTION DIAGNOSTIC SUITE ===');
  console.log('==================================================================\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(35000);

  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  const diagLog = {
    steps: {},
    comparisons: {}
  };

  try {
    // 1. Fresh Load
    console.log('[STEP 2.1] Fresh Load of Mug Studio...');
    await page.goto('http://localhost:3000/ar/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1500);

    const inspectEditorState = async (stepName) => {
      const state = await page.evaluate(() => {
        const c = window.__fabricCanvas;
        const elMockup = document.querySelector('img[alt*="view"]');
        const guideOverlays = Array.from(document.querySelectorAll('.border-dashed')).map(el => {
          const r = el.getBoundingClientRect();
          return {
            className: el.className,
            styleLeft: el.style.left,
            styleTop: el.style.top,
            styleWidth: el.style.width,
            styleHeight: el.style.height,
            rect: { left: r.left, top: r.top, width: r.width, height: r.height }
          };
        });

        const objs = c ? c.getObjects().filter(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase())) : [];
        const firstObj = objs[0] ? {
          left: objs[0].left,
          top: objs[0].top,
          scaleX: objs[0].scaleX,
          scaleY: objs[0].scaleY,
          width: objs[0].getScaledWidth(),
          height: objs[0].getScaledHeight(),
          hasClipPath: !!objs[0].clipPath,
          clipRect: objs[0].clipPath ? {
            left: objs[0].clipPath.left,
            top: objs[0].clipPath.top,
            width: objs[0].clipPath.width,
            height: objs[0].clipPath.height,
            absolutePositioned: objs[0].clipPath.absolutePositioned
          } : null,
          assignedPlacementId: objs[0].assignedPlacementId
        } : null;

        // Check active mode from DOM
        const modeButtons = Array.from(document.querySelectorAll('button')).filter(b => 
          b.textContent && (b.textContent.includes('وجه واحد') || b.textContent.includes('Tek Yüz') || b.textContent.includes('وجهين') || b.textContent.includes('Çift Yüz') || b.textContent.includes('شامل') || b.textContent.includes('Tam Çevre'))
        ).map(b => ({
          text: b.textContent.trim(),
          pressed: b.getAttribute('aria-pressed') === 'true' || b.className.includes('bg-gray-900') || b.className.includes('bg-blue-600')
        }));

        // Active face button
        const faceButtons = Array.from(document.querySelectorAll('button[data-testid^="face-switcher-"]')).map(b => ({
          face: b.getAttribute('data-face'),
          active: b.className.includes('border-amber') || b.className.includes('bg-amber') || b.getAttribute('aria-selected') === 'true'
        }));

        return {
          canvasDim: c ? { width: c.getWidth(), height: c.getHeight() } : null,
          mockupNatural: elMockup ? { naturalWidth: elMockup.naturalWidth, naturalHeight: elMockup.naturalHeight } : null,
          mockupClient: elMockup ? { clientWidth: elMockup.clientWidth, clientHeight: elMockup.clientHeight } : null,
          guideOverlays,
          firstObj,
          modeButtons,
          faceButtons,
        };
      });

      await page.screenshot({ path: path.join(OUT_DIR, `${stepName}.png`) });
      diagLog.steps[stepName] = state;
      return state;
    };

    console.log('[STEP 2.1] Inspecting Fresh Load State...');
    const state01Fresh = await inspectEditorState('01_fresh_load');
    console.log('01 Fresh Load:', JSON.stringify(state01Fresh, null, 2));

    // 2. Select Tek Yüz (Single Face)
    console.log('[STEP 2.2] Selecting Tek Yüz (وجه واحد)...');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && (b.textContent.includes('وجه واحد') || b.textContent.includes('Tek Yüz'))
      );
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);
    const state02TekYuz = await inspectEditorState('02_select_tek_yuz');
    console.log('02 Tek Yüz:', JSON.stringify(state02TekYuz, null, 2));

    // 3. Select Ön Yüz (Front Face)
    console.log('[STEP 2.3] Ensuring Ön Yüz is active...');
    await page.evaluate(() => {
      const btn = document.querySelector('button[data-testid="face-switcher-front"], button[data-face="front"]');
      if (btn) btn.click();
    });
    await page.waitForTimeout(600);

    // 4. Add colorful asymmetric sticker
    console.log('[STEP 2.4] Adding colorful sticker...');
    const stickerBtn = page.locator('#sidebarStickerGrid > div, #sidebarStickerGrid div[role="button"]').first();
    await stickerBtn.click();
    await page.waitForTimeout(1000);
    const state03StickerAdded = await inspectEditorState('03_sticker_added');
    console.log('03 Sticker Added:', JSON.stringify(state03StickerAdded.firstObj, null, 2));

    // 5. Move & resize sticker
    console.log('[STEP 2.5] Moving and scaling sticker...');
    await page.evaluate(() => {
      const c = window.__fabricCanvas;
      const obj = c?.getObjects().find(o => !['background','mockup','print_area_guide','guideline'].includes((o.name||'').toLowerCase()));
      if (obj) {
        obj.set({ left: 450, top: 400 });
        obj.scale(1.2);
        obj.setCoords();
        c.fire('object:moving', { target: obj });
        c.fire('object:modified', { target: obj });
        c.renderAll();
      }
    });
    await page.waitForTimeout(500);
    const state04StickerMoved = await inspectEditorState('04_sticker_moved');

    // 6. Open Large 3D Preview Modal
    console.log('[STEP 2.6] Opening Large 3D Preview Modal...');
    const previewBtn = page.locator('button[data-testid="mug-3d-preview-button"], button:has-text("3D"), button:has-text("معاينة"), button:has-text("Önizleme")').first();
    await previewBtn.click();
    await page.waitForTimeout(1200);

    // Inspect 3D Modal state
    const modal3DState = await page.evaluate(() => {
      const modal = document.querySelector('[data-testid="mug-3d-preview-modal"]');
      const canvas3D = document.querySelector('canvas[data-testid="mug-3d-modal-canvas"]');
      if (!canvas3D) return { modalOpen: !!modal, canvasFound: false };

      // Inspect WebGL / 2D context
      const ctx = canvas3D.getContext('2d');
      let nonWhitePixels = 0;
      let totalSampled = 0;
      let sampleColors = [];

      if (ctx) {
        try {
          const idata = ctx.getImageData(0, 0, canvas3D.width, canvas3D.height);
          const data = idata.data;
          // Sample 1000 points
          for (let i = 0; i < data.length; i += 40) {
            totalSampled++;
            const r = data[i], g = data[i+1], b = data[i+2], a = data[i+3];
            // Not white/light background (#f8..#ff)
            if (a > 20 && (r < 235 || g < 235 || b < 235)) {
              nonWhitePixels++;
              if (sampleColors.length < 5) {
                sampleColors.push(`rgba(${r},${g},${b},${a})`);
              }
            }
          }
        } catch (e) {
          return { modalOpen: !!modal, canvasFound: true, error: e.message };
        }
      }

      return {
        modalOpen: !!modal,
        canvasFound: true,
        canvasW: canvas3D.width,
        canvasH: canvas3D.height,
        totalSampled,
        nonWhitePixels,
        ratio: totalSampled > 0 ? (nonWhitePixels / totalSampled) : 0,
        sampleColors
      };
    });

    console.log('3D Modal State on open:', modal3DState);
    await page.screenshot({ path: path.join(OUT_DIR, '05_3d_modal_opened.png') });
    diagLog.steps['05_3d_modal'] = modal3DState;

    // 7. Close 3D Modal
    console.log('[STEP 2.7] Closing 3D modal...');
    const closeBtn = page.locator('[data-testid="mug-3d-modal-close"]').first();
    if (await closeBtn.isVisible()) {
      await closeBtn.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(600);

    // 8. Switch to Çift Yüz (Two-Sided)
    console.log('[STEP 2.8] Switching to Çift Yüz (وجهان)...');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && (b.textContent.includes('وجهين') || b.textContent.includes('Çift Yüz'))
      );
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);
    const state06CiftYuz = await inspectEditorState('06_switch_cift_yuz');

    // 9. Switch to Arka Yüz (Back Face)
    console.log('[STEP 2.9] Switching to Arka Yüz (الوجه الخلفي)...');
    await page.evaluate(() => {
      const btn = document.querySelector('button[data-testid="face-switcher-back"], button[data-face="back"]');
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);
    const state07ArkaYuz = await inspectEditorState('07_switch_arka_yuz');

    // 10. Switch back to Ön Yüz (Front Face)
    console.log('[STEP 2.10] Switching back to Ön Yüz...');
    await page.evaluate(() => {
      const btn = document.querySelector('button[data-testid="face-switcher-front"], button[data-face="front"]');
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);
    const state08BackToFront = await inspectEditorState('08_back_to_front');

    // 11. Switch back to Tek Yüz (Single Face)
    console.log('[STEP 2.11] Switching back to Tek Yüz...');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && (b.textContent.includes('وجه واحد') || b.textContent.includes('Tek Yüz'))
      );
      if (btn) btn.click();
    });
    await page.waitForTimeout(800);
    const state09ReturnTekYuz = await inspectEditorState('09_return_tek_yuz');

    // Compare state02TekYuz vs state09ReturnTekYuz
    console.log('\n--- GEOMETRY COMPARISON ---');
    console.log('BEFORE (Initial Tek Yüz) Guide Overlays:');
    console.log(JSON.stringify(state02TekYuz.guideOverlays, null, 2));
    console.log('AFTER (Returned Tek Yüz) Guide Overlays:');
    console.log(JSON.stringify(state09ReturnTekYuz.guideOverlays, null, 2));

    diagLog.comparisons = {
      initialTekYuz: state02TekYuz,
      afterNavTekYuz: state09ReturnTekYuz,
      firstObjInitial: state03StickerAdded.firstObj,
      firstObjFinal: state09ReturnTekYuz.firstObj,
    };

    fs.writeFileSync(path.join(OUT_DIR, 'reproduction_results.json'), JSON.stringify(diagLog, null, 2));
    console.log(`\nDiagnostic run complete! Evidence saved in ${OUT_DIR}/`);
  } catch (err) {
    console.error('Diagnostic error:', err);
  } finally {
    await browser.close();
  }
}

runReproduction();
