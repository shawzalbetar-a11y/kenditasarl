/**
 * Preview-side phone case mask geometry (Store).
 *
 * Mirrors the geometry part of the Admin production validator
 * (`validatePhoneCaseSnapshotForProduction` + `applyPhoneCaseCanvasMask`) so every
 * preview clips artwork exactly like the production PNG:
 *   Outer polygon \ Union(exclusions) [∩ lower-badge rect]
 * computed ONLY from the immutable order/cart `phone_case_snapshot`.
 *
 * It deliberately does NOT use `composedSvgPathNormalized`: snapshots created before
 * MATCHING-03A5C.2 may contain a corrupted path (see buildBooleanSubtractedSvgPath).
 */
import {
  pointToNative,
  shapeToPolygon,
  type PhoneCasePoint,
} from "./phoneCaseGeometry";

export type PhoneCasePreviewGeometry = {
  nativeWidth: number;
  nativeHeight: number;
  blankImageUrl?: string;
  printRect: { left: number; top: number; width: number; height: number };
  outerPolygon: PhoneCasePoint[];
  exclusions: Array<{ id: string; polygon: PhoneCasePoint[]; svgPathData?: string; pathIsLocal?: boolean }>;
  lowerBadgeRect: { left: number; top: number; width: number; height: number } | null;
  maskRevision: string | null;
  calibrationRevision: string | null;
};

export type PhoneCasePreviewGeometryResult =
  | { ok: true; geometry: PhoneCasePreviewGeometry }
  | { ok: false; reason: string };

const positive = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v > 0;

function parseJson(raw: unknown): any {
  if (raw == null) return null;
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function resolvePhoneCasePreviewGeometry(
  productionSnapshot: unknown,
  opts: { placementMode?: string | null; selectedPlacementIds?: string[] | null } = {},
): PhoneCasePreviewGeometryResult {
  const ps = parseJson(productionSnapshot)?.phone_case_snapshot;
  if (!ps || typeof ps !== "object") {
    return { ok: false, reason: "MISSING_SNAPSHOT" };
  }

  if (!ps.maskRevision || !ps.calibrationRevision) {
    return { ok: false, reason: "MISSING_REVISIONS" };
  }
  const pr = ps.printRect || ps.printArea;
  const printLeft = Number(pr?.left ?? pr?.x);
  const printTop = Number(pr?.top ?? pr?.y);
  const printWidth = Number(pr?.width);
  const printHeight = Number(pr?.height);
  if (
    !Number.isFinite(printLeft) ||
    !Number.isFinite(printTop) ||
    !positive(printWidth) ||
    !positive(printHeight)
  ) {
    return { ok: false, reason: "INVALID_PRINT_RECT" };
  }
  const printRect = {
    left: printLeft,
    top: printTop,
    width: printWidth,
    height: printHeight,
    nativeWidth: Number(ps.nativeWidth ?? pr?.nativeWidth ?? ps.printArea?.nativeWidth),
    nativeHeight: Number(ps.nativeHeight ?? pr?.nativeHeight ?? ps.printArea?.nativeHeight),
  };

  if (!positive(printRect.nativeWidth) || !positive(printRect.nativeHeight)) {
    return { ok: false, reason: "INVALID_NATIVE_FRAME" };
  }
  const outerShape = String(ps.outerShape || "");
  if (!["rectangle", "rounded_rectangle", "circle", "ellipse", "polygon"].includes(outerShape)) {
    return { ok: false, reason: "UNSUPPORTED_OUTER_SHAPE" };
  }
  const rawOuter = ps.outerPrintableNativeRect || ps.outerPrintableRect;
  if (!rawOuter || !positive(rawOuter.width) || !positive(rawOuter.height)) {
    return { ok: false, reason: "MISSING_OUTER_RECT" };
  }
  const maskSpace: "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL" =
    ps.maskCoordinateSpace ||
    (ps.outerPrintableNativeRect
      ? "FULL_MOCKUP_NATIVE"
      : ps.exclusions?.[0]?.coordinateSpace === "PRINT_AREA_LOCAL" ||
          (rawOuter.left === 0 && rawOuter.top === 0 && rawOuter.width <= printWidth + 0.5)
        ? "PRINT_AREA_LOCAL"
        : "FULL_MOCKUP_NATIVE");
  const outerBox = ps.outerPrintableNativeRect
    ? ps.outerPrintableNativeRect
    : maskSpace === "PRINT_AREA_LOCAL"
      ? {
          left: printLeft + (rawOuter.left ?? 0),
          top: printTop + (rawOuter.top ?? 0),
          width: rawOuter.width,
          height: rawOuter.height,
        }
      : {
          left: Number(rawOuter.left ?? printLeft),
          top: Number(rawOuter.top ?? printTop),
          width: rawOuter.width,
          height: rawOuter.height,
        };
  const cornerRadiusPx = Number(ps.cornerRadiusPx ?? rawOuter.cornerRadiusPx ?? 0);

  let outerPolygon: PhoneCasePoint[];
  if (outerShape === "polygon") {
    const src: PhoneCasePoint[] | undefined = Array.isArray(ps.outerPolygonNative)
      ? ps.outerPolygonNative
      : Array.isArray(ps.outerPolygonPoints)
        ? ps.outerPolygonPoints.map((pt: PhoneCasePoint) => pointToNative(pt, maskSpace, printRect))
        : undefined;
    if (!src || src.length < 3 || src.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
      return { ok: false, reason: "INVALID_OUTER_POLYGON" };
    }
    outerPolygon = src.map((p) => ({ x: p.x, y: p.y }));
  } else {
    outerPolygon = shapeToPolygon(
      outerShape as any,
      { x: outerBox.left, y: outerBox.top, width: outerBox.width, height: outerBox.height },
      cornerRadiusPx,
    );
  }
  if (outerPolygon.length < 3) return { ok: false, reason: "INVALID_OUTER_POLYGON" };

  if (!Array.isArray(ps.exclusions)) {
    return { ok: false, reason: "MISSING_EXCLUSIONS" };
  }
  const exclusions: PhoneCasePreviewGeometry["exclusions"] = [];
  for (const ex of ps.exclusions) {
    if (
      !ex ||
      !["rect", "rounded_rect", "circle", "ellipse", "polygon", "path"].includes(ex.shape)
    ) {
      return { ok: false, reason: "UNSUPPORTED_EXCLUSION" };
    }
    const exSpace: "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL" = ex.coordinateSpace || maskSpace;
    const nat = ex.nativeRect;
    const raw = ex.rect;
    const box =
      nat && positive(nat.width) && positive(nat.height)
        ? { x: Number(nat.left ?? nat.x ?? 0), y: Number(nat.top ?? nat.y ?? 0), width: nat.width, height: nat.height }
        : raw && positive(raw.width) && positive(raw.height)
          ? {
              x: (exSpace === "PRINT_AREA_LOCAL" ? printLeft : 0) + Number(raw.left ?? raw.x ?? 0),
              y: (exSpace === "PRINT_AREA_LOCAL" ? printTop : 0) + Number(raw.top ?? raw.y ?? 0),
              width: raw.width,
              height: raw.height,
            }
          : null;
    if (!box || !Number.isFinite(box.x) || !Number.isFinite(box.y)) {
      return { ok: false, reason: "INVALID_EXCLUSION_GEOMETRY" };
    }
    let polygon: PhoneCasePoint[];
    if (ex.shape === "polygon") {
      const pts: PhoneCasePoint[] | undefined = Array.isArray(ex.pointsNative)
        ? ex.pointsNative
        : Array.isArray(ex.points)
          ? ex.points.map((pt: PhoneCasePoint) => pointToNative(pt, exSpace, printRect))
          : undefined;
      if (!pts || pts.length < 3 || pts.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
        return { ok: false, reason: "INVALID_EXCLUSION_POLYGON" };
      }
      polygon = pts.map((p) => ({ x: p.x, y: p.y }));
    } else if (ex.shape === "path") {
      if (typeof ex.svgPathData !== "string" || !ex.svgPathData.trim()) {
        return { ok: false, reason: "INVALID_EXCLUSION_PATH" };
      }
      polygon = shapeToPolygon("rect", box, 0);
    } else {
      polygon = shapeToPolygon(ex.shape, box, Number(ex.borderRadiusPx ?? ex.cornerRadiusPx ?? 0));
    }
    exclusions.push({
      id: String(ex.id || `ex_${exclusions.length + 1}`),
      polygon,
      ...(ex.shape === "path" ? { svgPathData: ex.svgPathData, pathIsLocal: exSpace === "PRINT_AREA_LOCAL" } : {}),
    });
  }

  const selectedIds: string[] = Array.isArray(ps.selectedPlacementIds)
    ? ps.selectedPlacementIds
    : Array.isArray(opts.selectedPlacementIds)
      ? opts.selectedPlacementIds
      : [];
  const isLowerBadgeOnly =
    opts.placementMode !== "free" &&
    selectedIds.includes("phone_lower_badge") &&
    !selectedIds.includes("phone_full_back");
  const lb = ps.lowerBadgeBounds;
  const lowerBadgeRect =
    isLowerBadgeOnly && lb && positive(lb.width) && positive(lb.height) &&
    Number.isFinite(lb.left) && Number.isFinite(lb.top)
      ? { left: lb.left, top: lb.top, width: lb.width, height: lb.height }
      : null;
  if (isLowerBadgeOnly && !lowerBadgeRect) return { ok: false, reason: "MISSING_BADGE_BOUNDS" };

  return {
    ok: true,
    geometry: {
      nativeWidth: printRect.nativeWidth,
      nativeHeight: printRect.nativeHeight,
      ...(typeof ps.blankImageUrl === "string" && { blankImageUrl: ps.blankImageUrl }),
      printRect: { left: printLeft, top: printTop, width: printWidth, height: printHeight },
      outerPolygon,
      exclusions,
      lowerBadgeRect,
      maskRevision: ps.maskRevision ?? null,
      calibrationRevision: ps.calibrationRevision ?? null,
    },
  };
}

function tracePolygon(ctx: CanvasRenderingContext2D, pts: PhoneCasePoint[]) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/**
 * Clips the rendered artwork canvas (which spans exactly `geometry.printRect`) to the
 * same region as the production mask (destination-out per exclusion so overlaps never
 * invert). Same compositing order as Admin `applyPhoneCaseCanvasMask`.
 */
export function applyPhoneCasePreviewMask(
  artCanvas: HTMLCanvasElement,
  geometry: PhoneCasePreviewGeometry,
): void {
  const w = artCanvas.width;
  const h = artCanvas.height;
  const sx = w / geometry.printRect.width;
  const sy = h / geometry.printRect.height;
  const toPx = (p: PhoneCasePoint): PhoneCasePoint => ({
    x: (p.x - geometry.printRect.left) * sx,
    y: (p.y - geometry.printRect.top) * sy,
  });

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d");
  const actx = artCanvas.getContext("2d");
  if (!mctx || !actx) throw new Error("MASK_CONTEXT");

  mctx.fillStyle = "#ffffff";
  tracePolygon(mctx, geometry.outerPolygon.map(toPx));
  mctx.fill("nonzero");

  mctx.globalCompositeOperation = "destination-out";
  for (const ex of geometry.exclusions) {
    if (ex.svgPathData) {
      mctx.save();
      mctx.scale(sx, sy);
      if (!ex.pathIsLocal) mctx.translate(-geometry.printRect.left, -geometry.printRect.top);
      mctx.fill(new Path2D(ex.svgPathData), "nonzero");
      mctx.restore();
    } else {
      tracePolygon(mctx, ex.polygon.map(toPx));
      mctx.fill("nonzero");
    }
  }

  if (geometry.lowerBadgeRect) {
    const lb = geometry.lowerBadgeRect;
    mctx.globalCompositeOperation = "destination-in";
    mctx.fillRect((lb.left - geometry.printRect.left) * sx, (lb.top - geometry.printRect.top) * sy, lb.width * sx, lb.height * sy);
  }

  actx.save();
  actx.globalCompositeOperation = "destination-in";
  actx.drawImage(mask, 0, 0);
  actx.restore();
}

/** Pure membership test mirroring the mask above (used by tests / no-canvas callers). */
export function isPointInPhoneCasePreviewMask(
  p: PhoneCasePoint,
  geometry: PhoneCasePreviewGeometry,
): boolean {
  const inside = (pt: PhoneCasePoint, poly: PhoneCasePoint[]) => {
    let ins = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) ins = !ins;
    }
    return ins;
  };
  if (!inside(p, geometry.outerPolygon)) return false;
  for (const ex of geometry.exclusions) if (inside(p, ex.polygon)) return false;
  if (geometry.lowerBadgeRect) {
    const lb = geometry.lowerBadgeRect;
    if (p.x < lb.left || p.x > lb.left + lb.width || p.y < lb.top || p.y > lb.top + lb.height) return false;
  }
  return true;
}
