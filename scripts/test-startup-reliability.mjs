import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const req = createRequire(new URL('../tests/firestore/package.json', import.meta.url));
const { chromium } = req('playwright-core');

async function testRuntime() {
  console.log('============================================================');
  console.log('🧪 VERIFYING RUNTIME CONNECTIVITY & ZERO ECONNREFUSED');
  console.log('============================================================\n');

  // 1. Direct HTTP checks to Auth and Firestore
  console.log('[1/4] Checking Emulators HTTP status...');
  const fsRes = await fetch('http://127.0.0.1:18080/');
  console.log(`Firestore Emulator (18080) HTTP Status: ${fsRes.status}`);
  if (fsRes.status >= 500) throw new Error('Firestore emulator returned 500');

  const authRes = await fetch('http://127.0.0.1:19099/');
  console.log(`Auth Emulator (19099) HTTP Status: ${authRes.status}`);
  if (authRes.status >= 500) throw new Error('Auth emulator returned 500');

  // 2. Playwright Browser Navigation
  console.log('\n[2/4] Launching headless browser to test Store routes...');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const errors = [];
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('ECONNREFUSED') || text.includes('failed to connect') || text.includes('unavailable')) {
      errors.push(text);
      console.error(`[BROWSER ERROR] ${text}`);
    }
  });

  page.on('pageerror', err => {
    errors.push(err.message);
    console.error(`[PAGE UNCAUGHT ERROR] ${err.message}`);
  });

  // Test Route A: Home Page
  console.log('\n--> Testing Home Page: http://localhost:3000/ar ...');
  const homeRes = await page.goto('http://localhost:3000/ar', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  console.log(`Home Page HTTP Status: ${homeRes.status()}`);
  if (homeRes.status() !== 200) throw new Error(`Home page failed with ${homeRes.status()}`);

  // Test Route B: Product Details Page (mug-001)
  console.log('\n--> Testing Product Details: http://localhost:3000/tr/products/mug-001 ...');
  const prodRes = await page.goto('http://localhost:3000/tr/products/mug-001', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  console.log(`Product Page HTTP Status: ${prodRes.status()}`);
  if (prodRes.status() !== 200) throw new Error(`Product page failed with ${prodRes.status()}`);

  const pageText = await page.evaluate(() => document.body.innerText);
  const dataLoaded = pageText.includes('Seramik Kahve Kupası');
  console.log(`Local product data loaded from Firestore emulator: ${dataLoaded}`);
  if (!dataLoaded) throw new Error('Product title Seramik Kahve Kupası not found on product page');

  // Test Route C: Design Studio Page (mug-001)
  console.log('\n--> Testing Design Studio: http://localhost:3000/tr/design-studio/mug-001 ...');
  const studioRes = await page.goto('http://localhost:3000/tr/design-studio/mug-001', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas.lower-canvas', { timeout: 20000 });
  await page.waitForTimeout(2000);
  console.log(`Design Studio HTTP Status: ${studioRes.status()}`);
  if (studioRes.status() !== 200) throw new Error(`Studio page failed with ${studioRes.status()}`);

  const canvasMounted = await page.evaluate(() => !!document.querySelector('canvas.lower-canvas'));
  console.log(`Design Studio canvas mounted successfully: ${canvasMounted}`);

  await browser.close();

  // 3. Verification of Zero ECONNREFUSED
  console.log('\n[3/4] ECONNREFUSED audit...');
  console.log(`Total ECONNREFUSED or connection errors detected: ${errors.length}`);
  if (errors.length > 0) {
    throw new Error(`ECONNREFUSED detected: ${JSON.stringify(errors)}`);
  }
  console.log('✓ ZERO ECONNREFUSED observed across all routes!');

  console.log('\n============================================================');
  console.log('✅ ALL RUNTIME CONNECTIVITY TESTS PASSED (100% PASS)');
  console.log('============================================================\n');
}

testRuntime().catch(err => {
  console.error('Test Failed:', err);
  process.exit(1);
});
