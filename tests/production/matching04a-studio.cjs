const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("../firestore/node_modules/playwright-core");

async function verify() {
  const root = process.env.MATCHING_STUDIO_URL || "http://localhost:3000";
  const dir = "docs/matching04a";
  const key = "matching-studio:v2:guest:custom";
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    await fs.mkdir(dir, {recursive: true});
    for (const [lang, width, height] of [["ar", 1440, 980], ["en", 820, 1080], ["tr", 390, 844]]) {
      const page = await browser.newPage({viewport: {width, height}, reducedMotion: "reduce"});
      page.setDefaultTimeout(25000);
      const d = require("../../messages/" + lang + ".json").MatchingStudio;
      const response = await page.request.get(root + "/api/matching-collections?catalog=1", {timeout: 90000});
      assert.equal(response.status(), 200, "Live catalog");
      const catalog = await response.json();
      const cap = catalog.products.find(p => p.category === "hats");
      const v = cap.variants.find(v => Object.values(v.sizes).some(n => n > 0) && v.targets.some(t => t.placementId === "hat_back_arch") && v.targets.some(t => t.placementId === "hat_front_crown"));
      const target = v.targets.find(t => t.placementId === "hat_front_crown");
      const m = {id: "recipient-04a", roleId: "father", roleLabel: "", personalName: "", productId: cap.id,
        variantDocId: v.docId, face: target.face, placementId: target.placementId, size: Object.keys(v.sizes).find(s => v.sizes[s] > 0),
        quantity: 1, personalization: {mode: "shared"}, revision: v.revision, geometryKey: target.geometryKey, geometryFamily: target.geometryFamily};
      const shared = {type: "rect", id: "blue-square", originX: "center", originY: "center",
        width: 460, height: 460, left: 500, top: 500, fill: "#23518f", strokeWidth: 0};
      const ws = {version: 2, id: "qa-multi-area", revision: 0, title: d.custom, templateId: null, slug: "", layers: [shared], members: [m]};
      await page.addInitScript(({key, ws}) => {
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(ws));
      }, {key, ws});
      await page.goto(root + "/" + lang + "/matching-collections/design-studio", {waitUntil: "domcontentloaded"});
      const picker = page.getByRole("combobox", {name: d.addArea});
      await picker.selectOption("hat_back_arch", {timeout: 60000});
      await page.getByRole("button", {name: d.text, exact: true}).first().click();
      await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key)).members[0].pieces?.[0]?.additionalPrintAreas?.[0]?.personalization?.layers?.length === 1, key);
      await page.getByRole("group", {name: d.printAreas}).evaluate(el => el.scrollIntoView({block: "center"}));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path: path.join(dir, "studio-" + lang + ".png")});
      await page.getByRole("button", {name: d.review, exact: true}).first().click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await dialog.locator('img[src^="data:image/png"]').nth(1).waitFor();
      await page.waitForFunction(() => {
        const el = document.querySelector("dialog section");
        return el && Array.from(document.querySelectorAll("dialog img")).every(i => i.complete && i.naturalWidth > 0)
          && Number(getComputedStyle(el).opacity) === 1 && Number(getComputedStyle(el.parentElement).opacity) === 1;
      });
      // Wait for the top-layer dialog to be painted before capturing its native backdrop.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const review = await dialog.innerText();
      console.log(lang, "review:", review.split("\n").filter(s => /[0-9]/.test(s)).slice(-13).join(" | "));
      assert.ok(review.includes(d.base));
      await dialog.locator("section").first().screenshot({animations: "disabled", path: path.join(dir, "review-" + lang + ".png")});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "horizontal overflow");
      await page.reload({waitUntil: "domcontentloaded"});
      await picker.waitFor();
      const areas = page.getByRole("group", {name: d.printAreas});
      const tabs = areas.locator('button[aria-pressed]');
      assert.equal(await tabs.count(), 2);
      await tabs.nth(1).click();
      await page.getByRole("button", {name: d.resetArea, exact: true}).click();
      await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key)).members[0].pieces[0].additionalPrintAreas[0].personalization.mode === "shared", key);
      await page.getByRole("button", {name: d.review, exact: true}).first().click();
      await dialog.waitFor();
      console.log(lang, "shared artwork:", (await dialog.innerText()).split("\n").filter(s => /[0-9]/.test(s)).slice(-12).join(" | "));
      if (lang === "ar") {
        await page.waitForFunction(() => Array.from(document.querySelectorAll("dialog img")).every(i => i.complete && i.naturalWidth > 0));
        await dialog.locator("section").first().screenshot({animations: "disabled", path: path.join(dir, "review-shared-ar.png")});
      }
      await dialog.getByRole("button", {name: d.close, exact: true}).click();
      // Exercise product and workspace reset on independently edited areas.
      for (const action of ["resetPiece", "resetAll"]) {
        await picker.selectOption("hat_right_side");
        await page.getByRole("button", {name: d.text, exact: true}).first().click();
        if (action === "resetAll") page.once("dialog", prompt => prompt.accept());
        await page.getByRole("button", {name: d[action], exact: true}).click();
        await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key)).members[0].pieces[0].additionalPrintAreas.every(a => a.personalization.mode === "shared"), key);
        page.once("dialog", prompt => prompt.accept());
        await areas.getByRole("button", {name: d.removeArea}).click();
        await tabs.nth(1).click();
      }
      page.once("dialog", dialog => dialog.accept());
      await areas.getByRole("button", {name: d.removeArea}).click();
      assert.equal(await tabs.count(), 1);
      assert.equal(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)).members[0].pieces.length, key), 1);
      console.log("PASS", lang, width, "live catalog cap, independent text, review, restore, reset and remove");
      await page.close();
    }
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
