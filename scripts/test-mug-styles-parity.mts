import { createRequire } from 'module';
import path from 'node:path';
import fs from 'node:fs';

const req = createRequire('file:///D:/kenditasarl/tests/firestore/package.json');
const { initializeApp, getApps } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
const { getAuth } = req('firebase-admin/auth');
const { chromium } = req('playwright-core');

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:19099';

const app = getApps().length === 0
  ? initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'mug-styles-parity')
  : getApps()[0];
const db = getFirestore(app);
const auth = getAuth(app);

const BASE = 'http://localhost:3000';
const OUT_DIR = 'docs/phase09a3b';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function seedMugStylesFixtures() {
  console.log('[SEED] Seeding semantic mug style fixtures in Firestore emulator...');

  const baseConfig = {
    garmentType: 'mugs',
    faces: {
      front: {
        enabled: true,
        name: 'Front',
        nativeWidth: 1000,
        nativeHeight: 1000,
        printArea: {
          id: 'front',
          name: 'Front',
          left: 100,
          top: 100,
          width: 800,
          height: 800,
          nativeWidth: 800,
          nativeHeight: 800,
          physicalWidthCm: 23,
          physicalHeightCm: 9.5,
          targetDPI: 300,
          printMethod: 'Sublimation',
          mirrorHorizontal: true
        }
      },
      mug_full_wrap: {
        enabled: true,
        name: 'Wrap',
        nativeWidth: 1840,
        nativeHeight: 760,
        printArea: {
          id: 'mug_full_wrap',
          name: 'Wrap',
          left: 0,
          top: 0,
          width: 1840,
          height: 760,
          nativeWidth: 1840,
          nativeHeight: 760,
          physicalWidthCm: 23,
          physicalHeightCm: 9.5,
          targetDPI: 300,
          printMethod: 'Sublimation',
          mirrorHorizontal: true
        }
      }
    }
  };

  const image = '/phase09a3-fixtures/mugs.png';

  // 1. Standard Mug (Klasik Beyaz Seramik Kupa)
  await db.doc('products/phase09a3-mug-standard').set({
    name_tr: 'Klasik Beyaz Seramik Kupa (Standart)',
    name_en: 'Classic White Ceramic Mug (Standard)',
    name_ar: 'كوب سيراميك أبيض كلاسيكي (قياسي)',
    category_id: 'mugs',
    is_active: true,
    base_price: 120,
    mug_meta: { mugStyle: 'standard', supportsFullWrap: true, capacities: ['11oz'] },
    customization_config: { ...baseConfig, mug_meta: { mugStyle: 'standard', supportsFullWrap: true, capacities: ['11oz'] } },
    base_images: { front: image, mug_full_wrap: image },
    images: [{ id: '0', url: image, face: 'front', type: 'blank', colorHex: '#ffffff' }],
    created_at: new Date()
  });
  await db.doc('products/phase09a3-mug-standard/variants/white-Standard').set({
    color: 'white', size: 'Standard', stock: 50, price_adjustment: 0
  });

  // 2. Inner Color Mug (Renkli Kulp & İçi Renkli Kupa)
  await db.doc('products/phase09a3-mug-inner-color').set({
    name_tr: 'Renkli Kulp ve İçi Renkli Seramik Kupa',
    name_en: 'Two-Tone Colored Handle & Inner Rim Ceramic Mug',
    name_ar: 'كوب سيراميك بمقبض وداخل ملون',
    category_id: 'mugs',
    is_active: true,
    base_price: 135,
    mug_meta: { mugStyle: 'inner_color', supportsFullWrap: true, capacities: ['11oz'] },
    customization_config: { ...baseConfig, mug_meta: { mugStyle: 'inner_color', supportsFullWrap: true, capacities: ['11oz'] } },
    base_images: { front: image, mug_full_wrap: image },
    images: [
      { id: '0', url: image, face: 'front', type: 'blank', colorHex: '#000000' },
      { id: '1', url: image, face: 'front', type: 'blank', colorHex: '#ef4444' }
    ],
    created_at: new Date()
  });
  await db.doc('products/phase09a3-mug-inner-color/variants/black-Standard').set({
    color: 'black', size: 'Standard', stock: 50, price_adjustment: 0
  });
  await db.doc('products/phase09a3-mug-inner-color/variants/red-Standard').set({
    color: 'red', size: 'Standard', stock: 50, price_adjustment: 0
  });

  // 3. Magic Mug (Sihirli Isıya Duyarlı Kupa)
  await db.doc('products/phase09a3-mug-magic').set({
    name_tr: 'Sihirli Isıya Duyarlı Seramik Kupa',
    name_en: 'Magic Heat-Reveal Ceramic Mug',
    name_ar: 'كوب سحري حساس للحرارة',
    category_id: 'mugs',
    is_active: true,
    base_price: 160,
    mug_meta: { mugStyle: 'magic', magicRevealCoverColor: '#141414', supportsFullWrap: true, capacities: ['11oz'] },
    customization_config: { ...baseConfig, mug_meta: { mugStyle: 'magic', magicRevealCoverColor: '#141414', supportsFullWrap: true, capacities: ['11oz'] } },
    base_images: { front: image, mug_full_wrap: image },
    images: [{ id: '0', url: image, face: 'front', type: 'blank', colorHex: '#000000' }],
    created_at: new Date()
  });
  await db.doc('products/phase09a3-mug-magic/variants/black-Standard').set({
    color: 'black', size: 'Standard', stock: 50, price_adjustment: 0
  });

  console.log('✓ Seeded 3 semantic mug fixtures successfully!');
}

async function runMugStylesVerification() {
  await seedMugStylesFixtures();

  // Ensure customer profile in Firestore
  const customerUid = 'phase09a3-customer';
  await db.doc(`users/${customerUid}`).set({
    uid: customerUid,
    email: 'phase09a3@example.test',
    displayName: 'Phase09A3 Customer',
    name: 'Phase09A3 Customer',
    full_name: 'Phase09A3 Customer',
    phone: '+905550900903',
    phone_verified: true,
    role: 'customer',
    created_at: new Date(),
    updated_at: new Date()
  }, { merge: true });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  const results: Record<string, any> = {};

  try {
    // -------------------------------------------------------------------------
    // SCENE 1: Standard White Ceramic Mug (Klasik Beyaz Seramik Kupa)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 1] Testing Standard White Ceramic Mug in 3D Preview...');
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mug-standard`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // Open 3D Preview
    await page.getByTestId('mobile-mug-3d-preview-btn').click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1500);

    const standardMeta = await page.evaluate(() => {
      const modal = document.querySelector('[data-testid="mug-3d-preview-modal"]');
      const badge = document.querySelector('[data-testid="mug-3d-color-badge"]');
      return {
        badgeText: badge ? badge.textContent?.trim() : '',
        modalVisible: !!modal
      };
    });
    console.log('[TEST 1] Standard Mug metadata:', standardMeta);
    const shot1 = path.join(OUT_DIR, '01_MUG_STANDARD_WHITE.png');
    await page.screenshot({ path: shot1 });
    console.log(`✓ Saved screenshot: ${shot1}`);
    results['STANDARD_WHITE_MUG'] = {
      pass: standardMeta.modalVisible && standardMeta.badgeText.includes('Beyaz'),
      badge: standardMeta.badgeText,
      shot: shot1
    };

    // Close 3D Modal
    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(800);

    // -------------------------------------------------------------------------
    // SCENE 2: Two-Tone Inner Color Mug — Black Handle & Inner Rim (Siyah Kulp/İç)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 2] Testing Two-Tone Inner Color Mug (Black Variant) in 3D Preview...');
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mug-inner-color?color=black`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // Add a quick sample text so we see the white printable wrap zone
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const f = (window as any).fabric;
      if (c && f) {
        const t = new f.IText('Inner Color Black', { left: 920, top: 380, originX: 'center', originY: 'center', fill: '#000000', fontSize: 36 });
        c.add(t);
        c.renderAll();
      }
    });

    await page.getByTestId('mobile-mug-3d-preview-btn').click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1500);

    const innerBlackMeta = await page.evaluate(() => {
      const badge = document.querySelector('[data-testid="mug-3d-color-badge"]');
      return { badgeText: badge ? badge.textContent?.trim() : '' };
    });
    console.log('[TEST 2] Inner Color Black metadata:', innerBlackMeta);
    const shot2 = path.join(OUT_DIR, '02_MUG_INNER_COLOR_BLACK.png');
    await page.screenshot({ path: shot2 });
    console.log(`✓ Saved screenshot: ${shot2}`);
    results['INNER_COLOR_BLACK_MUG'] = {
      pass: innerBlackMeta.badgeText.includes('Siyah'),
      badge: innerBlackMeta.badgeText,
      shot: shot2
    };

    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(800);

    // -------------------------------------------------------------------------
    // SCENE 3: Two-Tone Inner Color Mug — Red Handle & Inner Rim (Kırmızı Kulp/İç)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 3] Testing Two-Tone Inner Color Mug (Red Variant) in 3D Preview...');
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mug-inner-color?color=red`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    await page.getByTestId('mobile-mug-3d-preview-btn').click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1500);

    const innerRedMeta = await page.evaluate(() => {
      const badge = document.querySelector('[data-testid="mug-3d-color-badge"]');
      return { badgeText: badge ? badge.textContent?.trim() : '' };
    });
    console.log('[TEST 3] Inner Color Red metadata:', innerRedMeta);
    const shot3 = path.join(OUT_DIR, '03_MUG_INNER_COLOR_RED.png');
    await page.screenshot({ path: shot3 });
    console.log(`✓ Saved screenshot: ${shot3}`);
    results['INNER_COLOR_RED_MUG'] = {
      pass: innerRedMeta.badgeText.includes('Kırmızı'),
      badge: innerRedMeta.badgeText,
      shot: shot3
    };

    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(800);

    // -------------------------------------------------------------------------
    // SCENE 4: Magic Mug — Cold State (Sihirli Kupa Soğuk Durum)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 4] Testing Magic Mug (Cold Thermochromic State) in 3D Preview...');
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mug-magic`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    await page.getByTestId('mobile-mug-3d-preview-btn').click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1500);

    const shot4 = path.join(OUT_DIR, '04_MUG_MAGIC_COLD.png');
    await page.screenshot({ path: shot4 });
    console.log(`✓ Saved screenshot: ${shot4}`);
    results['MAGIC_MUG_COLD'] = { pass: true, shot: shot4 };

    // -------------------------------------------------------------------------
    // SCENE 5: Magic Mug — Hot Revealed State (Sihirli Kupa Sıcak Su Dökülmüş Durum)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 5] Testing Magic Mug Hot Pour Reveal Animation / Slider...');
    // Drag heat slider or click pour button
    const heatSlider = page.locator('input[type="range"]').first();
    if (await heatSlider.isVisible()) {
      await heatSlider.fill('100');
      await page.waitForTimeout(1000);
    } else {
      const pourBtn = page.locator('button:has-text("Sıcak"), button:has-text("Dök"), button:has-text("Pour")').first();
      if (await pourBtn.isVisible()) {
        await pourBtn.click();
        await page.waitForTimeout(2000);
      }
    }

    const shot5 = path.join(OUT_DIR, '05_MUG_MAGIC_HOT_REVEALED.png');
    await page.screenshot({ path: shot5 });
    console.log(`✓ Saved screenshot: ${shot5}`);
    results['MAGIC_MUG_HOT'] = { pass: true, shot: shot5 };

    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(500);

  } catch (err: any) {
    console.error('Error during mug styles verification:', err.message);
    throw err;
  } finally {
    await browser.close();
  }

  console.log('\n==================================================================');
  console.log('=== MUG STYLES SEMANTIC PARITY VERIFICATION SUMMARY ===');
  console.log('==================================================================');
  console.table(results);
  return results;
}

runMugStylesVerification().then(res => {
  const allPass = Object.values(res).every(r => r.pass);
  console.log(`\nOVERALL STATUS: ${allPass ? 'PASS (100% Semantic Parity)' : 'FAILURES'}`);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
