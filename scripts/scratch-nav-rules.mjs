import { chromium } from './phase09a2-browser-lib.mjs';

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 812, height: 375 } });
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs');
  await page.locator('canvas.upper-canvas').waitFor({ state: 'visible' });

  const details = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="mobile-bottom-nav"]');
    if (!el) return null;
    const inline = el.getAttribute('style');

    // Find all styles across all CSS rules in all style tags
    const allMatches = [];
    for (let i = 0; i < document.styleSheets.length; i++) {
      const sheet = document.styleSheets[i];
      try {
        const rules = sheet.cssRules || sheet.rules;
        for (let j = 0; j < rules.length; j++) {
          const rule = rules[j];
          if (rule.type === CSSRule.MEDIA_RULE) {
            for (let k = 0; k < rule.cssRules.length; k++) {
              const sub = rule.cssRules[k];
              if (sub.selectorText && el.matches(sub.selectorText)) {
                allMatches.push({ media: rule.conditionText || rule.media.mediaText, selector: sub.selectorText, css: sub.cssText });
              }
            }
          } else if (rule.selectorText && el.matches(rule.selectorText)) {
            allMatches.push({ selector: rule.selectorText, css: rule.cssText });
          }
        }
      } catch (e) {}
    }

    return {
      inline,
      parentTag: el.parentElement?.tagName,
      parentClass: el.parentElement?.className,
      allMatches
    };
  });

  console.log('Nav Details:', JSON.stringify(details, null, 2));
  await browser.close();
}

main().catch(console.error);
