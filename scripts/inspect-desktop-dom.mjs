import { chromium, isolate, instrument } from './phase09a2-browser-lib.mjs';

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await isolate(page);
  await instrument(page, false);
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs', { waitUntil: 'domcontentloaded' });
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible', timeout: 35000 });
  await page.waitForTimeout(1000);

  const stageInfo = await page.evaluate(() => {
    const stage = document.querySelector('.studio-mockup-stage-box');
    const canvas = document.querySelector('canvas.upper-canvas');
    const container = document.querySelector('.studio-canvas-scroll-container');
    const section = container ? container.parentElement.parentElement : null;

    const children = container ? Array.from(container.children).map(c => ({
      tag: c.tagName,
      id: c.id,
      className: typeof c.className === 'string' ? c.className.slice(0, 60) : '',
      rect: {
        x: Math.round(c.getBoundingClientRect().x),
        y: Math.round(c.getBoundingClientRect().y),
        width: Math.round(c.getBoundingClientRect().width),
        height: Math.round(c.getBoundingClientRect().height)
      }
    })) : [];

    const col2Children = section ? Array.from(section.children).map(c => ({
      tag: c.tagName,
      id: c.id,
      className: typeof c.className === 'string' ? c.className.slice(0, 60) : '',
      rect: {
        x: Math.round(c.getBoundingClientRect().x),
        y: Math.round(c.getBoundingClientRect().y),
        width: Math.round(c.getBoundingClientRect().width),
        height: Math.round(c.getBoundingClientRect().height)
      }
    })) : [];

    return {
      containerRect: container ? {
        x: Math.round(container.getBoundingClientRect().x),
        y: Math.round(container.getBoundingClientRect().y),
        width: Math.round(container.getBoundingClientRect().width),
        height: Math.round(container.getBoundingClientRect().height)
      } : null,
      stageRect: stage ? {
        x: Math.round(stage.getBoundingClientRect().x),
        y: Math.round(stage.getBoundingClientRect().y),
        width: Math.round(stage.getBoundingClientRect().width),
        height: Math.round(stage.getBoundingClientRect().height)
      } : null,
      canvasRect: canvas ? {
        x: Math.round(canvas.getBoundingClientRect().x),
        y: Math.round(canvas.getBoundingClientRect().y),
        width: Math.round(canvas.getBoundingClientRect().width),
        height: Math.round(canvas.getBoundingClientRect().height)
      } : null,
      children,
      col2Children
    };
  });

  console.log(JSON.stringify(stageInfo, null, 2));
  await browser.close();
}

main().catch(console.error);
