const { chromium } = require("../firestore/node_modules/playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 900 },
    });
    const base = process.env.MATCHING_BASE || "http://localhost:3102",
      folder = "scratch/matching02b";
    fs.mkdirSync(folder, { recursive: true });
    const result = await (
      await page.request.get(base + "/api/matching-collections")
    ).json();
    const collection = result.templates.find(
      (s) => s.slug === "our-matching-family",
    );
    await page.goto(base + "/ar/design-studio/" + collection.products[0].id, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await page
      .locator("canvas.upper-canvas")
      .first()
      .waitFor({ timeout: 60000 });
    assert.ok(await page.evaluate(() => window.__fabricCanvas?.getWidth() > 0));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await page.screenshot({ path: folder + "/individual.png" });
    await page.goto(base + "/ar/matching-collections", {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("heading", { name: collection.title.ar })
      .first()
      .waitFor();
    assert.equal(await page.locator("canvas.upper-canvas").count(), 0);
    await page
      .locator('a[href$="/matching-collections/' + collection.slug + '"]')
      .first()
      .click();
    await page
      .getByRole("heading", {
        level: 1,
        name: collection.title.ar,
        exact: true,
      })
      .waitFor();
    await page.getByRole("link", { name: "صمّم مجموعتك", exact: true }).click();
    await page.locator("canvas.upper-canvas").waitFor({ timeout: 45000 });
    assert.ok(new URL(page.url()).pathname.endsWith("/design-studio"));
    console.log(
      "PASS original Fabric canvas, storefront discovery, collection details and dedicated editor deep link",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
