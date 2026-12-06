import { isFaceMatching, normalizeGarmentType } from "./printPlacementConfig";
import { resolveMugMeta, type MugMeta } from "./mugMeta";

export type ParsedCanvasFace = {
  faceKey: string;
  normalizedFaceKey: string;
  width: number;
  height: number;
  objects: any[];
  coordinates?: any;
  mugPanoramaSheet?: boolean;
};

export type PhoneCasePreviewClip = {
  outerPrintableRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  composedSvgPathNormalized?: string | null;
  overlayMaskUrl?: string | null;
};

const NON_PRINT_OBJECT_NAMES = new Set([
  "background",
  "mockup",
  "print_area_guide",
  "guideline",
]);

function safeParseJson(raw: unknown): any {
  if (raw == null) return null;
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    try {
      return JSON.parse(trimmed.replace(/""""/g, '""'));
    } catch {
      return null;
    }
  }
}

export function stripFaceColorPrefix(faceKey: string): string {
  const raw = String(faceKey || "").trim();
  const sepIdx = raw.indexOf(":::");
  return (sepIdx >= 0 ? raw.slice(sepIdx + 3) : raw).trim().toLowerCase();
}

export function isMugPanoramaFace(
  face: { faceKey?: string; normalizedFaceKey?: string; mugPanoramaSheet?: boolean } | null | undefined,
): boolean {
  if (!face) return false;
  if (face.mugPanoramaSheet === true) return true;
  const norm = face.normalizedFaceKey || stripFaceColorPrefix(face.faceKey || "");
  return norm === "mug_full_wrap";
}

export function resolveItemProductFamily(item: Record<string, any> | null | undefined): string {
  if (!item || typeof item !== "object") return "tshirt";
  const direct = item.product_family || item.garment_type;
  if (typeof direct === "string" && direct.trim()) {
    return normalizeGarmentType(direct);
  }
  if (item.brand_id && item.model_id) return "phone_case";
  const snap = safeParseJson(item.production_snapshot);
  if (snap?.phone_case_snapshot) return "phone_case";
  if (snap?.mug_meta || item.mug_meta) return "mug";
  const cfgType = snap?.customization_config?.garmentType || snap?.customization_config?.productType;
  if (typeof cfgType === "string" && cfgType.trim()) {
    return normalizeGarmentType(cfgType);
  }
  const placements = Array.isArray(item.selected_placement_ids) ? item.selected_placement_ids : [];
  if (placements.some((p: string) => String(p).startsWith("mug_"))) return "mug";
  if (placements.some((p: string) => String(p).startsWith("hat_"))) return "hat";
  if (placements.some((p: string) => String(p).startsWith("phone_"))) return "phone_case";
  return "tshirt";
}

export function extractMugMetaFromItem(item: Record<string, any> | null | undefined): MugMeta {
  const snap = safeParseJson(item?.production_snapshot);
  const raw = item?.mug_meta || snap?.mug_meta || undefined;
  return resolveMugMeta({ mug_meta: raw });
}

/**
 * Resolves the exact per-face blank mockup URL for a cart/order item.
 * NEVER falls back to the front blank image for back/side/shoulder faces.
 */
export function resolveItemFaceBlankUrl(
  item: Record<string, any> | null | undefined,
  faceKey: string,
): string {
  if (!item || typeof item !== "object") return "";
  const norm = stripFaceColorPrefix(faceKey);
  if (!norm || norm === "mug_full_wrap") return "";

  const map = item.blank_images;
  if (map && typeof map === "object") {
    if (typeof map[faceKey] === "string" && map[faceKey].trim()) {
      return map[faceKey].trim();
    }
    if (typeof map[norm] === "string" && map[norm].trim()) {
      return map[norm].trim();
    }
    for (const [k, v] of Object.entries(map)) {
      if (typeof v !== "string" || !v.trim()) continue;
      if (isFaceMatching(stripFaceColorPrefix(k), norm)) {
        return v.trim();
      }
    }
  }

  // `blank_image_url` is strictly the front blank (or phone case single back face).
  if (norm === "front" && typeof item.blank_image_url === "string" && item.blank_image_url.trim()) {
    return item.blank_image_url.trim();
  }
  return "";
}

/**
 * Resolves a pre-composited per-face preview image URL if available.
 * NEVER falls back to the front `preview_image_url` for non-front faces.
 */
export function resolveItemFacePreviewUrl(
  item: Record<string, any> | null | undefined,
  faceKey: string,
): string {
  if (!item || typeof item !== "object") return "";
  const norm = stripFaceColorPrefix(faceKey);
  if (!norm) return "";

  const map = item.preview_images;
  if (map && typeof map === "object") {
    if (typeof map[faceKey] === "string" && map[faceKey].trim()) {
      return map[faceKey].trim();
    }
    if (typeof map[norm] === "string" && map[norm].trim()) {
      return map[norm].trim();
    }
    for (const [k, v] of Object.entries(map)) {
      if (typeof v !== "string" || !v.trim()) continue;
      const kn = stripFaceColorPrefix(k);
      if (kn === norm || (norm !== "mug_full_wrap" && kn !== "mug_full_wrap" && isFaceMatching(kn, norm))) {
        return v.trim();
      }
    }
  }

  if (
    (norm === "front" || norm === "mug_full_wrap") &&
    typeof item.preview_image_url === "string" &&
    item.preview_image_url.trim()
  ) {
    return item.preview_image_url.trim();
  }
  return "";
}

export function isPrintableFabricObject(obj: any): boolean {
  if (!obj || typeof obj !== "object") return false;
  if (!obj.type && !obj.src && typeof obj.text !== "string") return false;
  const name = typeof obj.name === "string" ? obj.name.trim().toLowerCase() : "";
  return !NON_PRINT_OBJECT_NAMES.has(name);
}

/**
 * Parses single- or double-encoded `canvas_json` into printable faces.
 * Handles both `{ front: { objects, ... } }` and `{ front: "{\"objects\":[...]}" }`.
 */
export function parseCanvasJsonFaces(canvasJson: unknown): ParsedCanvasFace[] {
  const root = safeParseJson(canvasJson);
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    return [];
  }

  const faces: ParsedCanvasFace[] = [];
  for (const [faceKey, rawFace] of Object.entries(root)) {
    const faceObj = safeParseJson(rawFace);
    if (!faceObj || typeof faceObj !== "object") continue;

    const rawObjects = Array.isArray(faceObj.objects) ? faceObj.objects : [];
    const printableObjects = rawObjects.filter(isPrintableFabricObject);
    if (printableObjects.length === 0) continue;

    const normalizedFaceKey = stripFaceColorPrefix(faceKey);
    const mugPanoramaSheet =
      faceObj.mugPanoramaSheet === true || normalizedFaceKey === "mug_full_wrap";
    const frame = faceObj.coordinates?.frame;
    const width =
      typeof faceObj.width === "number" && Number.isFinite(faceObj.width) && faceObj.width > 0
        ? faceObj.width
        : typeof frame?.width === "number" && Number.isFinite(frame.width) && frame.width > 0
          ? frame.width
          : mugPanoramaSheet
            ? 1840
            : 1000;
    const height =
      typeof faceObj.height === "number" && Number.isFinite(faceObj.height) && faceObj.height > 0
        ? faceObj.height
        : typeof frame?.height === "number" && Number.isFinite(frame.height) && frame.height > 0
          ? frame.height
          : mugPanoramaSheet
            ? 760
            : 1000;

    faces.push({
      faceKey,
      normalizedFaceKey,
      width,
      height,
      objects: printableObjects,
      coordinates: faceObj.coordinates,
      mugPanoramaSheet,
    });
  }

  const priority = (key: string) => {
    const lower = stripFaceColorPrefix(key);
    if (lower === "front" || lower === "mug_full_wrap") return 0;
    if (lower === "back") return 1;
    if (lower === "right_shoulder" || lower === "right" || lower === "right_side") return 2;
    if (lower === "left_shoulder" || lower === "left" || lower === "left_side") return 3;
    if (lower === "collar") return 4;
    if (lower === "other") return 5;
    return 6;
  };
  faces.sort((a, b) => {
    const pa = priority(a.faceKey);
    const pb = priority(b.faceKey);
    if (pa !== pb) return pa - pb;
    return a.faceKey.localeCompare(b.faceKey);
  });

  return faces;
}

export function extractPhoneCasePreviewClip(
  productionSnapshot: unknown,
  directClip?: PhoneCasePreviewClip | null,
): PhoneCasePreviewClip | null {
  const candidate =
    directClip && directClip.outerPrintableRect
      ? directClip
      : safeParseJson(productionSnapshot)?.phone_case_snapshot;

  const rect = candidate?.outerPrintableRect;
  if (
    !rect ||
    typeof rect.left !== "number" ||
    typeof rect.top !== "number" ||
    typeof rect.width !== "number" ||
    typeof rect.height !== "number" ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return null;
  }

  return {
    outerPrintableRect: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    },
    // MATCHING-03A5C.2: the stored composed path can be corrupt in older snapshots
    // (scale-dependent boolean kernel). The real mask comes from
    // resolvePhoneCasePreviewGeometry(); this clip only provides a rect fallback.
    composedSvgPathNormalized: null,
    overlayMaskUrl: null,
  };
}
