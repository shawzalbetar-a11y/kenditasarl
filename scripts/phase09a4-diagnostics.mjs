import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';

const req = createRequire(new URL('../tests/firestore/package.json', import.meta.url));
const { chromium } = req('playwright-core');

const OUT_DIR = 'docs/phase09a4';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function getResourceSnapshot(cdp, page) {
  const metrics = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.metrics.map(x => [x.name, x.value]));
  const canvasCount = await page.evaluate(() => document.querySelectorAll('canvas').length);
  return {
    heapUsedMB: Number((m['JSHeapUsedSize'] / (1024 * 1024)).toFixed(2)),
    heapTotalMB: Number((m['JSHeapTotalSize'] / (1024 * 1024)).toFixed(2)),
    domNodes: Math.round(m['Nodes'] || 0),
    jsEventListeners: Math.round(m['JSEventListeners'] || 0),
    canvasElements: canvasCount
  };
}

async function runAction(page, name, predicate, trigger) {
  await page.evaluate(({ name, predicate }) => {
    const q = window.__qa || (window.__qa = { events: [] });
    q.watch = { name, start: 0, armed: performance.now(), done: false };
    const test = new Function(`return (${predicate})`)();
    const tick = () => {
      if (q.watch.start && test()) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          q.watch.end = performance.now();
          q.watch.done = true;
        }));
      } else if (performance.now() - q.watch.armed < 25000) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }, { name, predicate });

  await trigger();
  await page.waitForFunction(() => window.__qa?.watch?.done, {}, { timeout: 26000 });

  return page.evaluate(() => {
    const w = window.__qa.watch;
    window.__qa.watch = null;
    return {
      name: w.name,
      eventToPaintMs: Number((w.end - w.start).toFixed(1)),
      armedToPaintMs: Number((w.end - w.armed).toFixed(1))
    };
  });
}

async function runSessionDiagnostics(env, port, cpuThrottle, cyclesCount = 5) {
  const base = `http://localhost:${port}`;
  console.log(`\n======================================================================`);
  console.log(`=== RUNNING DIAGNOSTICS: ${env.toUpperCase()} (Port: ${port}, CPU: ${cpuThrottle}x) ===`);
  console.log(`======================================================================`);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  if (cpuThrottle > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
  }

  await page.addInitScript(() => {
    window.__qa = { events: [] };
    for (const ev of ['pointerdown', 'click', 'input', 'keydown']) {
      document.addEventListener(ev, e => {
        const q = window.__qa;
        if (q?.watch && !q.watch.start) q.watch.start = performance.now();
      }, true);
    }
  });

  await page.goto(`${base}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
  await page.waitForTimeout(1000);

  const cycles = [];

  for (let c = 0; c < cyclesCount; c++) {
    console.log(`\n--- Cycle ${c + 1}/${cyclesCount} ---`);
    const before = await getResourceSnapshot(cdp, page);
    const actions = {};

    // 1. Text Drawer & Edit
    const isVis = await page.getByTestId('mobile-mug-text-drawer').isVisible();
    if (!isVis) {
      await page.locator('#mobileNavTextBtn').click();
      await page.getByTestId('mobile-mug-text-drawer').waitFor({ state: 'visible', timeout: 10000 });
    }

    const sampleText = `Diag_${c}_${Date.now() % 1000}`;
    const textEdit = await runAction(
      page,
      'text-edit',
      `((window.__fabricCanvas || (window.__qaCanvas && window.__qaCanvas()))?.getActiveObject()?.text || '').includes('Diag_${c}')`,
      async () => {
        await page.getByTestId('mobile-text-input').fill(sampleText);
      }
    );
    actions['text-edit'] = textEdit;
    console.log(`  text-edit: eventToPaint = ${textEdit.eventToPaintMs} ms`);

    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(200);

    // 2. Graphics Drawer
    const graphicsDrawer = await runAction(
      page,
      'graphics-drawer',
      `!!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]')`,
      async () => {
        await page.locator('#mobileNavStickersBtn').click();
      }
    );
    actions['graphics-drawer'] = graphicsDrawer;
    console.log(`  graphics-drawer: eventToPaint = ${graphicsDrawer.eventToPaintMs} ms`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 3. 3D Preview
    const previewOpen = await runAction(
      page,
      'preview-open',
      `!!document.querySelector('[data-testid="mug-3d-preview-modal"]')`,
      async () => {
        await page.getByTestId('mobile-mug-3d-preview-btn').click();
      }
    );
    actions['preview-open'] = previewOpen;
    console.log(`  preview-open: eventToPaint = ${previewOpen.eventToPaintMs} ms`);

    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(300);

    const after = await getResourceSnapshot(cdp, page);

    // Force GC to measure clean retained memory
    await cdp.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(100);
    const afterGC = await getResourceSnapshot(cdp, page);

    console.log(`  Resources: Heap = ${after.heapUsedMB} MB (post-GC: ${afterGC.heapUsedMB} MB), Nodes = ${after.domNodes}, Listeners = ${after.jsEventListeners}`);

    cycles.push({ cycle: c + 1, actions, before, after, afterGC });
  }

  await browser.close();

  const textEdits = cycles.map(c => c.actions['text-edit'].eventToPaintMs);
  const graphicsDrawers = cycles.map(c => c.actions['graphics-drawer'].eventToPaintMs);
  const previewOpens = cycles.map(c => c.actions['preview-open'].eventToPaintMs);

  const initialHeapGC = cycles[0].before.heapUsedMB;
  const finalHeapGC = cycles[cycles.length - 1].afterGC.heapUsedMB;
  const initialNodes = cycles[0].before.domNodes;
  const finalNodes = cycles[cycles.length - 1].afterGC.domNodes;
  const initialListeners = cycles[0].before.jsEventListeners;
  const finalListeners = cycles[cycles.length - 1].afterGC.jsEventListeners;

  const heapGrowth = Number((finalHeapGC - initialHeapGC).toFixed(2));
  const nodeGrowth = finalNodes - initialNodes;
  const listenerGrowth = finalListeners - initialListeners;

  const summary = {
    meanTextEditMs: Number((textEdits.reduce((a, b) => a + b, 0) / textEdits.length).toFixed(1)),
    meanGraphicsDrawerMs: Number((graphicsDrawers.reduce((a, b) => a + b, 0) / graphicsDrawers.length).toFixed(1)),
    meanPreviewOpenMs: Number((previewOpens.reduce((a, b) => a + b, 0) / previewOpens.length).toFixed(1)),
    firstOpenPreviewMs: previewOpens[0],
    subsequentPreviewMs: Number((previewOpens.slice(1).reduce((a, b) => a + b, 0) / (previewOpens.length - 1)).toFixed(1)),
    heapGrowthMB: heapGrowth,
    nodeGrowth,
    listenerGrowth,
    retainedMemoryLeak: heapGrowth > 30.0 || nodeGrowth > 400
  };

  return {
    environment: env,
    port,
    cpuThrottle,
    mode: 'repeated_session_cycles',
    cycles,
    summary
  };
}

async function runFreshRoundsDiagnostics(env, port, cpuThrottle, roundsCount = 5) {
  const base = `http://localhost:${port}`;
  console.log(`\n======================================================================`);
  console.log(`=== RUNNING FRESH BROWSER ROUNDS: ${env.toUpperCase()} (Port: ${port}, CPU: ${cpuThrottle}x) ===`);
  console.log(`======================================================================`);

  const rounds = [];

  for (let r = 0; r < roundsCount; r++) {
    console.log(`\n--- Fresh Round ${r + 1}/${roundsCount} ---`);
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    if (cpuThrottle > 1) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
    }

    await page.addInitScript(() => {
      window.__qa = { events: [] };
      for (const ev of ['pointerdown', 'click', 'input', 'keydown']) {
        document.addEventListener(ev, e => {
          const q = window.__qa;
          if (q?.watch && !q.watch.start) q.watch.start = performance.now();
        }, true);
      }
    });

    await page.goto(`${base}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    const actions = {};

    // 1. Text Drawer & Edit
    await page.locator('#mobileNavTextBtn').click();
    await page.getByTestId('mobile-mug-text-drawer').waitFor({ state: 'visible', timeout: 10000 });

    const textEdit = await runAction(
      page,
      'text-edit',
      `((window.__fabricCanvas || (window.__qaCanvas && window.__qaCanvas()))?.getActiveObject()?.text || '').includes('Fresh_${r}')`,
      async () => {
        await page.getByTestId('mobile-text-input').fill(`Fresh_${r}`);
      }
    );
    actions['text-edit'] = textEdit;
    console.log(`  text-edit: ${textEdit.eventToPaintMs} ms`);

    await page.getByTestId('mobile-text-done-btn').click();
    await page.waitForTimeout(200);

    // 2. Graphics Drawer
    const graphicsDrawer = await runAction(
      page,
      'graphics-drawer',
      `!!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]')`,
      async () => {
        await page.locator('#mobileNavStickersBtn').click();
      }
    );
    actions['graphics-drawer'] = graphicsDrawer;
    console.log(`  graphics-drawer: ${graphicsDrawer.eventToPaintMs} ms`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 3. 3D Preview
    const previewOpen = await runAction(
      page,
      'preview-open',
      `!!document.querySelector('[data-testid="mug-3d-preview-modal"]')`,
      async () => {
        await page.getByTestId('mobile-mug-3d-preview-btn').click();
      }
    );
    actions['preview-open'] = previewOpen;
    console.log(`  preview-open: ${previewOpen.eventToPaintMs} ms`);

    await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
    await page.waitForTimeout(200);

    const res = await getResourceSnapshot(cdp, page);
    rounds.push({ round: r + 1, actions, resources: res });

    await browser.close();
  }

  const textEdits = rounds.map(r => r.actions['text-edit'].eventToPaintMs);
  const graphicsDrawers = rounds.map(r => r.actions['graphics-drawer'].eventToPaintMs);
  const previewOpens = rounds.map(r => r.actions['preview-open'].eventToPaintMs);

  return {
    environment: env,
    port,
    cpuThrottle,
    mode: 'fresh_browser_rounds',
    rounds,
    summary: {
      meanTextEditMs: Number((textEdits.reduce((a, b) => a + b, 0) / textEdits.length).toFixed(1)),
      meanGraphicsDrawerMs: Number((graphicsDrawers.reduce((a, b) => a + b, 0) / graphicsDrawers.length).toFixed(1)),
      meanPreviewOpenMs: Number((previewOpens.reduce((a, b) => a + b, 0) / previewOpens.length).toFixed(1)),
      minTextEditMs: Math.min(...textEdits),
      maxTextEditMs: Math.max(...textEdits),
      minGraphicsDrawerMs: Math.min(...graphicsDrawers),
      maxGraphicsDrawerMs: Math.max(...graphicsDrawers),
      minPreviewOpenMs: Math.min(...previewOpens),
      maxPreviewOpenMs: Math.max(...previewOpens),
    }
  };
}

async function main() {
  console.log('=== PHASE 09A.4 COMPREHENSIVE PERFORMANCE & RESOURCE SUITE ===');

  // Test 1: Development Mode under CPU 4x (Repeated Session, 5 cycles with GC tracking)
  const devCpu4Repeated = await runSessionDiagnostics('development', 3000, 4, 5);
  fs.writeFileSync(path.join(OUT_DIR, 'raw-dev-cpu4-repeated.json'), JSON.stringify(devCpu4Repeated, null, 2));

  // Test 2: Development Mode under CPU 4x (Fresh Browser per round, 5 rounds)
  const devCpu4Fresh = await runFreshRoundsDiagnostics('development', 3000, 4, 5);
  fs.writeFileSync(path.join(OUT_DIR, 'raw-dev-cpu4-fresh.json'), JSON.stringify(devCpu4Fresh, null, 2));

  // Test 3: Development Mode under CPU 1x (Repeated Session, 5 cycles with GC tracking)
  const devCpu1Repeated = await runSessionDiagnostics('development', 3000, 1, 5);
  fs.writeFileSync(path.join(OUT_DIR, 'raw-dev-cpu1-repeated.json'), JSON.stringify(devCpu1Repeated, null, 2));

  const comparison = {
    timestamp: new Date().toISOString(),
    devCpu4Repeated: devCpu4Repeated.summary,
    devCpu4Fresh: devCpu4Fresh.summary,
    devCpu1Repeated: devCpu1Repeated.summary,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'dev-diagnostics-summary.json'), JSON.stringify(comparison, null, 2));
  console.log('\n======================================================================');
  console.log('=== DEVELOPMENT DIAGNOSTICS SUMMARY ===');
  console.log('======================================================================');
  console.table({
    'Dev CPU 4x (Repeated)': devCpu4Repeated.summary,
    'Dev CPU 4x (Fresh)': devCpu4Fresh.summary,
    'Dev CPU 1x (Repeated)': devCpu1Repeated.summary,
  });
}

main().catch(err => {
  console.error('Diagnostic Suite Error:', err);
  process.exit(1);
});
