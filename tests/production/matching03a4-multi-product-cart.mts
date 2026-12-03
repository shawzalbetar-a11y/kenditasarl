import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  emptyMatchingTemplate,
  digest,
  validateMatchingRoles,
  aggregateMatchingQuantities,
  type MatchingCollectionTemplate,
} from "../../src/lib/matchingCollections";
import { matchingProductContext, matchingOfferKey } from "../../src/lib/server/matchingProducts";
import {
  newMember,
  newPiece,
  addPieceToMember,
  chooseProduct,
  selectionIssue,
  pieceFinalArt,
  reconcilePolicy,
  type Member,
  type Workspace,
  type Product,
} from "../../src/lib/matchingStudio";
import {
  groupCartItems,
  canRemoveBundlePiece,
  canChangeBundlePieceQuantity,
  hasMultiProductMemberInCart,
  getCartSkuDemand,
} from "../../src/lib/matchingCart";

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
  const out = path.resolve("scratch/matching03a4/" + name + ".cjs");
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

// Load real catalog & phone case fixtures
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
    if (productDoc.customization_config?.faces) {
      for (const f of Object.values<any>(productDoc.customization_config.faces)) {
        if (f?.printArea && f.printArea.printMethod === "DTF" && f.printArea.mirrorMode == null) {
          f.printArea.mirrorMode = "OUTPUT_HORIZONTAL";
        }
      }
    }
    if (productDoc.customization_config?.image_geometries) {
      for (const g of Object.values<any>(productDoc.customization_config.image_geometries)) {
        if (g?.printArea && g.printArea.printMethod === "DTF" && g.printArea.mirrorMode == null) {
          g.printArea.mirrorMode = "OUTPUT_HORIZONTAL";
        }
      }
    }
    db.store.set("products/" + p.id, productDoc);
    for (const v of p.variants) {
      const cloned = structuredClone(v);
      // Ensure hat has available Standard stock and shirt has a child size in memory for multi-product tests
      if (p.category_id === "hats" && cloned.sizes?.Standard === 0) {
        cloned.sizes.Standard = 6;
      }
      if (p.category_id === "tshirts" && cloned.sizes && !cloned.sizes["8Y"]) {
        cloned.sizes["8Y"] = 5;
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
      face_prices: { front: 50, back: 50 },
      placement_rules: { include_first_placement_free: true },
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

function makePieceFromSelection(memberId: string, sel: Member, pieceId: string) {
  return {
    ...newPiece(memberId),
    id: pieceId,
    productId: sel.productId,
    variantDocId: sel.variantDocId,
    size: sel.size,
    face: sel.face,
    placementId: sel.placementId,
    revision: sel.revision,
    geometryKey: sel.geometryKey,
    geometryFamily: sel.geometryFamily,
    offerKey: sel.offerKey,
    quantity: sel.quantity,
    personalization: sel.personalization,
  };
}

const sharedRectLayer = {
  id: "shared-rect-1",
  type: "rect",
  left: 350,
  top: 350,
  width: 300,
  height: 300,
  fill: "#6d28d9",
  strokeWidth: 0,
};

const sharedTextLayer = {
  id: "shared-text-1",
  type: "textbox",
  left: 500,
  top: 500,
  width: 400,
  height: 60,
  originX: "center",
  originY: "center",
  text: "FAMILY",
  fontSize: 44,
  fontFamily: "Cairo",
  fill: "#111827",
};

test("MATCHING-03A4 Multi-Product Group Cart Integration", async (t) => {
  seedDb();
  const studioProducts = await buildStudioProductList();
  const shirt = studioProducts.find((p) => p.category === "tshirts")!;
  const hat = studioProducts.find((p) => p.category === "hats")!;
  const phone = studioProducts.find((p) => p.category === "phone_cases")!;

  const template: MatchingCollectionTemplate = {
    ...(emptyMatchingTemplate() as any),
    id: "tpl-family",
    slug: "family-multi",
    title: { ar: "عائلتنا بتصميم واحد", tr: "Ailemiz Tek Tasarım", en: "Family Matching" },
    description: { ar: "وصف", tr: "Açıklama", en: "Description" },
    coverImageUrl: "https://example.com/cover.jpg",
    collectionType: "family",
    publicationStatus: "published",
    isActive: true,
    designMode: "individual",
    allowedProductIds: [shirt.id, hat.id, phone.id],
    suggestedRoles: [
      {
        id: "father",
        label: { ar: "الأب", tr: "Baba", en: "Father" },
        gender: "male",
        ageGroup: "adult",
        required: true,
        repeatable: false,
        minQuantity: 1,
        maxQuantity: 1,
        productIds: [shirt.id, hat.id, phone.id],
      },
      {
        id: "mother",
        label: { ar: "الأم", tr: "Anne", en: "Mother" },
        gender: "female",
        ageGroup: "adult",
        required: true,
        repeatable: false,
        minQuantity: 1,
        maxQuantity: 1,
        productIds: [shirt.id, hat.id, phone.id],
      },
      {
        id: "child",
        label: { ar: "الطفل", tr: "Çocuk", en: "Child" },
        ageGroup: "child",
        required: false,
        repeatable: true,
        minQuantity: 0,
        maxQuantity: 4,
        productIds: [shirt.id, hat.id, phone.id],
      },
    ],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
  db.store.set("matching_collection_templates/" + template.id, template);

  const studioSave = await route("src/app/api/matching-bundles/studio/route.ts", "studio-save");
  const addToCart = await route(
    "src/app/api/matching-bundles/[id]/add-to-cart/route.ts",
    "add-to-cart",
  );
  const checkout = await route("src/lib/server/checkout.ts", "checkout");

  await t.test("Hat Standard one-size auto-selects when switching from T-shirt size L, and reports stockChanged when 0", async () => {
    const m = chooseProduct(newMember("father", 1, "individual"), shirt, template);
    const withL: Member = { ...m, size: "L" };
    const switchedToHat = chooseProduct(withL, hat, template);
    assert.equal(switchedToHat.productId, hat.id);
    assert.equal(switchedToHat.size, "Standard");
    assert.equal(selectionIssue(switchedToHat, studioProducts, template), "");

    // Simulate 0 stock hat
    const zeroHat: Product = {
      ...hat,
      variants: hat.variants.map((v) => ({ ...v, sizes: { Standard: 0 } })),
    };
    const zeroSelected = chooseProduct(withL, zeroHat, template);
    assert.equal(zeroSelected.size, "Standard");
    assert.equal(selectionIssue(zeroSelected, [shirt, zeroHat, phone], template), "stockChanged");
  });

  await t.test("3 members with 7 products, independent designs, personal text, hat Standard, phone V2 geometry, atomic add & idempotency", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);

    // Father: T-shirt (L, shared), Hat (Standard, independent), Phone Case (shared)
    let father = newMember("father", 1, "shared");
    father.personalName = "أحمد";
    const fShirt = chooseProduct(father, shirt, template);
    const fHat = chooseProduct({ ...father, size: "L" }, hat, template);
    const fPhone = chooseProduct(father, phone, template);
    const fatherP1 = makePieceFromSelection(father.id, { ...fShirt, size: "L" }, "p-f-shirt");
    const fatherP2 = {
      ...makePieceFromSelection(father.id, fHat, "p-f-hat"),
      personalization: {
        mode: "independent" as const,
        layers: [{ ...sharedRectLayer, id: "hat-indep-1", fill: "#ec4899" }],
      },
    };
    const fatherP3 = makePieceFromSelection(father.id, fPhone, "p-f-phone");
    father = addPieceToMember(father, fatherP1);
    father = addPieceToMember(father, fatherP2);
    father = addPieceToMember(father, fatherP3);

    // Mother: T-shirt (S, personal text), Phone Case (independent)
    let mother = newMember("mother", 1, "shared");
    mother.personalName = "سارة";
    const mShirt = chooseProduct(mother, shirt, template);
    const mPhone = chooseProduct(mother, phone, template);
    const motherP1 = {
      ...makePieceFromSelection(
        mother.id,
        { ...mShirt, size: "S", offerKey: shirt.variants[0].offerKeys?.["S"] },
        "p-m-shirt",
      ),
      personalization: {
        mode: "text" as const,
        values: { "shared-text-1": "سارة" },
      },
    };
    const motherP2 = {
      ...makePieceFromSelection(mother.id, mPhone, "p-m-phone"),
      personalization: {
        mode: "independent" as const,
        layers: [{ ...sharedRectLayer, id: "phone-indep-2", fill: "#10b981" }],
      },
    };
    mother = addPieceToMember(mother, motherP1);
    mother = addPieceToMember(mother, motherP2);

    // Child: T-shirt (8Y, shared), Hat (Standard, personal text)
    let child = newMember("child", 1, "shared");
    child.personalName = "عمر";
    const cShirt = chooseProduct(child, shirt, template);
    const cHat = chooseProduct(child, hat, template);
    const childP1 = makePieceFromSelection(
      child.id,
      { ...cShirt, size: "8Y", offerKey: shirt.variants[0].offerKeys?.["8Y"] },
      "p-c-shirt",
    );
    const childP2 = {
      ...makePieceFromSelection(child.id, cHat, "p-c-hat"),
      personalization: {
        mode: "text" as const,
        values: { "shared-text-1": "عمر" },
      },
    };
    child = addPieceToMember(child, childP1);
    child = addPieceToMember(child, childP2);

    const workspace: Workspace = {
      version: 2,
      id: "bundle-3m-7p",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "عائلتنا بتصميم واحد",
      revision: 0,
      layers: [sharedRectLayer, sharedTextLayer],
      members: [father, mother, child],
    };

    // Role validation & quantity aggregation
    validateMatchingRoles(template, workspace.members);
    const totals = aggregateMatchingQuantities(workspace.members);
    assert.equal(totals.get(JSON.stringify([shirt.id, shirt.variants[0].docId, "L"])), 1);
    assert.equal(totals.get(JSON.stringify([shirt.id, shirt.variants[0].docId, "8Y"])), 1);
    assert.equal(totals.get(JSON.stringify([hat.id, hat.variants[0].docId, "Standard"])), 2);

    // Save studio draft
    const saveRes = await studioSave.POST(req(workspace, "buyer"));
    assert.equal(saveRes.status, 200, JSON.stringify(await saveRes.clone().json()));
    const savedBody = await saveRes.json();
    assert.equal(savedBody.revision, 1);
    assert.equal(db.store.get("matching_bundle_drafts/bundle-3m-7p").pieceCount, 7);

    const stocksBefore = JSON.stringify(
      Array.from(db.store.entries()).filter(([k]) => k.includes("/variants/")),
    );

    // Add to cart atomically
    const cartRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer", "idem-3m-7p"),
      { params: { id: "bundle-3m-7p" } },
    );
    const cartBody = await cartRes.json();
    assert.equal(cartRes.status, 200, JSON.stringify(cartBody));
    assert.equal(cartBody.ok, true);
    assert.equal(cartBody.itemCount, 7);
    assert.equal(cartBody.cartItemIds.length, 7);

    // Verify zero early stock deduction
    const stocksAfter = JSON.stringify(
      Array.from(db.store.entries()).filter(([k]) => k.includes("/variants/")),
    );
    assert.equal(stocksAfter, stocksBefore);

    // Verify 7 independent cart items + 7 independent designs
    const cartItems = Array.from(db.store.entries())
      .filter(([k]) => k.startsWith("cart_items/"))
      .map(([k, v]) => ({ id: k.split("/")[1], ...v }));
    assert.equal(cartItems.length, 7);

    const hatDesign = db.store.get("designs/bundle_bundle-3m-7p_p-f-hat");
    assert.ok(hatDesign);
    assert.equal(hatDesign.personalization_mode, "independent");
    assert.ok(hatDesign.canvas_json.includes("#ec4899"));

    const mShirtDesign = db.store.get("designs/bundle_bundle-3m-7p_p-m-shirt");
    const cHatDesign = db.store.get("designs/bundle_bundle-3m-7p_p-c-hat");
    assert.equal(mShirtDesign.personalized_values["shared-text-1"], "سارة");
    assert.equal(cHatDesign.personalized_values["shared-text-1"], "عمر");

    const fPhoneCart = cartItems.find((i) => i.bundle_item_id === "p-f-phone");
    assert.ok(fPhoneCart);
    assert.equal(fPhoneCart.product_family, "phone_case");
    assert.ok(fPhoneCart.print_mask_id);
    assert.ok(fPhoneCart.calibration_revision);

    // Group cart UI structure
    const grouped = groupCartItems(cartItems);
    assert.equal(grouped.groups.length, 1);
    assert.equal(grouped.standalone.length, 0);
    const grp = grouped.groups[0];
    assert.equal(grp.memberCount, 3);
    assert.equal(grp.pieceCount, 7);
    assert.equal(grp.totalQuantity, 7);
    assert.equal(grp.hasMultiProductMember, true);
    assert.equal(grp.members[0].pieces.length, 3);
    assert.equal(grp.members[1].pieces.length, 2);
    assert.equal(grp.members[2].pieces.length, 2);

    // Mandatory role guards in cart
    const remFatherShirt = canRemoveBundlePiece(grp.items, grp.members[0].pieces[0], template);
    assert.equal(remFatherShirt.allowed, true); // Father still has 2 other products
    const remMotherShirt = canRemoveBundlePiece(
      [grp.members[1].pieces[0]],
      grp.members[1].pieces[0],
      template,
    );
    assert.equal(remMotherShirt.allowed, false);
    assert.equal(remMotherShirt.reason, "roleRequired");

    // Duplicate add-to-cart idempotent replay
    const replayRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer", "idem-3m-7p"),
      { params: { id: "bundle-3m-7p" } },
    );
    const replayBody = await replayRes.json();
    assert.equal(replayRes.status, 200);
    assert.equal(replayBody.idempotentReplay, true);
    assert.equal(
      Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length,
      7,
    );

    // Multi-piece bundle checkout is enabled in 03A5
    assert.equal(hasMultiProductMemberInCart(cartItems), true);
    const quoteRes = await checkout.checkoutRequest(
      req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"),
      "quote",
    );
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    assert.equal(quoteBody.lines?.length, 7);
    assert.ok(quoteBody.quote_id);
  });

  await t.test("Two identical products (same SKU) with independent designs are never merged and aggregate stock rejects overflow atomically", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);

    // Shirt S has stock 2 in live-catalog.json. Add 2 identical shirts S on Father (1+1=2 OK), then 1 more on Mother (total 3 > 2 -> fail!).
    let father = newMember("father", 1, "shared");
    father.personalName = "Father";
    const fSel = chooseProduct(father, shirt, template);
    const sOfferKey = shirt.variants[0].offerKeys?.["S"];
    father = addPieceToMember(father, {
      ...makePieceFromSelection(father.id, { ...fSel, size: "S", offerKey: sOfferKey }, "p-same-1"),
      personalization: {
        mode: "independent",
        layers: [{ ...sharedRectLayer, id: "ind-1", fill: "#111111" }],
      },
    });
    father = addPieceToMember(father, {
      ...makePieceFromSelection(father.id, { ...fSel, size: "S", offerKey: sOfferKey }, "p-same-2"),
      personalization: {
        mode: "independent",
        layers: [{ ...sharedRectLayer, id: "ind-2", fill: "#eeeeee" }],
      },
    });

    let mother = newMember("mother", 1, "shared");
    mother.personalName = "Mother";
    const mSel = chooseProduct(mother, shirt, template);
    mother = addPieceToMember(
      mother,
      makePieceFromSelection(mother.id, { ...mSel, size: "S", offerKey: sOfferKey }, "p-m-ok"),
    );

    const okWorkspace: Workspace = {
      version: 2,
      id: "bundle-identical-2",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "Same SKU Test",
      revision: 0,
      layers: [sharedRectLayer],
      members: [father, mother],
    };
    // Mother uses M so total S = 2 (within stock 2)
    mother.pieces![0].size = "M";
    mother.pieces![0].offerKey = shirt.variants[0].offerKeys?.["M"];
    mother.size = "M";

    assert.equal((await studioSave.POST(req(okWorkspace, "buyer"))).status, 200);
    const resOk = await addToCart.POST(
      req({ locale: "en" }, "buyer", "idem-identical"),
      { params: { id: "bundle-identical-2" } },
    );
    assert.equal(resOk.status, 200, JSON.stringify(await resOk.clone().json()));
    const cartList = Array.from(db.store.entries())
      .filter(([k]) => k.startsWith("cart_items/"))
      .map(([k, v]) => ({ id: k.split("/")[1], ...v }));
    assert.equal(cartList.length, 3);
    const d1 = db.store.get("designs/bundle_bundle-identical-2_p-same-1");
    const d2 = db.store.get("designs/bundle_bundle-identical-2_p-same-2");
    assert.ok(d1.canvas_json.includes("#111111"));
    assert.ok(d2.canvas_json.includes("#eeeeee"));

    // Now test aggregate stock overflow inside the same bundle (Father S:1 + S:1 + Mother S:1 = 3 > stock 2)
    let f2 = newMember("father", 1, "shared");
    f2.personalName = "Overflow Father";
    const f2Sel = chooseProduct(f2, shirt, template);
    f2 = addPieceToMember(
      f2,
      makePieceFromSelection(f2.id, { ...f2Sel, size: "S", offerKey: sOfferKey, quantity: 1 }, "p-ov-f1"),
    );
    f2 = addPieceToMember(
      f2,
      makePieceFromSelection(f2.id, { ...f2Sel, size: "S", offerKey: sOfferKey, quantity: 1 }, "p-ov-f2"),
    );
    let m2 = newMember("mother", 1, "shared");
    m2.personalName = "Overflow Mother";
    m2 = addPieceToMember(
      m2,
      makePieceFromSelection(m2.id, { ...chooseProduct(m2, shirt, template), size: "S", offerKey: sOfferKey, quantity: 1 }, "p-ov-m"),
    );
    const ovWorkspace: Workspace = {
      version: 2,
      id: "bundle-overflow",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "Overflow Test",
      revision: 0,
      layers: [sharedRectLayer],
      members: [f2, m2],
    };
    assert.equal((await studioSave.POST(req(ovWorkspace, "buyer"))).status, 200);
    const ovRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer", "idem-ov"),
      { params: { id: "bundle-overflow" } },
    );
    assert.equal(ovRes.status, 409);
    assert.equal((await ovRes.json()).error, "OUT_OF_STOCK");
    // No partial writes: cart still has exact 3 items and draft reverted to draft
    assert.equal(
      Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length,
      3,
    );
    assert.equal(db.store.get("matching_bundle_drafts/bundle-overflow").status, "draft");
  });

  await t.test("Out-of-stock piece fails atomically with member & product context, and price/policy changes reject cleanly", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);

    let father = newMember("father", 1, "shared");
    father.personalName = "الأب";
    father = addPieceToMember(
      father,
      makePieceFromSelection(father.id, { ...chooseProduct(father, shirt, template), size: "L" }, "p-f1"),
    );
    let mother = newMember("mother", 1, "shared");
    mother.personalName = "الأم";
    mother = addPieceToMember(
      mother,
      makePieceFromSelection(mother.id, { ...chooseProduct(mother, hat, template), quantity: 1 }, "p-m1"),
    );
    const ws: Workspace = {
      version: 2,
      id: "bundle-oos",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "OOS Bundle",
      revision: 0,
      layers: [sharedRectLayer],
      members: [father, mother],
    };
    assert.equal((await studioSave.POST(req(ws, "buyer"))).status, 200);
    // Drop hat stock to 0 before conversion to trigger OUT_OF_STOCK cleanly
    const hatVarPath = `products/${hat.id}/variants/${hat.variants[0].docId}`;
    const prevHatVar = db.store.get(hatVarPath);
    db.store.set(hatVarPath, { ...prevHatVar, sizes: { Standard: 0 } });
    const oosRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer"),
      { params: { id: "bundle-oos" } },
    );
    const oosBody = await oosRes.json();
    assert.equal(oosRes.status, 409);
    assert.equal(oosBody.error, "OUT_OF_STOCK");
    assert.equal(oosBody.memberLabel, "الأم");
    assert.equal(oosBody.pieceId, "p-m1");
    assert.equal(
      Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length,
      0,
    );
    assert.equal(db.store.get("matching_bundle_drafts/bundle-oos").status, "draft");
    db.store.set(hatVarPath, prevHatVar);

    // Concurrent conversion rejection (CONVERSION_IN_PROGRESS)
    db.store.set("matching_bundle_drafts/bundle-oos", {
      ...db.store.get("matching_bundle_drafts/bundle-oos"),
      status: "converting",
    });
    const busyRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer"),
      { params: { id: "bundle-oos" } },
    );
    assert.equal(busyRes.status, 409);
    assert.equal((await busyRes.json()).error, "CONVERSION_IN_PROGRESS");

    // Price change rejection (note: strip offerKey on mother when testing PRICE_CHANGED cleanly)
    const priceWs: Workspace = {
      ...ws,
      id: "bundle-price",
      members: [
        father,
        {
          ...mother,
          pieces: [{ ...mother.pieces![0], quantity: 1, offerKey: "0".repeat(64) }],
          quantity: 1,
        },
      ],
    };
    assert.equal((await studioSave.POST(req(priceWs, "buyer"))).status, 200);
    const priceRes = await addToCart.POST(
      req({ locale: "en" }, "buyer"),
      { params: { id: "bundle-price" } },
    );
    assert.equal(priceRes.status, 409);
    assert.equal((await priceRes.json()).error, "PRICE_CHANGED");

    // Policy change rejection
    db.store.set("matching_collection_templates/" + template.id, {
      ...template,
      designMode: "shared",
    });
    const polRes = await addToCart.POST(
      req({ locale: "en" }, "buyer"),
      { params: { id: "bundle-price" } },
    );
    assert.equal(polRes.status, 409);
    assert.equal((await polRes.json()).error, "DESIGN_POLICY");
    const reconciled = reconcilePolicy(priceWs, { ...template, designMode: "shared" });
    assert.equal(reconciled.policy, "shared");
  });

  await t.test("Legacy single-product draft backward compatibility passes cart and checkout unaffected", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);
    const legacyFather = chooseProduct(newMember("father", 1, "shared"), shirt, template);
    const legacyMother = chooseProduct(newMember("mother", 1, "shared"), shirt, template);
    assert.equal(legacyFather.pieces, undefined);
    const legacyWs: Workspace = {
      version: 2,
      id: "bundle-legacy-1",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "Legacy Single-Piece Group",
      revision: 0,
      layers: [sharedRectLayer],
      members: [legacyFather, legacyMother],
    };
    assert.equal((await studioSave.POST(req(legacyWs, "buyer"))).status, 200);
    const legCart = await addToCart.POST(
      req({ locale: "en" }, "buyer", "idem-legacy"),
      { params: { id: "bundle-legacy-1" } },
    );
    assert.equal(legCart.status, 200, JSON.stringify(await legCart.clone().json()));
    assert.ok(db.store.has(`designs/bundle_bundle-legacy-1_${legacyFather.id}`));
    assert.ok(db.store.has(`designs/bundle_bundle-legacy-1_${legacyMother.id}`));

    // Single-piece-per-member bundle passes checkout quote & confirm
    const quoteRes = await checkout.checkoutRequest(
      req({ address_id: "addr-1", method: "shipping", locale: "en" }, "buyer"),
      "quote",
    );
    assert.equal(quoteRes.status, 200, JSON.stringify(await quoteRes.clone().json()));
    const qBody = await quoteRes.json();
    const confirmRes = await checkout.checkoutRequest(
      req({ quote_id: qBody.quote_id, key: "legacy_confirm_key_123456", accepted: true, design_approved: true, design_approval_fingerprint: qBody.design_approval_fingerprint, design_approval_version: qBody.design_approval_version }, "buyer"),
      "confirm",
    );
    assert.equal(confirmRes.status, 200);
    assert.ok((await confirmRes.json()).order_id);
  });

  await t.test("Standalone cart item & checkout still succeed cleanly alongside cart grouping & locale key parity", async () => {
    seedDb();
    const cartRes = await checkout.checkoutRequest(
      req(
        {
          lines: [
            {
              product_id: shirt.id,
              variant_id: `${shirt.variants[0].color}_L`,
              variant_doc_id: shirt.variants[0].docId,
              color: shirt.variants[0].color,
              size: "L",
              quantity: 1,
              design_type: "blank",
              locale: "en",
            },
          ],
        },
        "buyer",
      ),
      "add",
    );
    assert.equal(cartRes.status, 200);
    const quoteRes = await checkout.checkoutRequest(
      req({ address_id: "addr-1", method: "shipping", locale: "en" }, "buyer"),
      "quote",
    );
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    const confirmRes = await checkout.checkoutRequest(
      req({ quote_id: quoteBody.quote_id, key: "confirm_key_1234567890", accepted: true }, "buyer"),
      "confirm",
    );
    assert.equal(confirmRes.status, 200);
    assert.ok((await confirmRes.json()).order_id);

    // SKU demand helper across standalone + bundle items
    assert.equal(
      getCartSkuDemand(
        [
          { id: "1", product_id: shirt.id, variant_doc_id: shirt.variants[0].docId, size: "L", quantity: 2, unit_price: 100 },
          { id: "2", product_id: shirt.id, variant_doc_id: shirt.variants[0].docId, size: "L", quantity: 3, unit_price: 100, bundle_id: "b1" },
        ],
        shirt.id,
        shirt.variants[0].docId,
        "L",
      ),
      5,
    );

    // Locale key parity & Turkish POD terminology check
    const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
    const tr = JSON.parse(fs.readFileSync("messages/tr.json", "utf8"));
    const en = JSON.parse(fs.readFileSync("messages/en.json", "utf8"));
    for (const ns of ["Cart", "Checkout", "MatchingStudio"]) {
      assert.deepEqual(Object.keys(ar[ns]).sort(), Object.keys(en[ns]).sort(), `AR/EN mismatch in ${ns}`);
      assert.deepEqual(Object.keys(tr[ns]).sort(), Object.keys(en[ns]).sort(), `TR/EN mismatch in ${ns}`);
    }
    assert.equal(JSON.stringify(tr.Cart).includes("Konum"), false);
    assert.equal(JSON.stringify(tr.MatchingStudio).includes("Konum"), false);
  });

  await t.test("MATCHING-03A4-FIX: No legacy cart alert guard in MatchingStudio & owner scenario (Father 2 + Mother 2 + Child 3 = 7) reaches cart", async () => {
    const studioSrc = fs.readFileSync("src/components/matching/MatchingStudio.tsx", "utf8");
    const workspaceSrc = fs.readFileSync("src/components/matching/useWorkspace.ts", "utf8");

    // 1. Ensure legacy 03A3 alert guard & stray characters are completely gone
    assert.equal(/\balert\s*\(/.test(studioSrc), false, "MatchingStudio must not call window.alert/alert()");
    assert.equal(studioSrc.includes("hasMultiPieceMember"), false, "Legacy hasMultiPieceMember cart block must be removed");
    assert.equal(studioSrc.includes("单品"), false, "Stray non-localized characters must not exist");
    assert.equal(studioSrc.includes('setPanel("review")'), true);
    assert.equal(studioSrc.includes("store.save(true)"), true);
    assert.equal(studioSrc.includes("pieceFinalArt(s.layers, piece)"), true);
    assert.equal(workspaceSrc.includes("/add-to-cart"), true);

    // 2. Owner manual scenario: Father (2) + Mother (2) + Child (3) = 3 members, 7 products
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);

    let father = newMember("father", 1, "shared");
    father.personalName = "الأب";
    const fShirt = chooseProduct(father, shirt, template);
    const fHat = chooseProduct(father, hat, template);
    father = addPieceToMember(
      father,
      makePieceFromSelection(father.id, { ...fShirt, size: "L" }, "own-f-1"),
    );
    father = addPieceToMember(father, {
      ...makePieceFromSelection(father.id, fHat, "own-f-2"),
      personalization: {
        mode: "independent",
        layers: [{ ...sharedRectLayer, id: "own-f-hat-art", fill: "#f97316" }],
      },
    });

    let mother = newMember("mother", 1, "shared");
    mother.personalName = "الأم";
    const mShirt = chooseProduct(mother, shirt, template);
    const mPhone = chooseProduct(mother, phone, template);
    mother = addPieceToMember(mother, {
      ...makePieceFromSelection(
        mother.id,
        { ...mShirt, size: "S", offerKey: shirt.variants[0].offerKeys?.["S"] },
        "own-m-1",
      ),
      personalization: {
        mode: "text",
        values: { "shared-text-1": "الأم" },
      },
    });
    mother = addPieceToMember(
      mother,
      makePieceFromSelection(mother.id, mPhone, "own-m-2"),
    );

    let child = newMember("child", 1, "shared");
    child.personalName = "الطفل";
    const cShirt = chooseProduct(child, shirt, template);
    const cHat = chooseProduct(child, hat, template);
    const cPhone = chooseProduct(child, phone, template);
    child = addPieceToMember(
      child,
      makePieceFromSelection(
        child.id,
        { ...cShirt, size: "8Y", offerKey: shirt.variants[0].offerKeys?.["8Y"] },
        "own-c-1",
      ),
    );
    child = addPieceToMember(child, {
      ...makePieceFromSelection(child.id, cHat, "own-c-2"),
      personalization: {
        mode: "text",
        values: { "shared-text-1": "الطفل" },
      },
    });
    child = addPieceToMember(child, {
      ...makePieceFromSelection(child.id, cPhone, "own-c-3"),
      personalization: {
        mode: "independent",
        layers: [{ ...sharedRectLayer, id: "own-c-phone-art", fill: "#0ea5e9" }],
      },
    });

    const ownerWs: Workspace = {
      version: 2,
      id: "bundle-owner-2-2-3",
      templateId: template.id,
      policy: "individual",
      slug: template.slug,
      title: "مجموعة العائلة",
      revision: 0,
      layers: [sharedRectLayer, sharedTextLayer],
      members: [father, mother, child],
    };

    const saveRes = await studioSave.POST(req(ownerWs, "buyer"));
    assert.equal(saveRes.status, 200, JSON.stringify(await saveRes.clone().json()));
    const cartRes = await addToCart.POST(
      req({ locale: "ar" }, "buyer", "owner-idem-2-2-3"),
      { params: { id: ownerWs.id } },
    );
    const cartBody = await cartRes.json();
    assert.equal(cartRes.status, 200, JSON.stringify(cartBody));
    assert.equal(cartBody.itemCount, 7);

    const cartItems = Array.from(db.store.entries())
      .filter(([k]) => k.startsWith("cart_items/"))
      .map(([k, v]) => ({ id: k.split("/")[1], ...v }));
    assert.equal(cartItems.length, 7);

    const grouped = groupCartItems(cartItems);
    assert.equal(grouped.groups.length, 1);
    assert.equal(grouped.groups[0].memberCount, 3);
    assert.equal(grouped.groups[0].pieceCount, 7);
    assert.deepEqual(
      grouped.groups[0].members.map((m) => [m.label, m.pieces.length]),
      [
        ["الأب", 2],
        ["الأم", 2],
        ["الطفل", 3],
      ],
    );

    // Multi-piece bundle checkout succeeds in 03A5
    const quoteRes = await checkout.checkoutRequest(
      req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"),
      "quote",
    );
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    assert.equal(quoteBody.lines?.length, 7);
  });
});
