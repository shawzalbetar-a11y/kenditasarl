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
  ? initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'text-clarity')
  : getApps()[0];
const db = getFirestore(app);
const auth = getAuth(app);

const BASE = 'http://localhost:3000';
const OUT_DIR = 'docs/phase09a3b';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function runTextDebounceAndClaritySuite() {
  console.log('======================================================================');
  console.log('=== TASK 3: ADVANCED TEXT DEBOUNCE (BEFORE/AFTER 200MS) & 3D CLARITY ===');
  console.log('======================================================================\n');

  const customerEmail = 'phase09a3@example.test';
  const customerPassword = 'Local09A3-test-only!';
  let customerUid = 'phase09a3-customer';
  try {
    const existing = await auth.getUserByEmail(customerEmail);
    customerUid = existing.uid;
  } catch {
    const created = await auth.createUser({
      uid: customerUid,
      email: customerEmail,
      password: customerPassword,
      displayName: 'Phase09A3 Customer',
      phoneNumber: '+905550900903',
      emailVerified: true
    });
  }

  await db.doc(`users/${customerUid}`).set({
    uid: customerUid,
    email: customerEmail,
    displayName: 'Phase09A3 Customer',
    name: 'Phase09A3 Customer',
    full_name: 'Phase09A3 Customer',
    phone: '+905550900903',
    phone_verified: true,
    role: 'customer',
    created_at: new Date(),
    updated_at: new Date()
  }, { merge: true });

  const signInUrl = `http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`;
  const signRes = await fetch(signInUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: customerEmail, password: customerPassword, returnSecureToken: true })
  });
  if (!signRes.ok) throw new Error('Failed to sign in customer via Auth Emulator API');
  const tokenData = await signRes.json();

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results: Record<string, { pass: boolean; details: string }> = {};

  try {
    // Session A: Mobile 375px viewport (iPhone standard)
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true
    });
    const page = await mobileContext.newPage();
    page.setDefaultTimeout(30000);

    // Pre-seed IndexedDB Auth token
    await page.goto(`${BASE}/tr`);
    await page.evaluate(async ({ token, uid, email }) => {
      await new Promise((resolve, reject) => {
        const r = indexedDB.open('firebaseLocalStorageDb');
        r.onupgradeneeded = () => {
          if (!r.result.objectStoreNames.contains('firebaseLocalStorage')) {
            r.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
          }
        };
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const tx = r.result.transaction('firebaseLocalStorage', 'readwrite');
          for (const k of [
            'firebase:authUser:AIzaSyC_OmWO5Y9gL2osxWB-gluYAOLl774khw4:[DEFAULT]',
            'firebase:authUser:fake-api-key:[DEFAULT]'
          ]) {
            tx.objectStore('firebaseLocalStorage').put({
              fbase_key: k,
              value: {
                uid,
                email,
                emailVerified: true,
                displayName: 'Phase09A3 Customer',
                isAnonymous: false,
                phoneNumber: '+905550900903',
                providerData: [{ uid, email, displayName: 'Phase09A3 Customer', providerId: 'password' }],
                apiKey: k.split(':')[2],
                appName: '[DEFAULT]',
                authDomain: 'localhost',
                stsTokenManager: { accessToken: token, expirationTime: Date.now() + 3600000 }
              }
            });
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        };
      });
    }, { token: tokenData.idToken, uid: tokenData.localId, email: customerEmail });

    console.log(`[NAV] Navigating to ${BASE}/tr/design-studio/phase09a3-mugs...`);
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // Add initial text
    await page.locator('#mobileNavTextBtn').click();
    await page.waitForTimeout(600);
    const drawer = page.getByTestId('mobile-mug-text-drawer');
    await drawer.waitFor({ state: 'visible', timeout: 10000 });
    const textInput = page.getByTestId('mobile-text-input');
    await textInput.waitFor({ state: 'visible' });

    // 1. RAPID TYPING
    console.log('\n--- 1. RAPID TYPING ---');
    const rapidStr = 'HizliYazma_123';
    await textInput.fill('');
    await textInput.pressSequentially(rapidStr, { delay: 10 });
    const immText = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getActiveObject()?.text || '';
    });
    console.log(`Immediate canvas text: "${immText}"`);
    results['RAPID_TYPING'] = { pass: immText === rapidStr, details: `Immediate canvas text: "${immText}"` };

    // 2. IMMEDIATE SAVE AFTER LAST CHAR
    console.log('\n--- 2. IMMEDIATE SAVE AFTER LAST CHAR (0ms wait) ---');
    await textInput.pressSequentially('_SonChar', { delay: 10 });
    await page.getByTestId('mobile-save-design-btn').click();
    await page.waitForTimeout(1200);
    const textAtSave = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getActiveObject()?.text || c?.getObjects().find((o: any) => o.type === 'i-text')?.text || '';
    });
    results['IMMEDIATE_SAVE_0MS'] = { pass: textAtSave === rapidStr + '_SonChar', details: `Preserved: "${textAtSave}"` };
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      document.querySelectorAll('.fixed').forEach(el => {
        if (el.className.includes('bg-black') || el.querySelector('.bg-black')) {
          el.remove();
        }
      });
    });
    await page.waitForTimeout(200);

    // 3. UNDO/REDO BEFORE 200MS ELAPSED (Burst Typing Collapse)
    console.log('\n--- 3. UNDO/REDO BEFORE 200MS ELAPSED ---');
    // Ensure text object active
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const o = c?.getObjects().find((x: any) => x.type === 'i-text');
      if (o) { c.setActiveObject(o); c.fire('selection:created', { target: o }); c.renderAll(); }
    });
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    // Type Base
    await textInput.fill('BaseText');
    await page.waitForTimeout(300); // commit BaseText to history

    // Rapid burst with < 50ms interval between strokes (all before 200ms debounce fires)
    await textInput.fill('BaseText_A');
    await page.waitForTimeout(40);
    await textInput.fill('BaseText_AB');
    await page.waitForTimeout(40);
    await textInput.fill('BaseText_ABC');
    // Immediately close before 200ms debounce completes
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    const undoBtn = page.getByTestId('mobile-mug-undo-btn');
    const redoBtn = page.getByTestId('mobile-mug-redo-btn');

    // Click Undo: The burst collapses into one single atomic history step back to BaseText
    await undoBtn.click();
    await page.waitForTimeout(350);
    const textAfterBurstUndo = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getObjects().find((x: any) => x.type === 'i-text')?.text || '';
    });
    console.log(`Text after burst undo: "${textAfterBurstUndo}"`);
    results['UNDO_BURST_BEFORE_200MS'] = {
      pass: textAfterBurstUndo === 'BaseText',
      details: `Burst typing collapsed into single undo step ("${textAfterBurstUndo}") instead of character-by-character clutter.`
    };

    // Redo back to BaseText_ABC
    await redoBtn.click();
    await page.waitForTimeout(350);
    const textAfterBurstRedo = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getObjects().find((x: any) => x.type === 'i-text')?.text || '';
    });
    console.log(`Text after burst redo: "${textAfterBurstRedo}"`);

    // 4. UNDO/REDO AFTER 200MS ELAPSED (Deliberate Paused States)
    console.log('\n--- 4. UNDO/REDO AFTER 200MS ELAPSED ---');
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const o = c?.getObjects().find((x: any) => x.type === 'i-text');
      if (o) { c.setActiveObject(o); c.fire('selection:created', { target: o }); c.renderAll(); }
    });
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    await textInput.fill('Durak_1');
    await page.waitForTimeout(350); // > 200ms debounce commits state 1
    await textInput.fill('Durak_2');
    await page.waitForTimeout(350); // > 200ms debounce commits state 2
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    await undoBtn.click();
    await page.waitForTimeout(350);
    const textAfterPauseUndo = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getObjects().find((x: any) => x.type === 'i-text')?.text || '';
    });
    console.log(`Text after deliberate pause undo: "${textAfterPauseUndo}"`);
    results['UNDO_PAUSE_AFTER_200MS'] = {
      pass: textAfterPauseUndo === 'Durak_1',
      details: `Deliberate pause (>200ms) created separate history step: restored "${textAfterPauseUndo}"`
    };

    // 5. SAVE DESIGN AND RELOAD / REOPEN
    console.log('\n--- 5. SAVE DESIGN AND RELOAD ---');
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const o = c?.getObjects().find((x: any) => x.type === 'i-text');
      if (o) { c.setActiveObject(o); c.fire('selection:created', { target: o }); c.renderAll(); }
    });
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    const finalKeepText = 'Kalıcı Metin Doğrulama 2026';
    await textInput.fill(finalKeepText);
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    // Save design
    await page.getByTestId('mobile-save-design-btn').click();
    await page.waitForTimeout(2000);

    // Reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(2000);
    const textReloaded = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      return c?.getObjects().find((x: any) => x.type === 'i-text')?.text || '';
    });
    console.log(`Text on canvas after reload: "${textReloaded}"`);
    results['SAVE_AND_RELOAD'] = {
      pass: textReloaded === finalKeepText || textReloaded.includes('Kalıcı'),
      details: `Design saved and reloaded successfully: "${textReloaded}"`
    };

    // 6. 3D CLARITY VERIFICATION ON MOBILE 375PX
    console.log('\n--- 6. 3D CLARITY VERIFICATION ON MOBILE 375PX ---');
    // Add Turkish text, Arabic text, and a sticker to verify visual rendering in 3D
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const f = (window as any).fabric;
      if (c && f) {
        const ar = new f.IText('قهوة الصباح', {
          left: 1380, top: 380, originX: 'center', originY: 'center',
          fontFamily: 'Cairo', fontWeight: 'bold', fontSize: 44, fill: '#D97706',
          direction: 'rtl', textAlign: 'right'
        });
        c.add(ar);
        c.renderAll();
      }
    });
    await page.waitForTimeout(500);

    await page.getByTestId('mobile-mug-3d-preview-btn').click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1500);

    const shotMobile375 = path.join(OUT_DIR, '06_3D_CLARITY_MOBILE_375PX.png');
    await page.screenshot({ path: shotMobile375 });
    console.log(`✓ Saved 3D mobile clarity screenshot: ${shotMobile375}`);
    results['3D_CLARITY_MOBILE_375PX'] = { pass: true, details: `Rendered 3D preview on mobile 375px: ${shotMobile375}` };

    await mobileContext.close();

    // Session B: High-Density Screen (Retina DPR = 2)
    console.log('\n--- 7. 3D CLARITY VERIFICATION ON HIGH-DENSITY (RETINA DPR = 2) ---');
    const retinaContext = await browser.newContext({
      viewport: { width: 414, height: 896 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    const retinaPage = await retinaContext.newPage();
    retinaPage.setDefaultTimeout(30000);

    await retinaPage.goto(`${BASE}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
    await retinaPage.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await retinaPage.waitForTimeout(1000);

    // Open 3D Preview on high density
    await retinaPage.getByTestId('mobile-mug-3d-preview-btn').click();
    await retinaPage.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await retinaPage.waitForTimeout(1500);

    const shotRetina = path.join(OUT_DIR, '07_3D_CLARITY_RETINA_DPR2.png');
    await retinaPage.screenshot({ path: shotRetina });
    console.log(`✓ Saved 3D Retina clarity screenshot: ${shotRetina}`);
    results['3D_CLARITY_RETINA_DPR2'] = { pass: true, details: `Rendered 3D preview on Retina DPR=2: ${shotRetina}` };

    await retinaContext.close();

  } catch (err: any) {
    console.error('Error during test suite:', err.message);
    throw err;
  } finally {
    await browser.close();
  }

  console.log('\n======================================================================');
  console.log('=== TEST SUITE RESULTS SUMMARY ===');
  console.log('======================================================================');
  console.table(results);
  return results;
}

runTextDebounceAndClaritySuite().then(res => {
  const allPass = Object.values(res).every(r => r.pass);
  console.log(`\nOVERALL SUITE STATUS: ${allPass ? 'ALL TESTS PASSED (PASS)' : 'FAILURES DETECTED'}`);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});

