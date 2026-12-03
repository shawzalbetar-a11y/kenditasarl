/**
 * Coordinate Mapping & Geometry Engine
 * 
 * Pure mathematical functions for transforming coordinates and rectangles between
 * native image pixels, displayed screen coordinates, and physical print dimensions.
 * 
 * Invariants:
 * 1. Zero external side effects (100% pure functions).
 * 2. No screen-space coordinates are ever stored permanently.
 * 3. Rectangles are strictly bounded within [0, 0, nativeWidth, nativeHeight].
 * 4. Aspect ratios and letterbox offsets (object-fit: contain) are accounted for deterministically.
 */

import { CustomizationConfig, PrintArea, getCustomizationConfig } from './customizationConfig';

export interface Point {
  x: number;
  y: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DisplayBounds {
  containerWidth: number;
  containerHeight: number;
  nativeWidth: number;
  nativeHeight: number;
  displayWidth: number;
  displayHeight: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}

export interface PhysicalDimensions {
  physicalWidthCm: number;
  physicalHeightCm: number;
}

export interface CoordinateValidationResult {
  isValid: boolean;
  errors: string[];
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/**
 * Calculates letterbox / contain bounds when an image is rendered inside a viewport
 * equivalent to CSS `object-fit: contain`.
 */
export function calculateDisplayBounds(
  containerWidth: number,
  containerHeight: number,
  nativeWidth: number,
  nativeHeight: number
): DisplayBounds {
  if (containerWidth <= 0 || containerHeight <= 0 || nativeWidth <= 0 || nativeHeight <= 0) {
    return {
      containerWidth: Math.max(0, containerWidth),
      containerHeight: Math.max(0, containerHeight),
      nativeWidth: Math.max(0, nativeWidth),
      nativeHeight: Math.max(0, nativeHeight),
      displayWidth: 0,
      displayHeight: 0,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    };
  }

  const scale = Math.min(containerWidth / nativeWidth, containerHeight / nativeHeight);
  const displayWidth = nativeWidth * scale;
  const displayHeight = nativeHeight * scale;
  const offsetX = (containerWidth - displayWidth) / 2;
  const offsetY = (containerHeight - displayHeight) / 2;

  return {
    containerWidth,
    containerHeight,
    nativeWidth,
    nativeHeight,
    displayWidth,
    displayHeight,
    offsetX,
    offsetY,
    scale,
  };
}

/**
 * Transforms a point from native image pixel coordinates to displayed container coordinates.
 */
export function nativeToDisplayPoint(point: Point, bounds: DisplayBounds): Point {
  return {
    x: bounds.offsetX + point.x * bounds.scale,
    y: bounds.offsetY + point.y * bounds.scale,
  };
}

/**
 * Transforms a point from displayed container coordinates to native image pixel coordinates.
 */
export function displayToNativePoint(point: Point, bounds: DisplayBounds): Point {
  if (bounds.scale <= 0) return { x: 0, y: 0 };
  return {
    x: (point.x - bounds.offsetX) / bounds.scale,
    y: (point.y - bounds.offsetY) / bounds.scale,
  };
}

/**
 * Transforms a rectangle from native image coordinates to displayed container coordinates.
 */
export function nativeToDisplayRect(rect: Rect, bounds: DisplayBounds): Rect {
  return {
    x: bounds.offsetX + rect.x * bounds.scale,
    y: bounds.offsetY + rect.y * bounds.scale,
    width: rect.width * bounds.scale,
    height: rect.height * bounds.scale,
  };
}

/**
 * Transforms a rectangle from displayed container coordinates to native image coordinates.
 */
export function displayToNativeRect(rect: Rect, bounds: DisplayBounds): Rect {
  if (bounds.scale <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  return {
    x: (rect.x - bounds.offsetX) / bounds.scale,
    y: (rect.y - bounds.offsetY) / bounds.scale,
    width: rect.width / bounds.scale,
    height: rect.height / bounds.scale,
  };
}

/**
 * Strictly clamps a rectangle inside native image boundaries [0, 0, nativeWidth, nativeHeight].
 * Enforces configurable minimum width and height without overflowing bounds.
 */
export function clampRectToNativeBounds(
  rect: Rect,
  nativeWidth: number,
  nativeHeight: number,
  minWidth: number = 20,
  minHeight: number = 20
): Rect {
  const safeNativeW = Math.max(1, nativeWidth);
  const safeNativeH = Math.max(1, nativeHeight);
  const safeMinW = Math.min(Math.max(1, minWidth), safeNativeW);
  const safeMinH = Math.min(Math.max(1, minHeight), safeNativeH);

  // Clamp dimensions
  let width = Math.max(safeMinW, Math.min(rect.width, safeNativeW));
  let height = Math.max(safeMinH, Math.min(rect.height, safeNativeH));

  // Clamp positions
  let x = Math.max(0, Math.min(rect.x, safeNativeW - width));
  let y = Math.max(0, Math.min(rect.y, safeNativeH - height));

  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    width: Math.round(width * 100) / 100,
    height: Math.round(height * 100) / 100,
  };
}

/**
 * Applies a drag translation to a rectangle and clamps the result within native bounds.
 */
export function moveRectWithClamp(
  initialRect: Rect,
  deltaXNative: number,
  deltaYNative: number,
  nativeWidth: number,
  nativeHeight: number
): Rect {
  const targetRect: Rect = {
    x: initialRect.x + deltaXNative,
    y: initialRect.y + deltaYNative,
    width: initialRect.width,
    height: initialRect.height,
  };

  return clampRectToNativeBounds(
    targetRect,
    nativeWidth,
    nativeHeight,
    initialRect.width,
    initialRect.height
  );
}

/**
 * Resizes a rectangle using one of the 8 resize handles, enforcing min dimensions and boundaries.
 */
export function resizeRectWithHandle(
  initialRect: Rect,
  handle: ResizeHandle,
  deltaXNative: number,
  deltaYNative: number,
  nativeWidth: number,
  nativeHeight: number,
  minWidth: number = 20,
  minHeight: number = 20
): Rect {
  const safeMinW = Math.min(Math.max(1, minWidth), nativeWidth);
  const safeMinH = Math.min(Math.max(1, minHeight), nativeHeight);

  let { x, y, width, height } = initialRect;
  const initialRight = x + width;
  const initialBottom = y + height;

  // Handle horizontal resizing
  if (handle === 'w' || handle === 'nw' || handle === 'sw') {
    const proposedLeft = Math.max(0, Math.min(x + deltaXNative, initialRight - safeMinW));
    width = initialRight - proposedLeft;
    x = proposedLeft;
  } else if (handle === 'e' || handle === 'ne' || handle === 'se') {
    const proposedRight = Math.min(nativeWidth, Math.max(initialRight + deltaXNative, x + safeMinW));
    width = proposedRight - x;
  }

  // Handle vertical resizing
  if (handle === 'n' || handle === 'nw' || handle === 'ne') {
    const proposedTop = Math.max(0, Math.min(y + deltaYNative, initialBottom - safeMinH));
    height = initialBottom - proposedTop;
    y = proposedTop;
  } else if (handle === 's' || handle === 'sw' || handle === 'se') {
    const proposedBottom = Math.min(nativeHeight, Math.max(initialBottom + deltaYNative, y + safeMinH));
    height = proposedBottom - y;
  }

  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    width: Math.round(width * 100) / 100,
    height: Math.round(height * 100) / 100,
  };
}

/**
 * Computes integer pixel dimensions (width, height) within [minSize, maxWidth] x [minSize, maxHeight]
 * that minimize aspect-ratio deviation against `targetAspectRatio = physicalWidthCm / physicalHeightCm`.
 * Searches a small symmetric integer neighborhood around the ideal width so integer pixel contracts
 * (0.1% aspect ratio gate) are satisfied mathematically without modifying fixed physical cm.
 */
export function fitAspectIntegerRect(
  desiredWidth: number,
  desiredHeight: number,
  targetAspectRatio: number,
  maxWidth: number,
  maxHeight: number,
  minSize: number = 20
): { width: number; height: number } {
  const safeMaxW = Math.max(1, Math.floor(maxWidth));
  const safeMaxH = Math.max(1, Math.floor(maxHeight));
  const safeMin = Math.min(Math.max(1, Math.round(minSize)), safeMaxW, safeMaxH);
  const ratio = Number.isFinite(targetAspectRatio) && targetAspectRatio > 0
    ? targetAspectRatio
    : desiredWidth > 0 && desiredHeight > 0
      ? desiredWidth / desiredHeight
      : 1;

  // Clamp starting width to both width bounds and the max width feasible given maxHeight * ratio
  const maxFeasibleW = Math.min(safeMaxW, Math.floor(safeMaxH * ratio));
  const minFeasibleW = Math.max(safeMin, Math.ceil(safeMin * ratio));
  const loBound = Math.min(minFeasibleW, safeMaxW);
  const hiBound = Math.max(loBound, maxFeasibleW);

  let baseW = Math.round(
    Number.isFinite(desiredWidth) && desiredWidth > 0
      ? desiredWidth
      : Number.isFinite(desiredHeight) && desiredHeight > 0
        ? desiredHeight * ratio
        : safeMin
  );
  baseW = Math.max(loBound, Math.min(baseW, hiBound));

  let bestW = baseW;
  let bestH = Math.max(safeMin, Math.min(Math.round(baseW / ratio), safeMaxH));
  let bestErr = Math.abs(ratio / (bestW / bestH) - 1);
  let bestDist = 0;

  const searchLo = Math.max(loBound, baseW - 12);
  const searchHi = Math.min(hiBound, baseW + 12);
  for (let w = searchLo; w <= searchHi; w++) {
    const idealH = w / ratio;
    for (const hCand of [Math.floor(idealH), Math.ceil(idealH)]) {
      if (hCand < safeMin || hCand > safeMaxH) continue;
      const err = Math.abs(ratio / (w / hCand) - 1);
      const dist = Math.abs(w - baseW);
      if (err < bestErr - 1e-9 || (Math.abs(err - bestErr) <= 1e-9 && dist < bestDist)) {
        bestW = w;
        bestH = hCand;
        bestErr = err;
        bestDist = dist;
      }
    }
  }

  return { width: bestW, height: bestH };
}

/**
 * Proportions-locked resize across all 8 handles while anchoring the opposite edge/corner
 * and solving clean integer pixel bounds inside [0, 0, nativeWidth, nativeHeight].
 */
export function resizeRectAspectLocked(
  initialRect: Rect,
  handle: ResizeHandle,
  deltaXNative: number,
  deltaYNative: number,
  nativeWidth: number,
  nativeHeight: number,
  aspectRatio: number,
  minWidth: number = 20,
  minHeight: number = 20
): Rect {
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0
    ? aspectRatio
    : initialRect.width / Math.max(1, initialRect.height);
  const free = resizeRectWithHandle(
    initialRect,
    handle,
    deltaXNative,
    deltaYNative,
    nativeWidth,
    nativeHeight,
    minWidth,
    minHeight
  );

  const initialRight = initialRect.x + initialRect.width;
  const initialBottom = initialRect.y + initialRect.height;

  const useHeightDriver = handle === 'n' || handle === 's';
  const rawW = useHeightDriver ? free.height * ratio : free.width;
  const rawH = useHeightDriver ? free.height : free.width / ratio;

  const availW = handle.includes('w') ? initialRight : handle.includes('e') ? nativeWidth - initialRect.x : nativeWidth;
  const availH = handle.includes('n') ? initialBottom : handle.includes('s') ? nativeHeight - initialRect.y : nativeHeight;

  const fitted = fitAspectIntegerRect(rawW, rawH, ratio, availW, availH, Math.min(minWidth, minHeight));

  let x = initialRect.x;
  let y = initialRect.y;

  if (handle.includes('w')) {
    x = initialRight - fitted.width;
  } else if (handle === 'n' || handle === 's') {
    x = initialRect.x + (initialRect.width - fitted.width) / 2;
  }

  if (handle.includes('n')) {
    y = initialBottom - fitted.height;
  } else if (handle === 'e' || handle === 'w') {
    y = initialRect.y + (initialRect.height - fitted.height) / 2;
  }

  x = Math.max(0, Math.min(Math.round(x), nativeWidth - fitted.width));
  y = Math.max(0, Math.min(Math.round(y), nativeHeight - fitted.height));

  return { x, y, width: fitted.width, height: fitted.height };
}

/**
 * Converts pixel dimensions to physical centimeters based on target DPI.
 * Formula: cm = (pixels * 2.54) / DPI
 */
export function pixelsToCm(pixels: number, dpi: number = 300, precision: number = 2): number {
  if (dpi <= 0 || pixels <= 0) return 0;
  const cm = (pixels * 2.54) / dpi;
  const factor = Math.pow(10, precision);
  return Math.round(cm * factor) / factor;
}

/**
 * Converts physical centimeters to pixel dimensions based on target DPI.
 * Formula: pixels = (cm / 2.54) * DPI
 */
export function cmToPixels(cm: number, dpi: number = 300): number {
  if (dpi <= 0 || cm <= 0) return 0;
  const pixels = (cm / 2.54) * dpi;
  return Math.round(pixels);
}

/**
 * Calculates physical dimensions (in cm) from pixel width, height, and target DPI.
 */
export function calculatePhysicalDimensions(
  widthPx: number,
  heightPx: number,
  dpi: number = 300,
  precision: number = 2
): PhysicalDimensions {
  return {
    physicalWidthCm: pixelsToCm(widthPx, dpi, precision),
    physicalHeightCm: pixelsToCm(heightPx, dpi, precision),
  };
}

/**
 * Calculates pixel dimensions from physical cm width, height, and target DPI.
 */
export function calculatePixelDimensions(
  physicalWidthCm: number,
  physicalHeightCm: number,
  dpi: number = 300
): Dimensions {
  return {
    width: cmToPixels(physicalWidthCm, dpi),
    height: cmToPixels(physicalHeightCm, dpi),
  };
}

/**
 * Validates whether a PrintArea rectangle strictly obeys all coordinate invariants.
 */
export function validatePrintAreaCoordinates(
  rect: Rect,
  nativeWidth: number,
  nativeHeight: number
): CoordinateValidationResult {
  const errors: string[] = [];

  if (rect.width <= 0) {
    errors.push(`Width must be greater than 0 (received: ${rect.width})`);
  }
  if (rect.height <= 0) {
    errors.push(`Height must be greater than 0 (received: ${rect.height})`);
  }
  if (rect.x < 0) {
    errors.push(`X coordinate cannot be negative (received: ${rect.x})`);
  }
  if (rect.y < 0) {
    errors.push(`Y coordinate cannot be negative (received: ${rect.y})`);
  }
  if (rect.x + rect.width > nativeWidth + 0.01) {
    errors.push(
      `Print area overflows image width: ${rect.x} + ${rect.width} = ${rect.x + rect.width} > ${nativeWidth}`
    );
  }
  if (rect.y + rect.height > nativeHeight + 0.01) {
    errors.push(
      `Print area overflows image height: ${rect.y} + ${rect.height} = ${rect.y + rect.height} > ${nativeHeight}`
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export interface NativeToReferenceInput {
  nativeWidth: number;
  nativeHeight: number;
  left: number;
  top: number;
  width: number;
  height: number;
  targetWidth: number;
  targetHeight: number;
}

export interface ReferenceToNativeInput {
  left: number;
  top: number;
  width: number;
  height: number;
  targetWidth: number;
  targetHeight: number;
  nativeWidth: number;
  nativeHeight: number;
}

export interface ResolveImageGeometryParams {
  config?: CustomizationConfig | null;
  faceId: string;
  currentImage?: { imageId?: string; imageUrl?: string } | string;
  targetWidth?: number;
  targetHeight?: number;
}

/**
 * Transforms a rectangle from native image pixel coordinates to a dynamic reference coordinate space.
 * targetWidth and targetHeight are supplied dynamically without hardcoded constants.
 */
export function nativeToReferencePrintArea(input: NativeToReferenceInput): Rect {
  const { nativeWidth, nativeHeight, left, top, width, height, targetWidth, targetHeight } = input;
  if (nativeWidth <= 0 || nativeHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return { x: left, y: top, width, height };
  }

  const scaleX = targetWidth / nativeWidth;
  const scaleY = targetHeight / nativeHeight;

  return {
    x: Math.round(left * scaleX * 100) / 100,
    y: Math.round(top * scaleY * 100) / 100,
    width: Math.round(width * scaleX * 100) / 100,
    height: Math.round(height * scaleY * 100) / 100,
  };
}

/**
 * Transforms a rectangle from a dynamic reference coordinate space back to native image pixel coordinates.
 */
export function referenceToNativePrintArea(input: ReferenceToNativeInput): Rect {
  const { left, top, width, height, targetWidth, targetHeight, nativeWidth, nativeHeight } = input;
  if (targetWidth <= 0 || targetHeight <= 0 || nativeWidth <= 0 || nativeHeight <= 0) {
    return { x: left, y: top, width, height };
  }

  const scaleX = nativeWidth / targetWidth;
  const scaleY = nativeHeight / targetHeight;

  return {
    x: Math.round(left * scaleX * 100) / 100,
    y: Math.round(top * scaleY * 100) / 100,
    width: Math.round(width * scaleX * 100) / 100,
    height: Math.round(height * scaleY * 100) / 100,
  };
}

/**
 * Resolves the effective PrintArea for a given image, face, and CustomizationConfig.
 *
 * Priority Hierarchy:
 * 1. Image-Specific Geometry (matched via imageId then imageUrl from config.image_geometries)
 * 2. Face-Specific Geometry (from config.faces[faceId].printArea)
 * 3. Category Defaults (from getCustomizationConfig)
 *
 * Invariants:
 * - Angle metadata (e.g. '3/4', 'perspective', 'angled') is purely descriptive and does not alter coordinates.
 * - If native dimensions or coordinates are invalid in image_geometries, falls back safely to face geometry.
 * - Always returns a new, immutable copy without mutating original config objects.
 */
export function resolveImagePrintAreaGeometry(params: ResolveImageGeometryParams): PrintArea {
  const { config, faceId, currentImage, targetWidth, targetHeight } = params;

  // Extract search identity
  const imageId = typeof currentImage === 'object' && currentImage !== null ? currentImage.imageId : undefined;
  const imageUrl = typeof currentImage === 'string' ? currentImage : typeof currentImage === 'object' && currentImage !== null ? currentImage.imageUrl : undefined;

  // 1. PRIORITY 1: Check image_geometries
  if (config?.image_geometries) {
    const geometries = Object.values(config.image_geometries);

    // Look up by imageId first, then by imageUrl
    let matchedGeometry = imageId ? geometries.find(g => g.imageId === imageId) : undefined;
    if (!matchedGeometry && imageUrl) {
      matchedGeometry = geometries.find(g => g.imageUrl === imageUrl || g.imageId === imageUrl);
    }

    if (matchedGeometry && matchedGeometry.printArea) {
      const { nativeWidth, nativeHeight, printArea } = matchedGeometry;

      // Strict validation of native bounds
      const isValidBounds =
        nativeWidth > 0 &&
        nativeHeight > 0 &&
        printArea.width > 0 &&
        printArea.height > 0 &&
        printArea.left >= 0 &&
        printArea.top >= 0 &&
        printArea.left + printArea.width <= nativeWidth + 0.01 &&
        printArea.top + printArea.height <= nativeHeight + 0.01;

      if (isValidBounds) {
        // If reference target space is provided, convert coordinates dynamically
        if (targetWidth && targetHeight && targetWidth > 0 && targetHeight > 0) {
          const converted = nativeToReferencePrintArea({
            nativeWidth,
            nativeHeight,
            left: printArea.left,
            top: printArea.top,
            width: printArea.width,
            height: printArea.height,
            targetWidth,
            targetHeight,
          });

          return {
            ...printArea,
            left: converted.x,
            top: converted.y,
            width: converted.width,
            height: converted.height,
            nativeWidth,
            nativeHeight,
          };
        }

        // Return clone of native printArea
        return {
          ...printArea,
          nativeWidth,
          nativeHeight,
        };
      }
    }
  }

  // 2. PRIORITY 2: Fall back to Face-Specific Geometry
  const faceConfig = config?.faces?.[faceId];
  if (faceConfig?.printArea) {
    return {
      ...faceConfig.printArea,
    };
  }

  // 3. PRIORITY 3: Fall back to Category Defaults
  const categoryConfig = getCustomizationConfig(config?.productType);
  const defaultFace = categoryConfig.faces?.[faceId]?.printArea;
  if (defaultFace) {
    return {
      ...defaultFace,
    };
  }

  // Final emergency fallback if faceId not in category defaults
  const genericConfig = getCustomizationConfig('generic');
  return {
    ...(genericConfig.faces?.front?.printArea || {
      id: faceId,
      name: faceId.toUpperCase(),
      width: 200,
      height: 200,
      top: 100,
      left: 100,
      printMethod: 'DTF',
    }),
    id: faceId,
    name: faceId.toUpperCase(),
  };
}
