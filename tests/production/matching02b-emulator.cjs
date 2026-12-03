const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { chromium } = require("../firestore/node_modules/playwright-core");
const fs = require("node:fs");
const projectId = "demo-kenditasarla-rules",
  base = "http://localhost:3122";
Object.assign(process.env, {
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:18080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:19099",
  GCLOUD_PROJECT: projectId,
});
(async () => {
  const app = initializeApp({ projectId }),
    db = getFirestore(app),
    slug = "studio-test-" + randomUUID(),
    email = slug + "@example.test",
    password = randomBytes(18).toString("hex");
  const user = await getAuth(app).createUser({
    email,
    password,
    emailVerified: true,
  });
  const data = JSON.parse(
    fs.readFileSync("scratch/matching01/live-catalog.json"),
  ).products.find((p) => p.category_id === "hats");
  const { variants, ...shirt } = data,
    roleLabel = { en: "Recipient", ar: "المستلم", tr: "Kişi" },
    title = {
      en: "Local studio fixture",
      ar: "عينة الاستوديو المحلية",
      tr: "Yerel Stüdyo Örneği",
    };
  const batch = db.batch();
  const sticker = process.env.MATCHING_STICKER_CHECK === "1" ?
    JSON.parse(fs.readFileSync("scratch/matching02b2/catalog.json")).find(a=>a.id==="3qphvNVUVJo1TH3Jl11G") : null;
  if(sticker) batch.set(db.doc("design_assets/"+sticker.id),sticker);
  batch.set(db.doc("products/" + shirt.id), shirt);
  batch.set(db.doc("users/" + user.uid), { full_name: "Studio QA", email });
  for (const v of variants)
    batch.set(db.doc("products/" + shirt.id + "/variants/" + v.id), {...v,sizes:{...v.sizes,Standard:2}});
  batch.set(db.doc("matching_collection_templates/" + slug), {
    id: slug,
    slug,
    title,
    description: title,
    coverImageUrl: shirt.images[0].url,
    allowedProductIds: [shirt.id],
    suggestedRoles: [
      {
        id: "recipient",
        label: roleLabel,
        required: true,
        repeatable: true,
        minQuantity: 1,
        maxQuantity: 3,
        productIds: [shirt.id],
      },
    ],
    publicationStatus: "published",
    isActive: true,
    sortOrder: 0,
    designMode: "personalized",
    collectionType: "family",
    createdAt: "",
    updatedAt: "",
  });
  await batch.commit();
  const b = await chromium.launch({ channel: "chrome" }),
    p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  p.setDefaultTimeout(30000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  try {
    const probe = await (
      await p.request.get(base + "/api/matching-collections?slug=" + slug)
    ).json();
    assert.equal(
      probe.templates?.[0]?.id,
      slug,
      "browser mutation target must be the isolated emulator fixture",
    );
    // Exercise the real web SDK sign-in against the Auth emulator before opening the Store.
    const authClient = await require("../firestore/node_modules/esbuild").build(
      {
        stdin: {
          contents: `
      import {initializeApp} from 'firebase/app';
      import {getAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
      window.signInFixture=async(email,password)=>{
        const auth=getAuth(initializeApp({apiKey:'fake-api-key',projectId:'demo-kenditasarla-rules'}));
        connectAuthEmulator(auth,'http://127.0.0.1:19099',{disableWarnings:true});
        return (await signInWithEmailAndPassword(auth,email,password)).user.uid;
      };`,
          resolveDir: process.cwd(),
        },
        platform: "browser",
        bundle: true,
        write: false,
      },
    );
    await p.goto(base + "/api/matching-collections?slug=" + slug);
    await p.addScriptTag({ content: authClient.outputFiles[0].text });
    assert.equal(
      await p.evaluate(
        ([email, password]) => window.signInFixture(email, password),
        [email, password],
      ),
      user.uid,
    );
    await p.goto(base + "/en/matching-collections?collection=" + slug, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await p.locator("canvas.upper-canvas").waitFor();
    await p.locator("canvas.upper-canvas").waitFor();
    if(sticker) {
      await button("Graphics").click();
      await p.locator('[data-asset-id="'+sticker.id+'"]').click();
      await p.locator('[data-layer-id]').first().waitFor();
    }
    const uploadResponse = p.waitForResponse(
      (r) =>
        r.url() === base + "/api/upload" && r.request().method() === "POST",
    );
    await p
      .locator('input[type="file"]')
      .setInputFiles("public/images/logo.png");
    const imageResult = await uploadResponse;
    assert.equal(
      imageResult.status(),
      200,
      JSON.stringify(await imageResult.json()),
    );
    await p.waitForFunction(() =>
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("matching-studio:v2:"))
        .some((k) =>
          JSON.parse(sessionStorage.getItem(k)).layers.some(
            (l) => l.isCustomUpload,
          ),
        ),
    );
    await button("Add text").click();
    await p.locator("textarea:visible").fill("Together");
    await button("Edit member").click();
    await p.getByLabel("Personal name", { exact: true }).fill("Sam");
    await button("Done").click();
    await button("Personalize member").click();
    await button("Personalized text").click();
    await p
      .getByRole("dialog")
      .getByLabel("Together", { exact: true })
      .fill("نور");
    await p.getByRole("dialog").getByLabel("Text color for this piece").fill("#cc2255");
    await button("Done").click();
    await button("Add Personal Name or Text").first().click();
    await p.locator("textarea:visible").fill("Team 24");
    await button("Save draft").click();
    await p
      .getByText("Draft saved to your account.", { exact: true })
      .waitFor();
    const saved = await db
      .collection("matching_bundle_drafts")
      .where("userId", "==", user.uid)
      .get();
    assert.equal(saved.size, 1);
    const id = saved.docs[0].id,
      cloud = await saved.docs[0].ref.collection("items").get();
    assert.equal(cloud.docs[0].get("personalName"), "Sam");
    assert.equal(cloud.docs[0].get("personalization.mode"), "text");
    assert.equal(cloud.docs[0].get("personalization.personalLayers")[0].text,"Team 24");
    const areaId=cloud.docs[0].get("placementId"), field="customization_config.calibratedPlacements."+areaId+".x";
    await db.doc("products/"+shirt.id).update({[field]:shirt.customization_config.calibratedPlacements[areaId].x+4});
    // Clear only this isolated test tab's recovery copy, so the next screen proves the server read.
    await p.evaluate(() => sessionStorage.clear());
    await p.goto(base + "/en/matching-collections/design-studio?draft=" + id, {
      waitUntil: "domcontentloaded",
    });
    await p.locator("canvas.upper-canvas").waitFor();
    await button("Update design calibration").click();
    await button("Accept calibration for this piece").click();
    await button("Save draft").click();await p.getByText("Draft saved to your account.",{exact:true}).waitFor();
    const restoredRef=await db.doc(cloud.docs[0].ref.path).get();
    assert.notEqual(restoredRef.get("geometryKey"),cloud.docs[0].get("geometryKey"));
    assert.deepEqual(restoredRef.get("personalization.personalLayers"),cloud.docs[0].get("personalization.personalLayers"));
    await p.evaluate(()=>sessionStorage.clear());
    await p.reload();await p.locator("canvas.upper-canvas").waitFor();
    assert.equal(await button("Update design calibration").count(),0);
    await p.screenshot({path:"scratch/matching03a1/account-restored.png"});
    await button("Personalize member").click();
    assert.equal(
      await p
        .getByRole("dialog")
        .getByLabel("Together", { exact: true })
        .inputValue(),
      "نور",
    );
    await p.screenshot({
      path: "scratch/matching02b/13-authenticated-restore.png",
    });
    assert.equal(await p.getByRole("dialog").getByLabel("Text color for this piece").inputValue(),"#cc2255");
    fs.mkdirSync("scratch/matching03a",{recursive:true});await p.screenshot({path:"scratch/matching03a/authenticated-restore.png"});
    p.once("dialog", (d) => d.accept());
    await button("Reset to shared design").click();
    // Checkout accepts local mock-storage URLs only on its standard Store port.
    // Verify the upload round trip here, then remove this port-specific mock asset.
    const masterDoc = await db
      .doc("master_designs/" + saved.docs[0].get("masterDesignId"))
      .get();
    if(sticker){
      const graphic=masterDoc.get("canvasData.objects").find(o=>o.originalAssetId===sticker.id);
      assert.equal(graphic.src,sticker.url);assert.equal(graphic.assetPrice,15);
      const otherLayers = masterDoc.get("canvasData.objects").filter(o => o.id !== graphic.id && o.visible !== false);
      const toggle = id => p.locator('[data-layer-id="' + id + '"]').getByRole("button", {name:"Toggle layer visibility"}).click();
      for (const layer of otherLayers) await toggle(layer.id);
      const count=await p.locator("canvas.lower-canvas").evaluate(c=>{
        const pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        let magenta=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]>180&&pixels[i+1]<110&&pixels[i+2]>110&&pixels[i+3]>180)magenta++;return magenta;
      });assert.ok(count>100,"Restored SVG colors must be visible");
      await p.screenshot({path:"scratch/matching02b2/cloud-restore.png"});
      for (const layer of otherLayers) await toggle(layer.id);
    }
    const uploaded = masterDoc
      .get("canvasData.objects")
      .find((o) => o.isCustomUpload);
    assert.ok(uploaded.src.startsWith(base + "/api/mock-storage/"));
    await button("Review set").click();
    const rejected = p.waitForResponse((r) => r.url().endsWith("/add-to-cart"));
    await button("Add set to cart").click();
    assert.equal((await rejected).status(), 409);
    assert.equal(
      (await db.collection("cart_items").where("user_id", "==", user.uid).get())
        .size,
      0,
    );
    await button("Close").last().click();
    await p
      .locator('[data-layer-id="' + uploaded.id + '"]')
      .getByRole("button", { name: "Delete layer" })
      .click();
    await button("Review set").click();
    await p.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(b=>b.textContent.includes("Add set to cart")&&!b.disabled));
    const convert = p.waitForResponse(
      (r) =>
        r.url().endsWith("/add-to-cart") && r.request().method() === "POST",
    );
    await button("Add set to cart").click();
    const converted = await convert;
    if (!converted.ok())
      throw Error(
        "Cart " +
          converted.status() +
          " " +
          JSON.stringify(await converted.json()),
      );
    await p.waitForURL("**/en/cart", { timeout: 45000 });
    const result = await db.doc("matching_bundle_drafts/" + id).get();
    assert.equal(result.get("status"), "added_to_cart");
    assert.equal(result.get("cartItemIds").length, 1);
    assert.equal((await db.collection("orders").get()).size, 0);
    console.log(
      "PASS authenticated emulator UI save, cloud restore with no browser copy, Arabic personalization, reset, review and validated cart. No order.",
    );
  } catch (e) {
    console.error(
      "At",
      p.url(),
      (await p.locator("body").innerText()).slice(-1200),
    );
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
