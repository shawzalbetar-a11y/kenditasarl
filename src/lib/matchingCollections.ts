import { z } from "zod/v3";

/**
 * Kendin Tasarla — Matching Collections & Family Bundles Data Contract
 * Phase 06A authoritative schema definitions and adaptation engine.
 */

export function digest(data: unknown): string {
  const content = typeof data === "string" ? data : JSON.stringify(data);
  try {
    // Dynamic runtime resolve to ensure client bundle builds cleanly in Next.js webpack
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeCrypto = eval("require")("crypto");
    if (nodeCrypto && typeof nodeCrypto.createHash === "function") {
      return nodeCrypto.createHash("sha256").update(content).digest("hex");
    }
  } catch {
    // Browser fallback
  }
  return "".padStart(64, "0");
}

// ---------------------------------------------------------------------------
// 1. Curated Collection Templates (Admin-managed)
// ---------------------------------------------------------------------------

export const localizedStringSchema = z
  .object({
    tr: z.string().min(1).max(200),
    ar: z.string().min(1).max(200),
    en: z.string().min(1).max(200),
  })
  .strict();
export type LocalizedString = z.infer<typeof localizedStringSchema>;

export const collectionTypes = ['family','couple','friends','gifts','corporate','events','custom'] as const;
const draftLocalized = z.object({ar:z.string().max(200),tr:z.string().max(200),en:z.string().max(200)}).strict();
export const suggestedRoleSchema = z
  .object({
    id: z.string().min(1).max(50),
    label: draftLocalized,
    gender: z.enum(["male","female"]).optional(),
    ageGroup: z.enum(["adult","child","baby"]).optional(),
    productIds: z.array(z.string().min(1).max(100)).max(50).optional(),
    required: z.boolean().optional(),
    repeatable: z.boolean().optional(),
    minQuantity: z.number().int().min(0).max(30).optional(),
    maxQuantity: z.number().int().min(1).max(30).optional(),
    placements: z.array(z.object({productId:z.string().min(1).max(100),face:z.string().min(1).max(50),placementId:z.string().min(1).max(100)}).strict()).max(50).optional(),
    defaultProductId: z.string().max(100).optional(),
  })
  .strict();
export type SuggestedRole = z.infer<typeof suggestedRoleSchema>;

export const matchingCollectionTemplateSchema = z
  .object({
    id: z.string().min(1).max(100),
    slug: z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: draftLocalized,
    description: draftLocalized,
    badge: localizedStringSchema.optional(),
    coverImageUrl: z.union([z.literal(""), z.string().url().max(1000).startsWith("https://")]),
    allowedProductIds: z.array(z.string().min(1).max(100)).max(50),
    suggestedRoles: z.array(suggestedRoleSchema).max(20),
    collectionType: z.enum(collectionTypes).optional(),
    publicationStatus: z.enum(["draft","published","archived"]).optional(),
    designMode: z.enum(["shared","adjusted","personalized","individual"]).optional(),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(10000),
    createdAt: z.string().max(100),
    updatedAt: z.string().max(100),
  })
  .strict();
export type MatchingCollectionTemplate = z.infer<
  typeof matchingCollectionTemplateSchema
>;

// ---------------------------------------------------------------------------
// 2. Master Design (Customer-owned reusable logical artwork)
// ---------------------------------------------------------------------------

export const masterAssetSchema = z
  .object({
    id: z.string().min(1).max(150),
    type: z.enum(["sticker", "upload", "text", "shape"]),
    url: z.string().max(1000).optional(),
    priceMinor: z.number().int().min(0).max(1000000).optional(),
    name: z.string().max(200).optional(),
    placementUsage: z.array(z.string().max(50)).optional(),
  })
  .strict();
export type MasterAsset = z.infer<typeof masterAssetSchema>;

export const masterCanvasDataSchema = z
  .object({
    version: z.string().max(50).optional(),
    objects: z.array(z.record(z.any())).max(500),
    referenceBounds: z
      .object({
        width: z.number().finite().positive().max(16384),
        height: z.number().finite().positive().max(16384),
      })
      .strict(),
  })
  .strict();
export type MasterCanvasData = z.infer<typeof masterCanvasDataSchema>;

export const masterDesignSchema = z
  .object({
    id: z.string().min(1).max(100),
    userId: z.string().min(1).max(128),
    title: z.string().min(1).max(200),
    revision: z.number().int().min(1).max(100000),
    revisionHash: z.string().length(64),
    canvasData: masterCanvasDataSchema,
    assets: z.array(masterAssetSchema).max(500),
    previewUrl: z.string().max(1000).optional(),
    createdAt: z.string().max(100),
    updatedAt: z.string().max(100),
  })
  .strict();
export type MasterDesign = z.infer<typeof masterDesignSchema>;

// ---------------------------------------------------------------------------
// 3. Bundle Item / Target Design Instance
// ---------------------------------------------------------------------------

export const placementRectSchema = z
  .object({
    x: z.number().finite().min(0).max(16384),
    y: z.number().finite().min(0).max(16384),
    width: z.number().finite().positive().max(16384),
    height: z.number().finite().positive().max(16384),
  })
  .strict();
export type PlacementRect = z.infer<typeof placementRectSchema>;

export const bundleItemMappingSchema = z
  .object({
    scale: z.number().finite().positive().max(100),
    offsetX: z.number().finite().min(-10000).max(10000),
    offsetY: z.number().finite().min(-10000).max(10000),
    rotation: z.number().finite().min(-360).max(360).default(0),
    targetPlacementRect: placementRectSchema,
  })
  .strict();
export type BundleItemMapping = z.infer<typeof bundleItemMappingSchema>;

export const matchingBundleItemSchema = z
  .object({
    id: z.string().min(1).max(100),
    bundleId: z.string().min(1).max(100),
    roleId: z.string().min(1).max(50).optional(),
    variantKey: z.string().max(200).optional(),
    roleLabel: z.string().max(100).optional(), // Presentation only: Father, Mother, etc. Never infers size or gender!
    productId: z.string().min(1).max(100),
    productTitle: z.string().min(1).max(200),
    variantId: z.string().min(1).max(100),
    variantDocId: z.string().min(1).max(100),
    sku: z.string().min(1).max(100).optional(),
    color: z.string().min(1).max(100),
    colorHex: z.string().max(50).optional(),
    size: z.string().min(1).max(50),
    quantity: z.number().int().min(1).max(30),
    templateRevisionId: z.string().length(64),
    face: z.string().min(1).max(50),
    placementId: z.string().min(1).max(100),
    targetPlacementRect: placementRectSchema,
    adaptation: z.object({scaleMultiplier:z.number().positive().max(2).optional(),offsetX:z.number().finite().min(-10000).max(10000).optional(),offsetY:z.number().finite().min(-10000).max(10000).optional(),rotation:z.number().finite().min(-360).max(360).optional()}).strict().optional(),
    mapping: bundleItemMappingSchema,
    canvasJson: z.string().min(2).max(1000000), // Fabric JSON for target placement
    previewUrl: z.string().max(1000).optional(),
    productionSnapshot: z.any().optional(),
    validationStatus: z.enum([
      "valid",
      "out_of_bounds",
      "missing_template",
      "missing_asset",
    ]),
    validationError: z.string().max(500).optional(),
    createdAt: z.string().max(100),
    updatedAt: z.string().max(100),
  })
  .strict();
export type MatchingBundleItem = z.infer<typeof matchingBundleItemSchema>;

// ---------------------------------------------------------------------------
// 4. Matching Bundle Draft (Customer Draft)
// ---------------------------------------------------------------------------

export const matchingBundleDraftSchema = z
  .object({
    id: z.string().min(1).max(100),
    userId: z.string().min(1).max(128),
    title: z.string().min(1).max(200),
    occasion: z.string().max(100).optional(),
    templateId: z.string().max(100).optional(),
    masterDesignId: z.string().min(1).max(100),
    masterRevision: z.number().int().min(1).max(100000),
    masterRevisionHash: z.string().length(64),
    status: z.enum(["draft", "ready", "converting", "added_to_cart", "ordered"]),
    cartItemIds: z.array(z.string()).max(100).optional(),
    lastIdempotencyKey: z.string().max(200).optional(),
    lastPayloadHash: z.string().max(200).optional(),
    conversionStartedAt: z.string().max(100).optional(),
    items: z.array(matchingBundleItemSchema).max(30),
    createdAt: z.string().max(100),
    updatedAt: z.string().max(100),
  })
  .strict();
export type MatchingBundleDraft = z.infer<typeof matchingBundleDraftSchema>;

// ---------------------------------------------------------------------------
// 5. Adaptation Engine: Pure Geometric Mapping
// ---------------------------------------------------------------------------

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function computeObjectsBoundingBox(
  objects: Array<Record<string, any>>,
  fallbackBounds: { width: number; height: number } = { width: 1000, height: 1000 }
): BoundingBox {
  if (!objects || objects.length === 0) {
    return {
      minX: 0,
      minY: 0,
      maxX: fallbackBounds.width,
      maxY: fallbackBounds.height,
      width: fallbackBounds.width,
      height: fallbackBounds.height,
      centerX: fallbackBounds.width / 2,
      centerY: fallbackBounds.height / 2,
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const scaleX = typeof obj.scaleX === "number" ? obj.scaleX : 1;
    const scaleY = typeof obj.scaleY === "number" ? obj.scaleY : 1;
    const w = (typeof obj.width === "number" ? obj.width : 50) * Math.abs(scaleX);
    const h = (typeof obj.height === "number" ? obj.height : 50) * Math.abs(scaleY);

    let cx = typeof obj.left === "number" ? obj.left : 0;
    let cy = typeof obj.top === "number" ? obj.top : 0;

    // Convert Fabric.js origin to center of object
    if (obj.originX === "left" || !obj.originX) {
      cx += w / 2;
    } else if (obj.originX === "right") {
      cx -= w / 2;
    }

    if (obj.originY === "top" || !obj.originY) {
      cy += h / 2;
    } else if (obj.originY === "bottom") {
      cy -= h / 2;
    }

    // Fabric-accurate rotation handling for rotated, flipped, and grouped objects
    const angle = typeof obj.angle === "number" ? (obj.angle * Math.PI) / 180 : 0;
    let objMinX: number;
    let objMaxX: number;
    let objMinY: number;
    let objMaxY: number;

    if (angle === 0) {
      objMinX = cx - w / 2;
      objMaxX = cx + w / 2;
      objMinY = cy - h / 2;
      objMaxY = cy + h / 2;
    } else {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const hw = w / 2;
      const hh = h / 2;
      const corners = [
        { x: cx + (-hw * cos - -hh * sin), y: cy + (-hw * sin + -hh * cos) },
        { x: cx + (hw * cos - -hh * sin), y: cy + (hw * sin + -hh * cos) },
        { x: cx + (hw * cos - hh * sin), y: cy + (hw * sin + hh * cos) },
        { x: cx + (-hw * cos - hh * sin), y: cy + (-hw * sin + hh * cos) },
      ];
      objMinX = Math.min(...corners.map((c) => c.x));
      objMaxX = Math.max(...corners.map((c) => c.x));
      objMinY = Math.min(...corners.map((c) => c.y));
      objMaxY = Math.max(...corners.map((c) => c.y));
    }

    if (objMinX < minX) minX = objMinX;
    if (objMinY < minY) minY = objMinY;
    if (objMaxX > maxX) maxX = objMaxX;
    if (objMaxY > maxY) maxY = objMaxY;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || maxX <= minX) {
    minX = 0;
    maxX = fallbackBounds.width;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
    minY = 0;
    maxY = fallbackBounds.height;
  }

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    centerX: minX + width / 2,
    centerY: minY + height / 2,
  };
}

export interface AdaptMasterDesignOptions {
  fitMode?: "contain" | "custom";
  scaleMultiplier?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
  paddingFactor?: number; // e.g. 0.90 for 90% printable fill
}

export interface AdaptResult {
  canvasJson: string;
  adaptedObjects: Array<Record<string, any>>;
  mapping: BundleItemMapping;
  validationStatus: "valid" | "out_of_bounds" | "missing_template" | "missing_asset";
  validationError?: string;
}

/**
 * Adapt a Master Design to a Target Product Placement.
 * Pure function: Does NOT mutate master objects.
 * Calculates proportional scaleToFit, centers in target placement rect,
 * and verifies bounds constraints.
 */
export function adaptMasterDesignToTargetPlacement(
  masterDesign: {
    canvasData: MasterCanvasData;
  },
  targetPlacementRect: PlacementRect,
  options: AdaptMasterDesignOptions = {}
): AdaptResult {
  const masterObjects = masterDesign.canvasData.objects ?? [];
  const refBounds = masterDesign.canvasData.referenceBounds || {
    width: 1000,
    height: 1000,
  };

  const masterBox = computeObjectsBoundingBox(masterObjects, refBounds);

  // Target printable dimensions
  const targetW = targetPlacementRect.width;
  const targetH = targetPlacementRect.height;
  const targetCenterX = targetPlacementRect.x + targetW / 2;
  const targetCenterY = targetPlacementRect.y + targetH / 2;

  const paddingFactor = options.paddingFactor ?? 0.9;
  const usableW = targetW * paddingFactor;
  const usableH = targetH * paddingFactor;

  // Proportional fit calculation
  const baseScale = Math.min(usableW / masterBox.width, usableH / masterBox.height);
  const scaleMultiplier = options.scaleMultiplier ?? 1.0;
  const finalScale = baseScale * scaleMultiplier;

  const offsetX = options.offsetX ?? 0;
  const offsetY = options.offsetY ?? 0;
  const rotation = options.rotation ?? 0;

  const finalCenterX = targetCenterX + offsetX;
  const finalCenterY = targetCenterY + offsetY;

  // Transform each object proportionally
  const adaptedObjects: Array<Record<string, any>> = masterObjects.map(
    (orig) => {
      const copy = JSON.parse(JSON.stringify(orig));
      const origScaleX = typeof copy.scaleX === "number" ? copy.scaleX : 1;
      const origScaleY = typeof copy.scaleY === "number" ? copy.scaleY : 1;
      const origAngle = typeof copy.angle === "number" ? copy.angle : 0;

      copy.scaleX = origScaleX * finalScale;
      copy.scaleY = origScaleY * finalScale;
      copy.angle = origAngle + rotation;

      // Calculate position relative to master bounding box center
      const dx = (copy.left ?? 0) - masterBox.centerX;
      const dy = (copy.top ?? 0) - masterBox.centerY;

      copy.left = finalCenterX + dx * finalScale;
      copy.top = finalCenterY + dy * finalScale;

      return copy;
    }
  );

  const adaptedBox = computeObjectsBoundingBox(adaptedObjects, {
    width: targetPlacementRect.x + targetW,
    height: targetPlacementRect.y + targetH,
  });

  // Creative Freedom (MATCHING-03A5D): Elements may extend beyond print boundaries
  // and are non-destructively clipped at preview/production. Only reject when zero
  // artwork intersects the approved printable rectangle.
  let validationStatus: AdaptResult["validationStatus"] = "valid";
  let validationError: string | undefined = undefined;

  const hasOverlap =
    adaptedBox.maxX > targetPlacementRect.x + 0.5 &&
    adaptedBox.minX < targetPlacementRect.x + targetPlacementRect.width - 0.5 &&
    adaptedBox.maxY > targetPlacementRect.y + 0.5 &&
    adaptedBox.minY < targetPlacementRect.y + targetPlacementRect.height - 0.5;

  if (!hasOverlap) {
    validationStatus = "out_of_bounds";
    validationError = "Baskı alanı içinde görünür tasarım içeriği bulunmuyor";
  }

  const mapping: BundleItemMapping = {
    scale: Number(finalScale.toFixed(4)),
    offsetX: Math.round(offsetX),
    offsetY: Math.round(offsetY),
    rotation: Math.round(rotation),
    targetPlacementRect,
  };

  const canvasJsonObj = {
    version: masterDesign.canvasData.version ?? "5.3.0",
    objects: adaptedObjects,
  };

  return {
    canvasJson: JSON.stringify(canvasJsonObj),
    adaptedObjects,
    mapping,
    validationStatus,
    validationError,
  };
}

/**
 * Validates a single bundle item before cart/checkout submission.
 */
export function validateBundleItemBeforeCart(
  item: MatchingBundleItem,
  product: { id: string; is_active?: boolean; print_template_revision?: string },
  variant: { docId: string; color: string; sizes: Record<string, number> }
): { valid: boolean; error?: string } {
  if (item.productId !== product.id) {
    return { valid: false, error: "Product ID mismatch" };
  }
  if (product.is_active === false) {
    return { valid: false, error: "Product is inactive" };
  }
  if (item.variantDocId !== variant.docId) {
    return { valid: false, error: "Variant mismatch" };
  }
  const stock = variant.sizes?.[item.size] ?? 0;
  if (stock < item.quantity) {
    return { valid: false, error: `Yetersiz stok (${item.size}): mevcut ${stock}, talep ${item.quantity}` };
  }
  if (product.print_template_revision && product.print_template_revision !== item.templateRevisionId) {
    return { valid: false, error: "Baskı şablonu güncellenmiş; lütfen yerleşimi onaylayın" };
  }
  if (item.validationStatus === "out_of_bounds") {
    return { valid: false, error: item.validationError ?? "Tasarım baskı alanı dışına taşıyor" };
  }
  return { valid: true };
}


// MATCHING-01: optional metadata extends PHASE-06A; no new collections.
export function collectionStatus(t: Partial<MatchingCollectionTemplate>) {
  return t.publicationStatus || (t.isActive ? 'published' : 'draft');
}
export function isPublicMatchingTemplate(t: Partial<MatchingCollectionTemplate>) {
  return t.isActive === true && collectionStatus(t) === 'published';
}
export function matchingSlug(value: string) {
  return value.toLowerCase().replace(/ı/g,'i').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100);
}
export function emptyMatchingTemplate(): Partial<MatchingCollectionTemplate> {
  return {slug:'',title:{ar:'',tr:'',en:''},description:{ar:'',tr:'',en:''},coverImageUrl:'',allowedProductIds:[],suggestedRoles:[],isActive:false,publicationStatus:'draft',sortOrder:0,designMode:'shared'};
}
export function matchingReadiness(t: Partial<MatchingCollectionTemplate>, eligibleIds?: Set<string>) {
  const issues:string[]=[];
  if(!t.collectionType) issues.push('typeRequired');
  if(!t.title || ['ar','tr','en'].some(l=>!t.title![l as keyof LocalizedString]?.trim())) issues.push('titleRequired');
  if(!t.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.slug)) issues.push('slugInvalid');
  if(!t.coverImageUrl || !/^https:\/\//.test(t.coverImageUrl)) issues.push('coverRequired');
  const roles=t.suggestedRoles || [], allowed=t.allowedProductIds || [];
  if(!roles.length) issues.push('rolesRequired');
  if(new Set(roles.map(r=>r.id)).size!==roles.length) issues.push('roleInvalid');
  let minimum=0;
  for(const r of roles){
    const ids=r.productIds || (r.defaultProductId?[r.defaultProductId]:allowed);
    const min=r.minQuantity ?? (r.required===false?0:1), max=r.maxQuantity ?? 1;
    minimum+=r.required===false?0:1;
    if(!ids.length || ids.some(id=>!allowed.includes(id) || (eligibleIds && !eligibleIds.has(id)))) issues.push('productsRequired');
    if(['ar','tr','en'].some(l=>!r.label[l as keyof LocalizedString]?.trim()) || min>max || (r.required!==false&&min<1) || (r.required===false&&min!==0)) issues.push('roleInvalid');
  }
  if(minimum>30)issues.push('bundleLimit');
  return Array.from(new Set(issues));
}
export function validateMatchingRoles(
  t: MatchingCollectionTemplate,
  items: Array<{
    roleId?: string;
    productId: string;
    quantity: number;
    face?: string;
    placementId?: string;
    additionalPrintAreas?: Array<{ face: string; placementId: string }>;
    pieces?: Array<{ productId: string; quantity: number; face?: string; placementId?: string; additionalPrintAreas?: Array<{face: string; placementId: string}> }>;
  }>,
) {
  if (!isPublicMatchingTemplate(t)) throw Error('TEMPLATE_NOT_PUBLISHED');
  const totalPieces = items.reduce((sum, i) => sum + (i.pieces && i.pieces.length > 0 ? i.pieces.length : 1), 0);
  if (totalPieces > 30) throw Error('PRODUCT_NOT_ELIGIBLE');
  for (const item of items) {
    const unitPieces = item.pieces && item.pieces.length > 0 ? item.pieces : [item];
    if (unitPieces.some((p) => !t.allowedProductIds.includes(p.productId))) {
      throw Error('PRODUCT_NOT_ELIGIBLE');
    }
  }
  // Legacy templates retain their original optional presentation-only roles.
  if (!t.publicationStatus) return;
  for (const item of items) {
    if (!t.suggestedRoles.some((r) => r.id === item.roleId)) throw Error('ROLE_REQUIRED');
  }
  for (const r of t.suggestedRoles) {
    const rows = items.filter((i) => i.roleId === r.id);
    const hasMultiPieceRow = rows.some((i) => i.pieces && i.pieces.length > 1);
    const count = hasMultiPieceRow
      ? rows.length
      : rows.reduce((n, i) => n + (i.pieces && i.pieces.length === 1 ? i.pieces[0].quantity : i.quantity), 0);
    const ids = r.productIds || (r.defaultProductId ? [r.defaultProductId] : t.allowedProductIds);
    const minQty = r.minQuantity ?? (r.required === false ? 0 : 1);
    const maxQty = r.maxQuantity ?? 1;
    if (count < minQty || count > maxQty || (!r.repeatable && rows.length > 1)) {
      throw Error('ROLE_QUANTITY');
    }
    for (const row of rows) {
      const unitPieces = row.pieces && row.pieces.length > 0 ? row.pieces : [row];
      if (unitPieces.some((p) => !ids.includes(p.productId))) {
        throw Error('ROLE_QUANTITY');
      }
      if (
        r.placements?.length &&
        unitPieces.some(
          (p) =>
            [p, ...(p.additionalPrintAreas || [])].some(area => !r.placements!.some(
              (pl) =>
                pl.productId === p.productId &&
                pl.face === area.face &&
                pl.placementId === area.placementId,
            )),
        )
      ) {
        throw Error('ROLE_PLACEMENT');
      }
    }
  }
}
export function aggregateMatchingQuantities(
  items: Array<{
    productId: string;
    variantDocId: string;
    size: string;
    quantity: number;
    pieces?: Array<{ productId: string; variantDocId: string; size: string; quantity: number }>;
  }>,
) {
  const totals = new Map<string, number>();
  for (const i of items) {
    const unitPieces = i.pieces && i.pieces.length > 0 ? i.pieces : [i];
    for (const p of unitPieces) {
      const k = JSON.stringify([p.productId, p.variantDocId, p.size]);
      totals.set(k, (totals.get(k) || 0) + p.quantity);
    }
  }
  return totals;
}
