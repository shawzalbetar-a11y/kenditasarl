import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  emptyMatchingTemplate,
  digest,
  type MatchingCollectionTemplate,
} from "../../src/lib/matchingCollections";
import { matchingProductContext, matchingOfferKey } from "../../src/lib/server/matchingProducts";
import {
  newMember,
  addPieceToMember,
  chooseProduct,
  reconcilePolicy,
  selectionReference,
  pieceFinalArt,
  type Member,
  type Piece,
  type Workspace,
  type Product,
} from "../../src/lib/matchingStudio";
import { calculateCustomProductPrice, DEFAULT_PRICING_CONFIG } from "../../src/lib/pricing";

const require = createRequire(import.meta.url);
const deps = createRequire(new URL("../firestore/package.json", import.meta.url));

class MemoryDb {
  store = new Map<string, any>();
  serial = Promise.resolve();
  counter = 0;
  getAll = async (...refs: any[]) => Promise.all(refs.map((r) => r.get()));
  doc = (docPath: string): any => ({
    firestore: this,
    path: docPath,
    id: docPath.split("/").pop(),
    collection: (s: string) => this.collection(docPath + "/" + s),
    get: async () => this.snap(docPath),
    set: async (d: any) => this.store.set(docPath, structuredClone(d)),
    update: async (d: any) =>
      this.store.set(docPath, { ...this.store.get(docPath), ...structuredClone(d) }),
  });
  snap = (docPath: string): any => ({
    id: docPath.split("/").pop(),
    ref: this.doc(docPath),
    exists: this.store.has(docPath),
    data: () => this.store.get(docPath),
    get: (k: string) => this.store.get(docPath)?.[k],
  });
  collection = (colPath: string): any => {
    const query = (filters: any[] = [], limit = 1000): any => ({
      path: colPath,
      doc: (id = "auto-" + ++this.counter) => this.doc(colPath + "/" + id),
      where: (...f: any[]) => query([...filters, f], limit),
      limit: (n: number) => query(filters, n),
      orderBy: () => query(filters, limit),
      get: async () => {
        const docs = Array.from(this.store.keys())
          .filter((k) => k.startsWith(colPath + "/") && !k.slice(colPath.length + 1).includes("/"))
          .map(this.snap)
          .filter((s) => filters.every(([k, op, v]) => op === "==" && s.get(k) === v))
          .slice(0, limit);
        return { docs, size: docs.length, empty: !docs.length };
      },
    });
    return query();
  };
  batch = () => {
    const writes: Array<() => void> = [];
    const b: any = {
      set: (r: any, d: any) => {
        writes.push(() => this.store.set(r.path, structuredClone(d)));
        return b;
      },
      create: (r: any, d: any) => {
        writes.push(() => {
          assert.ok(!this.store.has(r.path), "Duplicate create at " + r.path);
          this.store.set(r.path, structuredClone(d));
        });
        return b;
      },
      update: (r: any, d: any) => {
        writes.push(() =>
          this.store.set(r.path, { ...this.store.get(r.path), ...structuredClone(d) }),
        );
        return b;
      },
      delete: (r: any) => {
        writes.push(() => this.store.delete(r.path));
        return b;
      },
      commit: async () => {
        writes.forEach((w) => w());
      },
    };
    return b;
  };
  runTransaction = async (fn: any) => {
    const prev = this.serial;
    let release!: () => void;
    this.serial = new Promise((r) => (release = r));
    await prev;
    try {
      const b = this.batch();
      let written = false;
      const tx = {
        ...b,
        get: async (r: any) => {
          assert.equal(written, false, "all reads before writes");
          return r.get();
        },
        set: (...args: any[]) => {
          written = true;
          return b.set(...args);
        },
        create: (...args: any[]) => {
          written = true;
          return b.create(...args);
        },
        update: (...args: any[]) => {
          written = true;
          return b.update(...args);
        },
        delete: (...args: any[]) => {
          written = true;
          return b.delete(...args);
        },
      };
      const result = await fn(tx);
      await b.commit();
      return result;
    } finally {
      release();
    }
  };
}

const db = new MemoryDb();
(globalThis as any).matchingDb = db;

const mocks = {
  name: "isolated firebase",
  setup(build: any) {
    build.onResolve({ filter: /cloudinaryServer$/ }, () => ({
      path: "firebase",
      namespace: "isolated",
    }));
    build.onLoad({ filter: /.*/, namespace: "isolated" }, () => ({
      contents: `
        export const serverDb = () => globalThis.matchingDb;
        export const authorize = async (req, admin) =>
          req.headers.get('authorization') === 'Bearer ' + (admin ? 'admin' : 'buyer')
            ? (admin ? 'admin' : 'buyer')
            : 403;
        export const serverAuth = () => ({});
        export const verifyUserId = async () => null;
        export const cloudinary = () => ({});
      `,
      loader: "js",
    }));
  },
};

async function route(entry: string, name: string) {
  const out = path.resolve("scratch/matching03a4hotfix/" + name + ".cjs");
  await deps("esbuild").build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    packages: "external",
    outfile: out,
    plugins: [mocks],
    logLevel: "silent",
  });
  return require(out);
}

const req = (body: any, who = "buyer", key?: string) =>
  new Request("http://localhost/test", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + who,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

const catalog = JSON.parse(fs.readFileSync("scratch/matching01/live-catalog.json", "utf8"));
const phoneFixture = JSON.parse(fs.readFileSync("scratch/case07e3/live.json", "utf8"));

function seedDb() {
  db.store.clear();
  for (const p of catalog.products) {
    const productDoc = {
      ...structuredClone(p),
      gender: p.gender || "unisex",
      age_group: p.age_group || "all",
    };
    // Match exact live Firestore state for apparel/DTF: mirrorMode: "NONE" + legacy bleed: 3 (NO outputBleedMm)!
    if (productDoc.category_id === "tshirts") {
      for (const f of Object.values<any>(productDoc.customization_config?.faces || {})) {
        if (f?.printArea) {
          f.printArea.bleed = 3;
          f.printArea.mirrorMode = "NONE";
          f.printArea.mirrorHorizontal = false;
          f.printArea.mirrorByMethod = { DTF: "NONE", Sublimation: "NONE" };
        }
      }
      for (const g of Object.values<any>(productDoc.customization_config?.image_geometries || {})) {
        if (g?.printArea) {
          g.printArea.bleed = 3;
          g.printArea.mirrorMode = "NONE";
          g.printArea.mirrorHorizontal = false;
          g.printArea.mirrorByMethod = { DTF: "NONE", Sublimation: "NONE" };
        }
      }
    }
    if (productDoc.customization_config?.faces) {
      for (const f of Object.values<any>(productDoc.customization_config.faces)) {
        if (f?.printArea && f.printArea.printMethod === "DTF" && f.printArea.mirrorMode == null) {
          f.printArea.mirrorMode = "OUTPUT_HORIZONTAL";
        }
      }
    }
    db.store.set("products/" + p.id, productDoc);
    for (const v of p.variants) {
      const cloned = structuredClone(v);
      if (p.category_id === "hats") {
        cloned.sizes = { ...cloned.sizes, Standard: 12 };
      }
      if (p.category_id === "tshirts" && cloned.sizes) {
        cloned.sizes["8Y"] = 8;
        cloned.sizes["L"] = 10;
      }
      db.store.set(`products/${p.id}/variants/${v.id}`, cloned);
    }
  }
  for (const v of phoneFixture.variants) {
    db.store.set(
      `products/${v.calibration.productId}/calibrations/${v.activeCalibrationRevisionId}`,
      structuredClone(v.calibration),
    );
    db.store.set("phone_brands/" + v.brandId, {
      isActive: true,
      name_en: v.brandId,
      name_ar: v.brandId,
      name_tr: v.brandId,
    });
    db.store.set("phone_models/" + v.modelId, {
      isActive: true,
      brandId: v.brandId,
      name_en: "iPhone Model " + v.modelId,
      name_ar: "آيفون " + v.modelId,
      name_tr: "iPhone " + v.modelId,
    });
  }
  db.store.set("settings/pricing", {
    customization: {
      base_includes_first_face: true,
      face_prices: { front: 0, back: 35, left_shoulder: 20, right_shoulder: 20, collar: 15, other: 20 },
      placement_prices: DEFAULT_PRICING_CONFIG.customization.placement_prices,
      placement_rules: DEFAULT_PRICING_CONFIG.customization.placement_rules,
      extra_text_price: 0,
      custom_upload_image_price: 0,
    },
  });
  db.store.set("addresses/addr-1", {
    user_id: "buyer",
    label: "Home",
    full_name: "Buyer",
    phone: "+905551112233",
    full_address: "Istanbul, TR",
    lat: 41.0,
    lng: 29.0,
  });
}

async function buildStudioProductList(): Promise<Product[]> {
  const list: Product[] = [];
  for (const raw of catalog.products) {
    const p = db.store.get("products/" + raw.id);
    const variants: Product["variants"] = [];
    for (const rv of raw.variants) {
      const vDoc = db.store.get(`products/${raw.id}/variants/${rv.id}`);
      let ctx;
      try {
        ctx = await matchingProductContext(db as any, raw.id, rv.id, undefined, true);
      } catch {
        continue;
      }
      const sizes = ctx.phone
        ? { Standard: Number(vDoc.stock ?? vDoc.sizes?.Standard ?? 10) }
        : vDoc.sizes;
      const price = vDoc.price ?? p.base_price ?? null;
      const offerKeys = Object.fromEntries(
        await Promise.all(
          Object.entries(sizes).map(async ([sz, stk]) => [
            sz,
            await matchingOfferKey(price, Number(stk), sz),
          ]),
        ),
      );
      variants.push({
        docId: rv.id,
        color: vDoc.hex || vDoc.color_hex || vDoc.color,
        names: {
          ar: vDoc.colorName_ar || vDoc.color || "أبيض",
          tr: vDoc.colorName_tr || vDoc.color || "Beyaz",
          en: vDoc.colorName_en || vDoc.color || "White",
        },
        sizes,
        revision: ctx.revision,
        price,
        offerKeys,
        ...(ctx.phone
          ? {
              brandId: ctx.phone.brandId,
              modelId: ctx.phone.modelId,
              brand: { ar: ctx.phone.brandId, tr: ctx.phone.brandId, en: ctx.phone.brandId },
              model: {
                ar: "آيفون " + ctx.phone.modelId,
                tr: "iPhone " + ctx.phone.modelId,
                en: "iPhone " + ctx.phone.modelId,
              },
            }
          : {}),
        targets: ctx.targets.map(({ coordinates, ...tg }: any) => ({
          ...tg,
          missingDtfMirror: coordinates.printMethod === "DTF" && coordinates.mirror == null,
        })),
      });
    }
    list.push({
      id: raw.id,
      name_ar: p.name_ar || p.name_en || raw.id,
      name_tr: p.name_tr || p.name_en || raw.id,
      name_en: p.name_en || raw.id,
      category: p.category_id || p.category || "",
      audience: p.audience || "unisex",
      gender: p.gender || "unisex",
      age_group: p.age_group || "all",
      variants,
      variantCursor: null,
    });
  }
  return list;
}

const sharedRectLayer = {
  id: "shared-rect-1",
  type: "rect",
  originX: "center",
  originY: "center",
  left: 500,
  top: 500,
  width: 240,
  height: 240,
  scaleX: 1,
  scaleY: 1,
  fill: "#7c3aed",
};

const sharedTextLayer = {
  id: "shared-text-1",
  type: "textbox",
  originX: "center",
  originY: "center",
  left: 500,
  top: 660,
  width: 500,
  height: 45.2,
  fontSize: 40,
  fontFamily: "Cairo",
  fontWeight: "normal",
  text: "العائلة",
  fill: "#ffffff",
};

function makePiece(
  memberId: string,
  sel: Member,
  pieceId: string,
  personalization: Piece["personalization"] = { mode: "shared" },
): Piece {
  return {
    id: pieceId,
    memberId,
    productId: sel.productId,
    variantDocId: sel.variantDocId,
    size: sel.size,
    face: sel.face,
    placementId: sel.placementId,
    revision: sel.revision,
    geometryKey: sel.geometryKey,
    geometryFamily: sel.geometryFamily,
    offerKey: sel.offerKey,
    quantity: sel.quantity || 1,
    personalization,
  };
}

function makeTemplate(
  products: Product[],
  designMode: MatchingCollectionTemplate["designMode"] = "individual",
): MatchingCollectionTemplate {
  const shirt = products.find((p) => p.category === "tshirts")!;
  const hat = products.find((p) => p.category === "hats")!;
  const phone = products.find((p) => p.category === "phone_cases")!;
  const allowed = [shirt.id, hat.id, phone.id];
  return {
    ...emptyMatchingTemplate(),
    id: "tpl-hotfix-" + designMode,
    slug: "hotfix-set-" + designMode,
    isActive: true,
    publicationStatus: "published",
    designMode,
    allowedProductIds: allowed,
    suggestedRoles: [
      { id: "father", label: { ar: "الأب", tr: "Baba", en: "Father" }, required: true, repeatable: true, minQuantity: 1, maxQuantity: 4, productIds: allowed, defaultProductId: shirt.id },
      { id: "mother", label: { ar: "الأم", tr: "Anne", en: "Mother" }, required: false, repeatable: true, minQuantity: 0, maxQuantity: 4, productIds: allowed, defaultProductId: shirt.id },
      { id: "child", label: { ar: "الطفل", tr: "Çocuk", en: "Child" }, required: false, repeatable: true, minQuantity: 0, maxQuantity: 4, productIds: allowed, defaultProductId: shirt.id },
    ],
  };
}

test("MATCHING-03A4-HOTFIX-NEEDS-REVIEW API & Cart E2E Verification", async () => {
  seedDb();
  const studioSave = await route("src/app/api/matching-bundles/studio/route.ts", "studio");
  const addToCart = await route("src/app/api/matching-bundles/[id]/add-to-cart/route.ts", "addToCart");
  const checkout = await route("src/lib/server/checkout.ts", "checkout");

  const products = await buildStudioProductList();
  const shirt = products.find((p) => p.category === "tshirts")!;
  const hat = products.find((p) => p.category === "hats")!;
  const phone = products.find((p) => p.category === "phone_cases")!;

  const tplInd = makeTemplate(products, "individual");
  const tplShared = makeTemplate(products, "shared");
  db.store.set("matching_collection_templates/" + tplInd.id, tplInd);
  db.store.set("matching_collection_templates/" + tplShared.id, tplShared);

  // 1 & 6A. 1 member / 1 legacy T-shirt (with live bleed: 3 + mirrorMode: NONE!) -> PASSES add-to-cart (previously NEEDS_REVIEW 409!)
  {
    const m1 = chooseProduct(newMember("father", 1, "shared"), shirt, null);
    const ws1: Workspace = { version: 2, id: "hf-1-shirt", templateId: null, slug: "", title: "Single T-shirt", revision: 0, layers: [sharedRectLayer], members: [m1] };
    assert.equal((await studioSave.POST(req(ws1, "buyer"))).status, 200);
    const res1 = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-1"), { params: { id: ws1.id } });
    assert.equal(res1.status, 200, JSON.stringify(await res1.clone().json()));
    assert.equal((await res1.json()).itemCount, 1);
  }

  // 2 & 5. 1 member / 2 independent products (T-shirt bleed:3+mirrorMode:NONE + Hat + Personal text) -> PASSES
  {
    let m2 = newMember("father", 1, "individual");
    m2.personalName = "الأب";
    m2 = addPieceToMember(m2, makePiece(m2.id, chooseProduct(m2, shirt, tplInd), "hf2-p1", { mode: "independent", layers: [{ ...sharedRectLayer, id: "ind-1" }] }));
    m2 = addPieceToMember(m2, makePiece(m2.id, chooseProduct(m2, hat, tplInd), "hf2-p2", { mode: "text", values: {}, personalLayers: [{ ...sharedTextLayer, id: "personal-1", text: "أحمد" }] }));
    const ws2: Workspace = { version: 2, id: "hf-2-ind", templateId: tplInd.id, policy: "individual", slug: tplInd.slug, title: "Ind 2", revision: 0, layers: [], members: [m2] };
    assert.equal((await studioSave.POST(req(ws2, "buyer"))).status, 200);
    const res2 = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-2"), { params: { id: ws2.id } });
    assert.equal(res2.status, 200, JSON.stringify(await res2.clone().json()));
    assert.equal((await res2.json()).itemCount, 2);
  }

  // 3, 4, 5, 6B, 9, 11. Full owner 3-member / 7-piece mixed group + Pricing parity + Idempotency
  {
    const clearCart = Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/"));
    clearCart.forEach((k) => db.store.delete(k));

    let father = newMember("father", 1, "individual");
    father.personalName = "الأب";
    father = addPieceToMember(father, makePiece(father.id, chooseProduct(father, shirt, tplInd), "7-f-1", { mode: "shared" }));
    father = addPieceToMember(father, makePiece(father.id, chooseProduct(father, hat, tplInd), "7-f-2", { mode: "independent", layers: [{ ...sharedRectLayer, id: "f-hat" }] }));

    let mother = newMember("mother", 1, "shared");
    mother.personalName = "الأم";
    mother = addPieceToMember(mother, makePiece(mother.id, chooseProduct(mother, shirt, tplInd), "7-m-1", { mode: "text", values: { "shared-text-1": "الأم" } }));
    mother = addPieceToMember(mother, makePiece(mother.id, chooseProduct(mother, phone, tplInd), "7-m-2", { mode: "shared" }));

    let child = newMember("child", 1, "shared");
    child.personalName = "الطفل";
    const cShirt = chooseProduct(child, shirt, tplInd);
    child = addPieceToMember(child, makePiece(child.id, { ...cShirt, size: "8Y", offerKey: shirt.variants[0].offerKeys?.["8Y"] }, "7-c-1", { mode: "shared" }));
    child = addPieceToMember(child, makePiece(child.id, chooseProduct(child, hat, tplInd), "7-c-2", { mode: "shared" }));
    child = addPieceToMember(child, makePiece(child.id, chooseProduct(child, phone, tplInd), "7-c-3", { mode: "independent", layers: [{ ...sharedRectLayer, id: "c-phone", fill: "#10b981" }] }));

    const ws7: Workspace = { version: 2, id: "hf-3-7", templateId: tplInd.id, policy: "individual", slug: tplInd.slug, title: "Owner 7-Piece Group", revision: 0, layers: [sharedRectLayer, sharedTextLayer], members: [father, mother, child] };
    assert.equal((await studioSave.POST(req(ws7, "buyer"))).status, 200);

    const add1 = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-3-7"), { params: { id: ws7.id } });
    const b1 = await add1.json();
    assert.equal(add1.status, 200, JSON.stringify(b1));
    assert.equal(b1.itemCount, 7);

    // 11. Idempotent retry returns replay and keeps cart count 7
    const addReplay = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-3-7"), { params: { id: ws7.id } });
    assert.equal(addReplay.status, 200);
    assert.equal((await addReplay.json()).idempotentReplay, true);
    const cartRows = Array.from(db.store.entries()).filter(([k]) => k.startsWith("cart_items/")).map(([, v]) => v);
    assert.equal(cartRows.length, 7);

    // 9. Pricing parity: calculateCustomProductPrice vs server unit_price
    for (const member of ws7.members) {
      for (const piece of member.pieces!) {
        const prod = products.find((pr) => pr.id === piece.productId)!;
        const variant = prod.variants.find((vr) => vr.docId === piece.variantDocId)!;
        const art = pieceFinalArt(ws7.layers, piece);
        const expected = calculateCustomProductPrice({
          basePrice: variant.price!,
          facesData: { [piece.face]: { objects: art.map((o) => ({ ...o, assignedPlacementId: piece.placementId })) } },
          selectedPlacementIds: [piece.placementId],
          garmentType: prod.category,
          pricingConfig: DEFAULT_PRICING_CONFIG,
          locale: "ar",
        });
        const cartRow = cartRows.find((r) => r.bundle_item_id === piece.id)!;
        assert.equal(cartRow.unit_price, expected.totalPrice);
      }
    }

    // Multi-piece bundle checkout is enabled in 03A5
    const quoteRes = await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"), "quote");
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    assert.equal(quoteBody.lines?.length, 7);
  }

  // 7. Re-approval flow after genuine policy or calibration change
  {
    const clearCart = Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/"));
    clearCart.forEach((k) => db.store.delete(k));

    let f = newMember("father", 1, "individual");
    f = addPieceToMember(f, makePiece(f.id, chooseProduct(f, shirt, tplInd), "reapp-p1", { mode: "independent", layers: [sharedRectLayer] }));
    const wsRe: Workspace = { version: 2, id: "hf-reapprove", templateId: tplInd.id, policy: "individual", slug: tplInd.slug, title: "Reapprove", revision: 0, layers: [sharedRectLayer], members: [f] };
    assert.equal((await studioSave.POST(req(wsRe, "buyer"))).status, 200);

    // Template policy changes from individual -> shared -> server blocks add-to-cart with DESIGN_POLICY
    db.store.set("matching_collection_templates/" + tplInd.id, { ...tplInd, designMode: "shared" });
    const blocked = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-re1"), { params: { id: wsRe.id } });
    assert.equal(blocked.status, 409);
    assert.equal((await blocked.json()).error, "DESIGN_POLICY");

    // Reconcile policy & save revision 1 -> add-to-cart succeeds!
    const reconciled = reconcilePolicy({ ...wsRe, revision: 1 }, { ...tplInd, designMode: "shared" });
    assert.equal((await studioSave.POST(req(reconciled, "buyer"))).status, 200);
    const ok = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-re2"), { params: { id: wsRe.id } });
    assert.equal(ok.status, 200, JSON.stringify(await ok.clone().json()));
    db.store.set("matching_collection_templates/" + tplInd.id, tplInd);
  }

  // 8 & 10. Genuine invalid NEEDS_REVIEW cases STILL rejected atomically with line/member/piece/checkName metadata and 0 partial writes
  {
    const clearCart = Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/"));
    clearCart.forEach((k) => db.store.delete(k));

    // Case 8A: Shirt with explicit outputBleedMm = 2 (> 0) MUST still be rejected with NEEDS_REVIEW + checkName="output_bleed_unsupported" + piece context
    const shirtDoc = db.store.get("products/" + shirt.id);
    const shirtWithExplicitOutBleed = structuredClone(shirtDoc);
    shirtWithExplicitOutBleed.customization_config.faces.front.printArea.outputBleedMm = 2;
    for (const g of Object.values<any>(shirtWithExplicitOutBleed.customization_config.image_geometries || {})) {
      if (g.faceId === "front") g.printArea.outputBleedMm = 2;
    }
    db.store.set("products/" + shirt.id, shirtWithExplicitOutBleed);
    const prodsWithBadShirt = await buildStudioProductList();
    const badShirt = prodsWithBadShirt.find((p) => p.id === shirt.id)!;

    let mBad = newMember("father", 1, "shared");
    mBad.personalName = "الأب";
    mBad = addPieceToMember(mBad, makePiece(mBad.id, chooseProduct({ ...mBad, size: "" }, hat, null), "good-hat", { mode: "shared" }));
    mBad = addPieceToMember(mBad, makePiece(mBad.id, chooseProduct({ ...mBad, productId: "", variantDocId: "", size: "", face: "", placementId: "", revision: "" }, badShirt, null), "bad-shirt-outbleed", { mode: "shared" }));
    const wsBad: Workspace = { version: 2, id: "hf-bad-bleed", templateId: null, slug: "", title: "Atomic Reject", revision: 0, layers: [sharedRectLayer], members: [mBad] };
    assert.equal((await studioSave.POST(req(wsBad, "buyer"))).status, 200);

    const failRes = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-fail-atomic"), { params: { id: wsBad.id } });
    const failBody = await failRes.json();
    assert.equal(failRes.status, 409);
    assert.equal(failBody.error, "NEEDS_REVIEW");
    assert.equal(failBody.checkName, "output_bleed_unsupported");
    assert.equal(failBody.memberId, mBad.id);
    assert.equal(failBody.pieceId, "bad-shirt-outbleed");
    assert.equal(failBody.productId, shirt.id);
    assert.equal(failBody.line, "1");

    // 10. Zero partial cart writes & bundle status rolled back to "draft"
    assert.equal(Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length, 0);
    assert.equal(db.store.get("matching_bundle_drafts/" + wsBad.id).status, "draft");

    // Restore original shirt and verify Hat with legacy bleed > 0 also stays rejected with NEEDS_REVIEW
    db.store.set("products/" + shirt.id, shirtDoc);
    const hatDoc = db.store.get("products/" + hat.id);
    const hatBadBleed = structuredClone(hatDoc);
    hatBadBleed.customization_config.faces.front.printArea.bleed = 3;
    for (const g of Object.values<any>(hatBadBleed.customization_config.image_geometries || {})) {
      if (g.faceId === "front" && g.printArea) g.printArea.bleed = 3;
    }
    for (const im of hatBadBleed.images || []) {
      if (im.face === "front" && im.printArea) im.printArea.bleed = 3;
    }
    db.store.set("products/" + hat.id, hatBadBleed);
    const prodsWithBadHat = await buildStudioProductList();
    const badHat = prodsWithBadHat.find((p) => p.id === hat.id)!;

    let mHatBad = newMember("mother", 1, "shared");
    mHatBad.personalName = "الأم";
    mHatBad = addPieceToMember(mHatBad, makePiece(mHatBad.id, chooseProduct(mHatBad, badHat, null), "bad-hat-bleed", { mode: "shared" }));
    const wsHatBad: Workspace = { version: 2, id: "hf-bad-hat", templateId: null, slug: "", title: "Bad Hat", revision: 0, layers: [sharedRectLayer], members: [mHatBad] };
    assert.equal((await studioSave.POST(req(wsHatBad, "buyer"))).status, 200);
    const failHatRes = await addToCart.POST(req({ locale: "ar" }, "buyer"), { params: { id: wsHatBad.id } });
    const failHatBody = await failHatRes.json();
    assert.equal(failHatRes.status, 409);
    assert.equal(failHatBody.error, "NEEDS_REVIEW");
    assert.equal(failHatBody.checkName, "output_bleed_unsupported");
    assert.equal(failHatBody.pieceId, "bad-hat-bleed");
    db.store.set("products/" + hat.id, hatDoc);
  }
});
