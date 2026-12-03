import { chromium, isolate, instrument, action, save, state } from './phase09a2-browser-lib.mjs';
import fs from 'node:fs';

const base = process.argv[2] || 'http://localhost:3000';
const label = process.argv[3] || 'phase09a3';
const rounds = Number(process.argv[4] || 5);
const out = `docs/phase09a3/${label}`;

save(`${out}/run-config.json`, {
  base,
  label,
  rounds,
  cpu: [1, 4],
  network: 'local unthrottled',
  profiling: true
});

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const rows = [];
const configs = [
  { name: 'mobile-cpu4', width: 375, height: 812, cpu: 4 }
];

console.log(`Starting Phase 09A.3 Performance Measurement (${rounds} rounds, mobile-cpu4 throttled)...`);

for (const config of configs) {
  for (let round = 0; round < rounds; round++) {
    console.log(`\n--- Starting Round ${round + 1}/${rounds} (${config.name}) ---`);
    const context = await browser.newContext({ viewport: config });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    await isolate(page);
    await instrument(page, false);

    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: config.cpu });
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.start');

    const row = { config: config.name, round, actions: [], errors: [] };
    page.on('pageerror', e => row.errors.push(e.message));

    try {
      await page.goto(`${base}/tr/design-studio/phase09a3-mugs`, { waitUntil: 'domcontentloaded' });
      await page.locator('canvas.upper-canvas').waitFor({ timeout: 90000 });

      // 1. First text insertion
      row.actions.push(await action(page, 'canvas-ready-first-text',
        () => !!window.__qaCanvas()?.getObjects().find(o => o.type === 'i-text'),
        () => page.locator('#mobileNavTextBtn').click()
      ));

      row.ready = await page.evaluate(() => ({ time: performance.now(), ...window.__qa.marks }));

      // 2. Text editing
      row.actions.push(await action(page, 'text-edit',
        () => window.__qaCanvas()?.getActiveObject()?.text === 'Performance 09A.3',
        () => page.getByTestId('mobile-text-input').fill('Performance 09A.3')
      ));
      await page.getByTestId('mobile-text-done-btn').click();
      await page.waitForTimeout(300);

      // 3. Deselect and select object
      const points = await page.evaluate(() => {
        const c = window.__qaCanvas(), o = c.getObjects().find(o => o.type === 'i-text'),
          r = c.upperCanvasEl.getBoundingClientRect(), p = o.getCenterPoint(), v = c.viewportTransform;
        return {
          center: { x: r.x + (p.x * v[0] + v[4]) * r.width / c.width, y: r.y + (p.y * v[3] + v[5]) * r.height / c.height },
          blank: { x: r.x + 3, y: r.y + 3 }
        };
      });
      await page.mouse.click(points.blank.x, points.blank.y);
      await page.waitForTimeout(150);

      row.actions.push(await action(page, 'first-object-selection',
        () => !!window.__qaCanvas()?.getActiveObject(),
        () => page.mouse.click(points.center.x, points.center.y)
      ));

      // 4. Controls drawer
      row.actions.push(await action(page, 'controls-drawer',
        () => !!document.querySelector('[data-testid="mobile-mug-controls-drawer"]'),
        () => page.getByTestId('mobile-open-controls-btn').click()
      ));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // 5. Graphics drawer
      row.actions.push(await action(page, 'graphics-drawer',
        () => !!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]'),
        () => page.locator('#mobileNavStickersBtn').click()
      ));

      // 6. Image insertion from graphics drawer
      await page.getByTestId('mobile-mug-graphics-drawer').getByRole('button', { name: 'Tümü', exact: true }).first().click();
      const card = page.locator('button').filter({ has: page.locator('img[src*="sticker-coffee"]') }).last();
      await card.waitFor({ timeout: 10000 });

      row.actions.push(await action(page, 'image-insertion',
        () => !!window.__qaCanvas()?.getObjects().find(o => o.type === 'image' && o.selectable !== false),
        () => card.click()
      ));

      // 7. 3D Preview opening
      row.actions.push(await action(page, 'preview-open',
        () => !!document.querySelector('[data-testid="mug-3d-preview-modal"]'),
        () => page.getByTestId('mobile-mug-3d-preview-btn').click()
      ));

      // Close 3D Modal
      await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
      await page.waitForTimeout(300);

      // 8. Cart initiation
      row.actions.push(await action(page, 'cart-initiation',
        () => !!document.querySelector('[data-testid="mug-3d-preview-modal"]') || !!document.querySelector('dialog'),
        () => page.getByTestId('mobile-add-to-cart-btn').click()
      ));

      row.objects = await state(page);
      row.pass = true;
      await page.screenshot({ path: `${out}/${config.name}-${round}.png` });
      console.log(`Round ${round + 1} PASSED!`);
      row.actions.forEach(a => console.log(`  - ${a.name}: ${a.eventToPaintMs.toFixed(1)} ms`));
    } catch (e) {
      row.error = e.message;
      row.pass = false;
      console.error(`Round ${round + 1} FAILED:`, e.message);
    } finally {
      row.browser = await page.evaluate(() => {
        const { roots, ...qa } = window.__qa;
        return {
          qa,
          paint: performance.getEntriesByType('paint').map(e => e.toJSON()),
          navigation: performance.getEntriesByType('navigation').map(e => e.toJSON()),
          resources: performance.getEntriesByType('resource').map(e => ({
            name: e.name, duration: e.duration, bytes: e.encodedBodySize, initiator: e.initiatorType
          }))
        };
      }).catch(() => null);

      const { profile } = await cdp.send('Profiler.stop');
      save(`${out}/profile-${config.name}-${round}.json`, profile);
      rows.push(row);
      save(`${out}/interactions.json`, rows);
      await context.close();
    }
  }
}

await browser.close();
console.log('\nAll performance rounds finished. Results saved to:', `${out}/interactions.json`);
