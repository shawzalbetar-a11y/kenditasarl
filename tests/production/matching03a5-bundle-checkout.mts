import { resolvePhoneCasePreviewGeometry } from "../../src/lib/phoneCasePreviewGeometry";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { adaptMasterDesignToTargetPlacement, emptyMatchingTemplate } from "../../src/lib/matchingCollections";
import { matchingProductContext, matchingOfferKey } from "../../src/lib/server/matchingProducts";
import {
  newMember,
  newPiece,
  addPieceToMember,
  chooseProduct, pieceAreas, withPieceAreas, memberSchema, resetPrintArea, pieceFinalArt, memberArt, projectStudioArt,
  type Product,
} from "../../src/lib/matchingStudio";
import { calculateCustomProductPrice, DEFAULT_PRICING_CONFIG } from "../../src/lib/pricing";
import { groupCartItems } from "../../src/lib/matchingCart";
import {
  parseCanvasJsonFaces,
  extractPhoneCasePreviewClip,
} from "../../src/lib/bundlePreview";
import { productionPlan } from "../../kenditasarl-admin/src/lib/production-plan";
import { diagnoseProductionItem } from "../../kenditasarl-admin/src/lib/production-labels";

const require = createRequire(import.meta.url);
const deps = createRequire(new URL("../firestore/package.json", import.meta.url));

function sanitizeValue(existing: any, incoming: any): any {
  if (incoming === null || incoming === undefined) return incoming;
  if (typeof incoming !== "object") return incoming;
  const ctor = incoming?.constructor?.name || "";
  if (ctor.includes("ServerTimestamp")) {
    return new Date().toISOString();
  }
  if (ctor.includes("NumericIncrement")) {
    const delta =
      typeof incoming.operand === "number" ? incoming.operand : 1;
    return (typeof existing === "number" ? existing : 0) + delta;
  }
  if (Array.isArray(incoming)) {
    return incoming.map((v) => sanitizeValue(undefined, v));
  }
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(incoming)) {
    out[k] = sanitizeValue(existing?.[k], v);
  }
  return out;
}

function mergeDoc(existing: any, patch: any): any {
  const base = existing && typeof existing === "object" ? { ...existing } : {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      !(v?.constructor?.name || "").includes("Transform") &&
      !(v?.constructor?.name || "").includes("ServerTimestamp") &&
      !(v?.constructor?.name || "").includes("NumericIncrement") &&
      base[k] &&
      typeof base[k] === "object" &&
      !Array.isArray(base[k])
    ) {
      base[k] = mergeDoc(base[k], v);
    } else {
      base[k] = sanitizeValue(base[k], v);
    }
  }
  return base;
}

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
    set: async (d: any, opts?: { merge?: boolean }) => {
      if (opts?.merge) {
        this.store.set(docPath, mergeDoc(this.store.get(docPath), d));
      } else {
        this.store.set(docPath, sanitizeValue(undefined, d));
      }
    },
    update: async (d: any) =>
      this.store.set(docPath, mergeDoc(this.store.get(docPath), d)),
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
          .filter(
            (k) =>
              k.startsWith(colPath + "/") &&
              !k.slice(colPath.length + 1).includes("/"),
          )
          .map(this.snap)
          .filter((s) =>
            filters.every(([k, op, v]) => op === "==" && s.get(k) === v),
          )
          .slice(0, limit);
        return { docs, size: docs.length, empty: !docs.length };
      },
    });
    return query();
  };
  batch = () => {
    const writes: Array<() => void> = [];
    const b: any = {
      set: (r: any, d: any, opts?: { merge?: boolean }) => {
        writes.push(() => {
          if (opts?.merge) {
            this.store.set(r.path, mergeDoc(this.store.get(r.path), d));
          } else {
            this.store.set(r.path, sanitizeValue(undefined, d));
          }
        });
        return b;
      },
      create: (r: any, d: any) => {
        writes.push(() => {
          assert.ok(!this.store.has(r.path), "Duplicate create at " + r.path);
          this.store.set(r.path, sanitizeValue(undefined, d));
        });
        return b;
      },
      update: (r: any, d: any) => {
        writes.push(() =>
          this.store.set(r.path, mergeDoc(this.store.get(r.path), d)),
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
  name: "isolated firebase 03a5",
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
            : !admin && req.headers.get("authorization") === "Bearer other-buyer" ? "other-buyer" : 403;
        export const serverAuth = () => ({});
        export const verifyUserId = async () => null;
        export const cloudinary = () => ({});
      `,
      loader: "js",
    }));
  },
};

async function route(entry: string, name: string) {
  const out = path.resolve("scratch/matching03a5/" + name + ".cjs");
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

const catalog = JSON.parse(
  fs.readFileSync("scratch/matching01/live-catalog.json", "utf8"),
);
const phoneFixture = JSON.parse(
  fs.readFileSync("scratch/case07e3/live.json", "utf8"),
);

function seedDb() {
  db.store.clear();
  for (const p of catalog.products) {
    const productDoc = {
      ...structuredClone(p),
      gender: p.gender || "unisex",
      age_group: p.age_group || "all",
    };
    if (productDoc.customization_config?.faces) {
      for (const f of Object.values<any>(
        productDoc.customization_config.faces,
      )) {
        if (
          f?.printArea &&
          f.printArea.printMethod === "DTF" &&
          f.printArea.mirrorMode == null
        ) {
          f.printArea.mirrorMode = "OUTPUT_HORIZONTAL";
        }
      }
    }
    if (productDoc.customization_config?.image_geometries) {
      for (const g of Object.values<any>(
        productDoc.customization_config.image_geometries,
      )) {
        if (
          g?.printArea &&
          g.printArea.printMethod === "DTF" &&
          g.printArea.mirrorMode == null
        ) {
          g.printArea.mirrorMode = "OUTPUT_HORIZONTAL";
        }
      }
    }
    db.store.set("products/" + p.id, productDoc);
    for (const v of p.variants) {
      const cloned = structuredClone(v);
      if (p.category_id === "hats" && (!cloned.sizes || cloned.sizes.Standard < 6)) {
        cloned.sizes = { ...(cloned.sizes || {}), Standard: 8 };
      }
      if (p.category_id === "tshirts" && cloned.sizes) {
        cloned.sizes = {
          ...cloned.sizes,
          S: Math.max(Number(cloned.sizes.S || 0), 8),
          M: Math.max(Number(cloned.sizes.M || 0), 8),
          L: Math.max(Number(cloned.sizes.L || 0), 8),
          "8Y": Math.max(Number(cloned.sizes["8Y"] || 0), 8),
        };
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
      name_ar: "آبل",
      name_tr: "Apple",
    });
    db.store.set("phone_models/" + v.modelId, {
      isActive: true,
      brandId: v.brandId,
      name_en: "iPhone 16 Pro",
      name_ar: "آيفون 16 برو",
      name_tr: "iPhone 16 Pro",
    });
  }
  db.store.set("settings/pricing", {
    customization: {
      face_prices: { front: 50, back: 50 },
      placement_rules: { include_first_placement_free: true },
      premium_asset_default_price: 22,
    },
    delivery: {
      is_free_shipping_enabled: false,
      fixed_shipping_fee: 45,
      free_shipping_threshold: 5000,
    },
  });
  db.store.set("counters/orders", { current_value: 1000 });
  db.store.set("addresses/addr-1", {
    user_id: "buyer",
    label: "Home",
    full_name: "Test Buyer",
    phone: "+905551112233",
    full_address: "Kadikoy, Istanbul",
    lat: 40.99,
    lng: 29.02,
  });
  db.store.set("design_assets/premium-1", {
    is_active: true,
    published: true,
    price: 22,
    url: "https://example.com/stickers/premium-1.png",
  });
}

async function buildStudioProducts(): Promise<Product[]> {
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
          Object.entries(sizes || {}).map(async ([sz, stk]) => [
            sz,
            await matchingOfferKey(price, Number(stk), sz),
          ]),
        ),
      );
      variants.push({
        docId: rv.id,
        color: vDoc.hex || vDoc.color_hex || vDoc.color || rv.hex,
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
              brand: { ar: "آبل", tr: "Apple", en: ctx.phone.brandId },
              model: { ar: "آيفون 16 برو", tr: "iPhone 16 Pro", en: "iPhone 16 Pro" },
            }
          : {}),
        targets: ctx.targets.map(({ coordinates, ...tg }: any) => ({
          ...tg,
          missingDtfMirror: coordinates.printMethod === "DTF" && coordinates.mirror == null,
        })),
      } as any);
    }
    if (variants.length) {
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
      } as any);
    }
  }
  return list;
}

function makePieceFromSelection(
  memberId: string,
  sel: any,
  pieceId: string,
  personalization: any = { mode: "shared" },
) {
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
    personalization,
  };
}

const sharedRectLayer = {
  id: "shared-rect-1",
  type: "rect",
  left: 350,
  top: 350,
  width: 300,
  height: 300,
  fill: "#7c3aed",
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

const premiumStickerLayer = {
  id: "premium-sticker-1",
  type: "image",
  left: 420,
  top: 420,
  width: 140,
  height: 140,
  src: "https://example.com/stickers/premium-1.png",
  assetId: "premium-1",
  stickerId: "premium-1",
  isPremiumAsset: true,
  assetPrice: 22,
};

test("MATCHING-03A5 Multi-Product Bundle Checkout & Order Integrity (20 Scenarios)", async (t) => {
  const studioSave = await route("src/app/api/matching-bundles/studio/route.ts", "studio-save");
  const addToCart = await route("src/app/api/matching-bundles/[id]/add-to-cart/route.ts", "add-to-cart");
  const checkout = await route("src/lib/server/checkout.ts", "checkout-route");

  seedDb();
  const products = await buildStudioProducts();
  const shirt = products.find((p) => p.category === "tshirts")!;
  const hat = products.find((p) => p.category === "hats")!;
  const phone = products.find((p) => p.category === "phone_cases")!;
  assert.ok(shirt && hat && phone);

  const template: any = {
    ...(emptyMatchingTemplate() as any),
    id: "tpl-03a5",
    slug: "family-03a5",
    publicationStatus: "published" as const,
    isActive: true,
    collectionType: "family",
    designMode: "individual",
    allowedProductIds: [shirt.id, hat.id, phone.id],
    title: { ar: "طقم العائلة", tr: "Aile Seti", en: "Family Set" },
    description: { ar: "وصف", tr: "Açıklama", en: "Description" },
    coverImageUrl: "https://example.com/cover.png",
    suggestedRoles: [
      {
        id: "father",
        label: { ar: "الأب", tr: "Baba", en: "Father" },
        required: true,
        repeatable: false,
        minQuantity: 1,
        maxQuantity: 1,
        productIds: [shirt.id, hat.id, phone.id],
      },
      {
        id: "mother",
        label: { ar: "الأم", tr: "Anne", en: "Mother" },
        required: true,
        repeatable: false,
        minQuantity: 1,
        maxQuantity: 1,
        productIds: [shirt.id, hat.id, phone.id],
      },
      {
        id: "child",
        label: { ar: "الطفل", tr: "Çocuk", en: "Child" },
        required: false,
        repeatable: true,
        minQuantity: 0,
        maxQuantity: 6,
        productIds: [shirt.id, hat.id, phone.id],
      },
    ],
  };

  function make7PieceWorkspace(bundleId = "bundle-03a5-7p") {
    let father = newMember("father", 1, "shared");
    father.personalName = "الأب";
    const fShirt = chooseProduct(father, shirt, template);
    const fHat = chooseProduct({ ...father, size: "L" }, hat, template);
    father = addPieceToMember(
      father,
      makePieceFromSelection(father.id, { ...fShirt, size: "L", offerKey: shirt.variants[0].offerKeys?.["L"] }, "f-tshirt", { mode: "shared" }),
    );
    father = addPieceToMember(
      father,
      makePieceFromSelection(father.id, fHat, "f-hat", { mode: "independent", layers: [{ ...sharedRectLayer, id: "hat-ind-f", fill: "#2563eb" }] }),
    );

    let mother = newMember("mother", 1, "shared");
    mother.personalName = "الأم";
    const mShirt = chooseProduct(mother, shirt, template);
    const mPhone = chooseProduct(mother, phone, template);
    mother = addPieceToMember(
      mother,
      makePieceFromSelection(mother.id, { ...mShirt, size: "L", offerKey: shirt.variants[0].offerKeys?.["L"] }, "m-tshirt", {
        mode: "text",
        values: { "shared-text-1": "الأم" },
      }),
    );
    mother = addPieceToMember(
      mother,
      makePieceFromSelection(mother.id, mPhone, "m-phone", { mode: "independent", layers: [{ ...sharedRectLayer, id: "ph-ind-m", fill: "#ec4899" }] }),
    );

    let child = newMember("child", 1, "shared");
    child.personalName = "الطفل";
    const cShirt = chooseProduct(child, shirt, template);
    const cHat = chooseProduct(child, hat, template);
    const cPhone = chooseProduct(child, phone, template);
    child = addPieceToMember(
      child,
      makePieceFromSelection(child.id, { ...cShirt, size: "8Y", offerKey: shirt.variants[0].offerKeys?.["8Y"] }, "c-tshirt", {
        mode: "independent",
        layers: [{ ...sharedRectLayer, id: "sh-ind-c", fill: "#16a34a" }],
      }),
    );
    child = addPieceToMember(
      child,
      makePieceFromSelection(child.id, cHat, "c-hat", { mode: "shared" }),
    );
    child = addPieceToMember(
      child,
      makePieceFromSelection(child.id, cPhone, "c-phone", { mode: "independent", layers: [{ ...premiumStickerLayer }] }),
    );

    return {
      version: 2 as const,
      id: bundleId,
      templateId: template.id,
      policy: "individual" as const,
      slug: template.slug,
      title: "عائلتنا بتصميم واحد",
      revision: 0,
      layers: [sharedRectLayer, sharedTextLayer],
      members: [father, mother, child],
    };
  }

  let confirmedOrderId = "";
  let confirmedItems: any[] = [];

  await t.test("MATCHING-04A: two and four cap surfaces, apparel, same-face placements, quantities, and snapshot pricing", async (areaTest) => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);
    const ws = make7PieceWorkspace("multi-print-area");
    const expected = new Map<string, {areaIds: string[]; quantity: number; price: number}>();
    for (const member of ws.members) {
      member.pieces = member.pieces!.map(piece => {
        const product = products.find(product => product.id === piece.productId)!;
        const variant = product.variants.find(variant => variant.docId === piece.variantDocId)!;
        const targets = variant.targets;
        const hatTargets = ["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"];
        const ids = piece.id === "f-hat" ? hatTargets : piece.id === "c-hat" ? hatTargets.slice(0, 2)
          : piece.id === "m-phone" ? ["phone_full_back", "phone_lower_badge"]
          : piece.id === "f-tshirt" ? [piece.placementId, targets.find(t => t.face === "back")!.placementId]
          : piece.id === "m-tshirt" ? targets.filter(t => t.face === "front").slice(0, 2).map(t => t.placementId) : [];
        if (!ids.length) return piece;
        assert.ok(ids.length >= 2, "catalog must offer multiple calibrated areas");
        const configured = {...piece, quantity: piece.id === "f-hat" ? 3 : 1};
        const areas = ids.map((id, index) => {
          const target = targets.find(t => t.placementId === id);
          assert.ok(target, "catalog placement " + id);
          return {...configured, ...{face: target.face, placementId: id, geometryKey: target.geometryKey, geometryFamily: target.geometryFamily},
            fitting: {scale: 1, x: index * 4, y: 0}, personalization: {mode: "independent" as const,
              layers: [{...sharedTextLayer, id: "layer-" + index, text: piece.id + "-" + index}]}};
        });
        const result = withPieceAreas(configured, areas);
        const roundTrip = memberSchema.parse(JSON.parse(JSON.stringify({...member, pieces: [result]}))).pieces![0];
        assert.deepEqual(pieceAreas(roundTrip).map(a => a.personalization), areas.map(a => a.personalization));
        assert.deepEqual(pieceAreas(roundTrip).map(a => a.fitting), areas.map(a => a.fitting));
        const removed = withPieceAreas(result, areas.slice(1));
        assert.equal(removed.id, piece.id);
        assert.deepEqual(pieceAreas(removed).map(a => a.placementId), ids.slice(1));
        const reset = pieceAreas(withPieceAreas(result, [resetPrintArea(areas[0]), ...areas.slice(1)]));
        assert.equal(reset[0].personalization.mode, "shared");
        assert.deepEqual(reset[1].personalization, areas[1].personalization);
        assert.ok(!memberSchema.safeParse({...member, pieces: [withPieceAreas(result, [areas[0], areas[0]])]}).success);
        const faces: Record<string, {objects: any[]}> = {};
        areas.forEach(area => (faces[area.face] ??= {objects: []}).objects.push(...pieceFinalArt(ws.layers, area)
          .map(o => ({...o, assignedPlacementId: area.placementId}))));
        const pricingConfig = structuredClone(DEFAULT_PRICING_CONFIG);
        Object.assign(pricingConfig.customization.face_prices, db.store.get("settings/pricing").customization.face_prices);
        const price = calculateCustomProductPrice({basePrice: variant.price!, facesData: faces, selectedPlacementIds: ids,
          garmentType: product.category, pricingConfig});
        assert.equal(price.breakdown.filter(part => part.type === "base").length, 1);
        expected.set(piece.id, {areaIds: ids, quantity: configured.quantity, price: price.totalPrice});
        return result;
      });
    }
    // A role restricting placements must also restrict a secondary area on a valid SKU.
    const restricted = structuredClone(template);
    restricted.suggestedRoles[0].placements = ws.members[0].pieces!.flatMap(piece => pieceAreas(piece)
      .filter(area => area.placementId !== "hat_left_side")
      .map(area => ({productId: piece.productId, face: area.face, placementId: area.placementId})));
    db.store.set("matching_collection_templates/" + template.id, restricted);
    const denied = await studioSave.POST(req(ws));
    assert.equal((await denied.json()).error, "ROLE_PLACEMENT");
    db.store.set("matching_collection_templates/" + template.id, template);
    const stale = structuredClone(ws);
    stale.id = "secondary-stale";
    stale.members[0].pieces![1].additionalPrintAreas![0].geometryKey = "0".repeat(64);
    const savedStale = await studioSave.POST(req(stale));
    assert.equal(savedStale.status, 200);
    const staleAdd = await addToCart.POST(req({locale: "en"}, "buyer", "stale-multi-area"), {params: {id: stale.id}});
    assert.equal(staleAdd.status, 409);
    assert.match(await staleAdd.text(), /TEMPLATE_STALE/);
    assert.ok(![...db.store.keys()].some(key => key.startsWith("cart_items/")));
    const save = await studioSave.POST(req(ws));
    assert.equal(save.status, 200, await save.clone().text());
    const add = await addToCart.POST(req({locale: "ar"}, "buyer", "multi-area-idempotent"), {params: {id: ws.id}});
    assert.equal(add.status, 200, await add.clone().text());
    const cart = [...db.store.entries()].filter(([key]) => key.startsWith("cart_items/")).map(([,v]) => v);
    assert.equal(cart.length, 7);
    const requestQuote = await checkout.checkoutRequest(req({address_id: "addr-1", method: "shipping", locale: "ar"}), "quote");
    assert.equal(requestQuote.status, 200, await requestQuote.clone().text());
    const quote = await requestQuote.json();
    const stockKey = `products/${hat.id}/variants/${hat.variants[0].docId}`;
    const before = db.store.get(stockKey).sizes.Standard;
    const confirm = await checkout.checkoutRequest(req({quote_id: quote.quote_id, key: "confirm-multi-area", accepted: true,
      design_approved: true, design_approval_fingerprint: quote.design_approval_fingerprint, design_approval_version: quote.design_approval_version}), "confirm");
    assert.equal(confirm.status, 200, await confirm.clone().text());
    const {order_id} = await confirm.json();
    const items = [...db.store.entries()].filter(([key]) => key.startsWith("orders/" + order_id + "/items/")).map(([key,v]) => ({...v,id: key.split("/").pop()}));
    assert.equal(items.length, 7);
    assert.equal(db.store.get(stockKey).sizes.Standard, before - 4);
    for (const [id, exp] of expected) {
      const item = items.find(line => line.bundle_item_id === id);
      const cartLine = cart.find(line => line.bundle_item_id === id);
      const quoteLine = quote.lines.find((line: any) => line.bundle_item_id === id);
      assert.equal(cartLine.unit_price, exp.price);
      assert.equal(quoteLine.minor, exp.price * 100);
      assert.equal(item.unit_price, exp.price);
      assert.equal(item.quantity, exp.quantity);
      assert.deepEqual(new Set(item.selected_placement_ids), new Set(exp.areaIds));
      const plan = productionPlan(item);
      const phone = id === "m-phone";
      assert.equal(plan.length, phone ? 1 : exp.areaIds.length);
      assert.equal(new Set(plan.map(output => output.outputKey)).size, plan.length);
      for (const output of plan) {
        assert.equal(output.objects.length, phone ? 2 : 1);
        for (const object of output.objects) {
          assert.ok(output.placement.split("+").includes(object.assignedPlacementId));
          assert.equal(object.text, id + "-" + exp.areaIds.indexOf(object.assignedPlacementId));
          if (object.assignedPlacementId === "phone_lower_badge") assert.equal(object.clipPath.type, "rect");
        }
        assert.ok(item.blank_images[output.face]);
        assert.equal(quoteLine.blank_images[output.face], item.blank_images[output.face]);
      }
    }
    await areaTest.test("MATCHING-04A2: restore, ownership, independent copies and immutable checkout", async () => {
      const detail = await route("src/app/api/matching-bundles/[id]/route.ts", "studio-detail");
      const get = (id:string, who="buyer") => detail.GET(new Request("http://isolated/draft?studio=1", {
        headers:{authorization:"Bearer "+who},
      }), {params:{id}});
      const source = await (await get(ws.id)).json();
      const originalMaster = db.store.get("master_designs/"+source.master.id);
      originalMaster.assets=[{type:"sticker",id:"premium-1",url:premiumStickerLayer.src}];
      const before = structuredClone(db.store);
      assert.equal(source.bundle.status, "added_to_cart");
      const locked = await studioSave.POST(req({...ws, revision:source.bundle.masterRevision}));
      assert.equal(locked.status,409);
      assert.equal((await locked.json()).error,"BUNDLE_ALREADY_CONVERTED");
      const command = {copyFrom:ws.id,id:"independent-copy"};
      assert.equal((await get(ws.id,"other-buyer")).status,403);
      assert.equal((await studioSave.POST(req(command,"other-buyer"))).status,403);
      const copy = await studioSave.POST(req(command));
      assert.equal(copy.status,200,await copy.clone().text());
      assert.deepEqual(await (await studioSave.POST(req(command))).json(),await copy.json());
      const copied = await (await get(command.id)).json();
      assert.equal(copied.bundle.status,"draft");
      assert.notEqual(copied.master.id,source.master.id);
      assert.deepEqual(copied.master.canvasData, source.master.canvasData);
      assert.deepEqual(copied.master.assets, originalMaster.assets);
      assert.deepEqual(copied.bundle.items.map((i:any)=>({...i,bundleId:ws.id})),source.bundle.items);
      for(const name of ["cartItemIds","orderId","lastIdempotencyKey","lastPayloadHash","design_approved"])
        assert.equal(copied.bundle[name],undefined);
      const edited = {...ws,id:command.id,revision:1,title:"Edited copy"};
      assert.equal((await studioSave.POST(req(edited))).status,200);
      const reopened = await (await get(command.id)).json();
      assert.equal(reopened.bundle.title,edited.title);
      assert.equal(reopened.bundle.masterRevision,2);
      assert.deepEqual(reopened.master.assets,originalMaster.assets);
      assert.equal((await (await studioSave.POST(req(edited))).json()).error,"STALE_MASTER_REVISION");
      assert.equal((await (await studioSave.POST(req({...edited,revision:2,templateId:null}))).json()).error,"DRAFT_TEMPLATE_MISMATCH");
      for(const [status,reason] of [["converting","CONVERSION_IN_PROGRESS"],["ordered","BUNDLE_ORDERED"],["ready","DRAFT_READY"]]){
        const id = "test-"+status;
        db.store.set("matching_bundle_drafts/"+id,{...reopened.bundle,id,status});
        assert.equal((await (await studioSave.POST(req({...edited,id,revision:2}))).json()).error,reason);
      }
      const oldItems=ws.members.map((m,index)=>{
        const p=m.pieces![0];
        return {id:m.id,roleId:m.roleId,roleLabel:m.personalName,productId:p.productId,variantDocId:p.variantDocId,
          quantity:1,size:p.size,face:p.face,placementId:p.placementId,templateRevisionId:p.revision,
          targetPlacementRect:{x:20,y:10,width:300,height:400},
          adaptation:{scaleMultiplier:1.2,offsetX:4,offsetY:9,rotation:index===0?17:0}};
      });
      const oldId="editable-legacy";
      const legacy={id:oldId,userId:"buyer",title:"Archived family design",status:"ready",items:oldItems,
        templateId:template.id,masterDesignId:source.master.id,masterRevision:source.master.revision,masterRevisionHash:source.master.revisionHash};
      db.store.set("matching_bundle_drafts/"+oldId,legacy);
      db.store.set("matching_bundle_drafts/legacy-in-cart",{...legacy,id:"legacy-in-cart",status:"added_to_cart"});
      const legacyCopy=await studioSave.POST(req({id:"legacy-copy",copyFrom:"legacy-in-cart"}));
      assert.equal(legacyCopy.status,200,await legacyCopy.clone().text());
      const migrated=await (await get("legacy-copy")).json();
      for(const [index,row] of migrated.bundle.items.entries()){
        const item=oldItems[index];
        const native=adaptMasterDesignToTargetPlacement({canvasData:source.master.canvasData},item.targetPlacementRect,item.adaptation);
        const projected=projectStudioArt(memberArt(migrated.master.canvasData.objects,row),item.targetPlacementRect);
        for(const [i,layer] of native.adaptedObjects.entries())
          for(const field of ["left","top","angle","scaleX","scaleY"] as const)
            assert.ok(Math.abs((layer[field]??0)-((projected.adaptedObjects[i] as any)[field]??0))<1e-8);
      }
      if (process.env.MATCHING04A2_BROWSER === "1") {
        const {verifyDraftBrowser} = await import("./matching04a2-browser.mts");
        await verifyDraftBrowser({studioSave,detail,ws,products,template});
      }
      for(const [key,value] of before) assert.deepEqual(db.store.get(key),value,key);
    });
    if (process.env.MATCHING04A_VERIFY_ZIP === "1") {
      const {verifyMultiAreaPackages} = await import("./matching04a-browser.mts");
      await verifyMultiAreaPackages(order_id, items.filter(item => expected.has(item.bundle_item_id)));
    }
  });

  // Scenarios 1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 19, 20
  await t.test("Scenarios 1-5, 7-9, 11-12, 19-20: Full 7-piece multi-product quote, confirm, persistence, stock, pricing, idempotency, budgets & Admin export compatibility", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);
    const ws = make7PieceWorkspace();
    const saveRes = await studioSave.POST(req(ws, "buyer"));
    assert.equal(saveRes.status, 200, await saveRes.clone().text());
    const addRes = await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-03a5"), { params: { id: ws.id } });
    assert.equal(addRes.status, 200, await addRes.clone().text());

    // Record stock before checkout
    const shirtVarKey = `products/${shirt.id}/variants/${shirt.variants[0].docId}`;
    const hatVarKey = `products/${hat.id}/variants/${hat.variants[0].docId}`;
    const phoneVarKey = `products/${phone.id}/variants/${phone.variants[0].docId}`;
    const shirtLBefore = db.store.get(shirtVarKey).sizes.L;
    const shirt8YBefore = db.store.get(shirtVarKey).sizes["8Y"];
    const hatBefore = db.store.get(hatVarKey).sizes.Standard;
    const phoneBefore = db.store.get(phoneVarKey).stock ?? db.store.get(phoneVarKey).sizes?.Standard;

    // Tamper client price in cart_items to confirm server ignores client unit_price on quote/confirm
    for (const [k, v] of db.store.entries()) {
      if (k.startsWith("cart_items/")) {
        db.store.set(k, { ...v, unit_price: 1 });
      }
    }

    // Scenario 1: Quote 200 OK (no MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY)
    const qRes = await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"), "quote");
    assert.equal(qRes.status, 200);
    const quoteBody = await qRes.json();
    assert.equal(quoteBody.lines.length, 7);
    assert.ok(quoteBody.quote_id);
    assert.equal(quoteBody.shipping, 4500);
    assert.ok(quoteBody.lines.every((l: any) => l.minor > 100));
    assert.ok(quoteBody.lines.every((l: any) => l.bundle_member_name && typeof l.bundle_member_index === "number" && l.color_name));
    assert.ok(quoteBody.lines.filter((l: any) => l.product_family === "phone_case").every((l: any) => l.phone_case_preview_clip?.composedSvgPathNormalized));
    const phoneLines = quoteBody.lines.filter((l: any) => l.product_family === "phone_case");
    assert.equal(phoneLines.length, 2);
    for (const line of phoneLines) {
      assert.ok(resolvePhoneCasePreviewGeometry(line.production_snapshot, {
        placementMode: line.placement_mode,
        selectedPlacementIds: line.selected_placement_ids,
      }).ok, "Checkout must receive the verified mask for each phone case");
    }

    // Confirm with idempotency key
    const confirmKey = "confirm_key_03a5_abcdef";
    const cRes = await checkout.checkoutRequest(req({ quote_id: quoteBody.quote_id, key: confirmKey, accepted: true, design_approved: true, design_approval_fingerprint: quoteBody.design_approval_fingerprint, design_approval_version: quoteBody.design_approval_version }, "buyer"), "confirm");
    assert.equal(cRes.status, 200);
    const { order_id } = await cRes.json();
    assert.ok(order_id);
    confirmedOrderId = order_id;

    // Scenario 2 & 3: Order doc + 7 distinct items + matching_bundles summary
    const orderDoc = db.store.get("orders/" + order_id);
    assert.ok(orderDoc);
    assert.equal(orderDoc.has_matching_bundles, true);
    assert.equal(orderDoc.matching_bundles.length, 1);
    assert.equal(orderDoc.matching_bundles[0].member_count, 3);
    assert.equal(orderDoc.matching_bundles[0].piece_count, 7);
    assert.equal(orderDoc.matching_bundles[0].total_quantity, 7);

    confirmedItems = Array.from(db.store.entries())
      .filter(([k]) => k.startsWith(`orders/${order_id}/items/`))
      .map(([k, v]) => ({ id: k.split("/").pop(), ...v }));
    assert.equal(confirmedItems.length, 7);

    // Scenario 4: Same SKU pieces (2x L shirt, 2x Standard hat, 2x Phone case) are NEVER merged
    assert.equal(new Set(confirmedItems.map((i) => i.bundle_item_id)).size, 7);
    const grouped = groupCartItems(confirmedItems.map((i) => ({ ...i, title: i.product_name })));
    assert.equal(grouped.groups[0].memberCount, 3);
    assert.equal(grouped.groups[0].pieceCount, 7);
    assert.equal(grouped.groups[0].members.map((m) => m.pieces.length).join(","), "2,2,3");

    // Scenario 5 & 12: Aggregate stock deducted across shared SKUs
    assert.equal(db.store.get(shirtVarKey).sizes.L, shirtLBefore - 2);
    assert.equal(db.store.get(shirtVarKey).sizes["8Y"], shirt8YBefore - 1);
    assert.equal(db.store.get(hatVarKey).sizes.Standard, hatBefore - 2);
    const phoneAfter = db.store.get(phoneVarKey).stock ?? db.store.get(phoneVarKey).sizes?.Standard;
    assert.equal(phoneAfter, phoneBefore - 2);

    // Scenario 7: Cart cleared atomically
    assert.equal(Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length, 0);

    // Scenario 8: Idempotent confirm retry returns same order_id with NO duplicate deduction
    const cRetry = await checkout.checkoutRequest(req({ quote_id: quoteBody.quote_id, key: confirmKey, accepted: true, design_approved: true, design_approval_fingerprint: quoteBody.design_approval_fingerprint, design_approval_version: quoteBody.design_approval_version }, "buyer"), "confirm");
    assert.equal(cRetry.status, 200);
    assert.equal((await cRetry.json()).order_id, order_id);
    assert.equal(db.store.get(shirtVarKey).sizes.L, shirtLBefore - 2);

    // Scenario 9: Premium asset price charged once on child phone case
    const childPhoneItem = confirmedItems.find((i) => i.bundle_item_id === "c-phone");
    assert.ok(childPhoneItem);
    const premParts = childPhoneItem.breakdown.filter((b: any) => b.type === "premium_asset");
    assert.equal(premParts.length, 1);
    assert.equal(premParts[0].minor, 2200);

    // Scenario 11: Phone case snapshot integrity
    const phoneSnap = JSON.parse(childPhoneItem.production_snapshot).phone_case_snapshot;
    assert.ok(childPhoneItem.brand_id && childPhoneItem.model_id && childPhoneItem.print_mask_id);
    assert.ok(phoneSnap.outerPrintableRect && phoneSnap.composedSvgPathNormalized);

    // Scenario 19: Firestore payload budgets & zero base64
    let batchBytes = 0;
    for (const it of confirmedItems) {
      const jsonStr = JSON.stringify(it);
      assert.ok(!jsonStr.includes("data:image/"), "No base64 image in Firestore order item");
      const len = Buffer.byteLength(jsonStr, "utf8");
      assert.ok(len < 850000, `Item payload too big: ${len}`);
      batchBytes += len;
    }
    assert.ok(batchBytes < 4000000);
    assert.ok(Buffer.byteLength(JSON.stringify(quoteBody), "utf8") < 850000);

    // Scenario 20: Admin productionPlan & diagnoseProductionItem compatibility on ALL 7 pieces
    for (const orderItem of confirmedItems) {
      const plan = productionPlan(orderItem);
      assert.ok(plan.length >= 1, `Expected valid production plan for ${orderItem.bundle_item_id}`);
      const diags = diagnoseProductionItem(orderItem, "ar");
      assert.ok(diags.length >= 1);
      assert.ok(diags.every((d) => d.issues.length === 0), `Expected 0 issues for ${orderItem.bundle_item_id}: ${JSON.stringify(diags)}`);
    }
  });

  // Scenario 6 & 17: Aggregate SKU stock overflow & structured errors
  await t.test("Scenarios 6 & 17: Aggregate stock overflow & structured error propagation", async () => {
    seedDb();
    const shirtVarKey = `products/${shirt.id}/variants/${shirt.variants[0].docId}`;
    const vDoc = db.store.get(shirtVarKey);
    db.store.set("matching_collection_templates/" + template.id, template);

    const ws = make7PieceWorkspace("bundle-overflow");
    const saveRes = await studioSave.POST(req(ws, "buyer"));
    assert.equal(saveRes.status, 200, await saveRes.clone().text());
    assert.equal((await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-over"), { params: { id: ws.id } })).status, 200);
    // Drop stock after add-to-cart so aggregate demand (Father L + Mother L = 2 > 1) overflows at checkout quote
    db.store.set(shirtVarKey, { ...vDoc, sizes: { ...vDoc.sizes, L: 1 } });

    const qRes = await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"), "quote");
    assert.equal(qRes.status, 409);
    const errBody = await qRes.json();
    assert.equal(errBody.error, "NO_STOCK");
    assert.equal(errBody.checkName, "sku_stock_exceeded");
    assert.ok(errBody.line && errBody.memberLabel && errBody.pieceId && errBody.productId);
    assert.equal(Array.from(db.store.keys()).filter((k) => k.startsWith("orders/")).length, 0);
    assert.equal(Array.from(db.store.keys()).filter((k) => k.startsWith("cart_items/")).length, 7);

    // Scenario 17: NEEDS_REVIEW structured error when server art snapshot fails integrity check
    db.store.set(shirtVarKey, vDoc);
    const targetCartKey = Array.from(db.store.keys()).find((k) => k.startsWith("cart_items/") && db.store.get(k).bundle_item_id === "m-tshirt")!;
    const artKey = `checkout_art/${targetCartKey.split("/")[1]}`;
    db.store.set(artKey, { ...db.store.get(artKey), art_version: "tampered_hash" });
    const revRes = await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "ar" }, "buyer"), "quote");
    assert.equal(revRes.status, 409);
    const revErr = await revRes.json();
    assert.equal(revErr.error, "NEEDS_REVIEW");
    assert.equal(revErr.memberLabel, "الأم");
    assert.equal(revErr.pieceId, "m-tshirt");
    assert.ok(revErr.checkName && revErr.productId && revErr.productTitle);
  });

  // Scenario 10: Mutating live product after confirmation does not affect persisted snapshot or Admin export
  await t.test("Scenario 10: Order snapshots remain immutable if live product printArea/price changes", async () => {
    const prodPath = "products/" + shirt.id;
    const orig = db.store.get(prodPath);
    db.store.set(prodPath, {
      ...orig,
      base_price: 9999,
      customization_config: { faces: { front: { printArea: { left: 10, top: 10, width: 100, height: 100, targetDPI: 72 } } } },
    });
    const shirtItem = confirmedItems.find((i) => i.bundle_item_id === "f-tshirt");
    const plan = productionPlan(shirtItem);
    assert.ok(plan[0].config.targetDPI > 72);
    assert.notEqual(shirtItem.unit_price, 9999);
    db.store.set(prodPath, orig);
  });

  // Scenario 13: Apparel T-shirt with legacy bleed: 3 + mirrorMode: "NONE" (and block explicit outputBleedMm > 0)
  await t.test("Scenario 13: Legacy apparel bleed:3 + NONE passes checkout & Admin productionPlan while explicit outputBleedMm>0 still blocks", async () => {
    const shirtItem = confirmedItems.find((i) => i.bundle_item_id === "f-tshirt");
    const cloned = structuredClone(shirtItem);
    const snap = JSON.parse(cloned.production_snapshot);
    const faceCfg = Object.values<any>(snap.customization_config.faces)[0];
    delete faceCfg.printArea.outputBleedMm;
    delete faceCfg.printArea.safeMarginMm;
    faceCfg.printArea.bleed = 3;
    faceCfg.printArea.mirrorMode = "NONE";
    // Update coordinateFaces mirror to NONE to match area
    for (const cf of Object.values<any>(snap.coordinateFaces)) cf.mirror = "NONE";
    const cj = JSON.parse(cloned.canvas_json);
    for (const [fk, fv] of Object.entries<any>(cj)) {
      const f = JSON.parse(fv);
      f.coordinates.mirror = "NONE";
      cj[fk] = JSON.stringify(f);
    }
    cloned.production_snapshot = JSON.stringify(snap);
    cloned.canvas_json = JSON.stringify(cj);

    const plan = productionPlan(cloned);
    assert.equal(plan[0].mirror, false);
    assert.equal(plan[0].config.safeMarginMm, 3);
    assert.equal(plan[0].config.outputBleedMm, 0);

    // Explicit outputBleedMm > 0 must still block
    faceCfg.printArea.outputBleedMm = 2;
    cloned.production_snapshot = JSON.stringify(snap);
    assert.throws(() => productionPlan(cloned), /MAPPING/);
  });

  // Scenario 14: Mixed cart (bundle + standalone)
  await t.test("Scenario 14: Mixed cart (7-piece bundle + standalone item) confirms together", async () => {
    seedDb();
    db.store.set("matching_collection_templates/" + template.id, template);
    const ws = make7PieceWorkspace("bundle-mixed");
    const saveRes = await studioSave.POST(req(ws, "buyer"));
    assert.equal(saveRes.status, 200, await saveRes.clone().text());
    assert.equal((await addToCart.POST(req({ locale: "ar" }, "buyer", "idem-mix"), { params: { id: ws.id } })).status, 200);

    // Add standalone blank shirt M
    const stRes = await checkout.checkoutRequest(req({
      lines: [{ product_id: shirt.id, variant_id: `${shirt.variants[0].color}_M`, variant_doc_id: shirt.variants[0].docId, color: shirt.variants[0].color, size: "M", quantity: 2, design_type: "blank" }],
    }, "buyer"), "add");
    assert.equal(stRes.status, 200);

    const qRes = await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "tr" }, "buyer"), "quote");
    assert.equal(qRes.status, 200);
    const qBody = await qRes.json();
    assert.equal(qBody.lines.length, 8);

    const cRes = await checkout.checkoutRequest(req({ quote_id: qBody.quote_id, key: "mixed_confirm_key_1234", accepted: true, design_approved: true, design_approval_fingerprint: qBody.design_approval_fingerprint, design_approval_version: qBody.design_approval_version }, "buyer"), "confirm");
    assert.equal(cRes.status, 200);
    const { order_id } = await cRes.json();
    const orderItems = Array.from(db.store.entries()).filter(([k]) => k.startsWith(`orders/${order_id}/items/`));
    assert.equal(orderItems.length, 8);
  });

  // Scenario 15 & 16: Legacy 1-piece-per-member bundle & standalone order
  await t.test("Scenarios 15 & 16: Legacy single-piece-per-member bundle and standalone order backward compatibility", async () => {
    seedDb();
    const legacyTpl = { ...template, id: "tpl-legacy-03a5", slug: "legacy-03a5", designMode: "shared" as const };
    db.store.set("matching_collection_templates/" + legacyTpl.id, legacyTpl);
    let f = newMember("father", 1, "shared");
    f.personalName = "Father";
    f = addPieceToMember(f, makePieceFromSelection(f.id, chooseProduct(f, shirt, legacyTpl), "leg-f"));
    let m = newMember("mother", 1, "shared");
    m.personalName = "Mother";
    m = addPieceToMember(m, makePieceFromSelection(m.id, chooseProduct(m, shirt, legacyTpl), "leg-m"));
    const ws = { version: 2 as const, id: "legacy-2m", templateId: legacyTpl.id, policy: "shared" as const, slug: legacyTpl.slug, title: "Legacy", revision: 0, layers: [sharedRectLayer], members: [f, m] };
    const saveRes = await studioSave.POST(req(ws, "buyer"));
    assert.equal(saveRes.status, 200, await saveRes.clone().text());
    assert.equal((await addToCart.POST(req({ locale: "en" }, "buyer", "idem-leg"), { params: { id: ws.id } })).status, 200);
    const q1 = await (await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "en" }, "buyer"), "quote")).json();
    assert.equal(q1.lines.length, 2);
    const c1 = await checkout.checkoutRequest(req({ quote_id: q1.quote_id, key: "legacy_confirm_key_12", accepted: true, design_approved: true, design_approval_fingerprint: q1.design_approval_fingerprint, design_approval_version: q1.design_approval_version }, "buyer"), "confirm");
    assert.equal(c1.status, 200);

    // Standalone only
    const addStandalone = await checkout.checkoutRequest(req({
      lines: [{ product_id: hat.id, variant_id: `${hat.variants[0].color}_Standard`, variant_doc_id: hat.variants[0].docId, color: hat.variants[0].color, size: "Standard", quantity: 1, design_type: "blank" }],
    }, "buyer"), "add");
    assert.equal(addStandalone.status, 200);
    const q2 = await (await checkout.checkoutRequest(req({ address_id: "addr-1", method: "shipping", locale: "tr" }, "buyer"), "quote")).json();
    assert.equal(q2.lines.length, 1);
    const c2 = await checkout.checkoutRequest(req({ quote_id: q2.quote_id, key: "standalone_key_12345", accepted: true }, "buyer"), "confirm");
    assert.equal(c2.status, 200);
    const stOrderId = (await c2.json()).order_id;
    assert.equal(db.store.get("orders/" + stOrderId).has_matching_bundles, undefined);
  });

  // Scenario 18: Preview parser & phone case clip extractor
  await t.test("Scenario 18: Double-encoded & multi-face canvas_json parser + phone clip extractor", () => {
    const doubleEncoded = JSON.stringify({
      back: JSON.stringify({ width: 1000, height: 1000, objects: [{ type: "text", text: "Back" }] }),
      front: JSON.stringify({ width: 1000, height: 1000, objects: [{ name: "background", type: "rect" }, { type: "rect", fill: "#000" }] }),
    });
    const faces = parseCanvasJsonFaces(doubleEncoded);
    assert.equal(faces.length, 2);
    assert.equal(faces[0].faceKey, "front");
    assert.equal(faces[0].objects.length, 1);
    assert.equal(faces[1].faceKey, "back");

    const childPhoneItem = confirmedItems.find((i) => i.bundle_item_id === "c-phone");
    const clip = extractPhoneCasePreviewClip(childPhoneItem.production_snapshot);
    // MATCHING-03A5C.2: the clip is only a rect fallback; the real mask comes from the snapshot geometry.
    assert.ok(clip && clip.outerPrintableRect.width > 0 && clip.composedSvgPathNormalized === null);
    const maskGeo = resolvePhoneCasePreviewGeometry(childPhoneItem.production_snapshot);
    assert.ok(maskGeo.ok && maskGeo.geometry.outerPolygon.length >= 3 && maskGeo.geometry.exclusions.length >= 0);
  });
});
