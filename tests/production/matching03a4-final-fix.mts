import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  emptyMatchingTemplate,
  validateMatchingRoles,
  aggregateMatchingQuantities,
  type MatchingCollectionTemplate,
} from "../../src/lib/matchingCollections";
import { matchingProductContext, matchingOfferKey } from "../../src/lib/server/matchingProducts";
import {
  newMember,
  newPiece,
  defaultNewPiecePersonalization,
  duplicateMember,
  hasDuplicatePieceIds,
  roleMemberCount,
  evaluatePieceReadiness,
  resolvePieceDiagnostics,
  addPieceToMember,
  chooseProduct,
  canAdd,
  canRemove,
  memberPieces,
  pieceArt,
  memberSourceArt,
  pieceFinalArt,
  reconcilePolicy,
  type Member,
  type Piece,
  type Workspace,
  type Product,
} from "../../src/lib/matchingStudio";
import { calculateCustomProductPrice, DEFAULT_PRICING_CONFIG } from "../../src/lib/pricing";
import { groupCartItems } from "../../src/lib/matchingCart";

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
  const out = path.resolve("scratch/matching03a4final/" + name + ".cjs");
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

const getReq = (who = "buyer") =>
  new Request("http://localhost/test", {
    method: "GET",
    headers: { authorization: "Bearer " + who },
  });

const catalog = JSON.parse(fs.readFileSync("scratch/matching01/live-catalog.json", "utf8"));
const phoneFixture = JSON.parse(fs.readFileSync("scratch/case07e3/live.json", "utf8"));

function seedDb(hatStockOverride = 6) {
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
      if (p.category_id === "hats" && hatStockOverride >= 0) {
        cloned.sizes = { ...cloned.sizes, Standard: hatStockOverride };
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

const sharedRectLayer2 = {
  id: "shared-rect-2",
  type: "rect",
  originX: "center",
  originY: "center",
  left: 460,
  top: 460,
  width: 140,
  height: 140,
  scaleX: 1,
  scaleY: 1,
  fill: "#ec4899",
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

function makePieceFromSelection(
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

function createTemplate(
  products: Product[],
  designMode: MatchingCollectionTemplate["designMode"] = "individual",
): MatchingCollectionTemplate {
  const tshirt = products.find((p) => p.category === "tshirts")!;
  const hat = products.find((p) => p.category === "hats")!;
  const mug = products.find((p) => p.category === "mugs")!;
  const phone = products.find((p) => p.category === "phone_cases")!;
  const allowed = [tshirt.id, hat.id, mug.id, phone.id];
  return {
    ...emptyMatchingTemplate(),
    id: "tpl-03a4-final-" + designMode,
    slug: "family-set-" + designMode,
    isActive: true,
    publicationStatus: "published",
    designMode,
    allowedProductIds: allowed,
    suggestedRoles: [
      {
        id: "father",
        label: { ar: "الأب", tr: "Baba", en: "Father" },
        required: true,
        repeatable: true,
        minQuantity: 1,
        maxQuantity: 4,
        productIds: allowed,
        defaultProductId: tshirt.id,
      },
      {
        id: "mother",
        label: { ar: "الأم", tr: "Anne", en: "Mother" },
        required: false,
        repeatable: true,
        minQuantity: 0,
        maxQuantity: 4,
        productIds: allowed,
        defaultProductId: tshirt.id,
      },
      {
        id: "child",
        label: { ar: "الطفل", tr: "Çocuk", en: "Child" },
        required: false,
        repeatable: true,
        minQuantity: 0,
        maxQuantity: 4,
        productIds: allowed,
        defaultProductId: tshirt.id,
      },
    ],
  };
}

test("MATCHING-03A4-FINAL-FIX comprehensive 24-scenario verification", async () => {
  seedDb(6);
  const studioSave = await route("src/app/api/matching-bundles/studio/route.ts", "studio");
  const bundleGet = await route("src/app/api/matching-bundles/[id]/route.ts", "bundle");
  const addToCart = await route("src/app/api/matching-bundles/[id]/add-to-cart/route.ts", "addToCart");
  const checkout = await route("src/lib/server/checkout.ts", "checkout");

  const products = await buildStudioProductList();
  const shirt = products.find((p) => p.category === "tshirts")!;
  const hat = products.find((p) => p.category === "hats")!;
  const mug = products.find((p) => p.category === "mugs")!;
  const phone = products.find((p) => p.category === "phone_cases")!;
  assert.ok(shirt && hat && mug && phone, "real catalog fixture has shirt, hat, mug, phone");

  const tplInd = createTemplate(products, "individual");
  const tplShared = createTemplate(products, "shared");
  db.store.set("matching_collection_templates/" + tplInd.id, tplInd);
  db.store.set("matching_collection_templates/" + tplShared.id, tplShared);

  // Scenarios 1, 16A: 1 member, 1 legacy product (pieces: undefined) -> valid
  {
    const m = chooseProduct(newMember("father", 1, "shared"), shirt, null);
    const ws: Workspace = { version: 2, id: "s1", templateId: null, slug: "", title: "S1", revision: 0, layers: [sharedRectLayer], members: [m] };
    assert.deepEqual(resolvePieceDiagnostics({ workspace: ws, products, template: null }), []);
  }

  // Scenarios 2, 5, 6, 7: defaultNewPiecePersonalization respects individual policy & blocks empty new piece until artwork added
  {
    const wsEmptyShared: Workspace = {
      version: 2,
      id: "s2",
      templateId: tplInd.id,
      policy: "individual",
      slug: tplInd.slug,
      title: "S2",
      revision: 0,
      layers: [],
      members: [],
    };
    const initPers = defaultNewPiecePersonalization(wsEmptyShared, tplInd, { mode: "independent", layers: [sharedRectLayer] });
    assert.deepEqual(initPers, { mode: "independent", layers: [] });

    // Shared template always initializes shared
    assert.deepEqual(
      defaultNewPiecePersonalization({ ...wsEmptyShared, policy: "shared", templateId: tplShared.id }, tplShared),
      { mode: "shared" },
    );

    let f = newMember("father", 1, "individual");
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, shirt, tplInd), "s2-p1", { mode: "independent", layers: [sharedRectLayer] }));
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, hat, tplInd), "s2-p2", initPers));
    wsEmptyShared.members = [f];

    // Scenario 7: Piece 2 has empty independent art -> flagged accurately as needsArtwork with action="design"
    const diags = resolvePieceDiagnostics({ workspace: wsEmptyShared, products, template: tplInd });
    assert.equal(diags.length, 1);
    assert.equal(diags[0].memberId, f.id);
    assert.equal(diags[0].pieceId, "s2-p2");
    assert.equal(diags[0].code, "needsArtwork");
    assert.equal(diags[0].action, "design");

    // Once Piece 2 gets its own independent art -> 0 diagnostics (2 independent designs on 1 member)
    f.pieces![1] = { ...f.pieces![1], personalization: { mode: "independent", layers: [{ ...sharedRectLayer, id: "hat-art", fill: "#2563eb" }] } };
    assert.deepEqual(resolvePieceDiagnostics({ workspace: wsEmptyShared, products, template: tplInd }), []);
  }

  // Scenario 8: Personal text without shared art
  {
    let f = newMember("father", 1, "individual");
    f = addPieceToMember(
      f,
      makePieceFromSelection(f.id, chooseProduct(f, shirt, tplInd), "s8-p1", {
        mode: "text",
        values: {},
        personalLayers: [{ ...sharedTextLayer, id: "personal-only-1", text: "أحمد" }],
      }),
    );
    const ws: Workspace = { version: 2, id: "s8", templateId: tplInd.id, policy: "individual", slug: tplInd.slug, title: "S8", revision: 0, layers: [], members: [f] };
    assert.deepEqual(resolvePieceDiagnostics({ workspace: ws, products, template: tplInd }), []);

    // Verify safeNameBox height parity between memberSourceArt and pieceArt
    const pArt = pieceArt([], f.pieces![0]);
    const mArt = memberSourceArt([], { ...f, personalization: f.pieces![0].personalization });
    assert.equal(pArt[0].height, mArt[0].height);
    assert.equal(pArt[0].height, 40 * 1.13);
  }

  // Scenarios 9 & 10: duplicateMember generates fresh memberId + pieceIds & deep isolation
  {
    let f = newMember("father", 1, "individual");
    f.personalName = "الأب";
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, shirt, tplInd), "orig-p1", { mode: "independent", layers: [{ ...sharedRectLayer, id: "orig-layer-1" }] }));
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, hat, tplInd), "orig-p2", { mode: "shared" }));

    const dup = duplicateMember(f);
    assert.notEqual(dup.id, f.id);
    assert.equal(dup.pieces!.length, 2);
    assert.notEqual(dup.pieces![0].id, f.pieces![0].id);
    assert.notEqual(dup.pieces![1].id, f.pieces![1].id);
    assert.equal(dup.pieces![0].memberId, dup.id);
    assert.equal(dup.pieces![1].memberId, dup.id);
    assert.equal(hasDuplicatePieceIds([f, dup]), false);

    // Mutate copy layer -> original unaffected
    (dup.pieces![0].personalization as any).layers[0].fill = "#000000";
    assert.equal((f.pieces![0].personalization as any).layers[0].fill, "#7c3aed");

    // Verify roleMemberCount / canAdd / canRemove semantics match validateMatchingRoles
    assert.equal(roleMemberCount([f, dup]), 2);
    assert.equal(canAdd([f, dup], "father", tplInd), true);
    assert.equal(canRemove(dup, [f, dup], tplInd), true);
  }

  // Scenarios 11 & 12: Modern piece missing productId or missing size (no legacy fallback!)
  {
    let f = newMember("father", 1, "individual");
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, shirt, tplInd), "p-valid-1", { mode: "shared" }));
    f = addPieceToMember(f, {
      ...newPiece(f.id, { mode: "shared" }),
      id: "p-empty-prod",
    });
    const ws11: Workspace = { version: 2, id: "s11", templateId: tplInd.id, policy: "individual", slug: tplInd.slug, title: "S11", revision: 0, layers: [sharedRectLayer], members: [f] };
    const diag11 = resolvePieceDiagnostics({ workspace: ws11, products, template: tplInd });
    assert.equal(diag11.length, 1);
    assert.equal(diag11[0].pieceId, "p-empty-prod");
    assert.equal(diag11[0].code, "missing");
    assert.equal(diag11[0].action, "configure");

    // Missing size on piece 2 while piece 1 has size "L" (legacy m.size === "L")
    const selHat = chooseProduct(f, hat, tplInd);
    f.pieces![1] = {
      ...makePieceFromSelection(f.id, selHat, "p-empty-size"),
      size: "",
    };
    const diag12 = resolvePieceDiagnostics({ workspace: ws11, products, template: tplInd });
    assert.equal(diag12.length, 1);
    assert.equal(diag12[0].pieceId, "p-empty-size");
    assert.equal(diag12[0].code, "chooseSize");
    assert.equal(diag12[0].action, "configure");
  }

  // Scenario 13: Price unavailable (v.price === null) -> blocked as priceUnavailable
  {
    const noPriceProducts = structuredClone(products);
    noPriceProducts.find((p) => p.id === hat.id)!.variants.forEach((v) => {
      v.price = null;
    });
    let f = newMember("father", 1, "shared");
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, hat, tplShared), "p-noprice"));
    const ws13: Workspace = { version: 2, id: "s13", templateId: tplShared.id, policy: "shared", slug: tplShared.slug, title: "S13", revision: 0, layers: [sharedRectLayer], members: [f] };
    const diag13 = resolvePieceDiagnostics({ workspace: ws13, products: noPriceProducts, template: tplShared });
    assert.equal(diag13.length, 1);
    assert.equal(diag13[0].code, "priceUnavailable");
    assert.equal(diag13[0].action, "configure");
  }

  // Scenarios 21 & 22: Actionable piece-level diagnostics for phone model, calibration, assetFailed, bounds & text review
  {
    let m = newMember("mother", 1, "individual");
    m = addPieceToMember(m, {
      ...makePieceFromSelection(m.id, chooseProduct(m, phone, tplInd), "p-phone-nomodel"),
      variantDocId: "",
      size: "Standard",
    });
    m = addPieceToMember(m, {
      ...makePieceFromSelection(m.id, chooseProduct(m, hat, tplInd), "p-stale-cal", { mode: "shared" }),
      revision: "stale-rev",
      geometryKey: "0".repeat(64),
    });
    m = addPieceToMember(
      m,
      makePieceFromSelection(
        m.id,
        chooseProduct({ ...m, productId: "", variantDocId: "", size: "", face: "", placementId: "", revision: "" }, shirt, tplInd),
        "p-bad-asset",
        {
          mode: "independent",
          layers: [{ ...sharedRectLayer, id: "ok-layer" }],
        },
      ),
    );
    const ws21: Workspace = {
      version: 2,
      id: "s21",
      templateId: tplInd.id,
      policy: "individual",
      slug: tplInd.slug,
      title: "S21",
      revision: 0,
      layers: [sharedRectLayer],
      members: [m],
    };
    const diag21 = resolvePieceDiagnostics({
      workspace: ws21,
      products,
      template: tplInd,
      failedRenderKeys: new Set(["p-bad-asset"]),
    });
    assert.equal(diag21.find((d) => d.pieceId === "p-phone-nomodel")?.code, "choosePhoneModel");
    assert.equal(diag21.find((d) => d.pieceId === "p-phone-nomodel")?.action, "configure");
    assert.equal(diag21.find((d) => d.pieceId === "p-stale-cal")?.code, "calibrationChanged");
    assert.equal(diag21.find((d) => d.pieceId === "p-stale-cal")?.action, "calibration");
    assert.equal(diag21.find((d) => d.pieceId === "p-bad-asset")?.code, "assetFailed");
    assert.equal(diag21.find((d) => d.pieceId === "p-bad-asset")?.action, "design");
  }

  // Scenarios 14 & 15: Aggregate SKU stock (insufficient vs sufficient)
  {
    const stockL = shirt.variants[0].sizes["L"];
    let f = newMember("father", 1, "shared");
    const sSel = { ...chooseProduct(f, shirt, tplShared), size: "L", offerKey: shirt.variants[0].offerKeys?.["L"] };
    f = addPieceToMember(f, makePieceFromSelection(f.id, { ...sSel, quantity: stockL }, "sku-p1"));
    f = addPieceToMember(f, makePieceFromSelection(f.id, { ...sSel, quantity: 1 }, "sku-p2"));
    const ws14: Workspace = { version: 2, id: "s14", templateId: tplShared.id, policy: "shared", slug: tplShared.slug, title: "S14", revision: 0, layers: [sharedRectLayer], members: [f] };
    const diag14 = resolvePieceDiagnostics({ workspace: ws14, products, template: tplShared });
    assert.equal(diag14.length, 2);
    assert.ok(diag14.every((d) => d.code === "stockChanged"));

    // Reduce qty so sum <= stockL (both pieces share SKU L with sufficient stock)
    f.pieces![0].quantity = Math.max(1, stockL - 1);
    f.pieces![1].quantity = 1;
    assert.deepEqual(resolvePieceDiagnostics({ workspace: ws14, products, template: tplShared }), []);
  }

  // Scenarios 17 & 19: Mixed tshirt + hat + phone_case & Review vs Server Pricing Parity Audit
  {
    let f = newMember("father", 1, "individual");
    const sShirt = chooseProduct(f, shirt, tplInd);
    const sHat = chooseProduct(f, hat, tplInd);
    const sPhone = chooseProduct(f, phone, tplInd);

    // Multi-layer artwork on T-shirt (2 layers) to verify assignedPlacementId parity fix
    f = addPieceToMember(f, makePieceFromSelection(f.id, sShirt, "mix-shirt", { mode: "independent", layers: [sharedRectLayer, sharedRectLayer2] }));
    f = addPieceToMember(f, makePieceFromSelection(f.id, sHat, "mix-hat", { mode: "shared" }));
    f = addPieceToMember(f, makePieceFromSelection(f.id, sPhone, "mix-phone", { mode: "shared" }));

    const ws19: Workspace = {
      version: 2,
      id: "bundle-pricing-parity",
      templateId: tplInd.id,
      policy: "individual",
      slug: tplInd.slug,
      title: "Pricing & Cart Parity",
      revision: 0,
      layers: [sharedRectLayer],
      members: [f],
    };

    const reviewPrices = f.pieces!.map((piece) => {
      const readiness = evaluatePieceReadiness({ member: f, piece, sharedLayers: ws19.layers, products, template: tplInd });
      assert.equal(readiness.ready, true, readiness.blockingCode);
      return calculateCustomProductPrice({
        basePrice: readiness.v!.price!,
        facesData: {
          [piece.face]: {
            objects: readiness.art.map((o) => ({ ...o, assignedPlacementId: piece.placementId })),
          },
        },
        selectedPlacementIds: [piece.placementId],
        garmentType: readiness.p!.category,
        pricingConfig: DEFAULT_PRICING_CONFIG,
        locale: "ar",
      });
    });

    // Hat and phone_case front primary placements are included (extra = 0) under DEFAULT_PRICING_CONFIG
    assert.equal(reviewPrices[1].totalExtra, 0);
    assert.equal(reviewPrices[2].totalExtra, 0);
    // Multi-layer tshirt uses single assignedPlacementId so extra is 0 (not falsely double-charged)
    assert.equal(reviewPrices[0].totalExtra, 0);

    // Save & add to cart on isolated server and assert cart unit_price matches Review totalPrice 1:1
    const saveRes = await studioSave.POST(req(ws19, "buyer"));
    assert.equal(saveRes.status, 200, JSON.stringify(await saveRes.clone().json()));
    const cartRes = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-pricing-1"), { params: { id: ws19.id } });
    assert.equal(cartRes.status, 200, JSON.stringify(await cartRes.clone().json()));

    const addedItems = f.pieces!.map((p) => {
      const cartKey = Array.from(db.store.keys()).find((k) => k.startsWith("cart_items/") && db.store.get(k)?.bundle_item_id === p.id);
      assert.ok(cartKey, "cart item created for " + p.id);
      return db.store.get(cartKey!);
    });
    assert.equal(addedItems[0].unit_price, reviewPrices[0].totalPrice);
    assert.equal(addedItems[1].unit_price, reviewPrices[1].totalPrice);
    assert.equal(addedItems[2].unit_price, reviewPrices[2].totalPrice);
  }

  // Scenarios 3, 20, 23, 24: 3 members & 7 products, save & restore draft, atomic cart + idempotency + checkout 03A5 guard
  {
    seedDb(6);
    db.store.set("matching_collection_templates/" + tplInd.id, tplInd);

    let father = newMember("father", 1, "individual");
    father.personalName = "الأب";
    father = addPieceToMember(father, makePieceFromSelection(father.id, chooseProduct(father, shirt, tplInd), "7-f-1", { mode: "shared" }));
    father = addPieceToMember(father, makePieceFromSelection(father.id, chooseProduct(father, hat, tplInd), "7-f-2", { mode: "independent", layers: [{ ...sharedRectLayer, id: "ind-hat-f" }] }));

    let mother = newMember("mother", 1, "shared");
    mother.personalName = "الأم";
    mother = addPieceToMember(mother, makePieceFromSelection(mother.id, chooseProduct(mother, shirt, tplInd), "7-m-1", { mode: "shared" }));
    mother = addPieceToMember(mother, makePieceFromSelection(mother.id, chooseProduct(mother, phone, tplInd), "7-m-2", { mode: "shared" }));

    let child = newMember("child", 1, "shared");
    child.personalName = "الطفل";
    const cShirt = chooseProduct(child, shirt, tplInd);
    child = addPieceToMember(child, makePieceFromSelection(child.id, { ...cShirt, size: "8Y", offerKey: shirt.variants[0].offerKeys?.["8Y"] }, "7-c-1", { mode: "shared" }));
    child = addPieceToMember(child, makePieceFromSelection(child.id, chooseProduct(child, hat, tplInd), "7-c-2", { mode: "shared" }));
    child = addPieceToMember(child, makePieceFromSelection(child.id, chooseProduct(child, phone, tplInd), "7-c-3", { mode: "independent", layers: [{ ...sharedRectLayer, id: "ind-phone-c", fill: "#10b981" }] }));

    const ws7: Workspace = {
      version: 2,
      id: "bundle-final-3-7",
      templateId: tplInd.id,
      policy: "individual",
      slug: tplInd.slug,
      title: "مجموعة 3 أفراد و7 منتجات",
      revision: 0,
      layers: [sharedRectLayer, sharedTextLayer],
      members: [father, mother, child],
    };

    const saveRes = await studioSave.POST(req(ws7, "buyer"));
    assert.equal(saveRes.status, 200, JSON.stringify(await saveRes.clone().json()));

    // Scenario 20: Restore draft and verify all 3 members and 7 pieces survive roundtrip
    const getRes = await bundleGet.GET(getReq("buyer"), { params: { id: ws7.id } });
    assert.equal(getRes.status, 200, JSON.stringify(await getRes.clone().json()));
    const restored = await getRes.json();
    assert.equal(restored.bundle.itemCount, 3);
    assert.equal(restored.bundle.pieceCount, 7);
    assert.equal(restored.bundle.items.reduce((sum: number, m: Member) => sum + memberPieces(m).length, 0), 7);

    // Scenario 23: Add to cart + idempotent replay (no duplicates)
    const add1 = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-3-7"), { params: { id: ws7.id } });
    assert.equal(add1.status, 200, JSON.stringify(await add1.clone().json()));
    const body1 = await add1.json();
    assert.equal(body1.itemCount, 7);

    const add2 = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-3-7"), { params: { id: ws7.id } });
    assert.equal(add2.status, 200);
    assert.equal((await add2.json()).idempotentReplay, true);

    const cartRows = Array.from(db.store.entries())
      .filter(([k]) => k.startsWith("cart_items/"))
      .map(([k, v]) => ({ id: k.split("/")[1], ...v }));
    assert.equal(cartRows.length, 7);

    // Verify 2 distinct pieces on same SKU (e.g. father shirt vs not merged with distinct hats) retain separate bundle_item_id
    assert.equal(new Set(cartRows.map((c) => c.bundle_item_id)).size, 7);
    const grouped = groupCartItems(cartRows);
    assert.equal(grouped.groups[0].memberCount, 3);
    assert.equal(grouped.groups[0].pieceCount, 7);

    // Scenario 24: Checkout prepare succeeds in 03A5 for multi-piece bundles
    const prep = await checkout.checkoutRequest(
      req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"),
      "quote",
    );
    assert.equal(prep.status, 200);
    const prepBody = await prep.json();
    assert.equal(prepBody.lines?.length, 7);
    assert.ok(prepBody.quote_id);
  }
});
