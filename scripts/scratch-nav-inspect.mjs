import { chromium } from './phase09a2-browser-lib.mjs';

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 812, height: 375 } });
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs');
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible' });

  const navInfo = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="mobile-bottom-nav"]');
    if (!el) return null;
    const style = window.getComputedStyle(el);
    return {
      className: el.className,
      width: style.width,
      height: style.height,
      top: style.top,
      bottom: style.bottom,
      left: style.left,
      right: style.right,
      flexDirection: style.flexDirection,
      position: style.position,
      rect: el.getBoundingClientRect()
    };
  });
  console.log('Nav Info at 812x375:', JSON.stringify(navInfo, null, 2));

  // Let's also check if there is any stylesheet rule targeting nav or landscape
  const rules = await page.evaluate(() => {
    const matched = [];
    const el = document.querySelector('[data-testid="mobile-bottom-nav"]');
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) {
          if (rule.selectorText && el.matches(rule.selectorText)) {
            matched.push({ selector: rule.selectorText, css: rule.cssText });
          }
        }
      } catch (e) {}
    }
    return matched;
  });
  console.log('Matched Rules:', JSON.stringify(rules, null, 2));

  await browser.close();
}

main().catch(console.error);
