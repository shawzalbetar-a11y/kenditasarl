export type ParsedCanvasFace = {
  faceKey: string;
  width: number;
  height: number;
  objects: any[];
  coordinates?: any;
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

    const frame = faceObj.coordinates?.frame;
    const width =
      typeof faceObj.width === "number" && Number.isFinite(faceObj.width) && faceObj.width > 0
        ? faceObj.width
        : typeof frame?.width === "number" && Number.isFinite(frame.width) && frame.width > 0
          ? frame.width
          : 1000;
    const height =
      typeof faceObj.height === "number" && Number.isFinite(faceObj.height) && faceObj.height > 0
        ? faceObj.height
        : typeof frame?.height === "number" && Number.isFinite(frame.height) && frame.height > 0
          ? frame.height
          : 1000;

    faces.push({
      faceKey,
      width,
      height,
      objects: printableObjects,
      coordinates: faceObj.coordinates,
    });
  }

  const priority = (key: string) => {
    const lower = key.toLowerCase();
    if (lower === "front" || lower.endsWith(":::front")) return 0;
    if (lower === "back" || lower.endsWith(":::back")) return 1;
    return 2;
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
