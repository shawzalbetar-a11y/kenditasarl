const assert = require("node:assert/strict"),
  fs = require("node:fs");
const { chromium } = require("../firestore/node_modules/playwright-core");
const base = "http://localhost:3000",
  dir = "scratch/matching03a";
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(35000);
    const live = await (
      await p.request.get(base + "/api/matching-collections?catalog=1")
    ).json();
    assert.ok(live.products.length);
    fs.writeFileSync(
      dir + "/catalog.json",
      JSON.stringify(
        live.products.map(({ id, category, gender, age_group }) => ({
          id,
          category,
          gender,
          age_group,
        })),
        null,
        2,
      ),
    );
    const phone = live.products.find((p) => p.category === "phone_cases"),
      shirt = live.products.find((p) => p.category === "tshirts");
    const btn = (name) => p.getByRole("button", { name, exact: true }),
      dialog = () => p.getByRole("dialog");
    const shot = async (name) => {
      await dialog().evaluate(async (el) => {
        await Promise.all(
          Array.from(el.querySelectorAll("img"), (im) =>
            im.decode().catch(() => {}),
          ),
        );
        await Promise.all(
          el
            .getAnimations({ subtree: true })
            .map((a) => a.finished.catch(() => {})),
        );
      });
      await p.waitForFunction(
        () =>
          Number(
            getComputedStyle(document.querySelector("dialog[open] section"))
              .opacity,
          ) >= 0.999,
      );
      await p.screenshot({ path: dir + "/" + name + ".png" });
    };
    const go = (lang) =>
      p.goto(
        base + "/" + lang + "/matching-collections/design-studio?custom=1",
        { waitUntil: "domcontentloaded" },
      );
    const en = require("../../messages/en.json").MatchingStudio,
      ar = require("../../messages/ar.json").MatchingStudio;
    await go("ar");
    await btn(ar.add).first().click();
    await btn(ar.child).click();
    await dialog()
      .getByLabel(ar.gender, { exact: true })
      .selectOption("female");
    assert.ok(
      !(await dialog().getByText(shirt.name_ar, { exact: true }).count()),
    );
    await dialog().getByText(phone.name_ar, { exact: true }).first().waitFor();
    await shot("ar-child-options");
    const sample = ["male", "female", "unisex"].flatMap((gender) =>
      ["adult", "child", "baby"].map((age_group) => ({
        ...shirt,
        id: gender + "-" + age_group,
        name_en: gender + " " + age_group,
        gender,
        age_group,
      })),
    );
    // Only this disposable Chrome page receives the isolated apparel fixtures.
    await p.route("**/api/matching-collections?*catalog=1*", (route) =>
      route.fulfill({
        json: { products: [...live.products, ...sample], nextCursor: null },
      }),
    );
    await p.evaluate(() => sessionStorage.clear());
    await go("en");
    async function role(role) {
      await btn(en.add).first().click();
      await btn(role).click();
    }
    async function hasProduct(label, wanted) {
      assert.equal(
        (await dialog().getByText(label, { exact: true }).count()) > 0,
        wanted,
        label,
      );
    }
    await role(en.father);
    await hasProduct("male adult", true);
    await hasProduct("female adult", false);
    await hasProduct("unisex adult", true);
    await dialog()
      .getByLabel(en.gender, { exact: true })
      .selectOption("female");
    await hasProduct("female adult", true);
    await hasProduct("male adult", false);
    await dialog().getByText("female adult", { exact: true }).click();
    await btn(en.done).click();
    await btn(en.edit).click();
    await dialog()
      .getByLabel(en.recipient, { exact: true })
      .selectOption("mother");
    await btn(en.done).click();
    await btn(en.configure).click();
    await hasProduct("female adult", true);
    await btn(en.done).click();
    async function child(name, gender, color, first) {
      await role(en.child);
      await dialog()
        .getByLabel(en.gender, { exact: true })
        .selectOption(gender);
      await hasProduct(gender + " child", true);
      await hasProduct("unisex child", true);
      await hasProduct(gender + " adult", false);
      await dialog().getByText(phone.name_en, { exact: true }).first().click();
      await btn(en.done).click();
      await btn(en.edit).click();
      await dialog().getByLabel(en.person, { exact: true }).fill(name);
      await btn(en.done).click();
      if (first) {
        await btn(en.text).click();
        await p.locator("textarea:visible").fill("Family");
      }
      await btn(en.personalize).click();
      await btn(en.names).click();
      await btn(en.insertName).click();
      await dialog()
        .getByLabel(en.nameWeight, { exact: true })
        .selectOption(first ? "normal" : "bold");
      assert.equal(
        await dialog().getByLabel("Family", { exact: true }).inputValue(),
        name,
      );
      await dialog().getByLabel(en.nameColor).fill(color);
      await shot("name-" + gender);
      await btn(en.done).click();
    }
    await child("نور", "female", "#cc2255", true);
    await child("Adam", "male", "#1166aa", false);
    await p.reload({ waitUntil: "domcontentloaded" });
    await btn(en.review).first().click();
    await dialog().locator('img[src^="data:"]').nth(2).waitFor();
    assert.ok(
      await dialog()
        .getByRole("button", { name: en.cart, exact: true })
        .isEnabled(),
    );
    await shot("review-en");
    await btn(en.close).last().click();
    await p.setViewportSize({ width: 390, height: 844 });
    await go("tr");
    const tr = require("../../messages/tr.json").MatchingStudio;
    await btn(tr.review).first().click();
    await dialog().locator('img[src^="data:"]').nth(2).waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await shot("review-tr-mobile");
    console.log(
      "PASS live Arabic unknown/neutral alternatives, isolated father/mother/children, explicit names and color, stable browser restore, English desktop and Turkish mobile review",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
