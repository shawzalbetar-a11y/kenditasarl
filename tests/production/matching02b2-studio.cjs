const { chromium } = require("../firestore/node_modules/playwright-core");
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const out = "scratch/matching02b2",
  base = "http://localhost:3000",
  dog = "3qphvNVUVJo1TH3Jl11G";
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    const btn = (name) => page.getByRole("button", { name, exact: true });
    const art = () =>
      page.evaluate(
        () =>
          JSON.parse(
            sessionStorage[
              Object.keys(sessionStorage).find(
                (k) =>
                  k.includes("matching-studio:v2:") && k.endsWith(":custom"),
              )
            ],
          ).layers,
      );
    const ink = () =>
      page.locator("canvas.lower-canvas").evaluate((c) => {
        const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        let count = 0;
        for (let i = 0; i < data.length; i += 4)
          if (
            data[i] > 180 &&
            data[i + 1] < 110 &&
            data[i + 2] > 110 &&
            data[i + 3] > 180
          )
            count++;
        return count;
      });
    const painted = async () => {
      await page.waitForFunction(() => {
        const c = document.querySelector("canvas.lower-canvas");
        if (!c) return false;
        const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < data.length; i += 4)
          if (
            data[i] > 180 &&
            data[i + 1] < 110 &&
            data[i + 2] > 110 &&
            data[i + 3] > 180
          )
            return true;
        return false;
      });
      assert.ok((await ink()) > 100);
    };
    const catalog = await (
      await page.request.get(base + "/api/matching-collections?catalog=1")
    ).json();
    const shirt = catalog.products.find((p) => p.category === "tshirts"),
      phone = catalog.products.find((p) => p.category === "phone_cases");
    await page.route("**/api/matching-collections?*catalog=1*", async route=>{
      const response=await route.fetch(), data=await response.json();
      for(const p of data.products) if(["tshirts","hats"].includes(p.category)){p.gender="unisex";p.age_group="child";if(p.category==="hats")for(const variant of p.variants)variant.sizes={Standard:1};}
      await route.fulfill({response,json:data});
    });
    await page.goto(base + "/en/matching-collections/design-studio?custom=1", {
      waitUntil: "domcontentloaded",
    });
    async function add(role, product) {
      await btn("Add member").first().click();
      await btn(role).click();
      await page
        .getByRole("dialog")
        .getByText(product.name_en, { exact: true })
        .first()
        .click();
      await btn("Done").click();
      await page.locator("canvas.upper-canvas").waitFor();
    }
    await add("Son", shirt);
    await btn("Graphics").click();
    await page.locator('[data-asset-id="' + dog + '"]').click();
    await painted();
    const initial = (await art())[0];
    assert.equal(initial.originalAssetId, dog);
    const clonePoint = await page
      .locator("canvas.lower-canvas")
      .evaluate((canvas) => {
        let fiber =
          canvas[Object.keys(canvas).find((k) => k.startsWith("__reactFiber"))];
        for (; fiber; fiber = fiber.return)
          for (let hook = fiber.memoizedState; hook; hook = hook.next) {
            const editor = hook.memoizedState?.current;
            if (editor?.lowerCanvasEl !== canvas) continue;
            const object = editor.getActiveObject(),
              point = object.oCoords.tr,
              rect = canvas.getBoundingClientRect();
            return {
              x: rect.left + (rect.width * point.x) / editor.getWidth(),
              y: rect.top + (rect.height * point.y) / editor.getHeight(),
            };
          }
        throw Error("Selected canvas control not found");
      });
    await page.mouse.click(clonePoint.x, clonePoint.y);
    await page.waitForFunction(
      () => document.querySelectorAll("[data-layer-id]").length === 2,
    );
    const copies = await art();
    assert.equal(copies.length, 2);
    assert.notEqual(copies[0].id, copies[1].id);
    for (const copy of copies) {
      assert.equal(copy.originalAssetId, dog);
      assert.equal(copy.assetVersion, initial.assetVersion);
      assert.equal(copy.originalAssetUrl, initial.originalAssetUrl);
    }
    await btn("Undo").click();
    await page.waitForFunction(
      () => document.querySelectorAll("[data-layer-id]").length === 1,
    );
    await painted();
    const rails = await page
      .locator('aside[class*="sidebar"], aside[class*="tools"]')
      .evaluateAll((els) =>
        els.map((el) => {
          el.scrollTop = el.scrollHeight;
          const moved = el.scrollTop;
          el.scrollTop = 0;
          return {
            height: el.clientHeight,
            content: el.scrollHeight,
            moved,
            overflow: getComputedStyle(el).overflowY,
          };
        }),
      );
    assert.ok(rails.length >= 2);
    for (const rail of rails.filter((r) => r.height)) {
      assert.ok(rail.content <= rail.height || rail.moved > 0);
    }
    console.log("Desktop panels", rails);
    const selected = page.locator("[data-layer-id]").first();
    await selected
      .getByRole("button", { name: "Toggle layer visibility" })
      .click();
    assert.equal(await ink(), 0);
    await selected
      .getByRole("button", { name: "Toggle layer visibility" })
      .click();
    await painted();
    await selected.locator("span").first().click();
    await page
      .locator("summary")
      .filter({ hasText: "Align and transform" })
      .click();
    const labels = require("../../messages/en.json").Editor;
    await page.getByTitle(labels.rotateCw, { exact: true }).click();
    await page.getByTitle(labels.zoomOut, { exact: true }).last().click();
    await page.getByTitle(labels.moveRight, { exact: true }).click();
    let changed = (await art())[0];
    assert.notEqual(changed.angle, initial.angle);
    assert.notEqual(changed.scaleX, initial.scaleX);
    assert.notEqual(changed.left, initial.left);
    await btn("Undo").click();
    await btn("Redo").click();
    await painted();
    await add("Daughter", phone);
    await painted();
    await btn("Personalize member").click();
    await btn("Independent artwork").click();
    await painted();
    await page.screenshot({ path: out + "/custom-independent.png" });
    const members = () =>
      page.evaluate(() => {
        const key = Object.keys(sessionStorage).find(
          (k) => k.startsWith("matching-studio:v2:") && k.endsWith(":custom"),
        );
        return JSON.parse(sessionStorage[key]).members;
      });
    const memberId = (await members()).find((m) => m.productId === phone.id).id;
    const hat = catalog.products.find((p) => p.category === "hats");
    for (const product of [hat, phone]) {
      await btn("Configure piece").click();
      await page
        .getByRole("dialog")
        .getByText(product.name_en, { exact: true })
        .first()
        .click();
      await btn("Done").click();
      await painted();
      const current = (await members()).find((m) => m.id === memberId);
      assert.equal(current.productId, product.id);
      assert.equal(current.personalization.mode, "independent");
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    await painted();
    assert.equal((await art())[0].id, initial.id);
    await btn("Review set").click();
    await page
      .getByRole("dialog")
      .getByText("TRY 15.00", { exact: true })
      .first()
      .waitFor();
    await page
      .getByRole("dialog")
      .locator('img[src^="data:"]')
      .first()
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: out + "/mobile.png" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const messages = require("../../messages/en.json").MatchingStudio;
    await page.route(initial.originalAssetUrl, (route) => route.abort());
    await page.reload({ waitUntil: "domcontentloaded" });
    await btn("Review set").first().click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByText(messages.assetFailed, { exact: true })
      .first()
      .waitFor();
    assert.ok(
      await dialog
        .getByRole("button", { name: messages.cart, exact: true })
        .isDisabled(),
    );
    console.log(
      "PASS failure blocks cart; duplication preserves references and has a unique layer ID",
    );
    console.log(
      "PASS custom shared and independent SVG, hidden/show, scale, rotate, move, undo/redo, products, refresh, paid review, mobile",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
