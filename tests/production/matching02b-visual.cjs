const assert = require("node:assert/strict");
const { chromium } = require("../firestore/node_modules/playwright-core");
const fs = require("node:fs");
const base = process.env.MATCHING_BASE || "http://localhost:3102",
  out = process.env.MATCHING_SHOTS || "scratch/matching02b";
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    }),
    issues = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => {
    issues.push(e.message);
    console.error("page error", e.message);
  });
  const msg = Object.fromEntries(
    ["ar", "tr", "en"].map((l) => [
      l,
      require("../../messages/" + l + ".json").MatchingStudio,
    ]),
  );
  let lang = "ar";
  const button = (key) =>
    page.getByRole("button", { name: msg[lang][key], exact: true });
  const shot = async (name) => {
    await page.waitForFunction(() => {
      const el = document.querySelector("[aria-busy]");
      return el && getComputedStyle(el).display === "grid";
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images]
          .filter((i) => i.getBoundingClientRect().width > 0)
          .map((i) => i.decode().catch(() => {})),
      );
    });
    await page.waitForTimeout(300);
    if (["04-mobile", "12-mobile-tr"].includes(name)) {
      const review = await button("review").boundingBox();
      const width = page.viewportSize().width;
      assert.ok(
        review && review.x >= 0 && review.x + review.width <= width,
        name + " review button clipped",
      );
      const tools = await button("layers").boundingBox();
      assert.ok(
        tools && tools.x >= 0 && tools.x + tools.width <= width,
        name + " tools clipped",
      );
    }
    await page.screenshot({ path: out + "/" + name + ".png" });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      name + " overflow",
    );
    console.log("PASS", name);
  };
  const visit = async (q) => {
    await page.goto(base + "/" + lang + "/matching-collections?" + q, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await page
      .locator("h1")
      .filter({ hasText: lang === "ar" ? "عائلتنا" : msg[lang].custom })
      .waitFor();
  };
  const state = () =>
    page.evaluate(() =>
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("matching-studio:v2:"))
        .map((k) => JSON.parse(sessionStorage.getItem(k)))
        .findLast((s) => s.members.length && s.title),
    );
  try {
    fs.mkdirSync(out, { recursive: true });
    await visit("collection=our-matching-family");
    await page.locator("canvas.upper-canvas").waitFor();
    await shot("01-curated-entry");
    assert.equal(await button("personalize").count(), 0);
    await button("text").click();
    await page.locator("textarea:visible").fill("عائلتنا");
    await page.getByRole("heading", { name: msg.ar.members }).click();
    assert.equal((await state()).layers[0].text, "عائلتنا");
    const box = await page.locator("canvas.upper-canvas").boundingBox();
    const x = box.x + box.width * 0.5,
      y = box.y + box.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + box.width * 0.12, y + box.height * 0.1, {
      steps: 7,
    });
    await page.mouse.up();
    assert.ok(
      Math.abs((await state()).layers[0].left - 500) > 10,
      "Fabric pointer transform",
    );
    await shot("02-shared-edit");
    await button("undo").click();
    await button("redo").click();
    await shot("03-desktop");
    assert.equal(
      await page
        .locator("[aria-busy] > header")
        .evaluate((n) => getComputedStyle(n).borderTopWidth),
      "1px",
    );
    await button("boundaries").click();
    await button("boundaries").click();
    await button("graphics").click();
    const library = page.getByTestId("asset-gallery");
    await library.locator("input").fill("xxxx-no-result");
    await library.locator("input").fill("");
    const categoryButton = library
      .locator("button")
      .filter({ has: page.locator("svg.lucide-tag") })
      .first();
    if (await categoryButton.count()) await categoryButton.click();
    await shot("14-library");
    await page.keyboard.press("Escape");
    const bounds = await page.locator("canvas.upper-canvas").boundingBox();
    const cx = bounds.x + bounds.width * 0.62,
      cy = bounds.y + bounds.height * 0.6;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.93, cy, { steps: 8 });
    await page.mouse.up();
    await button("review").click();
    await button("fixLayer").first().waitFor();
    await shot("15-boundary");
    await button("fixLayer").first().click();
    await button("containArt").click();
    await button("review").click();
    assert.equal(await button("fixLayer").count(), 0);
    await button("close").click();
    await button("zoomin").click();
    await button("fitView").click();
    await page.locator("summary").filter({ hasText: msg.ar.precision }).click();
    const centerLabel = require("../../messages/ar.json").Editor.center;
    await page.getByTitle(centerLabel, { exact: true }).first().click();
    await button("draw").click();
    await page.mouse.move(
      bounds.x + bounds.width * 0.3,
      bounds.y + bounds.height * 0.3,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width * 0.6,
      bounds.y + bounds.height * 0.55,
      { steps: 9 },
    );
    await page.mouse.up();
    assert.ok((await state()).layers.some((o) => o.type === "path"));
    await button("draw").click();
    await button("review").click();
    assert.equal(await button("fixLayer").count(), 0);
    await button("close").click();
    const quick = page
      .locator("details")
      .filter({ has: page.locator("summary", { hasText: msg.ar.quick }) });
    await quick.locator("summary").click();
    const qty = quick.getByRole("spinbutton");
    await qty.fill("1");
    await shot("16-quick");
    await quick.locator("summary").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot("04-mobile");
    await button("add").click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    lang = "en";
    await page.setViewportSize({ width: 1360, height: 900 });
    await visit("custom=1");
    await button("add").first().click();
    await shot("05-recipient");
    await button("son").click();
    await page.getByPlaceholder(msg.en.search).waitFor();
    await shot("06-product-selection");
    const catalog = await (
      await page.request.get(base + "/api/matching-collections?catalog=1")
    ).json();
    const shirt = catalog.products.find(
        (p) => p.category === "tshirts" && p.variants.length,
      ),
      hat = catalog.products.find(
        (p) => p.category === "phone_cases" && p.variants.length,
      );
    const pick = async (p) => {
      await page
        .getByRole("dialog")
        .getByText(p.name_en, { exact: true })
        .click();
      await button("done").click();
      await page.locator("canvas.upper-canvas").waitFor();
    };
    // Unknown apparel stays hidden for a child. This legacy layout regression
    // uses an explicitly unspecified recipient to exercise the real shirt.
    await page.getByRole("dialog").getByLabel(msg.en.gender,{exact:true}).selectOption("unknown");
    await page.getByRole("dialog").getByLabel(msg.en.ageGroup,{exact:true}).selectOption("unknown");
    await pick(shirt);
    await button("text").click();
    await page.locator("textarea:visible").fill("Together");
    await button("edit").click();
    await page.getByLabel(msg.en.person).fill("Ari");
    await button("done").click();
    await button("add").click();
    await button("daughter").click();
    await pick(hat);
    await button("personalize").click();
    await button("names").click();
    await page
      .getByRole("dialog")
      .getByLabel("Together", { exact: true })
      .fill("Mira ".repeat(13));
    await shot("07-personalization");
    await button("done").click();
    await button("review").click();
    await page.getByText(msg.en.nameCheck, { exact: true }).waitFor();
    assert.equal(await button("cart").isDisabled(), true);
    await button("close").click();
    await button("personalize").click();
    page.once("dialog", (d) => d.accept());
    await button("independent").click();
    await button("text").click();
    await page.locator("textarea:visible").fill("Mira");
    await page.locator('input[type="color"]:visible').first().fill("#7c3aed");
    await button("preview").first().click();
    await shot("08-mixed-preview");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Ari", exact: true })
      .click();
    await button("nextMember").click();
    await shot("17-detail");
    await button("overview").click();
    await button("done").click();
    await button("review").click();
    await shot("09-review");
    await button("close").click();
    const phone = catalog.products.find(
      (p) => p.category === "hats" && p.variants.some(v=>Object.values(v.sizes).some(n=>n>0)),
    );
    if (phone) {
      await button("add").click();
      await button("other").click();
      await pick(phone);
      await button("preview").first().click();
      await shot("10-group-preview");
      await button("done").click();
    }
    const saved = await state();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("canvas.upper-canvas").waitFor();
    assert.equal((await state()).members.length, saved.members.length);
    lang = "tr";
    await page.setViewportSize({ width: 820, height: 1000 });
    await visit("custom=1");
    await button("configure").click();
    await shot("11-tablet-tr");
    await button("done").click();
    await button("edit").click();
    await button("duplicate").click();
    await button("edit").click();
    await button("remove").click();
    assert.equal((await state()).members.length, saved.members.length);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 360, height: 800 });
    await shot("12-mobile-tr");
    assert.deepEqual(issues, []);
    console.log(
      "PASS client history, RTL/LTR, duplicate/remove, restore, shared-only policy, text checkout guard",
    );
  } catch (e) {
    await page.screenshot({ path: out + "/failure.png" });
    console.error(
      "At",
      page.url(),
      (await page.locator("body").innerText()).slice(-1400),
    );
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
