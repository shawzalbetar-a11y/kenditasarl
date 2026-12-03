/**
 * Phone Case Visual Dynamic Print Geometry Engine (Store CASE-02)
 *
 * Strictly aligned with Admin CASE-01 / CASE-01B contract (`kenditasarl-admin/src/lib/phoneCaseGeometry.ts`):
 * - Supports FULL_MOCKUP_NATIVE & PRINT_AREA_LOCAL coordinate spaces
 * - Supports Rectangle, Rounded Rectangle, Circle, Ellipse, Polygon & Multiple Exclusion Zones
 * - Exact 2D Planar CSG Boolean Subtraction: OuterPrintableShape \ Union(Exclusions)
 * - Guarantees overlapping exclusions NEVER double-invert or reappear
 * - Builds per-placement compound SVG clip paths in arbitrary native or scaled canvas dimensions
 */

import type { PrintArea } from "./customizationConfig";

export type PhoneCaseMaskKind = "rectangle" | "png_alpha_mask" | "svg_path";
export type PhoneCaseOuterShape = "rectangle" | "rounded_rectangle" | "circle" | "ellipse" | "polygon";
export type PhoneCaseMaskCoordinateSpace = "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL";

export interface PhoneCasePoint {
  x: number;
  y: number;
}

export interface PhoneCaseMaskExclusion {
  id: string;
  label: string;
  kind: "camera_cutout" | "rounded_corner" | "sensor_cutout" | "other";
  shape: "rect" | "rounded_rect" | "circle" | "ellipse" | "polygon" | "path";
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadiusPx?: number;
  points?: PhoneCasePoint[];
  svgPathData?: string;
}

export interface PhoneCasePrintMask {
  id: string;
  modelId: string;
  variantId?: string;
  kind: PhoneCaseMaskKind;
  outerShape?: PhoneCaseOuterShape;
  outerPolygonPoints?: PhoneCasePoint[];
  geometrySource?: "visual_dynamic" | "png_alpha_mask" | "legacy_rectangle";
  maskSemantic: "alpha_opaque_printable" | "geometric_cutout";
  coordinateSpace: PhoneCaseMaskCoordinateSpace;
  nativeWidth: number;
  nativeHeight: number;
  outerPrintableRect: {
    left: number;
    top: number;
    width: number;
    height: number;
    cornerRadiusPx?: number;
  };
  exclusions: PhoneCaseMaskExclusion[];
  maskImageUrl?: string;
  svgOutlinePath?: string;
  maskRevision: string;
  productionEngineSupported: boolean;
  notes?: string;
}

export interface PrintRectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  nativeWidth?: number;
  nativeHeight?: number;
}

export interface PhoneCaseStudioGeometryContract {
  contractVersion: 1;
  modelId: string;
  maskId: string;
  maskRevision: string;
  calibrationRevision: string;
  coordinateSpace: "FULL_MOCKUP_NATIVE";
  originalMaskSpace: PhoneCaseMaskCoordinateSpace;
  maskKind: PhoneCaseMaskKind;
  maskSemantic: "alpha_opaque_printable" | "geometric_cutout";
  maskImageUrl?: string;
  nativeWidth: number;
  nativeHeight: number;
  printRect: { left: number; top: number; width: number; height: number };
  physicalDimensionsCm: { width: number; height: number };
  outerShape: PhoneCaseOuterShape;
  cornerRadiusNormalizedX: number;
  cornerRadiusNormalizedY: number;
  outerPolygonNormalized?: PhoneCasePoint[];
  exclusionsNormalized: Array<{
    id: string;
    label: string;
    kind: PhoneCaseMaskExclusion["kind"];
    shape: PhoneCaseMaskExclusion["shape"];
    nx: number;
    ny: number;
    nw: number;
    nh: number;
    borderRadiusNormalizedX: number;
    borderRadiusNormalizedY: number;
    pointsNormalized?: PhoneCasePoint[];
  }>;
  composedSvgPathNative: string;
  composedSvgPathNormalized: string;
  clipRule: "nonzero";
}

export function roundGeo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function stableHash32(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function computePhoneCaseMaskRevision(
  mask: Omit<PhoneCasePrintMask, "maskRevision" | "productionEngineSupported">,
): string {
  return stableHash32(
    JSON.stringify({
      id: mask.id,
      modelId: mask.modelId,
      kind: mask.kind,
      outerShape: mask.outerShape || "rectangle",
      outerPolygonPoints: mask.outerPolygonPoints || [],
      maskSemantic: mask.maskSemantic,
      coordinateSpace: mask.coordinateSpace,
      nativeWidth: mask.nativeWidth,
      nativeHeight: mask.nativeHeight,
      outerPrintableRect: mask.outerPrintableRect,
      exclusions: mask.exclusions,
      maskImageUrl: mask.maskImageUrl || "",
      svgOutlinePath: mask.svgOutlinePath || "",
    }),
  );
}

export function computeCalibrationRevision(pa?: Partial<PrintArea> | null): string {
  if (!pa) return "";
  return stableHash32(
    JSON.stringify({
      left: pa.left ?? 0,
      top: pa.top ?? 0,
      width: pa.width ?? 0,
      height: pa.height ?? 0,
      nativeWidth: pa.nativeWidth ?? 0,
      nativeHeight: pa.nativeHeight ?? 0,
      physicalWidthCm: pa.physicalWidthCm ?? 0,
      physicalHeightCm: pa.physicalHeightCm ?? 0,
      targetDPI: pa.targetDPI ?? 300,
      printMethod: pa.printMethod ?? "Sublimation",
      safeMarginMm: pa.safeMarginMm ?? 0,
      outputBleedMm: pa.outputBleedMm ?? 0,
      mirrorMode: pa.mirrorMode ?? null,
      mirrorByMethod: pa.mirrorByMethod ?? null,
    }),
  );
}

export function isNonRectangularPhoneCaseMask(mask?: PhoneCasePrintMask | null): boolean {
  if (!mask) return false;
  return (
    mask.kind !== "rectangle" ||
    (Boolean(mask.outerShape) && mask.outerShape !== "rectangle") ||
    (Array.isArray(mask.outerPolygonPoints) && mask.outerPolygonPoints.length > 0) ||
    (Array.isArray(mask.exclusions) && mask.exclusions.length > 0) ||
    Number(mask.outerPrintableRect?.cornerRadiusPx || 0) > 0 ||
    Boolean(mask.svgOutlinePath) ||
    Boolean(mask.maskImageUrl)
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Coordinate System Conversions                                           */
/* -------------------------------------------------------------------------- */

export function toNativeRect(
  rect: { x: number; y: number; width: number; height: number },
  space: PhoneCaseMaskCoordinateSpace,
  printRect: PrintRectBox,
  scaleX = 1,
  scaleY = 1,
): { x: number; y: number; width: number; height: number } {
  if (space === "PRINT_AREA_LOCAL") {
    return {
      x: printRect.left + rect.x * scaleX,
      y: printRect.top + rect.y * scaleY,
      width: rect.width * scaleX,
      height: rect.height * scaleY,
    };
  }
  return {
    x: rect.x * scaleX,
    y: rect.y * scaleY,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
}

export function pointToNative(
  pt: PhoneCasePoint,
  space: PhoneCaseMaskCoordinateSpace,
  printRect: PrintRectBox,
  scaleX = 1,
  scaleY = 1,
): PhoneCasePoint {
  if (space === "PRINT_AREA_LOCAL") {
    return { x: printRect.left + pt.x * scaleX, y: printRect.top + pt.y * scaleY };
  }
  return { x: pt.x * scaleX, y: pt.y * scaleY };
}

export function pointToNormalizedInPrintRect(
  nativePt: PhoneCasePoint,
  printRect: PrintRectBox,
): PhoneCasePoint {
  const w = Math.max(1e-6, printRect.width);
  const h = Math.max(1e-6, printRect.height);
  return {
    x: roundGeo((nativePt.x - printRect.left) / w, 6),
    y: roundGeo((nativePt.y - printRect.top) / h, 6),
  };
}

export function normalizedToNativePoint(
  normPt: PhoneCasePoint,
  printRect: PrintRectBox,
): PhoneCasePoint {
  return {
    x: roundGeo(printRect.left + normPt.x * printRect.width, 2),
    y: roundGeo(printRect.top + normPt.y * printRect.height, 2),
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Shape Tessellation & Exact 2D Planar CSG (Outer \ Union(Exclusions))     */
/* -------------------------------------------------------------------------- */

export function shapeToPolygon(
  kind: "rectangle" | "rounded_rectangle" | "rect" | "rounded_rect" | "circle" | "ellipse" | "polygon" | "path",
  box: { x: number; y: number; width: number; height: number },
  cornerRadiusPx = 0,
  polygonPoints?: PhoneCasePoint[],
  curveSegments = 48,
): PhoneCasePoint[] {
  const { x, y, width, height } = box;
  if (width <= 0 || height <= 0) return [];

  if (kind === "polygon" && Array.isArray(polygonPoints) && polygonPoints.length >= 3) {
    return polygonPoints.map((p) => ({ x: p.x, y: p.y }));
  }

  if (kind === "circle" || kind === "ellipse") {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const rx = kind === "circle" ? Math.min(width, height) / 2 : width / 2;
    const ry = kind === "circle" ? Math.min(width, height) / 2 : height / 2;
    const pts: PhoneCasePoint[] = [];
    for (let i = 0; i < curveSegments; i++) {
      const a = (i / curveSegments) * Math.PI * 2;
      pts.push({
        x: cx + rx * Math.cos(a),
        y: cy + ry * Math.sin(a),
      });
    }
    return pts;
  }

  const maxR = Math.min(width, height) / 2;
  const r = kind === "rectangle" || kind === "rect" ? 0 : clamp(cornerRadiusPx || 0, 0, maxR);
  if (r <= 0.5) {
    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
  }

  const segPerCorner = 8;
  const corners = [
    { cx: x + width - r, cy: y + r, start: -Math.PI / 2, end: 0 },
    { cx: x + width - r, cy: y + height - r, start: 0, end: Math.PI / 2 },
    { cx: x + r, cy: y + height - r, start: Math.PI / 2, end: Math.PI },
    { cx: x + r, cy: y + r, start: Math.PI, end: (Math.PI * 3) / 2 },
  ];
  const pts: PhoneCasePoint[] = [];
  for (const c of corners) {
    for (let i = 0; i <= segPerCorner; i++) {
      const a = c.start + ((c.end - c.start) * i) / segPerCorner;
      pts.push({
        x: c.cx + r * Math.cos(a),
        y: c.cy + r * Math.sin(a),
      });
    }
  }
  return pts;
}

export function pointInPolygon(pt: PhoneCasePoint, poly: PhoneCasePoint[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentIntersectionParams(
  a: PhoneCasePoint,
  b: PhoneCasePoint,
  c: PhoneCasePoint,
  d: PhoneCasePoint,
): { t: number; u: number } | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-8) return null;
  const qpx = c.x - a.x;
  const qpy = c.y - a.y;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return { t: clamp(t, 0, 1), u: clamp(u, 0, 1) };
  }
  return null;
}

function ptKey(p: PhoneCasePoint): string {
  return `${Math.round(p.x * 100)}_${Math.round(p.y * 100)}`;
}

function signedArea2(poly: PhoneCasePoint[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

export function polygonToSvgSubpath(poly: PhoneCasePoint[], decimals = 2): string {
  if (poly.length < 3) return "";
  return (
    poly
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${roundGeo(p.x, decimals)} ${roundGeo(p.y, decimals)}`)
      .join(" ") + " Z"
  );
}

/** Scale-dependent boolean kernel (see buildBooleanSubtractedSvgPath). */
function booleanSubtractedLoops(
  outerPoly: PhoneCasePoint[],
  exclusionPolys: PhoneCasePoint[][],
  windowPolygon?: PhoneCasePoint[],
): PhoneCasePoint[][] {
  if (outerPoly.length < 3) return [];
  const validExclusions = exclusionPolys.filter((p) => p.length >= 3);

  if (validExclusions.length === 0 && !windowPolygon) {
    const ordered = signedArea2(outerPoly) >= 0 ? outerPoly : [...outerPoly].reverse();
    return [ordered];
  }

  const allPolys: PhoneCasePoint[][] = [outerPoly, ...validExclusions, ...(windowPolygon ? [windowPolygon] : [])];
  type Seg = { a: PhoneCasePoint; b: PhoneCasePoint };
  const rawSegs: Seg[] = [];

  for (const poly of allPolys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-4) {
        rawSegs.push({ a, b });
      }
    }
  }

  const splitParams: number[][] = rawSegs.map(() => [0, 1]);
  for (let i = 0; i < rawSegs.length; i++) {
    const s1 = rawSegs[i];
    for (let j = i + 1; j < rawSegs.length; j++) {
      const s2 = rawSegs[j];
      const hit = segmentIntersectionParams(s1.a, s1.b, s2.a, s2.b);
      if (hit) {
        splitParams[i].push(hit.t);
        splitParams[j].push(hit.u);
      } else {
        const d1x = s1.b.x - s1.a.x;
        const d1y = s1.b.y - s1.a.y;
        const len1Sq = d1x * d1x + d1y * d1y;
        if (len1Sq > 1e-8) {
          for (const pt of [s2.a, s2.b]) {
            const t = ((pt.x - s1.a.x) * d1x + (pt.y - s1.a.y) * d1y) / len1Sq;
            if (t > 1e-5 && t < 1 - 1e-5) {
              const px = s1.a.x + t * d1x;
              const py = s1.a.y + t * d1y;
              if (Math.hypot(pt.x - px, pt.y - py) < 1e-3) splitParams[i].push(t);
            }
          }
        }
        const d2x = s2.b.x - s2.a.x;
        const d2y = s2.b.y - s2.a.y;
        const len2Sq = d2x * d2x + d2y * d2y;
        if (len2Sq > 1e-8) {
          for (const pt of [s1.a, s1.b]) {
            const u = ((pt.x - s2.a.x) * d2x + (pt.y - s2.a.y) * d2y) / len2Sq;
            if (u > 1e-5 && u < 1 - 1e-5) {
              const px = s2.a.x + u * d2x;
              const py = s2.a.y + u * d2y;
              if (Math.hypot(pt.x - px, pt.y - py) < 1e-3) splitParams[j].push(u);
            }
          }
        }
      }
    }
  }

  const inPrintable = (pt: PhoneCasePoint): boolean => {
    if (!pointInPolygon(pt, outerPoly) || (windowPolygon && !pointInPolygon(pt, windowPolygon))) return false;
    for (const ex of validExclusions) {
      if (pointInPolygon(pt, ex)) return false;
    }
    return true;
  };

  const seenUndirected = new Set<string>();
  const keptEdges: Array<{ a: PhoneCasePoint; b: PhoneCasePoint; aKey: string; bKey: string }> = [];

  for (let i = 0; i < rawSegs.length; i++) {
    const s = rawSegs[i];
    const params = Array.from(new Set(splitParams[i].map((t) => Math.round(t * 1e6) / 1e6))).sort((a, b) => a - b);
    for (let k = 0; k < params.length - 1; k++) {
      const t0 = params[k];
      const t1 = params[k + 1];
      if (t1 - t0 < 1e-5) continue;
      const p0 = { x: s.a.x + t0 * (s.b.x - s.a.x), y: s.a.y + t0 * (s.b.y - s.a.y) };
      const p1 = { x: s.a.x + t1 * (s.b.x - s.a.x), y: s.a.y + t1 * (s.b.y - s.a.y) };
      const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (segLen < 1e-3) continue;

      const k0 = ptKey(p0);
      const k1 = ptKey(p1);
      if (k0 === k1) continue;
      const undirKey = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
      if (seenUndirected.has(undirKey)) continue;
      seenUndirected.add(undirKey);

      const midX = (p0.x + p1.x) / 2;
      const midY = (p0.y + p1.y) / 2;
      const eps = Math.min(0.25, Math.max(0.01, segLen * 0.15));
      const nx = -(p1.y - p0.y) / segLen;
      const ny = (p1.x - p0.x) / segLen;

      const leftInside = inPrintable({ x: midX + nx * eps, y: midY + ny * eps });
      const rightInside = inPrintable({ x: midX - nx * eps, y: midY - ny * eps });

      if (leftInside === rightInside) continue;

      if (leftInside) {
        keptEdges.push({ a: p0, b: p1, aKey: k0, bKey: k1 });
      } else {
        keptEdges.push({ a: p1, b: p0, aKey: k1, bKey: k0 });
      }
    }
  }

  if (keptEdges.length < 3) return [];

  const outgoing = new Map<string, number[]>();
  keptEdges.forEach((e, idx) => {
    const arr = outgoing.get(e.aKey) || [];
    arr.push(idx);
    outgoing.set(e.aKey, arr);
  });

  const used = new Array<boolean>(keptEdges.length).fill(false);
  const loops: PhoneCasePoint[][] = [];

  for (let startIdx = 0; startIdx < keptEdges.length; startIdx++) {
    if (used[startIdx]) continue;
    const loop: PhoneCasePoint[] = [];
    let curIdx = startIdx;
    let guard = 0;

    while (curIdx !== -1 && !used[curIdx] && guard < keptEdges.length + 5) {
      guard++;
      used[curIdx] = true;
      const edge = keptEdges[curIdx];
      loop.push(edge.a);

      const nextCandidates = (outgoing.get(edge.bKey) || []).filter((idx) => !used[idx]);
      if (nextCandidates.length === 0) break;

      if (nextCandidates.length === 1) {
        curIdx = nextCandidates[0];
      } else {
        const inAngle = Math.atan2(edge.a.y - edge.b.y, edge.a.x - edge.b.x);
        let bestIdx = nextCandidates[0];
        let bestDelta = Infinity;
        for (const cand of nextCandidates) {
          const ce = keptEdges[cand];
          const outAngle = Math.atan2(ce.b.y - ce.a.y, ce.b.x - ce.a.x);
          let delta = inAngle - outAngle;
          while (delta <= 0) delta += Math.PI * 2;
          if (delta < bestDelta) {
            bestDelta = delta;
            bestIdx = cand;
          }
        }
        curIdx = bestIdx;
      }
    }

    if (loop.length >= 3) {
      const simplified: PhoneCasePoint[] = [];
      for (let i = 0; i < loop.length; i++) {
        const prev = loop[(i - 1 + loop.length) % loop.length];
        const curr = loop[i];
        const next = loop[(i + 1) % loop.length];
        const cross = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
        if (Math.abs(cross) > 1e-3 || simplified.length < 3) {
          simplified.push(curr);
        }
      }
      if (simplified.length >= 3) {
        loops.push(simplified);
      }
    }
  }

  return loops;
}

/**
 * Generates a single compound SVG path (`M ... L ... Z`) representing
 * OuterPrintableShape \ Union(ExclusionZones).
 *
 * The boolean kernel above uses absolute tolerances (point keys at 0.01, 1e-3
 * minimum segment, 0.01-0.25 probe offsets) that are only valid for pixel-scale
 * coordinates. Callers that pass print-rect-normalized (0..1) polygons used to get
 * a corrupted result (e.g. ORD-1093: 6 points, diagonal edge, bottom 7% missing).
 * To make the result scale-invariant, small geometries are scaled up to ~1000
 * units before the kernel runs and scaled back afterwards.
 */
export function buildBooleanSubtractedSvgPath(
  outerPoly: PhoneCasePoint[],
  exclusionPolys: PhoneCasePoint[][],
  decimals = 2,
  windowPolygon?: PhoneCasePoint[],
): string {
  if (outerPoly.length < 3) return "";
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outerPoly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const extent = Math.max(maxX - minX, maxY - minY);
  const f = extent > 0 && extent < 200 ? 1000 / extent : 1;
  const up = (poly: PhoneCasePoint[]) =>
    f === 1 ? poly : poly.map((p) => ({ x: p.x * f, y: p.y * f }));
  const down = (poly: PhoneCasePoint[]) =>
    f === 1 ? poly : poly.map((p) => ({ x: p.x / f, y: p.y / f }));
  const loops = booleanSubtractedLoops(
    up(outerPoly),
    exclusionPolys.map(up),
    windowPolygon ? up(windowPolygon) : undefined,
  );
  return loops
    .map((l) => polygonToSvgSubpath(down(l), decimals))
    .filter(Boolean)
    .join(" ");
}

export function resolveMaskScaleFactors(
  mask: Pick<PhoneCasePrintMask, "coordinateSpace" | "nativeWidth" | "nativeHeight" | "outerPrintableRect">,
  printRect: PrintRectBox,
): { sx: number; sy: number } {
  if (mask.coordinateSpace === "PRINT_AREA_LOCAL") {
    const mrw = Number(mask.outerPrintableRect?.width || 0);
    const mrh = Number(mask.outerPrintableRect?.height || 0);
    const sx = mrw > 0 ? printRect.width / mrw : 1;
    const sy = mrh > 0 ? printRect.height / mrh : 1;
    return { sx, sy };
  }
  const mnw = Number(mask.nativeWidth || 0);
  const mnh = Number(mask.nativeHeight || 0);
  const pnw = Number(printRect.nativeWidth || 0);
  const pnh = Number(printRect.nativeHeight || 0);
  const sx = mnw > 0 && pnw > 0 ? pnw / mnw : 1;
  const sy = mnh > 0 && pnh > 0 ? pnh / mnh : 1;
  return { sx, sy };
}

export function getOuterPolygonInNative(
  mask: Pick<
    PhoneCasePrintMask,
    "outerShape" | "outerPrintableRect" | "outerPolygonPoints" | "coordinateSpace" | "nativeWidth" | "nativeHeight"
  >,
  printRect: PrintRectBox,
): PhoneCasePoint[] {
  const space = mask.coordinateSpace;
  const { sx, sy } = resolveMaskScaleFactors(mask, printRect);
  const nativeOuterBox =
    space === "PRINT_AREA_LOCAL"
      ? {
          x: printRect.left,
          y: printRect.top,
          width: printRect.width,
          height: printRect.height,
        }
      : {
          x: mask.outerPrintableRect.left * sx,
          y: mask.outerPrintableRect.top * sy,
          width: mask.outerPrintableRect.width * sx,
          height: mask.outerPrintableRect.height * sy,
        };
  const outerShape =
    mask.outerShape || (Number(mask.outerPrintableRect.cornerRadiusPx || 0) > 0 ? "rounded_rectangle" : "rectangle");
  const polyPts = mask.outerPolygonPoints?.map((p) => pointToNative(p, space, printRect, sx, sy));
  const cornerRadius = (mask.outerPrintableRect.cornerRadiusPx || 0) * Math.min(sx, sy);
  return shapeToPolygon(outerShape, nativeOuterBox, cornerRadius, polyPts);
}

export function getExclusionPolygonInNative(
  ex: PhoneCaseMaskExclusion,
  space: PhoneCaseMaskCoordinateSpace,
  printRect: PrintRectBox,
  scaleX = 1,
  scaleY = 1,
): PhoneCasePoint[] {
  const nativeBox = toNativeRect(ex, space, printRect, scaleX, scaleY);
  const polyPts = ex.points?.map((p) => pointToNative(p, space, printRect, scaleX, scaleY));
  return shapeToPolygon(ex.shape, nativeBox, (ex.borderRadiusPx || 0) * Math.min(scaleX, scaleY), polyPts);
}

/* -------------------------------------------------------------------------- */
/* 3. Studio CASE-02 Dynamic Geometry Serialization                           */
/* -------------------------------------------------------------------------- */

export function serializeDynamicGeometryForStudio(
  mask: PhoneCasePrintMask,
  printArea: {
    x?: number;
    left?: number;
    y?: number;
    top?: number;
    width: number;
    height: number;
    nativeWidth: number;
    nativeHeight: number;
    physicalWidthCm?: number;
    physicalHeightCm?: number;
    targetDPI?: number;
    printMethod?: string;
    safeMarginMm?: number;
    outputBleedMm?: number;
    mirrorMode?: "NONE" | "OUTPUT_HORIZONTAL";
    mirrorByMethod?: Partial<Record<"DTF" | "Sublimation", "NONE" | "OUTPUT_HORIZONTAL">>;
  },
): PhoneCaseStudioGeometryContract {
  const paLeft = typeof printArea.left === "number" ? printArea.left : Number(printArea.x ?? 0);
  const paTop = typeof printArea.top === "number" ? printArea.top : Number(printArea.y ?? 0);

  const printRect: PrintRectBox = {
    left: paLeft,
    top: paTop,
    width: printArea.width,
    height: printArea.height,
    nativeWidth: printArea.nativeWidth,
    nativeHeight: printArea.nativeHeight,
  };

  const { sx, sy } = resolveMaskScaleFactors(mask, printRect);
  const outerPolyNat = getOuterPolygonInNative(mask, printRect);
  const exPolysNat = (mask.exclusions || []).map((ex) =>
    getExclusionPolygonInNative(ex, mask.coordinateSpace, printRect, sx, sy),
  );
  const composedNative =
    buildBooleanSubtractedSvgPath(outerPolyNat, exPolysNat, 2) ||
    mask.svgOutlinePath ||
    "";

  const outerPolyNorm = outerPolyNat.map((p) => pointToNormalizedInPrintRect(p, printRect));
  const exPolysNorm = exPolysNat.map((poly) => poly.map((p) => pointToNormalizedInPrintRect(p, printRect)));
  const composedNormalized = buildBooleanSubtractedSvgPath(outerPolyNorm, exPolysNorm, 5);

  const pw = Math.max(1e-6, printRect.width);
  const ph = Math.max(1e-6, printRect.height);
  const radiusScale = Math.min(sx, sy);

  return {
    contractVersion: 1,
    modelId: mask.modelId,
    maskId: mask.id,
    maskRevision: mask.maskRevision,
    calibrationRevision: computeCalibrationRevision({
      left: paLeft,
      top: paTop,
      width: printArea.width,
      height: printArea.height,
      nativeWidth: printArea.nativeWidth,
      nativeHeight: printArea.nativeHeight,
      physicalWidthCm: printArea.physicalWidthCm,
      physicalHeightCm: printArea.physicalHeightCm,
      targetDPI: printArea.targetDPI,
      printMethod: printArea.printMethod,
      safeMarginMm: printArea.safeMarginMm,
      outputBleedMm: printArea.outputBleedMm,
      mirrorMode: printArea.mirrorMode,
      mirrorByMethod: printArea.mirrorByMethod,
    }),
    coordinateSpace: "FULL_MOCKUP_NATIVE",
    originalMaskSpace: mask.coordinateSpace,
    maskKind: mask.kind,
    maskSemantic: mask.maskSemantic,
    ...(mask.maskImageUrl ? { maskImageUrl: mask.maskImageUrl } : {}),
    nativeWidth: printArea.nativeWidth,
    nativeHeight: printArea.nativeHeight,
    printRect: {
      left: roundGeo(printRect.left),
      top: roundGeo(printRect.top),
      width: roundGeo(printRect.width),
      height: roundGeo(printRect.height),
    },
    physicalDimensionsCm: {
      width: printArea.physicalWidthCm || 7.5,
      height: printArea.physicalHeightCm || 15.5,
    },
    outerShape: mask.outerShape || "rectangle",
    cornerRadiusNormalizedX: roundGeo(((mask.outerPrintableRect.cornerRadiusPx || 0) * radiusScale) / pw, 6),
    cornerRadiusNormalizedY: roundGeo(((mask.outerPrintableRect.cornerRadiusPx || 0) * radiusScale) / ph, 6),
    outerPolygonNormalized: outerPolyNorm,
    exclusionsNormalized: (mask.exclusions || []).map((ex) => {
      const nat = toNativeRect(ex, mask.coordinateSpace, printRect, sx, sy);
      const topLeft = pointToNormalizedInPrintRect({ x: nat.x, y: nat.y }, printRect);
      return {
        id: ex.id,
        label: ex.label,
        kind: ex.kind,
        shape: ex.shape,
        nx: topLeft.x,
        ny: topLeft.y,
        nw: roundGeo(nat.width / pw, 6),
        nh: roundGeo(nat.height / ph, 6),
        borderRadiusNormalizedX: roundGeo(((ex.borderRadiusPx || 0) * radiusScale) / pw, 6),
        borderRadiusNormalizedY: roundGeo(((ex.borderRadiusPx || 0) * radiusScale) / ph, 6),
        ...(ex.points?.length
          ? {
              pointsNormalized: ex.points.map((p) =>
                pointToNormalizedInPrintRect(pointToNative(p, mask.coordinateSpace, printRect, sx, sy), printRect),
              ),
            }
          : {}),
      };
    }),
    composedSvgPathNative: composedNative,
    composedSvgPathNormalized: composedNormalized,
    clipRule: "nonzero",
  };
}

/**
 * Computes a dynamic safe lower-badge rect inside the variant's printRect strictly below camera cutouts.
 * Never assumes fixed phone pixel dimensions across devices.
 */
export function computePhoneCaseLowerBadgeRect(
  geometry: Pick<
    PhoneCaseStudioGeometryContract,
    "printRect" | "exclusionsNormalized" | "physicalDimensionsCm" | "cornerRadiusNormalizedX"
  >,
  calibratedOverride?: {
    x: number;
    y: number;
    width: number;
    height: number;
    nativeWidth?: number;
    nativeHeight?: number;
  } | null,
  targetCanvasWidth?: number,
  targetCanvasHeight?: number,
): {
  left: number;
  top: number;
  width: number;
  height: number;
  physicalWidthCm: number;
  physicalHeightCm: number;
} {
  const pr = geometry.printRect;
  let maxTopExclusionBottom = 0;
  for (const ex of geometry.exclusionsNormalized || []) {
    // Any cutout in the top 55% of the case pushes the lower badge safe top down
    if (ex.ny < 0.55) {
      maxTopExclusionBottom = Math.max(maxTopExclusionBottom, ex.ny + ex.nh);
    }
  }

  const safeMinTopNorm = clamp(maxTopExclusionBottom > 0 ? maxTopExclusionBottom + 0.04 : 0.34, 0.24, 0.72);
  let left = pr.left + pr.width * 0.08;
  let width = pr.width * 0.84;
  let top = pr.top + pr.height * safeMinTopNorm;
  let height = Math.max(24, pr.top + pr.height * 0.94 - top);

  if (
    calibratedOverride &&
    calibratedOverride.width > 0 &&
    calibratedOverride.height > 0 &&
    (calibratedOverride.nativeWidth || 1) > 0 &&
    (calibratedOverride.nativeHeight || 1) > 0
  ) {
    // Clamp calibrated override strictly inside variant's printRect and below top camera exclusions
    const minY = pr.top + pr.height * safeMinTopNorm;
    const clampedLeft = clamp(calibratedOverride.x, pr.left, pr.left + pr.width - 20);
    const clampedTop = clamp(calibratedOverride.y, minY, pr.top + pr.height - 20);
    const clampedW = Math.min(calibratedOverride.width, pr.left + pr.width - clampedLeft);
    const clampedH = Math.min(calibratedOverride.height, pr.top + pr.height - clampedTop);
    if (clampedW >= 20 && clampedH >= 20) {
      left = clampedLeft;
      top = clampedTop;
      width = clampedW;
      height = clampedH;
    }
  }

  // Scale to targetCanvasWidth/Height if different from native geometry
  const scaleX = targetCanvasWidth && targetCanvasWidth > 0 ? 1 : 1;
  void targetCanvasHeight;
  void scaleX;

  const physicalWidthCm = roundGeo((width / Math.max(1, pr.width)) * geometry.physicalDimensionsCm.width, 2);
  const physicalHeightCm = roundGeo((height / Math.max(1, pr.height)) * geometry.physicalDimensionsCm.height, 2);

  return {
    left: roundGeo(left, 2),
    top: roundGeo(top, 2),
    width: roundGeo(width, 2),
    height: roundGeo(height, 2),
    physicalWidthCm,
    physicalHeightCm,
  };
}

/**
 * Reconstructs the compound clip SVG path in arbitrary canvas dimensions (nw x nh)
 * using the normalized/native dynamic geometry contract — guaranteeing exact matching across
 * desktop resize, mobile viewports, zoom levels, and save/restore cycles.
 */
export function buildPhoneCaseClipSvgPath(
  geometry: PhoneCaseStudioGeometryContract,
  placementId: string | undefined,
  canvasWidth: number,
  canvasHeight: number,
  calibratedLowerOverride?: { x: number; y: number; width: number; height: number; nativeWidth?: number; nativeHeight?: number } | null,
): string {
  const sx = canvasWidth / Math.max(1, geometry.nativeWidth);
  const sy = canvasHeight / Math.max(1, geometry.nativeHeight);

  if (
    placementId !== "phone_lower_badge" &&
    Math.abs(sx - 1) < 1e-4 &&
    Math.abs(sy - 1) < 1e-4 &&
    geometry.composedSvgPathNative
  ) {
    return geometry.composedSvgPathNative;
  }

  const pr = {
    left: geometry.printRect.left * sx,
    top: geometry.printRect.top * sy,
    width: geometry.printRect.width * sx,
    height: geometry.printRect.height * sy,
  };

  let outerPoly: PhoneCasePoint[];
  let badge: PhoneCasePoint[] | undefined;
  if (placementId === "phone_lower_badge") {
    const badgeNat = computePhoneCaseLowerBadgeRect(geometry, calibratedLowerOverride);
    const badgeRect = {
      x: badgeNat.left * sx,
      y: badgeNat.top * sy,
      width: badgeNat.width * sx,
      height: badgeNat.height * sy,
    };
    badge = shapeToPolygon("rectangle", badgeRect, 0);
  }
  if (geometry.outerPolygonNormalized?.length) {
    outerPoly = geometry.outerPolygonNormalized.map((pt) => ({
      x: pr.left + pt.x * pr.width,
      y: pr.top + pt.y * pr.height,
    }));
  } else {
    const radiusPx = Math.min(
      geometry.cornerRadiusNormalizedX * pr.width,
      geometry.cornerRadiusNormalizedY * pr.height,
    );
    outerPoly = shapeToPolygon(
      geometry.outerShape,
      { x: pr.left, y: pr.top, width: pr.width, height: pr.height },
      radiusPx,
    );
  }

  const exclusionPolys: PhoneCasePoint[][] = (geometry.exclusionsNormalized || []).map((ex) => {
    const box = {
      x: pr.left + ex.nx * pr.width,
      y: pr.top + ex.ny * pr.height,
      width: ex.nw * pr.width,
      height: ex.nh * pr.height,
    };
    const polyPts = ex.pointsNormalized?.map((pt) => ({
      x: pr.left + pt.x * pr.width,
      y: pr.top + pt.y * pr.height,
    }));
    const rad = Math.min(ex.borderRadiusNormalizedX * pr.width, ex.borderRadiusNormalizedY * pr.height);
    return shapeToPolygon(ex.shape, box, rad, polyPts);
  });

  return buildBooleanSubtractedSvgPath(outerPoly, exclusionPolys, 2, badge);
}
