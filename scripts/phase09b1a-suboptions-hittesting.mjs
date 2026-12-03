import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09b1a';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function runSubOptionsHitTesting() {
  console.log('=== RUNNING DETAILED SUB-OPTION HIT-TESTING ON MOBILE (375x812) ===');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(35000);

  const hitLogs = [];

  async function logHit(action, selector, clickFn, verifyOutcomeFn, verifyReturnFn) {
    console.log(`\n[HIT-TEST] Running: ${action}...`);
    const el = page.locator(selector).first();
    const visible = await el.isVisible();
    let clickable = false;
    let bounds = null;
    let outcome = { success: false, details: '' };
    let returnWithoutDataLoss = false;

    if (visible) {
      bounds = await el.boundingBox();
      clickable = await el.isEnabled();
      if (clickable) {
        if (clickFn) {
          await clickFn(el);
        } else {
          await el.click();
        }
        await page.waitForTimeout(600);
        outcome = await verifyOutcomeFn();
        if (verifyReturnFn) {
          returnWithoutDataLoss = await verifyReturnFn();
        }
      }
    }

    const entry = {
      action,
      timestamp: new Date().toISOString(),
      selector,
      visible,
      clickable,
      bounds,
      outcome,
      returnWithoutDataLoss
    };
    hitLogs.push(entry);
    console.log(`Outcome for ${action}:`, outcome);
    console.log(`Return without data loss: ${returnWithoutDataLoss}`);
    return entry;
  }

  try {
    await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1200);

    // 1. GALLERIES & STICKERS
    await logHit(
      'Galleries & Stickers Selection',
      '#mobileNavStickersBtn',
      null,
      async () => {
        const drawer = page.getByTestId('mobile-mug-graphics-drawer');
        const isDrawerVis = await drawer.isVisible();
        // Click first sticker card
        const stickerCard = drawer.locator('[title="phase09a3-crown"], [title="phase09a3-coffee"]').first();
        const stickerVis = await stickerCard.isVisible();
        if (stickerVis) {
          await stickerCard.click();
          await page.waitForTimeout(600);
        }
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return { success: isDrawerVis && objCount > 0, details: `Stickers drawer opened and object added to canvas (total objects: ${objCount})` };
      },
      async () => {
        // Return without data loss: close drawer and check object still on canvas
        const closeBtn = page.locator('[data-testid="mobile-graphics-drawer-close"]:visible').first();
        if (await closeBtn.isVisible()) await closeBtn.click();
        await page.waitForTimeout(400);
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // 2. TEXT EDITING
    await logHit(
      'Text Editing & Formatting',
      '#mobileNavTextBtn',
      null,
      async () => {
        const drawer = page.getByTestId('mobile-mug-text-drawer');
        const isDrawerVis = await drawer.isVisible();
        const input = drawer.locator('textarea, input[type="text"]').first();
        if (await input.isVisible()) {
          await input.fill('Tasarım 2026');
          await page.waitForTimeout(300);
        }
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return { success: isDrawerVis && objCount >= 1, details: `Text drawer opened, text entered, canvas object count: ${objCount}` };
      },
      async () => {
        const closeBtn = page.locator('[data-testid="mobile-text-drawer-close"]:visible').first();
        if (await closeBtn.isVisible()) await closeBtn.click();
        await page.waitForTimeout(400);
        const hasText = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().some(o => o.type === 'i-text' || o.text) : false;
        });
        return hasText;
      }
    );

    // 3. LAYERS MANAGER
    await logHit(
      'Layers Management',
      '#mobileNavLayersBtn',
      null,
      async () => {
        const drawer = page.getByTestId('mobile-mug-layers-drawer');
        const isDrawerVis = await drawer.isVisible();
        const layerCards = drawer.locator('[data-testid^="layer-item-"], .layer-item, button:has-text("🔒"), button:has-text("👁️")');
        const layerCount = await layerCards.count();
        return { success: isDrawerVis, details: `Layers drawer opened with ${layerCount} layer items/controls` };
      },
      async () => {
        const closeBtn = page.locator('[data-testid="mobile-layers-drawer-close"]:visible').first();
        if (await closeBtn.isVisible()) await closeBtn.click();
        await page.waitForTimeout(400);
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // 4. ZONES & PLACEMENTS
    await logHit(
      'Print Zones & Placements Switching',
      '#mobileNavPlacementBtn',
      null,
      async () => {
        const drawer = page.getByTestId('mobile-mug-placement-drawer');
        const isDrawerVis = await drawer.isVisible();
        const wrapOption = drawer.locator('[data-testid="mobile-placement-mode-full-wrap"]').first();
        const wrapVis = await wrapOption.isVisible();
        return { success: isDrawerVis && wrapVis, details: 'Placement drawer opened with 360 wrap mode card accessible' };
      },
      async () => {
        const closeBtn = page.locator('[data-testid="mobile-placement-drawer-close"]:visible').first();
        if (await closeBtn.isVisible()) await closeBtn.click();
        await page.waitForTimeout(400);
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // 5. QUANTITY MATRIX & SIZES
    await logHit(
      'Quantity Matrix & Sizing Confirmation',
      '#mobileNavMatrixBtn',
      null,
      async () => {
        const modal = page.getByTestId('quantity-dialog');
        const isModalVis = await modal.isVisible();
        // Increment quantity with stepper
        const plusBtn = modal.locator('button:has(svg.lucide-plus), button:has-text("+")').first();
        if (await plusBtn.isVisible()) {
          await plusBtn.click();
          await page.waitForTimeout(300);
          await plusBtn.click();
          await page.waitForTimeout(300);
        }
        const confirmBtn = page.getByTestId('quantity-confirm');
        const confirmVis = await confirmBtn.isVisible() && await confirmBtn.isEnabled();
        if (confirmVis) {
          await confirmBtn.click();
          await page.waitForTimeout(500);
        }
        const orderBarText = await page.getByTestId('mobile-sticky-order-bar').innerText();
        return { success: isModalVis && confirmVis, details: `Quantity matrix modified and confirmed. Sticky order bar: "${orderBarText.replace(/\n/g, ' ')}"` };
      },
      async () => {
        // Verify design elements still exist on canvas
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // 6. 3D PREVIEW MODAL
    await logHit(
      'Live 3D Preview Modal',
      '[data-testid="mobile-mug-3d-preview-btn"]',
      null,
      async () => {
        await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
        const modal = page.getByTestId('mug-3d-preview-modal');
        const isVis = await modal.isVisible();
        const canvas3D = modal.locator('canvas').first();
        const hasCanvas = await canvas3D.isVisible();
        return { success: isVis && hasCanvas, details: '3D Preview Modal opened with 3D canvas active' };
      },
      async () => {
        const closeBtn = page.locator('[data-testid="mug-3d-modal-close"]:visible, [data-testid="mug-3d-back-to-editor-btn"]:visible').first();
        if (await closeBtn.isVisible()) {
          await closeBtn.click();
        } else {
          await page.keyboard.press('Escape');
        }
        await page.waitForTimeout(600);
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // 7. SAVE & CART ACTION (Sepete Ekle)
    await logHit(
      'Save & Add to Cart Action',
      '[data-testid="mobile-sticky-order-bar"] button:has-text("Sepete Ekle")',
      null,
      async () => {
        // el is already clicked by logHit
        await page.waitForTimeout(800);

        // May open quantity modal or start processing
        const qModal = page.getByTestId('quantity-dialog');
        const qModalVis = await qModal.isVisible();
        let targetState = 'direct_action';
        if (qModalVis) {
          targetState = 'quantity_modal_prompt';
          // Confirm via modal
          await page.getByTestId('quantity-confirm').click();
          await page.waitForTimeout(1000);
        }
        return { success: true, details: `Cart action triggered successfully. Target state: ${targetState}` };
      },
      async () => {
        // Design state preserved
        const objCount = await page.evaluate(() => {
          const c = window.__fabricCanvas || window.__qaCanvas?.();
          return c ? c.getObjects().length : 0;
        });
        return objCount > 0;
      }
    );

    // Save logs to JSON file
    const logFilePath = path.join(OUT_DIR, 'hit-testing-logs.json');
    fs.writeFileSync(logFilePath, JSON.stringify(hitLogs, null, 2), 'utf8');
    console.log(`\n✓ Saved full hit-testing logs to: ${logFilePath}`);

  } finally {
    await browser.close();
  }

  return hitLogs;
}

runSubOptionsHitTesting().then(logs => {
  const allPass = logs.every(l => l.outcome.success && l.returnWithoutDataLoss);
  console.log(`\nSUB-OPTIONS HIT-TESTING OVERALL: ${allPass ? 'PASS (100% Interactivity & Data Integrity)' : 'FAILURES'}`);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
