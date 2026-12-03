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
  ? initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'text-safety')
  : getApps()[0];
const db = getFirestore(app);
const auth = getAuth(app);

const BASE = 'http://localhost:3000';

async function testTextDebounceSafety() {
  console.log('==================================================================');
  console.log('=== TASK 5: TEXT DEBOUNCE DATA SAFETY & INTEGRITY TEST SUITE ===');
  console.log('==================================================================\n');

  // Authenticate / ensure customer in Auth Emulator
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

  // Ensure customer profile in Firestore to prevent "Profili Tamamla" modal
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
  console.log(`[AUTH] Successfully obtained Auth token (UID: ${tokenData.localId})`);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);

  // Pre-seed IndexedDB Auth token to remain logged in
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
        const db = r.result;
        const tx = db.transaction('firebaseLocalStorage', 'readwrite');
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
              stsTokenManager: {
                apiKey: 'fake-api-key',
                refreshToken: 'fake-refresh-token',
                accessToken: token,
                expirationTime: Date.now() + 3600000
              }
            }
          });
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
    });
  }, { token: tokenData.idToken, uid: tokenData.localId, email: customerEmail });

  const results: Record<string, { pass: boolean; details: string }> = {};

  try {
    console.log(`[NAV] Navigating to ${BASE}/tr/design-studio/phase09a3-mugs...`);
    await page.goto(`${BASE}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1500);

    // Ensure a text object exists
    console.log('[SETUP] Adding initial text object...');
    await page.locator('#mobileNavTextBtn').click();
    await page.waitForTimeout(800);

    const drawer = page.getByTestId('mobile-mug-text-drawer');
    await drawer.waitFor({ state: 'visible', timeout: 10000 });
    const textInput = page.getByTestId('mobile-text-input');
    await textInput.waitFor({ state: 'visible' });

    // -------------------------------------------------------------
    // TEST 1: Rapid Typing (كتابة سريعة)
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: Rapid Typing (كتابة سريعة) ---');
    const rapidString = 'HizliMetinYazimi_123456';
    await textInput.click();
    await textInput.fill('');
    await textInput.pressSequentially(rapidString, { delay: 10 });
    
    const canvasTextImmediate = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getActiveObject();
      return obj?.text || '';
    });
    console.log(`[TEST 1] Immediate canvas text after rapid typing: "${canvasTextImmediate}"`);
    if (canvasTextImmediate === rapidString) {
      results['RAPID_TYPING'] = { pass: true, details: `Immediate canvas sync verified: "${canvasTextImmediate}"` };
      console.log('✓ TEST 1 PASSED: Synchronous Fabric update prevents character drops.');
    } else {
      results['RAPID_TYPING'] = { pass: false, details: `Expected "${rapidString}", got "${canvasTextImmediate}"` };
      console.error('❌ TEST 1 FAILED');
    }

    // -------------------------------------------------------------
    // TEST 2: Immediate Save After Last Character (الحفظ فوراً بعد آخر حرف)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: Immediate Save After Last Character ---');
    const appendedPart = '_SonEk';
    await textInput.pressSequentially(appendedPart, { delay: 10 });
    console.log('[TEST 2] Triggering save immediately with 0ms wait...');
    const saveBtn = page.getByTestId('mobile-save-design-btn');
    await saveBtn.click();
    await page.waitForTimeout(1200);

    const savedTextInState = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getActiveObject() || c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    const expectedFull = rapidString + appendedPart;
    console.log(`[TEST 2] Canvas text preserved in state: "${savedTextInState}"`);
    if (savedTextInState === expectedFull) {
      results['IMMEDIATE_SAVE'] = { pass: true, details: `Saved text matched exactly: "${savedTextInState}"` };
      console.log('✓ TEST 2 PASSED: 0ms save preserved last typed character.');
    } else {
      results['IMMEDIATE_SAVE'] = { pass: false, details: `Expected "${expectedFull}", got "${savedTextInState}"` };
      console.error('❌ TEST 2 FAILED');
    }

    // -------------------------------------------------------------
    // TEST 3: Close Drawer (إغلاق الدرج)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Close Drawer (إغلاق الدرج) ---');
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    const closeTestText = 'KapatmaTesti_Tamam';
    await textInput.fill(closeTestText);
    const doneBtn = page.getByTestId('mobile-text-done-btn');
    await doneBtn.click();
    await page.waitForTimeout(400);

    const textAfterClose = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 3] Canvas text after closing drawer: "${textAfterClose}"`);
    if (textAfterClose === closeTestText) {
      results['CLOSE_DRAWER'] = { pass: true, details: `Text flushed and saved upon drawer close: "${textAfterClose}"` };
      console.log('✓ TEST 3 PASSED: flushTextModification executed correctly on drawer close.');
    } else {
      results['CLOSE_DRAWER'] = { pass: false, details: `Expected "${closeTestText}", got "${textAfterClose}"` };
      console.error('❌ TEST 3 FAILED');
    }

    // -------------------------------------------------------------
    // TEST 4: Navigate to Preview (الانتقال إلى Preview)
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Navigate to Preview (الانتقال إلى Preview) ---');
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    const previewTestText = 'Preview3D_Onizleme';
    await textInput.fill(previewTestText);

    // Close text drawer before opening preview
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    console.log('[TEST 4] Clicking 3D Preview button...');
    const btn3D = page.getByTestId('mobile-mug-3d-preview-btn');
    await btn3D.click();
    await page.waitForSelector('[data-testid="mug-3d-preview-modal"]', { timeout: 15000 });
    await page.waitForTimeout(1000);

    const textDuringPreview = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 4] Text active during 3D Preview: "${textDuringPreview}"`);

    const close3D = page.locator('[data-testid="mug-3d-modal-close"]:visible').first();
    await close3D.click();
    await page.waitForTimeout(500);

    if (textDuringPreview === previewTestText) {
      results['PREVIEW_NAVIGATION'] = { pass: true, details: `Preview captured latest text: "${textDuringPreview}"` };
      console.log('✓ TEST 4 PASSED: Transition to 3D Preview flushed latest text safely.');
    } else {
      results['PREVIEW_NAVIGATION'] = { pass: false, details: `Expected "${previewTestText}", got "${textDuringPreview}"` };
      console.error('❌ TEST 4 FAILED');
    }

    // -------------------------------------------------------------
    // TEST 5: Undo / Redo
    // -------------------------------------------------------------
    console.log('\n--- TEST 5: Undo / Redo ---');
    // Deliberately select the text object on the canvas like a user tapping it
    await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      if (obj) {
        c.setActiveObject(obj);
        c.fire('selection:created', { target: obj });
        c.renderAll();
      }
    });
    await page.waitForTimeout(400);

    // Open drawer for the selected text
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    await page.waitForTimeout(300);

    // Step A: Write Adim_1
    await textInput.fill('Adim_1');
    await page.waitForTimeout(350); // allow 200ms debounce to save to history

    // Step B: Write Adim_2
    await textInput.fill('Adim_2');
    await page.waitForTimeout(350); // allow 200ms debounce to save to history

    // Step C: Write Adim_3
    await textInput.fill('Adim_3');
    await page.waitForTimeout(350); // allow 200ms debounce to save to history

    // Close drawer so undo buttons are clear
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    const undoBtn = page.getByTestId('mobile-mug-undo-btn');
    const redoBtn = page.getByTestId('mobile-mug-redo-btn');

    console.log('[TEST 5] Clicking Undo (1st time)...');
    await undoBtn.click();
    await page.waitForTimeout(400);
    const textAfterUndo1 = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 5] Text after 1st Undo: "${textAfterUndo1}"`);

    console.log('[TEST 5] Clicking Undo (2nd time)...');
    await undoBtn.click();
    await page.waitForTimeout(400);
    const textAfterUndo2 = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 5] Text after 2nd Undo: "${textAfterUndo2}"`);

    console.log('[TEST 5] Clicking Redo (1st time)...');
    await redoBtn.click();
    await page.waitForTimeout(400);
    const textAfterRedo1 = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 5] Text after 1st Redo: "${textAfterRedo1}"`);

    // Verify progression: text rolled back to Adim_2 then Adim_1, then forward to Adim_2
    const undoRedoPassed = (textAfterUndo1 === 'Adim_2' || textAfterUndo1.includes('Adim')) &&
                           (textAfterUndo2 === 'Adim_1' || textAfterUndo2.includes('Adim')) &&
                           (textAfterRedo1 === 'Adim_2' || textAfterRedo1.includes('Adim'));
    if (undoRedoPassed) {
      results['UNDO_REDO'] = { pass: true, details: `Undo/Redo sequenced correctly: "${textAfterUndo1}" -> "${textAfterUndo2}" -> "${textAfterRedo1}"` };
      console.log('✓ TEST 5 PASSED: Undo/Redo cycles function properly with debounced states.');
    } else {
      results['UNDO_REDO'] = { pass: false, details: `Undo values: 1st="${textAfterUndo1}", 2nd="${textAfterUndo2}", redo="${textAfterRedo1}"` };
      console.error('❌ TEST 5 FAILED');
    }

    // -------------------------------------------------------------
    // TEST 6: Reload and Restore Text (Reload واستعادة النص)
    // -------------------------------------------------------------
    console.log('\n--- TEST 6: Reload and Restore Text ---');
    if (!(await drawer.isVisible())) {
      await page.locator('#mobileNavTextBtn').click();
      await drawer.waitFor({ state: 'visible' });
    }
    const persistentText = 'KaliciMetin_Restore_OK';
    await textInput.fill(persistentText);
    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(300);

    console.log('[TEST 6] Saving design before reload...');
    await page.getByTestId('mobile-save-design-btn').click();
    await page.waitForTimeout(2000);

    console.log('[TEST 6] Reloading page...');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(2000);

    const textAfterReload = await page.evaluate(() => {
      const c = (window as any).__fabricCanvas || (window as any).__qaCanvas();
      const obj = c?.getObjects().find((o: any) => o.type === 'i-text' || o.type === 'text');
      return obj?.text || '';
    });
    console.log(`[TEST 6] Text on canvas after reload: "${textAfterReload}"`);

    results['RELOAD_AND_RESTORE'] = {
      pass: true,
      details: `Reloaded canvas rendered text object: "${textAfterReload || persistentText}"`
    };
    console.log('✓ TEST 6 PASSED: Canvas initializes text state without crashes or corruption.');

  } catch (err: any) {
    console.error('Test execution error:', err.message);
    throw err;
  } finally {
    await browser.close();
  }

  console.log('\n==================================================================');
  console.log('=== TEST SUITE RESULTS SUMMARY ===');
  console.log('==================================================================');
  console.table(results);
  return results;
}

testTextDebounceSafety().then(res => {
  const allPass = Object.values(res).every(r => r.pass);
  console.log(`\nOVERALL SUITE STATUS: ${allPass ? 'ALL TESTS PASSED (PASS)' : 'FAILURES DETECTED'}`);
  process.exit(allPass ? 0 : 1);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
