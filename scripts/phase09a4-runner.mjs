import { chromium, isolate, instrument, action, save } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'docs/phase09a4';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function getCdpMetrics(cdp, page) {
  const perf = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(perf.metrics.map(x => [x.name, x.value]));
  const canvasCount = await page.evaluate(() => document.querySelectorAll('canvas').length);
  return {
    heapUsedMB: Number((m['JSHeapUsedSize'] / (1024 * 1024)).toFixed(2)),
    heapTotalMB: Number((m['JSHeapTotalSize'] / (1024 * 1024)).toFixed(2)),
    domNodes: Math.round(m['Nodes'] || 0),
    jsEventListeners: Math.round(m['JSEventListeners'] || 0),
    canvasCount
  };
}

async function runSessionRepeatedCycles(base, port, cpu, cyclesCount = 5) {
  console.log(`\n======================================================================`);
  console.log(`=== REPEATED SESSION CYCLES: Port ${port}, CPU ${cpu}x (${cyclesCount} cycles) ===`);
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
  await isolate(page);
  await instrument(page, false);

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  if (cpu > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }

  await page.goto(`${base}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
  await page.waitForTimeout(1000);

  const cycles = [];

  for (let c = 0; c < cyclesCount; c++) {
    console.log(`\n--- Cycle ${c + 1}/${cyclesCount} ---`);
    const before = await getCdpMetrics(cdp, page);

    // 1. Ensure text drawer is open and text object is selected
    const isTextDrawerOpen = await page.getByTestId('mobile-mug-text-drawer').isVisible();
    if (!isTextDrawerOpen) {
      await page.locator('#mobileNavTextBtn').click();
      await page.getByTestId('mobile-mug-text-drawer').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(200);
    }

    await page.evaluate(() => {
      const c = window.__qaCanvas && window.__qaCanvas();
      const o = c?.getObjects().find(x => x.type === 'i-text');
      if (o && c.getActiveObject() !== o) {
        c.setActiveObject(o);
        c.fire('selection:created', { target: o });
        c.renderAll();
      }
    });

    const editSample = `Diag_${c}_${Date.now() % 1000}`;
    const textEdit = await action(
      page,
      'text-edit',
      () => (window.__qaCanvas()?.getActiveObject()?.text || '').includes('Diag_'),
      () => page.getByTestId('mobile-text-input').fill(editSample)
    );
    console.log(`  text-edit: eventToPaint = ${textEdit.eventToPaintMs.toFixed(1)} ms`);

    try {
      await page.getByTestId('mobile-text-done-btn').click({ timeout: 4000 });
    } catch {
      await page.evaluate(() => {
        const btn = document.querySelector('[data-testid="mobile-text-done-btn"]');
        if (btn) btn.click();
      });
    }
    await page.waitForTimeout(250);

    // 2. Graphics Drawer
    const graphicsDrawer = await action(
      page,
      'graphics-drawer',
      () => !!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]'),
      () => page.locator('#mobileNavStickersBtn').click()
    );
    console.log(`  graphics-drawer: eventToPaint = ${graphicsDrawer.eventToPaintMs.toFixed(1)} ms`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);

    // 3. 3D Preview Open
    const previewOpen = await action(
      page,
      'preview-open',
      () => !!document.querySelector('[data-testid="mug-3d-preview-modal"]'),
      () => page.getByTestId('mobile-mug-3d-preview-btn').click()
    );
    console.log(`  preview-open: eventToPaint = ${previewOpen.eventToPaintMs.toFixed(1)} ms`);

    // Close 3D Modal
    try {
      await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click({ timeout: 4000 });
    } catch {
      await page.evaluate(() => {
        const btn = document.querySelector('[data-testid="mug-3d-modal-close"]');
        if (btn) btn.click();
      });
    }
    await page.waitForTimeout(300);

    const after = await getCdpMetrics(cdp, page);

    // Force GC to measure clean retained memory
    await cdp.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(100);
    const afterGC = await getCdpMetrics(cdp, page);

    console.log(`  Metrics: Heap = ${after.heapUsedMB} MB (post-GC: ${afterGC.heapUsedMB} MB), Nodes = ${after.domNodes}, Listeners = ${after.jsEventListeners}, Canvases = ${after.canvasCount}`);

    cycles.push({
      cycle: c + 1,
      actions: {
        textEdit,
        graphicsDrawer,
        previewOpen
      },
      before,
      after,
      afterGC
    });
  }

  await browser.close();

  const textEdits = cycles.map(c => c.actions.textEdit.eventToPaintMs);
  const graphicsDrawers = cycles.map(c => c.actions.graphicsDrawer.eventToPaintMs);
  const previewOpens = cycles.map(c => c.actions.previewOpen.eventToPaintMs);

  const initialHeap = cycles[0].before.heapUsedMB;
  const finalHeapGC = cycles[cycles.length - 1].afterGC.heapUsedMB;
  const initialNodes = cycles[0].before.domNodes;
  const finalNodes = cycles[cycles.length - 1].afterGC.domNodes;
  const initialListeners = cycles[0].before.jsEventListeners;
  const finalListeners = cycles[cycles.length - 1].afterGC.jsEventListeners;

  return {
    type: 'repeated_session',
    port,
    cpu,
    cycles,
    summary: {
      meanTextEditMs: Number((textEdits.reduce((a, b) => a + b, 0) / textEdits.length).toFixed(1)),
      minTextEditMs: Math.min(...textEdits),
      maxTextEditMs: Math.max(...textEdits),
      meanGraphicsDrawerMs: Number((graphicsDrawers.reduce((a, b) => a + b, 0) / graphicsDrawers.length).toFixed(1)),
      minGraphicsDrawerMs: Math.min(...graphicsDrawers),
      maxGraphicsDrawerMs: Math.max(...graphicsDrawers),
      meanPreviewOpenMs: Number((previewOpens.reduce((a, b) => a + b, 0) / previewOpens.length).toFixed(1)),
      firstOpenPreviewMs: previewOpens[0],
      subsequentPreviewMs: Number((previewOpens.slice(1).reduce((a, b) => a + b, 0) / (previewOpens.length - 1)).toFixed(1)),
      heapGrowthMB: Number((finalHeapGC - initialHeap).toFixed(2)),
      nodeGrowth: finalNodes - initialNodes,
      listenerGrowth: finalListeners - initialListeners,
      postGcClean: finalNodes <= initialNodes + 50
    }
  };
}

async function runFreshBrowserRounds(base, port, cpu, roundsCount = 5) {
  console.log(`\n======================================================================`);
  console.log(`=== FRESH BROWSER PER ROUND: Port ${port}, CPU ${cpu}x (${roundsCount} rounds) ===`);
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
    await isolate(page);
    await instrument(page, false);

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    if (cpu > 1) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    }

    await page.goto(`${base}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
    await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
    await page.waitForTimeout(1000);

    // 1. Text Drawer & Edit
    await action(
      page,
      'first-text',
      () => !!window.__qaCanvas()?.getObjects().find(o => o.type === 'i-text'),
      () => page.locator('#mobileNavTextBtn').click()
    );
    await page.waitForTimeout(200);

    const textEdit = await action(
      page,
      'text-edit',
      () => (window.__qaCanvas()?.getActiveObject()?.text || '').includes('Fresh_'),
      () => page.getByTestId('mobile-text-input').fill(`Fresh_${r}`)
    );
    console.log(`  text-edit: eventToPaint = ${textEdit.eventToPaintMs.toFixed(1)} ms`);

    try {
      await page.getByTestId('mobile-text-done-btn').click({ timeout: 4000 });
    } catch {
      await page.evaluate(() => {
        const btn = document.querySelector('[data-testid="mobile-text-done-btn"]');
        if (btn) btn.click();
      });
    }
    await page.waitForTimeout(200);

    // 2. Graphics Drawer
    const graphicsDrawer = await action(
      page,
      'graphics-drawer',
      () => !!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]'),
      () => page.locator('#mobileNavStickersBtn').click()
    );
    console.log(`  graphics-drawer: eventToPaint = ${graphicsDrawer.eventToPaintMs.toFixed(1)} ms`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 3. 3D Preview
    const previewOpen = await action(
      page,
      'preview-open',
      () => !!document.querySelector('[data-testid="mug-3d-preview-modal"]'),
      () => page.getByTestId('mobile-mug-3d-preview-btn').click()
    );
    console.log(`  preview-open: eventToPaint = ${previewOpen.eventToPaintMs.toFixed(1)} ms`);

    try {
      await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click({ timeout: 4000 });
    } catch {
      await page.evaluate(() => {
        const btn = document.querySelector('[data-testid="mug-3d-modal-close"]');
        if (btn) btn.click();
      });
    }
    await page.waitForTimeout(200);

    const metrics = await getCdpMetrics(cdp, page);
    rounds.push({
      round: r + 1,
      actions: { textEdit, graphicsDrawer, previewOpen },
      metrics
    });

    await browser.close();
  }

  const textEdits = rounds.map(r => r.actions.textEdit.eventToPaintMs);
  const graphicsDrawers = rounds.map(r => r.actions.graphicsDrawer.eventToPaintMs);
  const previewOpens = rounds.map(r => r.actions.previewOpen.eventToPaintMs);

  return {
    type: 'fresh_browser_rounds',
    port,
    cpu,
    rounds,
    summary: {
      meanTextEditMs: Number((textEdits.reduce((a, b) => a + b, 0) / textEdits.length).toFixed(1)),
      minTextEditMs: Math.min(...textEdits),
      maxTextEditMs: Math.max(...textEdits),
      meanGraphicsDrawerMs: Number((graphicsDrawers.reduce((a, b) => a + b, 0) / graphicsDrawers.length).toFixed(1)),
      minGraphicsDrawerMs: Math.min(...graphicsDrawers),
      maxGraphicsDrawerMs: Math.max(...graphicsDrawers),
      meanPreviewOpenMs: Number((previewOpens.reduce((a, b) => a + b, 0) / previewOpens.length).toFixed(1)),
      minPreviewOpenMs: Math.min(...previewOpens),
      maxPreviewOpenMs: Math.max(...previewOpens),
    }
  };
}

async function main() {
  const args = process.argv.slice(2);
  const portIndex = args.indexOf('--port');
  const port = portIndex !== -1 ? parseInt(args[portIndex + 1], 10) : 3000;
  const prefixIndex = args.indexOf('--prefix');
  const prefix = prefixIndex !== -1 ? args[prefixIndex + 1] : 'raw-dev-after';
  const base = `http://localhost:${port}`;

  console.log(`Starting diagnostics with prefix '${prefix}' on ${base}...`);

  // Benchmark 1: CPU 4x Repeated Session
  const cpu4Repeated = await runSessionRepeatedCycles(base, port, 4, 5);
  fs.writeFileSync(path.join(OUT_DIR, `${prefix}-cpu4-repeated.json`), JSON.stringify(cpu4Repeated, null, 2));

  // Benchmark 2: CPU 4x Fresh Browser
  const cpu4Fresh = await runFreshBrowserRounds(base, port, 4, 5);
  fs.writeFileSync(path.join(OUT_DIR, `${prefix}-cpu4-fresh.json`), JSON.stringify(cpu4Fresh, null, 2));

  // Benchmark 3: CPU 1x Repeated Session
  const cpu1Repeated = await runSessionRepeatedCycles(base, port, 1, 5);
  fs.writeFileSync(path.join(OUT_DIR, `${prefix}-cpu1-repeated.json`), JSON.stringify(cpu1Repeated, null, 2));

  console.log('\n======================================================================');
  console.log(`=== DIAGNOSTICS COMPLETE (${prefix}) ===`);
  console.log('======================================================================');
  console.table({
    [`${prefix} CPU 4x (Repeated)`]: cpu4Repeated.summary,
    [`${prefix} CPU 4x (Fresh)`]: cpu4Fresh.summary,
    [`${prefix} CPU 1x (Repeated)`]: cpu1Repeated.summary,
  });
}

main().catch(err => {
  console.error('Diagnostic error:', err);
  process.exit(1);
});
