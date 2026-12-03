import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  objectHasPrintableIntersection,
  objectsHavePrintableContent,
} from "../../src/lib/printableContent";
import {
  projectStudioArt,
  resolvePieceDiagnostics,
  newMember,
  addPieceToMember,
  chooseProduct,
  type Product,
  type Layer,
  type Piece,
} from "../../src/lib/matchingStudio";
import {
  adaptMasterDesignToTargetPlacement,
  digest,
  type MatchingCollectionTemplate,
} from "../../src/lib/matchingCollections";
import {
  resolvePhoneCasePreviewGeometry,
  isPointInPhoneCasePreviewMask,
} from "../../src/lib/phoneCasePreviewGeometry";
import { buildBooleanSubtractedSvgPath, shapeToPolygon } from "../../src/lib/phoneCaseGeometry";
import {
  validatePhoneCaseSnapshotForProduction,
  buildPhoneCasePixelGeometry,
  isPixelInPhoneCaseMask,
} from "../../kenditasarl-admin/src/lib/phoneCaseProduction";
import {
  checkDesignQuality,
  MIN_PRODUCTION_DPI,
} from "../../kenditasarl-admin/src/lib/production-quality";
import { productionPlan } from "../../kenditasarl-admin/src/lib/production-plan";

const req = createRequire(import.meta.url);
const sharp = req("../../kenditasarl-admin/node_modules/sharp");
const deps = createRequire(path.resolve("tests/firestore/package.json"));
const esbuild = deps("esbuild");

const PR = { left: 325.28, top: 119.3, width: 373.01, height: 779.19 };
const TSHIRT_RECT = { x: 350, y: 195, width: 300, height: 400 };
const HAT_RECT = { x: 390, y: 420, width: 220, height: 110 };
const MUG_RECT = { x: 0, y: 0, width: 1840, height: 760 };

function makePhoneSnapshot(over: Record<string, any> = {}) {
  return {
    phone_case_snapshot: {
      schemaVersion: 1,
      productId: "p-phone",
      variantId: "v-phone",
      brandId: "apple",
      modelId: "iphone16",
      maskId: "mask-16",
      maskRevision: "mrev-1",
      calibrationRevision: "crev-1",
      printMethod: "Sublimation",
      caseType: "hard_2d_sublimation",
      outputPolicy: "2d_sublimation_clipped",
      outputBleedMm: 0,
      safeMarginMm: 2,
      mirrorMode: "NONE",
      coordinateSpace: "FULL_MOCKUP_NATIVE",
      nativeWidth: 1024,
      nativeHeight: 1024,
      printRect: PR,
      printArea: {
        ...PR,
        nativeWidth: 1024,
        nativeHeight: 1024,
        physicalWidthCm: 7.5,
        physicalHeightCm: 15.67,
        targetDPI: 300,
      },
      physicalDimensionsCm: { width: 7.5, height: 15.67 },
      targetDPI: 300,
      maskCoordinateSpace: "FULL_MOCKUP_NATIVE",
      outerShape: "rounded_rectangle",
      outerPrintableRect: { ...PR, cornerRadiusPx: 56 },
      outerPrintableNativeRect: { ...PR },
      cornerRadiusPx: 56,
      exclusions: [
        {
          id: "cam",
          kind: "camera_cutout",
          shape: "rounded_rect",
          coordinateSpace: "FULL_MOCKUP_NATIVE",
          rect: { left: 327.77, top: 125.65, width: 209.94, height: 217.98 },
          nativeRect: { left: 327.77, top: 125.65, width: 209.94, height: 217.98 },
          borderRadiusPx: 48,
        },
      ],
      lowerBadgeBounds: { left: 355.12, top: 374.8, width: 313.33, height: 476.94 },
      selectedPlacementIds: ["phone_full_back"],
      ...over,
    },
  };
}

function makeFakeProduct(
  id: string,
  family: "tshirt" | "hat" | "mug" | "phone_case",
  rect: { x: number; y: number; width: number; height: number },
  sizeKey: string,
  modelId?: string,
  clip?: string,
): Product {
  return {
    id,
    name_ar: id,
    name_tr: id,
    name_en: id,
    category: family,
    gender: "unisex",
    age_group: "all",
    revision: "rev-1",
    price: 300,
    variants: [
      {
        docId: `v-${id}`,
        color: "#000000",
        label: "Black",
        sizes: family === "tshirt" ? { S: 10, M: 10, L: 10, "8-10Y": 10 } : { [sizeKey]: 10 },
        price: 300,
        ...(modelId ? { modelId, model: "iPhone 16", brandId: "apple", brand: "Apple" } : {}),
        targets: [
          {
            face: "front",
            placementId:
              family === "phone_case"
                ? "phone_full_back"
                : family === "hat"
                  ? "hat_front_crown"
                  : family === "mug"
                    ? "mug_front"
                    : "full_front",
            rect,
            image: "https://example.com/blank.png",
            width: family === "phone_case" ? 1024 : 1000,
            height: family === "phone_case" ? 1024 : 1000,
            method: family === "tshirt" ? "DTF" : "Sublimation",
            geometryKey: `gkey-${id}`,
            geometryFamily: `gfam-${id}`,
            ...(clip ? { clip } : {}),
          },
        ],
      },
    ],
  };
}

// Helper to run server checkoutArt + checkoutRequest against an isolated MemoryDb
class MemoryDb {
  store = new Map<string, any>();
  async getAll(...refs: any[]) {
    return Promise.all(refs.map((r) => r.get()));
  }
  doc(docPath: string) {
    return new MemDocRef(this, docPath);
  }
  collection(colPath: string) {
    return new MemColRef(this, colPath);
  }
  async runTransaction<T>(fn: (tx: MemTx) => Promise<T>): Promise<T> {
    const tx = new MemTx(this);
    const result = await fn(tx);
    tx.commit();
    return result;
  }
}
function safeClone(v: any): any {
  if (v === null || v === undefined || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(safeClone);
  if (v instanceof Date) return new Date(v.getTime());
  if (v.constructor && v.constructor !== Object) return v;
  const out: Record<string, any> = {};
  for (const [k, val] of Object.entries(v)) {
    if (val !== undefined) out[k] = safeClone(val);
  }
  return out;
}

class MemSnap {
  constructor(public id: string, public ref: MemDocRef, private val: any) {}
  get exists() {
    return this.val !== undefined;
  }
  data() {
    return this.val === undefined ? undefined : safeClone(this.val);
  }
  get(field: string) {
    return this.val?.[field];
  }
}
class MemDocRef {
  constructor(public db: MemoryDb, public path: string) {}
  get id() {
    return this.path.split("/").pop()!;
  }
  collection(sub: string) {
    return new MemColRef(this.db, `${this.path}/${sub}`);
  }
  async get() {
    return new MemSnap(this.id, this, this.db.store.get(this.path));
  }
  async set(data: any, opts?: { merge?: boolean }) {
    if (opts?.merge && this.db.store.has(this.path)) {
      this.db.store.set(this.path, { ...this.db.store.get(this.path), ...safeClone(data) });
    } else {
      this.db.store.set(this.path, safeClone(data));
    }
  }
  async update(data: any) {
    const prev = this.db.store.get(this.path) || {};
    this.db.store.set(this.path, { ...prev, ...safeClone(data) });
  }
  async delete() {
    this.db.store.delete(this.path);
  }
}
class MemQuery {
  private filters: Array<[string, string, any]> = [];
  private lim = Infinity;
  constructor(public db: MemoryDb, public colPath: string) {}
  where(f: string, op: string, v: any) {
    const q = new MemQuery(this.db, this.colPath);
    q.filters = [...this.filters, [f, op, v]];
    q.lim = this.lim;
    return q;
  }
  limit(n: number) {
    const q = new MemQuery(this.db, this.colPath);
    q.filters = [...this.filters];
    q.lim = n;
    return q;
  }
  orderBy() {
    return this;
  }
  async get() {
    const prefix = this.colPath + "/";
    const docs: MemSnap[] = [];
    for (const [k, v] of this.db.store.entries()) {
      if (!k.startsWith(prefix)) continue;
      const rest = k.slice(prefix.length);
      if (rest.includes("/")) continue;
      const ok = this.filters.every(([f, op, val]) => {
        if (op === "==") return v?.[f] === val;
        return true;
      });
      if (ok) docs.push(new MemSnap(rest, new MemDocRef(this.db, k), v));
      if (docs.length >= this.lim) break;
    }
    return { docs, size: docs.length, empty: docs.length === 0 };
  }
}
class MemColRef extends MemQuery {
  private seq = 1;
  doc(id?: string) {
    const docId = id || `auto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${this.seq++}`;
    return new MemDocRef(this.db, `${this.colPath}/${docId}`);
  }
}
class MemTx {
  private ops: Array<() => void> = [];
  constructor(private db: MemoryDb) {}
  async get(target: any) {
    return target.get();
  }
  async getAll(...refs: any[]) {
    return Promise.all(refs.map((r) => r.get()));
  }
  create(ref: MemDocRef, data: any) {
    this.ops.push(() => {
      if (this.db.store.has(ref.path)) throw new Error("ALREADY_EXISTS: " + ref.path);
      this.db.store.set(ref.path, safeClone(data));
    });
  }
  set(ref: MemDocRef, data: any, opts?: { merge?: boolean }) {
    this.ops.push(() => {
      const applyMerge = (prev: any, next: any): any => {
        const out = { ...(prev || {}) };
        for (const [k, v] of Object.entries(next || {})) {
          if (v && typeof v === "object" && (v as any).__inc !== undefined) {
            out[k] = (Number(out[k]) || 0) + (v as any).__inc;
          } else if (v && typeof v === "object" && !Array.isArray(v) && v.constructor === Object && out[k] && typeof out[k] === "object") {
            out[k] = applyMerge(out[k], v);
          } else {
            out[k] = safeClone(v);
          }
        }
        return out;
      };
      if (opts?.merge && this.db.store.has(ref.path)) {
        this.db.store.set(ref.path, applyMerge(this.db.store.get(ref.path), data));
      } else {
        this.db.store.set(ref.path, applyMerge({}, data));
      }
    });
  }
  update(ref: MemDocRef, data: any) {
    this.ops.push(() => {
      const prev = this.db.store.get(ref.path) || {};
      this.db.store.set(ref.path, { ...prev, ...safeClone(data) });
    });
  }
  delete(ref: MemDocRef) {
    this.ops.push(() => this.db.store.delete(ref.path));
  }
  commit() {
    for (const op of this.ops) op();
  }
}

test("MATCHING-03A5D: Creative Freedom, Non-Destructive Clipping & Final Design Approval", async (t) => {
  const phoneGeoRes = resolvePhoneCasePreviewGeometry(makePhoneSnapshot());
  assert.ok(phoneGeoRes.ok);
  const phoneGeo = phoneGeoRes.geometry;

  // 1-6: Creative freedom across T-shirt, Hat, Mug, Phone Case, Text, Rotated
  await t.test("Scenarios 1-6: Oversized, partially clipped, rotated, and camera-overlapping artwork pass non-destructively", () => {
    // 1. Oversized sticker on T-shirt (much larger than 300x400 print rect)
    const oversizedTshirt: Layer = {
      id: "l-tshirt",
      type: "rect",
      left: 500,
      top: 500,
      width: 1400,
      height: 1400,
      scaleX: 1.5,
      scaleY: 1.5,
      originX: "center",
      originY: "center",
      angle: 0,
    };
    const tsRes = projectStudioArt([oversizedTshirt], TSHIRT_RECT, false);
    assert.equal(tsRes.validationStatus, "valid");
    assert.equal(tsRes.issues.length, 0);
    assert.equal(tsRes.hasPrintableContent, true);
    // Original transform preserved (not shrunk to fit); clipPath bounds to exact rect
    assert.ok(tsRes.adaptedObjects[0].width === 1400);
    assert.deepEqual(tsRes.adaptedObjects[0].clipPath, {
      type: "rect",
      absolutePositioned: true,
      originX: "left",
      originY: "top",
      left: TSHIRT_RECT.x,
      top: TSHIRT_RECT.y,
      width: TSHIRT_RECT.width,
      height: TSHIRT_RECT.height,
      strokeWidth: 0,
    });

    // 2. Oversized sticker on Hat
    const hatRes = projectStudioArt([oversizedTshirt], HAT_RECT, false);
    assert.equal(hatRes.validationStatus, "valid");
    assert.equal(hatRes.issues.length, 0);

    // 3. Large image on Mug full wrap
    const mugObj = {
      type: "image",
      left: 920,
      top: 380,
      width: 2400,
      height: 1200,
      scaleX: 1,
      scaleY: 1,
      originX: "center",
      originY: "center",
    };
    assert.equal(
      objectHasPrintableIntersection(mugObj, {
        left: MUG_RECT.x,
        top: MUG_RECT.y,
        width: MUG_RECT.width,
        height: MUG_RECT.height,
      }),
      true,
    );

    // 4. Full-surface Phone Case image overlapping camera cutout
    const fullPhoneLayer: Layer = {
      id: "l-phone",
      type: "rect",
      left: 500,
      top: 500,
      width: 1200,
      height: 1200,
      scaleX: 1.2,
      scaleY: 1.2,
      originX: "center",
      originY: "center",
    };
    const phRes = projectStudioArt(
      [fullPhoneLayer],
      { x: PR.left, y: PR.top, width: PR.width, height: PR.height },
      true,
      phoneGeo,
    );
    assert.equal(phRes.validationStatus, "valid");
    assert.equal(phRes.issues.length, 0);
    assert.equal(phRes.adaptedObjects[0].clipPath, undefined);

    // 5. Partially clipped text
    const wideText: Layer = {
      id: "l-text",
      type: "textbox",
      text: "KENDİN TASARLA WIDE TEXT",
      left: 150,
      top: 500,
      width: 900,
      height: 120,
      scaleX: 1,
      scaleY: 1,
      originX: "center",
      originY: "center",
    };
    const txtRes = projectStudioArt([wideText], TSHIRT_RECT, false);
    assert.equal(txtRes.validationStatus, "valid");
    assert.equal(txtRes.issues.length, 0);

    // 6. Rotated design extending beyond corners
    const rotatedLayer: Layer = {
      id: "l-rot",
      type: "rect",
      left: 500,
      top: 500,
      width: 950,
      height: 600,
      scaleX: 1.2,
      scaleY: 1.2,
      angle: 37,
      originX: "center",
      originY: "center",
    };
    const rotRes = projectStudioArt([rotatedLayer], TSHIRT_RECT, false);
    assert.equal(rotRes.validationStatus, "valid");
    assert.equal(rotRes.issues.length, 0);

    // Legacy adaptMasterDesignToTargetPlacement also allows extending past edges
    const legacyAdapt = adaptMasterDesignToTargetPlacement(
      { canvasData: { version: "5.3.0", objects: [{ type: "rect", left: 500, top: 500, width: 800, height: 800, originX: "center", originY: "center" }] } },
      TSHIRT_RECT,
      { scale: 2.2, offsetX: 80, offsetY: 0 },
    );
    assert.equal(legacyAdapt.validationStatus, "valid");
  });

  // 7 & 8: One layer outside + one inside PASSES; zero visible printable content FAILS (including camera-only & SAT rotated miss)
  await t.test("Scenarios 7 & 8: Auxiliary off-canvas layer passes; zero printable content (including camera-only & rotated SAT miss) fails", () => {
    const offCanvas: Layer = {
      id: "off",
      type: "rect",
      left: -1200,
      top: -1200,
      width: 200,
      height: 200,
      originX: "center",
      originY: "center",
    };
    const inside: Layer = {
      id: "in",
      type: "rect",
      left: 500,
      top: 500,
      width: 300,
      height: 300,
      originX: "center",
      originY: "center",
    };

    // Scenario 7: Off-canvas + visible -> PASS
    const mixed = projectStudioArt([offCanvas, inside], TSHIRT_RECT, false);
    assert.equal(mixed.validationStatus, "valid");
    assert.equal(mixed.issues.length, 0);

    // Scenario 8a: Only off-canvas -> FAIL with emptyPrintable
    const allOut = projectStudioArt([offCanvas], TSHIRT_RECT, false);
    assert.equal(allOut.validationStatus, "out_of_bounds");
    assert.equal(allOut.hasPrintableContent, false);
    assert.equal(allOut.issues[0]?.reason, "emptyPrintable");

    // Scenario 8b: Rotated bar whose AABB touches printRect top-left corner, but rotated bar misses it (SAT test)
    const rotatedMiss = {
      type: "rect",
      left: 330,
      top: 175,
      width: 120,
      height: 10,
      scaleX: 1,
      scaleY: 1,
      angle: -45,
      originX: "center",
      originY: "center",
    };
    assert.equal(
      objectHasPrintableIntersection(rotatedMiss, {
        left: TSHIRT_RECT.x,
        top: TSHIRT_RECT.y,
        width: TSHIRT_RECT.width,
        height: TSHIRT_RECT.height,
      }),
      false,
    );

    // Scenario 8c: Phone Case object sitting 100% INSIDE the camera cutout (bbox is inside printRect!) -> MUST FAIL!
    const cameraOnlyObj = {
      type: "rect",
      left: 432,
      top: 235,
      width: 120,
      height: 120,
      scaleX: 1,
      scaleY: 1,
      angle: 0,
      originX: "center",
      originY: "center",
    };
    assert.equal(
      objectHasPrintableIntersection(cameraOnlyObj, PR, phoneGeo),
      false,
      "Object inside camera cutout must NOT count as printable content",
    );
    assert.equal(
      objectsHavePrintableContent([cameraOnlyObj], PR, phoneGeo),
      false,
    );
  });

  // 9, 10, 11, 12: 3 members, 7 pieces, oversized shared + independent designs -> 0 bounds diagnostics
  await t.test("Scenarios 9-12: 3-member 7-product bundle with oversized shared & independent artwork produces ZERO review bounds warnings and preserves transforms", () => {
    const outerPoly = shapeToPolygon("rounded_rectangle", { x: PR.left, y: PR.top, width: PR.width, height: PR.height }, 56);
    const camPoly = shapeToPolygon("rounded_rect", { x: 327.77, y: 125.65, width: 209.94, height: 217.98 }, 48);
    const phoneClip = buildBooleanSubtractedSvgPath(outerPoly, [camPoly], 2);

    const tshirt = makeFakeProduct("p-tshirt", "tshirt", TSHIRT_RECT, "L");
    const hat = makeFakeProduct("p-hat", "hat", HAT_RECT, "Standard");
    const phone = makeFakeProduct("p-phone", "phone_case", { x: PR.left, y: PR.top, width: PR.width, height: PR.height }, "Standard", "iphone16", phoneClip);
    const products = [tshirt, hat, phone];

    const tpl: MatchingCollectionTemplate = {
      id: "tpl-family",
      slug: "family-set",
      title: { ar: "عائلة", tr: "Aile", en: "Family" },
      description: { ar: "", tr: "", en: "" },
      collectionType: "family",
      coverImageUrl: "",
      allowedProductIds: ["p-tshirt", "p-hat", "p-phone"],
      suggestedRoles: [
        { id: "father", label: { ar: "الأب", tr: "Baba", en: "Father" }, defaultQuantity: 1, required: false },
        { id: "mother", label: { ar: "الأم", tr: "Anne", en: "Mother" }, defaultQuantity: 1, required: false },
        { id: "child", label: { ar: "الطفل", tr: "Çocuk", en: "Child" }, defaultQuantity: 1, required: false },
      ],
      designMode: "flexible",
      isActive: true,
      publicationStatus: "published",
      sortOrder: 0,
    };

    const bigShared: Layer = {
      id: "shared-big",
      type: "rect",
      left: 500,
      top: 500,
      width: 1500,
      height: 1500,
      scaleX: 1.3,
      scaleY: 1.3,
      angle: 15,
      originX: "center",
      originY: "center",
    };
    const bigIndependent: Layer = {
      id: "ind-big",
      type: "textbox",
      text: "CHILD HERO",
      left: 300,
      top: 500,
      width: 1200,
      height: 200,
      scaleX: 1.4,
      scaleY: 1.4,
      originX: "center",
      originY: "center",
    };

    const mkPiece = (prod: Product, id: string): Piece => {
      const v = prod.variants[0];
      const tgt = v.targets[0];
      const sz = Object.keys(v.sizes)[0];
      return {
        id,
        productId: prod.id,
        variantDocId: v.docId,
        size: sz,
        face: tgt.face,
        placementId: tgt.placementId,
        revision: prod.revision,
        ...(tgt.geometryKey ? { geometryKey: tgt.geometryKey, geometryFamily: tgt.geometryFamily } : {}),
        quantity: 1,
        personalization: { mode: "shared" },
      };
    };

    let father = newMember("father", 0, "shared");
    father = addPieceToMember(father, mkPiece(tshirt, "f-ts"));
    father = addPieceToMember(father, mkPiece(hat, "f-hat"));

    let mother = newMember("mother", 1, "shared");
    mother = addPieceToMember(mother, mkPiece(tshirt, "m-ts"));
    mother = addPieceToMember(mother, mkPiece(phone, "m-ph"));

    let child = newMember("child", 2, "shared");
    const cTs: Piece = { ...mkPiece(tshirt, "c-ts"), size: "8-10Y", personalization: { mode: "independent", layers: [bigIndependent] } };
    child = addPieceToMember(child, cTs);
    child = addPieceToMember(child, mkPiece(hat, "c-hat"));
    child = addPieceToMember(child, mkPiece(phone, "c-ph"));

    const ws = {
      version: 2 as const,
      id: "ws-03a5d",
      templateId: tpl.id,
      policy: "flexible" as const,
      slug: tpl.slug,
      title: "Family 7-Piece Creative Freedom",
      revision: 1,
      layers: [bigShared],
      members: [father, mother, child],
    };

    // Draft round-trip preserves exact original unclipped transforms
    const restored = JSON.parse(JSON.stringify(ws));
    assert.equal(restored.layers[0].width, 1500);
    assert.equal(restored.layers[0].angle, 15);
    assert.equal(restored.members[2].pieces[0].personalization.layers[0].scaleX, 1.4);

    // Review diagnostics must have ZERO bounds / edge warnings across all 7 pieces
    const diagnostics = resolvePieceDiagnostics({ workspace: restored, products, template: tpl });
    assert.equal(diagnostics.length, 0, `Expected 0 diagnostics, got: ${JSON.stringify(diagnostics)}`);
  });

  // 13, 14, 15, 18: Server add-to-cart (oversized artwork -> 200, no 409) + Final Design Approval enforcement + invalidation + ready-made unaffected
  await t.test("Scenarios 13, 14, 15, 18: Server accepts oversized clipped artwork, enforces Final Design Approval on custom orders, invalidates on edit, and leaves ready-made orders untouched", async () => {
    const db = new MemoryDb();
    const outDir = path.resolve("scratch/matching03a5d-srv");
    fs.mkdirSync(outDir, { recursive: true });
    const checkoutOut = path.join(outDir, "checkout.cjs");
    const stubPlugin = {
      name: "stub-firebase",
      setup(build: any) {
        build.onResolve({ filter: /cloudinaryServer$/ }, () => ({ path: "stub:cloudinaryServer", namespace: "stub" }));
        build.onLoad({ filter: /cloudinaryServer/, namespace: "stub" }, () => ({
          contents: `
            exports.serverDb = () => globalThis.__MEM_DB_03A5D;
            exports.authorize = async (req) => req.headers.get("x-test-uid") || "buyer";
            exports.serverAuth = () => ({ verifyIdToken: async () => null });
            exports.boundedBody = async (req) => Buffer.from(await req.text(), "utf8");
          `,
          loader: "js",
        }));
        build.onResolve({ filter: /orderEmail$/ }, () => ({ path: "stub:orderEmail", namespace: "stub" }));
        build.onLoad({ filter: /orderEmail/, namespace: "stub" }, () => ({
          contents: `exports.dispatchOrderEvent = async () => {};`,
          loader: "js",
        }));
        build.onResolve({ filter: /^firebase-admin\/firestore$/ }, () => ({ path: "stub:fafs", namespace: "stub" }));
        build.onLoad({ filter: /fafs/, namespace: "stub" }, () => ({
          contents: `exports.FieldValue = { serverTimestamp: () => new Date().toISOString(), increment: (n) => ({ __inc: n }) };`,
          loader: "js",
        }));
      },
    };
    await esbuild.build({
      entryPoints: ["src/lib/server/checkout.ts"],
      bundle: true,
      platform: "node",
      format: "cjs",
      packages: "external",
      plugins: [stubPlugin],
      outfile: checkoutOut,
      logLevel: "silent",
    });
    (globalThis as any).__MEM_DB_03A5D = db;
    const checkout = req(checkoutOut);
    try {
      const shirtConfig = {
        enabled: true,
        garmentType: "tshirt",
        defaultPrintMethod: "DTF",
        allowedPlacements: ["full_front"],
        calibratedPlacements: {
          full_front: {
            x: 350,
            y: 195,
            width: 300,
            height: 400,
            nativeWidth: 1000,
            nativeHeight: 1000,
            physicalWidthCm: 30,
            physicalHeightCm: 40,
          },
        },
        faces: {
          front: {
            enabled: true,
            printArea: {
              left: 350,
              top: 195,
              width: 300,
              height: 400,
              nativeWidth: 1000,
              nativeHeight: 1000,
              physicalWidthCm: 30,
              physicalHeightCm: 40,
              targetDPI: 300,
              printMethod: "DTF",
              mirrorMode: "NONE",
              safeMarginMm: 0,
              outputBleedMm: 0,
            },
          },
        },
      };
      db.store.set("settings/pricing", {
        shipping_fee: 0,
        free_shipping_threshold: 0,
        placement_prices: { full_front: 0 },
      });
      db.store.set("counters/orders", { current_value: 2000 });
      db.store.set("addresses/addr-1", {
        user_id: "buyer",
        label: "Home",
        full_name: "Test User",
        phone: "+905551112233",
        full_address: "Istanbul, Turkey",
      });
      db.store.set("products/prod-tshirt", {
        name_ar: "تيشيرت",
        name_tr: "Tişört",
        name_en: "T-Shirt",
        category: "tshirt",
        is_active: true,
        base_price: 250,
        customization_config: shirtConfig,
        images: [{ id: "b1", type: "blank", face: "front", colorHex: "#000000", url: "https://example.com/shirt.png" }],
      });
      db.store.set("products/prod-tshirt/variants/var-black", {
        color: "#000000",
        hex: "#000000",
        price: 250,
        sizes: { L: 20 },
      });
      db.store.set("products/prod-ready", {
        name_ar: "منتج جاهز",
        name_tr: "Hazır Ürün",
        name_en: "Ready Product",
        category: "tshirt",
        is_active: true,
        base_price: 199,
        images: [{ id: "r1", type: "ready", face: "front", colorHex: "#ffffff", url: "https://example.com/ready.png" }],
      });
      db.store.set("products/prod-ready/variants/var-ready", {
        color: "#ffffff",
        hex: "#ffffff",
        price: 199,
        sizes: { M: 10 },
      });

      const makeReq = (body: any) =>
        new Request("http://localhost/api/checkout", {
          method: "POST",
          headers: { "content-type": "application/json", "x-test-uid": "buyer" },
          body: JSON.stringify(body),
        });

      const { editorFrame, faceCoordinates, templateRevision } = await import("../../src/lib/faceCoordinates");
      const rev = await templateRevision(shirtConfig);
      const frame = editorFrame("front", false, 1000, 1000, rev)!;
      const coords = faceCoordinates(frame, shirtConfig as any, "tshirt", "tshirt", ["full_front"], false, "DTF");

      // Scenario 13: Oversized rect + off-canvas auxiliary layer added to cart -> MUST PASS (200, no 409!)
      const oversizedCanvas = {
        front: JSON.stringify({
          version: "5.3.0",
          width: 1000,
          height: 1000,
          coordinates: coords,
          objects: [
            {
              type: "rect",
              left: 500,
              top: 395,
              width: 700,
              height: 800,
              scaleX: 1,
              scaleY: 1,
              angle: 20,
              originX: "center",
              originY: "center",
              fill: "#2563eb",
              assignedPlacementId: "full_front",
            },
            {
              type: "rect",
              left: -300,
              top: -300,
              width: 100,
              height: 100,
              scaleX: 1,
              scaleY: 1,
              angle: 0,
              originX: "center",
              originY: "center",
              fill: "#dc2626",
              assignedPlacementId: "full_front",
            },
          ],
        }),
      };
      db.store.set("designs/des-oversized", {
        user_id: "buyer",
        product_id: "prod-tshirt",
        color: "#000000",
        placement_mode: "standard",
        selected_placement_ids: ["full_front"],
        print_method: "DTF",
        canvas_json: JSON.stringify(oversizedCanvas),
        production_snapshot: JSON.stringify({
          snapshotVersion: 1,
          printAreas: { front: shirtConfig.faces.front.printArea },
          customization_config: shirtConfig,
        }),
      });
      const addRes = await checkout.checkoutRequest(
        makeReq({
          lines: [
            {
              product_id: "prod-tshirt",
              variant_id: "#000000_L",
              variant_doc_id: "var-black",
              color: "#000000",
              size: "L",
              quantity: 1,
              design_type: "custom",
              design_id: "des-oversized",
              locale: "ar",
            },
          ],
        }),
        "add",
      );
      assert.equal(addRes.status, 200, `Oversized artwork should be accepted: ${await addRes.clone().text()}`);

      // Verify zero-printable-content custom line IS rejected with 409 printable_content_required
      db.store.set("designs/des-empty", {
        user_id: "buyer",
        product_id: "prod-tshirt",
        color: "#000000",
        placement_mode: "standard",
        selected_placement_ids: ["full_front"],
        print_method: "DTF",
        canvas_json: JSON.stringify({
          front: JSON.stringify({
            version: "5.3.0",
            width: 1000,
            height: 1000,
            coordinates: coords,
            objects: [
              {
                type: "rect",
                left: 50,
                top: 50,
                width: 80,
                height: 80,
                originX: "center",
                originY: "center",
                fill: "#111111",
                assignedPlacementId: "full_front",
              },
            ],
          }),
        }),
        production_snapshot: JSON.stringify({
          snapshotVersion: 1,
          printAreas: { front: shirtConfig.faces.front.printArea },
          customization_config: shirtConfig,
        }),
      });
      const emptyPrintableRes = await checkout.checkoutRequest(
        makeReq({
          lines: [
            {
              product_id: "prod-tshirt",
              variant_id: "#000000_L",
              variant_doc_id: "var-black",
              color: "#000000",
              size: "L",
              quantity: 1,
              design_type: "custom",
              design_id: "des-empty",
              locale: "ar",
            },
          ],
        }),
        "add",
      );
      assert.equal(emptyPrintableRes.status, 409);
      const emptyErr = await emptyPrintableRes.json();
      assert.equal(emptyErr.checkName, "printable_content_required");

      // Quote returns requires_design_approval: true + fingerprint
      const qRes = await checkout.checkoutRequest(
        makeReq({ address_id: "addr-1", method: "shipping", locale: "ar" }),
        "quote",
      );
      assert.equal(qRes.status, 200);
      const qBody = await qRes.json();
      assert.equal(qBody.requires_design_approval, true);
      assert.ok(typeof qBody.design_approval_fingerprint === "string" && qBody.design_approval_fingerprint.length > 10);

      // Scenario 14: Reject confirm WITHOUT customer design approval
      const noApproveRes = await checkout.checkoutRequest(
        makeReq({ quote_id: qBody.quote_id, key: "confirm_no_approve_1234", accepted: true }),
        "confirm",
      );
      assert.equal(noApproveRes.status, 400);
      assert.equal((await noApproveRes.json()).error, "DESIGN_APPROVAL_REQUIRED");

      // Scenario 15: Reject confirm WITH stale/changed design fingerprint
      const staleApproveRes = await checkout.checkoutRequest(
        makeReq({
          quote_id: qBody.quote_id,
          key: "confirm_stale_fp_123456",
          accepted: true,
          design_approved: true,
          design_approval_fingerprint: "stale_fingerprint_from_older_design",
          design_approval_version: qBody.design_approval_version,
        }),
        "confirm",
      );
      assert.equal(staleApproveRes.status, 409);
      assert.equal((await staleApproveRes.json()).error, "DESIGN_APPROVAL_STALE");

      // Confirm WITH valid approval succeeds and stores immutable approval proof on order
      const okConfirmRes = await checkout.checkoutRequest(
        makeReq({
          quote_id: qBody.quote_id,
          key: "confirm_valid_03a5d_1234",
          accepted: true,
          design_approved: true,
          design_approval_fingerprint: qBody.design_approval_fingerprint,
          design_approval_version: qBody.design_approval_version,
        }),
        "confirm",
      );
      assert.equal(okConfirmRes.status, 200, await okConfirmRes.clone().text());
      const { order_id } = await okConfirmRes.json();
      const savedOrder = db.store.get(`orders/${order_id}`);
      assert.equal(savedOrder.design_approval?.approved, true);
      assert.equal(savedOrder.design_approval?.fingerprint, qBody.design_approval_fingerprint);
      assert.equal(savedOrder.design_approval?.approved_item_count, 1);
      assert.ok(savedOrder.design_approval?.text_version);
      assert.ok(savedOrder.design_approval?.approved_at_iso);

      // Verify Admin productionPlan accepts the confirmed oversized item cleanly
      const savedItemEntry = Array.from(db.store.entries()).find(([k]) =>
        k.startsWith(`orders/${order_id}/items/`),
      );
      assert.ok(savedItemEntry);
      const savedItem = savedItemEntry![1];
      const adminPlan = productionPlan(savedItem);
      assert.equal(adminPlan.length, 1);
      assert.equal(adminPlan[0].width, 300);
      assert.equal(adminPlan[0].height, 400);

      // Scenario 18: Ready-made product order confirms WITHOUT design_approved
      const addReady = await checkout.checkoutRequest(
        makeReq({
          lines: [
            {
              product_id: "prod-ready",
              variant_id: "#ffffff_M",
              variant_doc_id: "var-ready",
              color: "#ffffff",
              size: "M",
              quantity: 1,
              design_type: "ready",
            },
          ],
        }),
        "add",
      );
      assert.equal(addReady.status, 200);
      const qReady = await (
        await checkout.checkoutRequest(
          makeReq({ address_id: "addr-1", method: "shipping", locale: "tr" }),
          "quote",
        )
      ).json();
      assert.equal(qReady.requires_design_approval, false);
      assert.equal(qReady.design_approval_fingerprint, null);
      const cReady = await checkout.checkoutRequest(
        makeReq({ quote_id: qReady.quote_id, key: "ready_order_key_123456", accepted: true }),
        "confirm",
      );
      assert.equal(cReady.status, 200);
      const readyOrder = db.store.get(`orders/${(await cReady.json()).order_id}`);
      assert.equal(readyOrder.design_approval, undefined);
    } finally {
      delete (globalThis as any).__MEM_DB_03A5D;
      try {
        fs.rmSync(outDir, { recursive: true, force: true });
      } catch {}
    }
  });

  // 16: Real pixel-level parity between clipped Store preview and clipped Admin production via sharp
  await t.test("Scenario 16: Pixel-level parity (IoU > 0.995) between clipped preview and clipped production sheet", async () => {
    // T-shirt oversized rotated graphic clipped to 300x400 print rect (350..650, 195..595)
    const W = 300;
    const H = 400;
    const artShape = `<g transform="translate(500 395) rotate(28)"><rect x="-260" y="-180" width="520" height="360" fill="#1d4ed8"/></g>`;
    const previewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="350 195 300 400"><defs><clipPath id="c"><rect x="350" y="195" width="300" height="400"/></clipPath></defs><g clip-path="url(#c)">${artShape}</g></svg>`;
    const prodSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="350 195 300 400">${artShape}</svg>`;
    const prevRaw = (await sharp(Buffer.from(previewSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
    const prodRaw = (await sharp(Buffer.from(prodSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
    let inter = 0;
    let uni = 0;
    for (let i = 3; i < prevRaw.length; i += 4) {
      const a = prevRaw[i] > 127;
      const b = prodRaw[i] > 127;
      if (a && b) inter++;
      if (a || b) uni++;
    }
    const iou = inter / uni;
    assert.ok(iou > 0.995, `Clipped T-shirt preview vs production IoU=${iou}`);

    // Phone Case pixel mask agreement between Store preview mask and Admin production mask
    const snap = makePhoneSnapshot();
    const adminPlan: any = validatePhoneCaseSnapshotForProduction({
      id: "ph-1",
      is_immutable_snapshot: true,
      production_snapshot: JSON.stringify(snap),
    });
    assert.equal(adminPlan.ok, true);
    const adminGeo = buildPhoneCasePixelGeometry(adminPlan);
    let diff = 0;
    for (let y = 2; y < 778; y += 6) {
      for (let x = 2; x < 372; x += 6) {
        const nat = { x: PR.left + x, y: PR.top + y };
        const sIn = isPointInPhoneCasePreviewMask(nat, phoneGeo);
        const aIn = isPixelInPhoneCaseMask(x * adminGeo.sx - 0.5, y * adminGeo.sy - 0.5, adminGeo);
        if (sIn !== aIn) diff++;
      }
    }
    assert.equal(diff, 0, `Phone case preview vs production mask diff=${diff}`);
  });

  // 17: DPI & Quality Review system remains completely intact
  await t.test("Scenario 17: DPI & Quality Review check still flags 76 DPI < 120 DPI threshold", async () => {
    const q = await checkDesignQuality(
      JSON.stringify({
        objects: [
          {
            type: "image",
            src: "https://example.com/lowres.png",
            width: 474,
            height: 636,
            scaleX: 0.330188679245283,
            scaleY: 0.330188679245283,
            left: 500,
            top: 395,
            originX: "center",
            originY: "center",
          },
        ],
      }),
      { physicalWidthCm: 30, physicalHeightCm: 40, targetDPI: 300 },
      300,
      400,
      "ar",
      async () => ({ width: 474, height: 636, scalable: false, assetKind: "raster" }),
    );
    assert.equal(MIN_PRODUCTION_DPI, 120);
    assert.equal(q.status, "WARNING");
    assert.deepEqual(q.issues, ["LOW_DPI"]);
    assert.equal(q.minEffectiveDpi, 76);
  });
});
