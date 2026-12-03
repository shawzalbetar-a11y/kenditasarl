import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import {
  buildBooleanSubtractedSvgPath as storeBuild,
  shapeToPolygon,
} from "../../src/lib/phoneCaseGeometry";
import {
  resolvePhoneCasePreviewGeometry,
  isPointInPhoneCasePreviewMask,
} from "../../src/lib/phoneCasePreviewGeometry";
import { buildBooleanSubtractedSvgPath as adminBuild } from "../../kenditasarl-admin/src/lib/phoneCaseGeometry";
import {
  validatePhoneCaseSnapshotForProduction,
  buildPhoneCasePixelGeometry,
  isPixelInPhoneCaseMask,
} from "../../kenditasarl-admin/src/lib/phoneCaseProduction";

const req = createRequire(import.meta.url);
const sharp = req("../../kenditasarl-admin/node_modules/sharp");

// Geometry values copied from the read-only phone_case_snapshot of ORD-1093
// (cZGUe8cPSyzdTUNTfOry / Zf0LtkzCGO0Cd9rPhMf1).
const PR = { left: 325.28, top: 119.3, width: 373.01, height: 779.19 };
function snapshot(over: Record<string, any> = {}) {
  return {
    phone_case_snapshot: {
      schemaVersion: 1,
      productId: "p",
      variantId: "v",
      brandId: "b",
      modelId: "m",
      maskId: "mask",
      maskRevision: "mrev",
      calibrationRevision: "crev",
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
      printArea: { ...PR, nativeWidth: 1024, nativeHeight: 1024, physicalWidthCm: 7.5, physicalHeightCm: 15.67, targetDPI: 300 },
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
const item = (snap: any, extra: Record<string, any> = {}) => ({
  id: "x",
  is_immutable_snapshot: true,
  production_snapshot: JSON.stringify(snap),
  ...extra,
});

async function rasterCoverage(pathD: string, w: number, h: number, vbW: number, vbH: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vbW} ${vbH}" preserveAspectRatio="none"><rect width="${vbW}" height="${vbH}" fill="black"/><path d="${pathD}" fill="white" fill-rule="evenodd"/></svg>`;
  const { data } = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true });
  return data as Buffer;
}
function iou(a: Buffer, b: Buffer) {
  let inter = 0;
  let uni = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] > 127;
    const y = b[i] > 127;
    if (x && y) inter++;
    if (x || y) uni++;
  }
  return inter / uni;
}

test("MATCHING-03A5C.2: unified phone case geometry", async (t) => {
  const outerPoly = shapeToPolygon("rounded_rectangle", { x: PR.left, y: PR.top, width: PR.width, height: PR.height }, 56);
  const camPoly = shapeToPolygon("rounded_rect", { x: 327.77, y: 125.65, width: 209.94, height: 217.98 }, 48);
  const norm = (p: { x: number; y: number }) => ({ x: (p.x - PR.left) / PR.width, y: (p.y - PR.top) / PR.height });

  await t.test("boolean path is scale-invariant (normalized == native), pixel IoU via sharp", async () => {
    const W = 187;
    const H = 390;
    const nativeD = storeBuild(outerPoly, [camPoly], 2);
    const normD = storeBuild(outerPoly.map(norm), [camPoly.map(norm)], 5);
    const nativeRaster = await rasterCoverage(
      // translate native path into the print-rect box
      nativeD.replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_m, x, y) => `${(+x - PR.left).toFixed(2)} ${(+y - PR.top).toFixed(2)}`),
      W, H, PR.width, PR.height,
    );
    const normRaster = await rasterCoverage(normD, W, H, 1, 1);
    const q = iou(nativeRaster, normRaster);
    assert.ok(q > 0.995, `normalized vs native IoU ${q}`);

    // The corrupted legacy path from the ORD-1093 snapshot must be clearly different
    const legacy = "M 0.84987 0 L 0.87916 0.00138 L 0.90732 0.00547 L 1 0.07187 L 1 0.92813 L 0 0.92813 Z";
    const legacyRaster = await rasterCoverage(legacy, W, H, 1, 1);
    assert.ok(iou(nativeRaster, legacyRaster) < 0.8, "legacy corrupted path must not match true geometry");
  });

  await t.test("admin and store boolean builders agree on normalized input", () => {
    const a = adminBuild(outerPoly.map(norm), [camPoly.map(norm)], 5);
    const s = storeBuild(outerPoly.map(norm), [camPoly.map(norm)], 5);
    assert.ok((a.match(/M/g) || []).length === (s.match(/M/g) || []).length);
    assert.ok((a.match(/M/g) || []).length === 2);
    assert.ok(a.length > 1000);
  });

  await t.test("store preview geometry equals admin production plan (polygons)", () => {
    const snap = snapshot();
    const storeRes = resolvePhoneCasePreviewGeometry(snap);
    const plan: any = validatePhoneCaseSnapshotForProduction(item(snap));
    assert.equal(storeRes.ok, true);
    assert.equal(plan.ok, true);
    if (!storeRes.ok) return;
    assert.deepEqual(storeRes.geometry.outerPolygon, plan.outerPolygonNative);
    assert.deepEqual(storeRes.geometry.exclusions.map((e) => e.polygon), plan.exclusions.map((e: any) => e.polygonNative));
    assert.deepEqual(storeRes.geometry.printRect, { left: plan.printRect.left, top: plan.printRect.top, width: plan.printRect.width, height: plan.printRect.height });
  });

  await t.test("per-pixel mask agreement store preview vs production (full case + lower badge)", () => {
    for (const lowerOnly of [false, true]) {
      const snap = snapshot(lowerOnly ? { selectedPlacementIds: ["phone_lower_badge"] } : {});
      const storeRes = resolvePhoneCasePreviewGeometry(snap, { placementMode: "standard" });
      const plan: any = validatePhoneCaseSnapshotForProduction(item(snap, { placement_mode: "standard" }));
      assert.ok(storeRes.ok && plan.ok);
      if (!storeRes.ok) return;
      const geo = buildPhoneCasePixelGeometry(plan);
      let total = 0;
      let mismatch = 0;
      let inside = 0;
      for (let y = 1.5; y < 780; y += 3) {
        for (let x = 1.5; x < 373; x += 3) {
          const nat = { x: PR.left + (x / 373) * PR.width, y: PR.top + (y / 780) * PR.height };
          const a = isPointInPhoneCasePreviewMask(nat, storeRes.geometry);
          const b = isPixelInPhoneCaseMask((nat.x - PR.left) * geo.sx - 0.5, (nat.y - PR.top) * geo.sy - 0.5, geo);
          total++;
          if (a !== b) mismatch++;
          if (a) inside++;
        }
      }
      assert.equal(mismatch, 0, `lowerOnly=${lowerOnly}: ${mismatch}/${total} pixels differ`);
      assert.ok(inside > 0);
      if (lowerOnly) assert.ok(storeRes.geometry.lowerBadgeRect);
      else assert.equal(storeRes.geometry.lowerBadgeRect, null);
    }
  });

  await t.test("artwork scenarios: small, large, rotated, camera-crossing", () => {
    const res = resolvePhoneCasePreviewGeometry(snapshot());
    assert.ok(res.ok);
    if (!res.ok) return;
    const g = res.geometry;
    const frac = (poly: { x: number; y: number }[]) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      poly.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
      const inPoly = (pt: any) => {
        let ins = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i], b = poly[j];
          if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) ins = !ins;
        }
        return ins;
      };
      let tot = 0, vis = 0;
      for (let y = minY; y <= maxY; y += 1.5) for (let x = minX; x <= maxX; x += 1.5) {
        if (!inPoly({ x, y })) continue;
        tot++;
        if (isPointInPhoneCasePreviewMask({ x, y }, g)) vis++;
      }
      return vis / tot;
    };
    const rect = (cx: number, cy: number, w: number, h: number, deg = 0) => {
      const r = (deg * Math.PI) / 180;
      return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({
        x: cx + x * Math.cos(r) - y * Math.sin(r),
        y: cy + x * Math.sin(r) + y * Math.cos(r),
      }));
    };
    // small + large (ORD-1093 sticker area) fully below the camera
    assert.equal(frac(rect(511.8, 508.9, 60, 60)), 1);
    assert.equal(frac(rect(511.8, 508.9, 261.1, 261.1)), 1);
    // rotated sticker below camera
    assert.equal(frac(rect(511.8, 600, 200, 200, 30)), 1);
    // artwork centred on the camera: camera area removed, rest kept
    const cross = frac(rect(432.7, 234.6, 300, 300));
    // expected: (printRect ∩ art) minus camera ≈ 0.27 of the 300x300 art box (art also overhangs outside the print rect)
    assert.ok(cross > 0.23 && cross < 0.30, `camera-crossing visible fraction ${cross}`);
    assert.equal(isPointInPhoneCasePreviewMask({ x: 432.7, y: 234.6 }, g), false);
    assert.equal(isPointInPhoneCasePreviewMask({ x: 600, y: 234.6 }, g), true);
    // rounded outer corner is excluded, matching production
    assert.equal(isPointInPhoneCasePreviewMask({ x: PR.left + 1, y: PR.top + PR.height - 1 }, g), false);
    // full-surface artwork covering the whole printRect
    const full = frac(rect(PR.left + PR.width / 2, PR.top + PR.height / 2, PR.width, PR.height));
    // 1 - camera(~43.8k)/printRect(290.6k) - rounded corners(~2.7k) ≈ 0.84
    assert.ok(full > 0.82 && full < 0.86, `full-surface visible fraction ${full}`);
  });

  await t.test("unverifiable geometry is reported, not silently approximated", () => {
    assert.equal(resolvePhoneCasePreviewGeometry({}).ok, false);
    assert.equal(resolvePhoneCasePreviewGeometry(snapshot({ exclusions: undefined })).ok, false);
    assert.equal(resolvePhoneCasePreviewGeometry(snapshot({ outerPrintableRect: undefined, outerPrintableNativeRect: undefined })).ok, false);
    assert.equal(resolvePhoneCasePreviewGeometry(snapshot({ exclusions: [{ id: "x", shape: "star", rect: { left: 1, top: 1, width: 5, height: 5 } }] })).ok, false);
  });

  await t.test("independent of corrupted stored composedSvgPathNormalized", () => {
    const bad = snapshot({ composedSvgPathNormalized: "M 0.84987 0 L 1 0.07187 L 1 0.92813 L 0 0.92813 Z" });
    const clean = snapshot();
    const a = resolvePhoneCasePreviewGeometry(bad);
    const b = resolvePhoneCasePreviewGeometry(clean);
    assert.ok(a.ok && b.ok);
    assert.deepEqual(a.ok && a.geometry, b.ok && b.geometry);
  });
  await t.test("store thumbnail wiring: real mask, explicit unverified warning, no composed-path clip", async () => {
    const fs = await import("node:fs");
    const entry = fs.readFileSync("src/components/matching/BundlePieceThumbnail.tsx", "utf8");
    assert.match(entry, /dynamic\(\(\) => import\("\.\/BundlePieceThumbnailBrowser"\),\s*\{\s*ssr: false/);
    assert.doesNotMatch(entry, /from ["'](?:fabric|canvas|jsdom)["']/);
    const thumb = fs.readFileSync("src/components/matching/BundlePieceThumbnailBrowser.tsx", "utf8");
    assert.match(thumb, /resolvePhoneCasePreviewGeometry\(/);
    assert.match(thumb, /applyPhoneCasePreviewMask\(canvas\.getElement\(\)/);
    assert.match(thumb, /previewMaskUnverified/);
    const preview = fs.readFileSync("src/lib/bundlePreview.ts", "utf8");
    assert.match(preview, /composedSvgPathNormalized: null/);
    for (const l of ["en", "ar", "tr"]) {
      const m = JSON.parse(fs.readFileSync(`messages/${l}.json`, "utf8"));
      assert.ok(m.Cart.previewMaskUnverified, `Cart.previewMaskUnverified missing in ${l}`);
    }
  });
});
