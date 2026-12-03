import {
  isPointInPhoneCasePreviewMask,
  type PhoneCasePreviewGeometry,
} from "./phoneCasePreviewGeometry";

export type RectZone = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type Point2D = { x: number; y: number };

const ANCHORS: Record<string, number> = {
  left: 0,
  top: 0,
  center: 0.5,
  right: 1,
  bottom: 1,
};

/**
 * Computes the 4 world-space corners of a Fabric object (including rotation, scale,
 * originX/originY, and strokeWidth). Returns null if geometry numbers are invalid or
 * dimensions are zero.
 */
export function rotatedObjectCorners(obj: Record<string, any>): Point2D[] | null {
  if (!obj || typeof obj !== "object") return null;
  const left = Number(obj.left);
  const top = Number(obj.top);
  const width = Number(obj.width);
  const height = Number(obj.height);
  const scaleX = obj.scaleX === undefined ? 1 : Number(obj.scaleX);
  const scaleY = obj.scaleY === undefined ? 1 : Number(obj.scaleY);
  const angle = obj.angle === undefined ? 0 : Number(obj.angle);
  const strokeWidth = obj.strokeWidth === undefined ? 0 : Number(obj.strokeWidth);
  const originX = typeof obj.originX === "string" ? obj.originX : "left";
  const originY = typeof obj.originY === "string" ? obj.originY : "top";

  if (
    ![left, top, width, height, scaleX, scaleY, angle, strokeWidth].every(Number.isFinite) ||
    width < 0 ||
    height < 0 ||
    !(originX in ANCHORS) ||
    !(originY in ANCHORS)
  ) {
    return null;
  }

  const w = (width + strokeWidth) * Math.abs(scaleX);
  const h = (height + strokeWidth) * Math.abs(scaleY);
  if (w <= 0 || h <= 0) return null;

  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ox = ANCHORS[originX];
  const oy = ANCHORS[originY];

  return [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([ux, uy]) => {
    const dx = (ux - ox) * w;
    const dy = (uy - oy) * h;
    return {
      x: left + dx * cos - dy * sin,
      y: top + dx * sin + dy * cos,
    };
  });
}

function pointInConvexQuad(pt: Point2D, quad: Point2D[]): boolean {
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < quad.length; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % quad.length];
    const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
    if (cross > 1e-6) pos++;
    else if (cross < -1e-6) neg++;
    if (pos > 0 && neg > 0) return false;
  }
  return true;
}

/**
 * Exact Separating Axis Theorem check for two convex polygons.
 * Returns true if their interiors overlap by more than `epsilon`.
 */
export function convexPolygonsOverlap(
  polyA: Point2D[],
  polyB: Point2D[],
  epsilon = 0.25,
): boolean {
  const polys = [polyA, polyB];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const edgeX = p2.x - p1.x;
      const edgeY = p2.y - p1.y;
      const len = Math.hypot(edgeX, edgeY);
      if (len < 1e-9) continue;
      const nx = -edgeY / len;
      const ny = edgeX / len;

      let minA = Infinity;
      let maxA = -Infinity;
      for (const p of polyA) {
        const proj = p.x * nx + p.y * ny;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const p of polyB) {
        const proj = p.x * nx + p.y * ny;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      if (maxA <= minB + epsilon || maxB <= minA + epsilon) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Checks whether a single Fabric object actually intersects the approved printable
 * region (not just its AABB):
 * - For rectangular print zones: exact rotated-rectangle vs zone SAT overlap.
 * - For phone cases (with `phoneGeometry`): verifies at least one sampled point
 *   lies simultaneously inside the rotated object, inside `zone`, AND inside
 *   `Outer \ Union(Exclusions) [∩ LowerBadge]`, so an object lying wholly inside a
 *   camera cutout or outside rounded corners is NOT counted as printable content.
 */
export function objectHasPrintableIntersection(
  obj: Record<string, any>,
  zone: RectZone,
  phoneGeometry?: PhoneCasePreviewGeometry | null,
): boolean {
  if (!obj || typeof obj !== "object") return false;
  if (obj.visible === false || (typeof obj.opacity === "number" && obj.opacity <= 0)) {
    return false;
  }
  if (
    ["text", "textbox", "i-text"].includes(String(obj.type || "").toLowerCase()) &&
    typeof obj.text === "string" &&
    obj.text.trim().length === 0
  ) {
    return false;
  }

  const corners = rotatedObjectCorners(obj);
  if (!corners) return false;

  const zoneQuad: Point2D[] = [
    { x: zone.left, y: zone.top },
    { x: zone.left + zone.width, y: zone.top },
    { x: zone.left + zone.width, y: zone.top + zone.height },
    { x: zone.left, y: zone.top + zone.height },
  ];

  if (!convexPolygonsOverlap(corners, zoneQuad, 0.25)) {
    return false;
  }

  if (!phoneGeometry) {
    return true;
  }

  // Compute the intersection of the object's AABB and the print zone, then sample
  // inside the rotated quad against the true phone case mask (outer \ exclusions).
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of corners) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const ix0 = Math.max(minX, zone.left);
  const iy0 = Math.max(minY, zone.top);
  const ix1 = Math.min(maxX, zone.left + zone.width);
  const iy1 = Math.min(maxY, zone.top + zone.height);
  if (ix1 - ix0 < 0.5 || iy1 - iy0 < 0.5) return false;

  const steps = 20;
  for (let row = 0; row < steps; row++) {
    const y = iy0 + ((row + 0.5) / steps) * (iy1 - iy0);
    for (let col = 0; col < steps; col++) {
      const x = ix0 + ((col + 0.5) / steps) * (ix1 - ix0);
      const pt = { x, y };
      if (
        pointInConvexQuad(pt, corners) &&
        isPointInPhoneCasePreviewMask(pt, phoneGeometry)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true iff at least one object in `objects` has printable intersection
 * with `zone` (and `phoneGeometry` if applicable).
 */
export function objectsHavePrintableContent(
  objects: Record<string, any>[],
  zone: RectZone,
  phoneGeometry?: PhoneCasePreviewGeometry | null,
): boolean {
  if (!Array.isArray(objects) || objects.length === 0) return false;
  return objects.some((o) => objectHasPrintableIntersection(o, zone, phoneGeometry));
}
