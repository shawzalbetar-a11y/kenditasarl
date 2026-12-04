import {
  recipientGenders,
  recipientAges,
  recipientEligible,
  recipientSizeEligible,
  demographicIssue,
  roleDefaults,
} from "./matchingDemographics";
import { z } from "zod/v3";
import {
  adaptMasterDesignToTargetPlacement,
  aggregateMatchingQuantities,
  type MasterCanvasData,
  type MatchingCollectionTemplate,
  type PlacementRect,
} from "./matchingCollections";
import { objectsHavePrintableContent } from "./printableContent";
import type { PhoneCasePreviewGeometry } from "./phoneCasePreviewGeometry";

export const memberRoles = [
  "father",
  "mother",
  "son",
  "daughter",
  "child",
  "baby",
  "grandfather",
  "grandmother",
  "partner",
  "friend",
  "custom",
] as const;
export type Language = "ar" | "tr" | "en";
export type Layer = Record<string, any>;
const key = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^/\\\x00-\x1f]+$/);
export const artSchema = z
  .array(z.record(z.any()))
  .max(100)
  .superRefine((layers, ctx) => {
    const json = JSON.stringify(layers);
    if (
      new TextEncoder().encode(json).length > 240000 ||
      /data:[^"]{0,100};base64,|blob:/i.test(json) ||
      layers.some(
        (o) =>
          typeof o.id !== "string" ||
          !o.id ||
          ![
            "text",
            "textbox",
            "i-text",
            "image",
            "path",
            "rect",
            "circle",
            "triangle",
            "ellipse",
            "group",
          ].includes(o.type),
      ) ||
      new Set(layers.map((o) => o.id)).size !== layers.length
    )
      ctx.addIssue({ code: "custom", message: "INVALID_ARTWORK" });
  });
export const personalizationSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("shared") }).strict(),
  z
    .object({
      mode: z.literal("text"),
      personalLayers: artSchema.refine(layers => layers.every(o => o.type === "textbox")).optional(),
      weights: z
        .record(z.enum(["normal", "bold"]))
        .refine((v) => Object.keys(v).length <= 100)
        .optional(),
      colors: z
        .record(z.string().regex(/^#[0-9a-f]{6}$/i))
        .refine((v) => Object.keys(v).length <= 100)
        .optional(),
      values: z
        .record(z.string().max(240))
        .refine((v) => Object.keys(v).length <= 100),
    })
    .strict(),
  z.object({ mode: z.literal("independent"), layers: artSchema }).strict(),
]);
// Piece identity: individual product configuration within a member
const printAreaSchema = z.object({
    face: z.string().max(50),
    placementId: z.string().max(100),
    revision: z.string().max(64),
    geometryKey: z.string().length(64).optional(),
    geometryFamily: z.string().length(64).optional(),
    scaleMultiplier: z.number().min(0.1).max(1).optional(),
    fitting: z.object({ scale: z.number().positive().max(10000), x: z.number().finite(), y: z.number().finite() }).strict().optional(),
    personalization: personalizationSchema,
    previousPersonalization: personalizationSchema.optional(),
}).strict();
export type PiecePrintArea = z.infer<typeof printAreaSchema>;

export const pieceSchema = printAreaSchema.extend({
    id: key,
    memberId: key,
    productId: z.string().max(128),
    variantDocId: z.string().max(128),
    size: z.string().max(50),
    offerKey: z.string().length(64).optional(),
    quantity: z.number().int().min(1).max(30),
    additionalPrintAreas: z.array(printAreaSchema).max(49).optional(),
}).refine(piece => {
  const ids = [piece.placementId, ...(piece.additionalPrintAreas || []).map(area => area.placementId)];
  return new Set(ids).size === ids.length;
}, "DUPLICATE_PLACEMENT");
export type Piece = z.infer<typeof pieceSchema>;

function printArea(piece: PiecePrintArea): PiecePrintArea {
  const {face, placementId, revision, geometryKey, geometryFamily, scaleMultiplier,
    fitting, personalization, previousPersonalization} = piece;
  return {face, placementId, revision, geometryKey, geometryFamily, scaleMultiplier,
    fitting, personalization, previousPersonalization};
}

// Each editor view shares the physical identity, SKU and quantity only.
export function pieceAreas(piece: Piece): Piece[] {
  const {additionalPrintAreas, ...primary} = piece;
  return [primary, ...(additionalPrintAreas || []).map(area => ({...primary, ...printArea(area)}))];
}

export function withPieceAreas(piece: Piece, areas: PiecePrintArea[]): Piece {
  if (!areas.length) throw Error("MISSING_PLACEMENT");
  return {...piece, ...printArea(areas[0]), additionalPrintAreas: areas.slice(1).map(printArea)};
}

export function resetPrintArea(area: Piece): Piece {
  return {...area, personalization: {mode: "shared"}, fitting: undefined, scaleMultiplier: 1,
    previousPersonalization: area.personalization.mode === "shared" ? area.previousPersonalization : area.personalization};
}

// Extended member with pieces array (backward compatible - single piece as fallback)
export const memberSchema = z
  .object({
    id: key,
    roleId: key,
    roleLabel: z.string().max(100),
    gender: z.enum(recipientGenders).optional(),
    ageGroup: z.enum(recipientAges).optional(),
    personalName: z.string().max(100),
    // Legacy fields - used when pieces array is empty (single-product drafts)
    productId: z.string().max(128),
    variantDocId: z.string().max(128),
    size: z.string().max(50),
    face: z.string().max(50),
    placementId: z.string().max(100),
    revision: z.string().max(64),
    geometryKey: z.string().length(64).optional(),
    geometryFamily: z.string().length(64).optional(),
    offerKey: z.string().length(64).optional(),
    quantity: z.number().int().min(1).max(30),
    scaleMultiplier: z.number().min(0.1).max(1).optional(),
    fitting: z.object({ scale: z.number().positive().max(10000), x: z.number().finite(), y: z.number().finite() }).strict().optional(),
    personalization: personalizationSchema,
    previousPersonalization: personalizationSchema.optional(),
    // New multi-piece fields
    pieces: z.array(pieceSchema).max(10).optional(),
  })
  .strict();
export const studioSchema = z
  .object({
    version: z.literal(2),
    id: key,
    templateId: key.nullable(),
    policy: z.enum(["shared","adjusted","personalized","individual"]).optional(),
    slug: z.string().max(100),
    title: z.string().min(1).max(200),
    revision: z.number().int().min(0),
    layers: artSchema,
    members: z.array(memberSchema).max(30),
  })
  .strict()
  .refine((s) => new Set(s.members.map((m) => m.id)).size === s.members.length);
export type Member = z.infer<typeof memberSchema>;
export type Workspace = z.infer<typeof studioSchema>;
export const studioCopySchema = z.object({copyFrom: key, id: key}).strict();

export function studioLockReason(bundle: {status?: string; studioVersion?: number; cartItemIds?: string[]}) {
  if (bundle.status === "ordered") return "BUNDLE_ORDERED";
  if (bundle.status === "added_to_cart" || bundle.cartItemIds?.length) return "BUNDLE_ALREADY_CONVERTED";
  if (bundle.status === "converting") return "CONVERSION_IN_PROGRESS";
  if (bundle.status === "ready" && bundle.studioVersion === 2) return "DRAFT_READY";
  return bundle.status === "draft" || bundle.status === "ready" ? null : "BUNDLE_LOCKED";
}

function legacyAdjustment(item: Record<string, any>, canvas: MasterCanvasData): Partial<Member> {
  const adjustment = item.adaptation;
  if (!adjustment) return {};
  const scale = adjustment.scaleMultiplier ?? 1;
  if (!adjustment.offsetX && !adjustment.offsetY && !adjustment.rotation && scale >= 0.1 && scale <= 1)
    return {scaleMultiplier:scale};
  const rect = item.targetPlacementRect;
  const frame = projectedFrame(rect);
  const {adaptedObjects} = adaptMasterDesignToTargetPlacement({canvasData:canvas},rect,adjustment);
  const layers = adaptedObjects.map((layer,i)=>({
    ...layer, id:layer.id || "legacy-"+i,
    left:(layer.left-frame.x)/frame.scale, top:(layer.top-frame.y)/frame.scale,
    scaleX:layer.scaleX/frame.scale, scaleY:layer.scaleY/frame.scale,
  }));
  // Rotation could be stored per recipient in the original format.
  if (adjustment.rotation) return {personalization:{mode:"independent",layers}};
  const shared: Layer[] = importLegacyArt(canvas);
  const index = shared.findIndex(layer=>layer.scaleX || layer.scaleY);
  if (index < 0) return {};
  const from = shared[index], to = layers[index];
  const ratio = from.scaleX ? to.scaleX/from.scaleX : to.scaleY/from.scaleY;
  return {fitting:{scale:ratio,x:to.left-from.left*ratio,y:to.top-from.top*ratio}};
}

// Project only editable design fields from the account documents. Cart/order
// references and approval state are never part of the workspace contract.
export function workspaceFromAccount(bundle: Record<string, any>, canvas: MasterCanvasData): Workspace {
  const legacy = bundle.studioVersion !== 2;
  return studioSchema.parse({
    id: legacy ? crypto.randomUUID() : bundle.id,
    version: 2, templateId: bundle.templateId ?? null, slug: bundle.slug || "",
    title: bundle.title, ...(bundle.policy && {policy: bundle.policy}),
    revision: legacy ? 0 : bundle.masterRevision,
    layers: legacy ? importLegacyArt(canvas) : canvas.objects,
    members: legacy ? bundle.items.map((i: any) => ({
      ...newMember(i.roleId || "custom", i.quantity), id: i.id,
      roleLabel: i.roleLabel || "", productId: i.productId, variantDocId: i.variantDocId,
      size: i.size, face: i.face, placementId: i.placementId,
      revision: i.templateRevisionId, ...legacyAdjustment(i,canvas),
    })) : [...bundle.items].sort((a,b) => a.index-b.index).map(i=>memberSchema.strip().parse(i)),
  });
}
export type Target = {
  face: string;
  placementId: string;
  rect: PlacementRect;
  width: number;
  height: number;
  image: string;
  clip?: string;
  mask?: string;
  method: string;
  geometryKey?: string;
  geometryFamily?: string;
  missingDtfMirror?: boolean;
};
export type Variant = {
  docId: string;
  color: string;
  names: Record<Language, string>;
  sizes: Record<string, number>;
  revision: string;
  targets: Target[];
  price: number | null;
  brand?: Record<Language, string>;
  model?: Record<Language, string>;
  brandId?: string;
  modelId?: string;
  sku?: string;
  variantKey?: string;
  presentationImage?: string;
  presentationFallbacks?: string[];
  audienceImages?: Record<string,string>;
  offerKeys?: Record<string,string>;
};
export type Product = {
  id: string;
  name_ar: string;
  name_en: string;
  name_tr: string;
  category: string;
  audience: string;
  gender?: string;
  age_group?: string;
  presentationAudiences?: string[];
  invalidCalibration?: string[];
  calibrationIssues?: Record<string, "maskUnsupported" | "phoneProcessUnsupported">;
  variants: Variant[];
  variantCursor: string | null;
};
export function newMember(roleId: string, quantity = 1, policy?: Workspace["policy"], shared: Layer[] = []): Member {
  return {
    id: crypto.randomUUID(),
    roleId,
    ...roleDefaults(roleId),
    roleLabel: "",
    personalName: "",
    productId: "",
    variantDocId: "",
    size: "",
    face: "",
    placementId: "",
    revision: "",
    quantity,
    personalization: policy === "individual" ? {mode:"independent",layers:structuredClone(shared)} : { mode: "shared" },
  };
}

// Piece operations for multi-product support

export function newPiece(
  memberId: string,
  personalization: Piece["personalization"] = { mode: "shared" },
): Piece {
  return {
    id: crypto.randomUUID(),
    memberId,
    productId: "",
    variantDocId: "",
    size: "",
    face: "",
    placementId: "",
    revision: "",
    quantity: 1,
    personalization: structuredClone(personalization),
  };
}

/**
 * Determine the initial personalization mode for a newly added product piece
 * without forcing mode: "shared" when the workspace/template uses independent design.
 */
export function defaultNewPiecePersonalization(
  workspace: Pick<Workspace, "layers" | "policy">,
  template: MatchingCollectionTemplate | null,
  activePersonalization?: Piece["personalization"],
): Piece["personalization"] {
  const effectivePolicy = template?.designMode || workspace.policy || "shared";
  if (template) {
    if (effectivePolicy === "individual") {
      return { mode: "independent", layers: [] };
    }
    return { mode: "shared" };
  }
  if (
    workspace.layers.length === 0 &&
    activePersonalization?.mode === "independent"
  ) {
    return { mode: "independent", layers: [] };
  }
  return { mode: "shared" };
}

/**
 * Duplicate a member (including multi-piece arrays) with fresh memberId and pieceIds
 * and deep-cloned personalization layers so edits remain completely isolated.
 */
export function duplicateMember(
  source: Member,
  newMemberId = crypto.randomUUID(),
): Member {
  const cloned = structuredClone(source);
  if (cloned.pieces && cloned.pieces.length > 0) {
    const freshPieces = cloned.pieces.map((piece) => ({
      ...piece,
      id: crypto.randomUUID(),
      memberId: newMemberId,
    }));
    return updateMemberPieces({ ...cloned, id: newMemberId }, freshPieces);
  }
  return { ...cloned, id: newMemberId, quantity: 1 };
}

/**
 * Verify no duplicate piece IDs exist across all members in a workspace.
 */
export function hasDuplicatePieceIds(members: Member[]): boolean {
  const ids = members.flatMap((m) =>
    expandMemberPieces(m).map((e) => e.piece.id),
  );
  return new Set(ids).size !== ids.length;
}

// Generate a stable legacy piece ID from member data (deterministic, not random)
function deriveLegacyPieceId(memberId: string, productId: string, variantDocId: string): string {
  // Create a deterministic ID from member + product combination
  // This ensures stability across repeated reads without needing to store it
  const data = `${memberId}:${productId}:${variantDocId}`;
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  // Convert to hex string with proper formatting
  return "legacy-" + Math.abs(hash).toString(16).padStart(8, "0") + "-" + productId.slice(0, 8);
}

export function memberPieces(member: Member): Piece[] {
  // If pieces array exists and has items, use it directly
  if (member.pieces && member.pieces.length > 0) {
    return member.pieces;
  }
  
  // Explicitly empty pieces array - no products
  if (member.pieces && member.pieces.length === 0) {
    return [];
  }
  
  // Legacy member without pieces - convert to single piece with STABLE ID
  if (!member.productId) return [];
  
  // Use deterministic ID derived from member+product to ensure stability
  return [{
    id: deriveLegacyPieceId(member.id, member.productId, member.variantDocId),
    memberId: member.id,
    productId: member.productId,
    variantDocId: member.variantDocId,
    size: member.size,
    face: member.face,
    placementId: member.placementId,
    revision: member.revision,
    geometryKey: member.geometryKey,
    geometryFamily: member.geometryFamily,
    offerKey: member.offerKey,
    quantity: member.quantity,
    scaleMultiplier: member.scaleMultiplier,
    fitting: member.fitting,
    personalization: member.personalization,
    previousPersonalization: member.previousPersonalization,
  }];
}

export function memberHasPieces(member: Member): boolean {
  return (member.pieces?.length ?? 0) > 0 || !!member.productId;
}

export function updateMemberPieces(member: Member, pieces: Piece[]): Member {
  // Normalize: ensure pieces array is properly set
  if (pieces.length === 0) {
    // Clear both legacy fields and pieces array
    return { 
      ...member, 
      pieces: [],  // Explicitly empty array - intentional no products
      productId: "", 
      variantDocId: "", 
      size: "", 
      face: "", 
      placementId: "", 
      revision: "", 
      quantity: 1,
      fitting: undefined,
      personalization: { mode: "shared" as const },
      previousPersonalization: undefined,
    };
  }
  
  // For any number of pieces, keep them in the pieces array for authoritative state
  return {
    ...member,
    pieces,  // Keep pieces array as authoritative source
    // Legacy fields reflect the first piece for backward compatibility (read-only)
    productId: pieces[0].productId,
    variantDocId: pieces[0].variantDocId,
    size: pieces[0].size,
    face: pieces[0].face,
    placementId: pieces[0].placementId,
    revision: pieces[0].revision,
    quantity: pieces.reduce((sum, p) => sum + p.quantity, 0),
    geometryKey: pieces[0].geometryKey,
    geometryFamily: pieces[0].geometryFamily,
    offerKey: pieces[0].offerKey,
    scaleMultiplier: pieces[0].scaleMultiplier,
    fitting: pieces[0].fitting,
    // Personalization from first piece (for shared mode compatibility)
    personalization: pieces[0].personalization,
    previousPersonalization: pieces[0].previousPersonalization,
  };
}

export function addPieceToMember(member: Member, piece?: Partial<Piece>): Member {
  const pieces = memberPieces(member);
  const newPiece_: Piece = {
    ...newPiece(member.id),
    ...piece,
  };
  pieces.push(newPiece_);
  return updateMemberPieces(member, pieces);
}

export function removePieceFromMember(member: Member, pieceId: string): Member {
  const pieces = memberPieces(member).filter(p => p.id !== pieceId);
  return updateMemberPieces(member, pieces);
}

export function updatePieceInMember(member: Member, pieceId: string, updates: Partial<Piece>): Member {
  const pieces = memberPieces(member).map(p => p.id === pieceId ? { ...p, ...updates } : p);
  return updateMemberPieces(member, pieces);
}
export type ArtworkTransform = { scale: number; x: number; y: number };
export function memberTransform(member: Member): ArtworkTransform {
  const scale = member.personalization.mode === "shared" ? member.scaleMultiplier ?? 1 : 1;
  return member.fitting ?? { scale, x: 500 * (1 - scale), y: 500 * (1 - scale) };
}
export function memberArt(shared: Layer[], member: Member): Layer[] {
  const art = memberSourceArt(shared, member);
  const { scale, x, y } = memberTransform(member);
  if (scale === 1 && x === 0 && y === 0) return art;
  return art.map(o => ({ ...o, left: x + o.left * scale, top: y + o.top * scale,
    scaleX: (o.scaleX ?? 1) * scale, scaleY: (o.scaleY ?? 1) * scale }));
}
export function memberSourceArt(shared: Layer[], member: Member): Layer[] {
  const own = member.personalization;
  if (own.mode === "independent") return own.layers;
  if (own.mode === "shared") return shared;
  return shared.map((o) =>
    ["textbox", "text", "i-text"].includes(o.type) &&
    (Object.hasOwn(own.values, o.id) ||
      own.colors?.[o.id] ||
      own.weights?.[o.id])
      ? {
          ...o,
          ...(o.type === "textbox" && safeNameBox(o, own.values[o.id] ?? o.text)
            ? { height: o.fontSize * 1.13 }
            : {}),
          text: own.values[o.id] ?? o.text,
          ...(own.weights?.[o.id] ? { fontWeight: own.weights[o.id] } : {}),
          ...(own.colors?.[o.id] ? { fill: own.colors[o.id] } : {}),
        }
      : o,
  ).concat((own.personalLayers || []).map(o=>safeNameBox(o,o.text) ? {...o,height:o.fontSize*1.13} : o));
}
// Fabric 5's one-line Textbox height is fontSize * _fontSizeMult (1.13).
// Keep the edited box on one line even on the server, without relying on client measurements.
// Cairo regular/bold hhea maximum advance is 1.647/1.792 em. Latin letters fit within 1.2 em.
function safeNameBox(o: Layer, value: string) {
  if (
    typeof value !== "string" ||
    o.type !== "textbox" ||
    o.fontFamily !== "Cairo" ||
    !["normal", "bold", "400", "700"].includes(
      String(o.fontWeight ?? "normal"),
    ) ||
    (o.fontStyle && o.fontStyle !== "normal") ||
    Object.keys(o.styles || {}).length ||
    o.charSpacing ||
    o.path ||
    o.textBackgroundColor || o.shadow || (o.stroke && o.strokeWidth) ||
    !Number.isFinite(o.fontSize) ||
    o.fontSize <= 0 ||
    !Number.isFinite(o.width) ||
    (o.lineHeight ?? 1) <= 0 ||
    !/^[A-Za-z0-9ÇĞİÖŞÜçğıöşü\u0621-\u063a\u0641-\u064a\u0660-\u0669 .,!?'’&-]{1,48}$/.test(value) ||
    !value.trim()
  )
    return false;
  const bound = Array.from(value).reduce(
    (em, char) => em + (/[\u0600-\u06ff]/.test(char) ? 1.8 : 1.2),
    0,
  );
  return o.width >= bound * o.fontSize;
}
export function needsTextReview(shared: Layer[], member: Member) {
  const own = member.personalization;
  if (own.mode === "independent") return own.layers.some(o => String(o.id).startsWith("personal-") && !safeNameBox(o,o.text));
  if (own.mode !== "text") return false;
  if (own.personalLayers?.some(o => !safeNameBox(o,o.text) || shared.some(s => s.id === o.id))) return true;
  const keys = new Set([
    ...Object.keys(own.values),
    ...Object.keys(own.colors || {}),
    ...Object.keys(own.weights || {}),
  ]);
  if (!keys.size && !own.personalLayers?.length) return false;
  // Extra text must be printable under the same pinned profile. Nested text and
  // unverified fonts keep the existing review guard for this personalized item.
  const supported = (o: Layer): boolean =>
    o.type === "group"
      ? (o.objects || []).every(
          (c: Layer) =>
            !["text", "textbox", "i-text"].includes(c.type) && supported(c),
        )
      : !["text", "textbox", "i-text"].includes(o.type) ||
        safeNameBox(o, own.values[o.id] ?? o.text);
  if (!shared.every(supported)) return true;
  return Array.from(keys).some((id) => {
    const o = shared.find((layer) => layer.id === id);
    return !o || !safeNameBox(o, own.values[id] ?? o.text);
  });
}
export function hasPersonalizedText(layers: Layer[], m: Member) {
  const own = m.personalization;
  return (
    own.mode === "text" &&
    layers.some(
      (o) =>
        ["text", "textbox", "i-text"].includes(o.type) &&
        Object.hasOwn(own.values, o.id) &&
        o.text !== own.values[o.id],
    )
  );
}
export function permitsPersonalization(
  template: MatchingCollectionTemplate | null,
  member: Member,
) {
  if (!template) return true;
  if (member.fitting && !["adjusted","individual"].includes(template.designMode || "shared")) return false;
  const role = template.suggestedRoles.find((r) => r.id === member.roleId);
  const profile = { ...roleDefaults(member.roleId), ...member };
  if (
    (role?.gender && profile.gender !== role.gender) ||
    (role?.ageGroup && profile.ageGroup !== role.ageGroup)
  )
    return false;
  if (
    member.scaleMultiplier !== undefined &&
    member.scaleMultiplier !== 1 &&
    template.designMode !== "adjusted"
  )
    return false;
  return (
    member.personalization.mode === "shared" ||
    template.designMode === "individual" ||
    (template.designMode === "personalized" &&
      member.personalization.mode === "text")
  );
}
export function allowedProducts(
  template: MatchingCollectionTemplate | null,
  roleId: string,
) {
  const role = template?.suggestedRoles.find((r) => r.id === roleId);
  return (
    role?.productIds ??
    (role?.defaultProductId
      ? [role.defaultProductId]
      : template?.allowedProductIds)
  );
}
export function targetsFor(
  template: MatchingCollectionTemplate | null,
  roleId: string,
  pid: string,
  v: Variant,
) {
  const maps = template?.suggestedRoles.find(
    (r) => r.id === roleId,
  )?.placements;
  return v.targets.filter(
    (t) =>
      !!t.image &&
      (!maps?.length ||
        maps.some(
          (m) =>
            m.productId === pid &&
            m.face === t.face &&
            m.placementId === t.placementId,
        )),
  );
}
export function memberSelection(
  m: Member,
  products: Product[],
  template: MatchingCollectionTemplate | null,
) {
  const p = products.find((p) => p.id === m.productId),
    v = p?.variants.find((v) => v.docId === m.variantDocId);
  const targets =
    v && p && recipientEligible(p, m) && (!template || allowedProducts(template,m.roleId)?.includes(p.id))
      ? targetsFor(template, m.roleId, m.productId, v)
      : [];
  return {
    p,
    v,
    targets,
    target: targets.find(
      (t) => t.face === m.face && t.placementId === m.placementId,
    ),
  };
}
export function chooseProduct(
  m: Member,
  p: Product,
  template: MatchingCollectionTemplate | null,
  variant?: Variant,
) {
  if (!recipientEligible(p, m) || (template && !allowedProducts(template,m.roleId)?.includes(p.id))) return m;
  if (p.variants.length && !p.variantCursor && !p.variants.some(v=>Object.keys(v.sizes).some(s=>recipientSizeEligible(p,m,s)))) return m;
  if (m.productId===p.id && m.variantDocId && (!variant || variant.docId===m.variantDocId)) {
    const current = p.variants.find(v=>v.docId===m.variantDocId);
    if (!current || targetsFor(template,m.roleId,p.id,current).some(t=>t.face===m.face && t.placementId===m.placementId)) return m;
  }
  const allEligibleSizes = (v: Variant) => Object.keys(v.sizes).filter(size => recipientSizeEligible(p,m,size));
  const availableSizes = (v: Variant) => allEligibleSizes(v).filter(size => v.sizes[size] > 0);
  const v =
    variant ??
    (m.productId === p.id && m.variantDocId
      ? p.variants.find((v) => v.docId === m.variantDocId)
      : p.variants.find(
          (v) =>
            availableSizes(v).length > 0 &&
            targetsFor(template, m.roleId, p.id, v).length,
        ) ??
        p.variants.find((v) => targetsFor(template, m.roleId, p.id, v).length));
  const targets = v ? targetsFor(template, m.roleId, p.id, v) : [];
  const target =
    targets.find((t) => t.placementId === m.placementId && t.face === m.face) ??
    targets[0];
  const eligible = v ? allEligibleSizes(v) : [];
  const available = v ? availableSizes(v) : [];
  const size = !v
    ? ""
    : available.includes(m.size)
      ? m.size
      : eligible.length === 1
        ? eligible[0]
        : m.size && !v.modelId
          ? ""
          : available[0] || "";
  return {
    ...m,
    productId: p.id,
    variantDocId: v?.docId ?? "",
    size,
    face: target?.face ?? "",
    placementId: target?.placementId ?? "",
    ...selectionReference(v,target),
    offerKey:v?.offerKeys?.[size],
  };
}
export function reconcilePolicy(s: Workspace, tpl: MatchingCollectionTemplate): Workspace {
  const policy=tpl.designMode || "shared";
  const reconcileTarget = <T extends { personalization: Member["personalization"]; previousPersonalization?: Member["personalization"]; scaleMultiplier?: number; fitting?: Member["fitting"] }>(item: T): T => {
    const incompatible=item.personalization.mode==="independent" && policy!=="individual" ||
      item.personalization.mode==="text" && policy!=="individual" && policy!=="personalized";
    return {...item,...(policy!=="adjusted" && {scaleMultiplier:1}),...(!["adjusted","individual"].includes(policy) && {fitting:undefined}),
      ...(incompatible && {previousPersonalization:item.personalization,personalization:{mode:"shared" as const}})};
  };
  return {...s,policy,members:s.members.map(m=>{
    const role=tpl.suggestedRoles.find(r=>r.id===m.roleId);
    const base = { ...reconcileTarget(m), ...(role?.gender && {gender:role.gender}), ...(role?.ageGroup && {ageGroup:role.ageGroup}) };
    if (m.pieces && m.pieces.length > 0) {
      return updateMemberPieces(base, m.pieces.map(p => withPieceAreas(p, pieceAreas(p).map(reconcileTarget))));
    }
    return base;
  })};
}
export function selectionReference(v?: Variant, t?: Target) {
  return { revision: v?.revision || "", geometryKey: t?.geometryKey, geometryFamily: t?.geometryFamily };
}
export function selectionIssue(m: Member, products: Product[], template: MatchingCollectionTemplate | null) {
  if (!m.productId) return "missing";
  const {p,v,target} = memberSelection(m,products,template);
  if (!p) return "productUnpublished";
  if (template && (!template.suggestedRoles.some(r=>r.id===m.roleId) || !allowedProducts(template,m.roleId)?.includes(p.id))) return "roleRestricted";
  const demographic = demographicIssue(p,m);
  if (demographic) return demographic;
  if (!v) return p.calibrationIssues?.[m.variantDocId] ?? (p.invalidCalibration?.includes(m.variantDocId) ? "badCalibration" : "colorUnavailable");
  if (!target) return v.targets.some(t=>t.face===m.face && t.placementId===m.placementId) ? "roleRestricted" : "badCalibration";
  if (!m.size || !Object.hasOwn(v.sizes,m.size) || !recipientSizeEligible(p,m,m.size)) return "sizeUnavailable";
  if (v.sizes[m.size] < m.quantity) return "stockChanged";
  if (m.geometryFamily && target.geometryFamily !== m.geometryFamily) return "incompatibleGeometry";
  if (m.geometryKey ? m.geometryKey !== target.geometryKey : m.revision !== v.revision) return "calibrationChanged";
  return "";
}
export function canReviewCalibration(m: Member, layers: Layer[], v: Variant, target: Target) {
  if (!target.geometryKey || (m.geometryFamily && m.geometryFamily !== target.geometryFamily)) return false;
  const art = memberArt(layers,m);
  return !art.length || !projectStudioArt(art,target.rect,!!v.modelId && !!(target.mask || target.clip)).issues.length;
}
export function roleMemberCount(rows: Member[]): number {
  const hasMultiPieceRow = rows.some((m) => m.pieces && m.pieces.length > 1);
  return hasMultiPieceRow
    ? rows.length
    : rows.reduce(
        (n, m) =>
          n +
          (m.pieces && m.pieces.length === 1 ? m.pieces[0].quantity : m.quantity),
        0,
      );
}
export function canAdd(
  members: Member[],
  roleId: string,
  template: MatchingCollectionTemplate | null,
) {
  if (members.length >= 30) return false;
  if (!template) return true;
  const r = template.suggestedRoles.find((r) => r.id === roleId),
    rows = members.filter((m) => m.roleId === roleId);
  return (
    !!r &&
    (!rows.length || !!r.repeatable) &&
    roleMemberCount(rows) < (r.maxQuantity ?? 1)
  );
}
export function canRemove(
  m: Member,
  members: Member[],
  template: MatchingCollectionTemplate | null,
) {
  const r = template?.suggestedRoles.find((r) => r.id === m.roleId);
  return (
    !r ||
    roleMemberCount(
      members.filter((o) => o.id !== m.id && o.roleId === m.roleId),
    ) >= (r.minQuantity ?? (r.required === false ? 0 : 1))
  );
}
export const artFrame = { width: 1000, height: 1000 };
export function projectedFrame(rect: PlacementRect) {
  const side = Math.min(rect.width, rect.height);
  return {
    x: rect.x + (rect.width - side) / 2,
    y: rect.y + (rect.height - side) / 2,
    side,
    logicalWidth: 1000 * rect.width / side,
    logicalHeight: 1000 * rect.height / side,
    scale: side / 1000,
  };
}
// Fabric positions rotate around the declared origin, including the painted stroke.
function paintedBounds(o: Layer) {
  const angle = ((o.angle ?? 0) * Math.PI) / 180;
  const w = (o.width + (o.strokeWidth ?? 0)) * Math.abs(o.scaleX ?? 1);
  const h = (o.height + (o.strokeWidth ?? 0)) * Math.abs(o.scaleY ?? 1);
  const x0 = o.originX === "center" ? -0.5 : o.originX === "right" ? -1 : 0;
  const y0 = o.originY === "center" ? -0.5 : o.originY === "bottom" ? -1 : 0;
  if (
    ![w, h, o.left, o.top, angle].every(Number.isFinite) ||
    o.skewX ||
    o.skewY ||
    o.transformMatrix
  )
    return null;
  const points = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ].map(([x, y]) => {
    const dx = (x + x0) * w,
      dy = (y + y0) * h;
    return [
      o.left + dx * Math.cos(angle) - dy * Math.sin(angle),
      o.top + dx * Math.sin(angle) + dy * Math.cos(angle),
    ];
  });
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  return { left, top, right, bottom };
}
export function fitArtwork(layers: Layer[], rect: PlacementRect, mode: "contain" | "cover"): ArtworkTransform | null {
  const boxes = layers.map(paintedBounds);
  if (!boxes.length || boxes.some(b => !b)) return null;
  const left = Math.min(...boxes.map(b => b!.left)), right = Math.max(...boxes.map(b => b!.right));
  const top = Math.min(...boxes.map(b => b!.top)), bottom = Math.max(...boxes.map(b => b!.bottom));
  const frame = projectedFrame(rect);
  const scale = (mode === "cover" ? Math.max : Math.min)(frame.logicalWidth / (right - left), frame.logicalHeight / (bottom - top));
  if (!Number.isFinite(scale) || scale <= 0 || scale > 10000) return null;
  return { scale, x: 500 - (left + right) * scale / 2, y: 500 - (top + bottom) * scale / 2 };
}
export function projectStudioArt(
  layers: Layer[],
  rect: PlacementRect,
  approvedPhoneClip = false,
  phoneGeometry?: PhoneCasePreviewGeometry | null,
) {
  const f = projectedFrame(rect);
  const objects = layers.map((o) => ({
    ...o,
    left: f.x + (o.left ?? 0) * f.scale,
    top: f.y + (o.top ?? 0) * f.scale,
    scaleX: (o.scaleX ?? 1) * f.scale,
    scaleY: (o.scaleY ?? 1) * f.scale,
    // Non-destructive clipping: keep original transforms and bound printable pixels
    // to the approved print area (phone cases clip via exact geometric mask instead).
    ...(approvedPhoneClip
      ? {}
      : {
          clipPath: {
            type: "rect",
            absolutePositioned: true,
            originX: "left",
            originY: "top",
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
            strokeWidth: 0,
          },
        }),
  }));
  const geometryIssues = objects.flatMap((o, index) => {
    const bounds = paintedBounds(o);
    return !bounds ? [{ layerId: layers[index].id, index, reason: "geometry" }] : [];
  });
  const zone = {
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
  };
  const hasPrintable =
    layers.length > 0 && objectsHavePrintableContent(objects, zone, phoneGeometry);
  const issues =
    geometryIssues.length > 0
      ? geometryIssues
      : layers.length > 0 && !hasPrintable
        ? [{ layerId: layers[0]?.id || "", index: 0, reason: "emptyPrintable" }]
        : [];
  return {
    canvasJson: JSON.stringify({ version: "5.3.0", objects }),
    adaptedObjects: objects,
    mapping: {
      targetPlacementRect: rect,
      scale: f.scale,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
    },
    issues,
    hasPrintableContent: hasPrintable,
    validationStatus: (layers.length && hasPrintable && !geometryIssues.length
      ? "valid"
      : "out_of_bounds") as "valid" | "out_of_bounds",
  };
}
export function importLegacyArt(master: MasterCanvasData) {
  const fit = adaptMasterDesignToTargetPlacement(
    { canvasData: master },
    { x: 0, y: 0, width: 1000, height: 1000 },
  );
  return fit.adaptedObjects.map((o, i) => ({
    ...o,
    id: o.id || "legacy-" + i,
  }));
}

// ---------------------------------------------------------------------------
// Multi-Product Member Helpers - MATCHING-03A3.1
// ---------------------------------------------------------------------------

/**
 * Extract all product configurations from a workspace, handling both legacy
 * single-product members and new multi-piece members.
 * Returns array of {memberId, productId, variantDocId, size, quantity} for
 * aggregate quantity calculations.
 */
export function extractAllProductConfigs(workspace: Workspace): Array<{memberId:string;productId:string;variantDocId:string;size:string;quantity:number}> {
  const configs: Array<{memberId:string;productId:string;variantDocId:string;size:string;quantity:number}> = [];
  for (const member of workspace.members) {
    const pieces = memberPieces(member);
    if (pieces.length > 0) {
      // Multi-piece member
      for (const piece of pieces) {
        if (piece.productId && piece.variantDocId) {
          configs.push({
            memberId: member.id,
            productId: piece.productId,
            variantDocId: piece.variantDocId,
            size: piece.size,
            quantity: piece.quantity,
          });
        }
      }
    } else if (member.productId && member.variantDocId) {
      // Legacy single-product member (backward compatibility)
      configs.push({
        memberId: member.id,
        productId: member.productId,
        variantDocId: member.variantDocId,
        size: member.size,
        quantity: member.quantity,
      });
    }
  }
  return configs;
}

/**
 * Count total unique recipients (members) in a workspace.
 */
export function countMembers(workspace: Workspace): number {
  return workspace.members.length;
}

/**
 * Count total product pieces across all members.
 * Each piece in a multi-piece member counts separately.
 */
export function countProductPieces(workspace: Workspace): number {
  let total = 0;
  for (const member of workspace.members) {
    const pieces = memberPieces(member);
    if (pieces.length > 0) {
      total += pieces.length;
    } else if (member.productId) {
      total += 1;
    }
  }
  return total;
}

/**
 * Get a flattened list of all members with their piece counts.
 * Useful for UI display of member -> products relationship.
 */
export function getMembersWithPieces(workspace: Workspace): Array<{member: Member; pieces: Piece[]; pieceCount: number}> {
  return workspace.members.map(member => {
    const pieces = memberPieces(member);
    return {
      member,
      pieces,
      pieceCount: pieces.length > 0 ? pieces.length : (member.productId ? 1 : 0),
    };
  });
}

// ---------------------------------------------------------------------------
// Piece-aware Artwork - MATCHING-03A3.2
// ---------------------------------------------------------------------------

/**
 * Get artwork layers for a specific piece, considering design mode.
 * This is piece-aware version of memberArt.
 */
export function pieceArt(
  sharedLayers: Layer[],
  piece: Piece,
  memberPersonalization?: typeof piece.personalization
): Layer[] {
  const personalization = memberPersonalization ?? piece.personalization;
  
  // Independent mode - use piece's own layers
  if (personalization.mode === "independent") {
    return personalization.layers || [];
  }
  
  // Shared mode - use workspace shared layers
  if (personalization.mode === "shared") {
    return sharedLayers;
  }
  
  // Text mode - apply personal text to shared layers with consistent safeNameBox sizing
  if (personalization.mode === "text") {
    return sharedLayers.map((o) =>
      ["textbox", "text", "i-text"].includes(o.type as string) &&
      (Object.hasOwn(personalization.values || {}, o.id as string) ||
        personalization.colors?.[o.id as string] ||
        personalization.weights?.[o.id as string])
        ? {
            ...o,
            ...(o.type === "textbox" &&
            safeNameBox(o, (personalization.values || {})[o.id as string] ?? o.text)
              ? { height: o.fontSize * 1.13 }
              : {}),
            text: (personalization.values || {})[o.id as string] ?? o.text,
            ...(personalization.weights?.[o.id as string] ? { fontWeight: personalization.weights[o.id as string] } : {}),
            ...(personalization.colors?.[o.id as string] ? { fill: personalization.colors[o.id as string] } : {}),
          }
        : o,
    ).concat(
      (personalization.personalLayers || []).map((o) =>
        safeNameBox(o, o.text) ? { ...o, height: o.fontSize * 1.13 } : o,
      ),
    );
  }
  
  return sharedLayers;
}

/**
 * Get fitting/transform for a specific piece.
 */
export function pieceTransform(piece: Piece): ArtworkTransform {
  const scale = piece.personalization?.mode === "shared" ? (piece.scaleMultiplier ?? 1) : 1;
  return piece.fitting ?? { scale, x: 500 * (1 - scale), y: 500 * (1 - scale) };
}

/**
 * Apply piece-specific transform to artwork layers.
 */
export function applyPieceTransform(layers: Layer[], piece: Piece): Layer[] {
  const { scale, x, y } = pieceTransform(piece);
  if (scale === 1 && x === 0 && y === 0) return layers;
  return layers.map(o => ({
    ...o,
    left: (o.left ?? 0) * scale + x,
    top: (o.top ?? 0) * scale + y,
    scaleX: (o.scaleX ?? 1) * scale,
    scaleY: (o.scaleY ?? 1) * scale,
  }));
}

/**
 * Determine if a piece uses independent artwork.
 */
export function pieceHasIndependentArtwork(piece: Piece): boolean {
  return piece.personalization?.mode === "independent";
}

/**
 * Determine if a piece has personal text.
 */
export function pieceHasPersonalText(piece: Piece): boolean {
  const p = piece.personalization;
  if (!p) return false;
  if (p.mode === "text") {
    return !!(p.values && Object.keys(p.values).length > 0) || 
           !!(p.personalLayers && p.personalLayers.length > 0);
  }
  if (p.mode === "independent") {
    return p.layers?.some(o => ["textbox", "text", "i-text"].includes(o.type as string)) ?? false;
  }
  return false;
}

/**
 * Update artwork for a specific piece (independent mode).
 */
export function updatePieceArtwork(piece: Piece, layers: Layer[]): Piece {
  return {
    ...piece,
    personalization: {
      mode: "independent",
      layers,
    },
  };
}

/**
 * Add personal text to a piece.
 */
export function addPiecePersonalText(piece: Piece, layerId: string, text: string, options?: {
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  fontWeight?: string;
}): Piece {
  const current = piece.personalization ?? { mode: "shared" as const };
  
  if (current.mode !== "text") {
    // Convert to text mode
    return {
      ...piece,
      personalization: {
        mode: "text",
        values: { [layerId]: text },
        colors: options?.color ? { [layerId]: options.color } : undefined,
        weights: options?.fontWeight ? { [layerId]: options.fontWeight as "normal" | "bold" } : undefined,
        personalLayers: [],
      },
    };
  }
  
  // Update existing text values
  return {
    ...piece,
    personalization: {
      ...current,
      values: { ...current.values, [layerId]: text },
      ...(options?.color && { colors: { ...current.colors, [layerId]: options.color } }),
      ...(options?.fontWeight && { weights: { ...current.weights, [layerId]: options.fontWeight as "normal" | "bold" } }),
    },
  };
}

/**
 * Get final transformed artwork layers for a specific piece.
 */
export function pieceFinalArt(sharedLayers: Layer[], piece: Piece): Layer[] {
  return applyPieceTransform(pieceArt(sharedLayers, piece, piece.personalization), piece);
}

/**
 * Project a piece onto a Member-compatible view for shared selection/validation helpers.
 */
export function pieceToMemberView(member: Member, piece: Piece): Member {
  return {
    ...member,
    productId: piece.productId,
    variantDocId: piece.variantDocId,
    size: piece.size,
    face: piece.face,
    placementId: piece.placementId,
    revision: piece.revision,
    geometryKey: piece.geometryKey,
    geometryFamily: piece.geometryFamily,
    offerKey: piece.offerKey,
    quantity: piece.quantity,
    scaleMultiplier: piece.scaleMultiplier,
    fitting: piece.fitting,
    personalization: piece.personalization,
    previousPersonalization: piece.previousPersonalization,
  };
}

/**
 * Expand a member into concrete pieces, preserving legacy member.id for single-product drafts
 * without an explicit pieces array.
 */
export function expandMemberPieces(member: Member): Array<{ piece: Piece; isLegacySingle: boolean }> {
  if (member.pieces && member.pieces.length > 0) {
    return member.pieces.map((piece) => ({ piece, isLegacySingle: false }));
  }
  if (member.pieces && member.pieces.length === 0) {
    return [];
  }
  if (!member.productId) return [];
  return [
    {
      isLegacySingle: true,
      piece: {
        id: member.id,
        memberId: member.id,
        productId: member.productId,
        variantDocId: member.variantDocId,
        size: member.size,
        face: member.face,
        placementId: member.placementId,
        revision: member.revision,
        geometryKey: member.geometryKey,
        geometryFamily: member.geometryFamily,
        offerKey: member.offerKey,
        quantity: member.quantity,
        scaleMultiplier: member.scaleMultiplier,
        fitting: member.fitting,
        personalization: member.personalization,
        previousPersonalization: member.previousPersonalization,
      },
    },
  ];
}

/**
 * Check template personalization policy across all pieces of a member.
 */
export function memberPermitsPersonalization(
  template: MatchingCollectionTemplate | null,
  member: Member,
): boolean {
  const expanded = expandMemberPieces(member);
  if (expanded.length === 0) return permitsPersonalization(template, member);
  return expanded.every(({ piece }) =>
    pieceAreas(piece).every(area => permitsPersonalization(template, pieceToMemberView(member, area))),
  );
}

/**
 * Get all unique layer IDs used across workspace (for shared layer tracking).
 */
export function getWorkspaceLayerIds(workspace: Workspace): Set<string> {
  const ids = new Set<string>();
  for (const layer of workspace.layers) {
    if (layer.id) ids.add(layer.id);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Unified Piece-Level Diagnostics - MATCHING-03A4-FINAL-FIX
// ---------------------------------------------------------------------------

export type PieceIssueAction = "design" | "configure" | "calibration" | "personalize";

export type PieceDiagnostic = {
  memberId: string;
  pieceId: string | null;
  placementId?: string;
  productId: string;
  code: string;
  action: PieceIssueAction;
  layerId?: string;
  layerIndex?: number;
  layerReason?: string;
};

/**
 * Evaluate a single piece (or legacy single-product member when piece === null)
 * using unified selection, eligibility, pricing, artwork, and calibration rules.
 */
export function evaluatePieceReadiness(params: {
  member: Member;
  piece: Piece | null;
  sharedLayers: Layer[];
  products: Product[];
  template: MatchingCollectionTemplate | null;
}) {
  const { member, piece, sharedLayers, products, template } = params;
  const view = piece ? pieceToMemberView(member, piece) : member;
  const { p, v, targets, target } = memberSelection(view, products, template);
  const art = piece ? pieceFinalArt(sharedLayers, piece) : memberArt(sharedLayers, member);
  const rawIssue = selectionIssue(view, products, template) || "";
  const isPhone = !!p && (p.variants.some((vr) => vr.modelId) || /phone/.test(p.category));

  let issue = rawIssue;
  if (rawIssue === "colorUnavailable" && isPhone && !view.variantDocId) {
    issue = "choosePhoneModel";
  } else if (rawIssue === "sizeUnavailable" && !view.size) {
    issue = "chooseSize";
  }

  const priceMissing = !issue && !!v && !!target && v.price == null;
  const artworkMissing = !issue && !!v && !!target && !priceMissing && art.length === 0;
  const dtfMissing = !issue && !priceMissing && !artworkMissing && !!target?.missingDtfMirror;

  const blockingCode =
    issue ||
    (priceMissing ? "priceUnavailable" : "") ||
    (artworkMissing ? "needsArtwork" : "") ||
    (dtfMissing ? "nameCalibration" : "");

  return {
    view,
    p,
    v,
    targets,
    target,
    art,
    selectionIssue: rawIssue,
    blockingCode,
    ready: !blockingCode,
  };
}

/**
 * Resolve all actionable diagnostics per (memberId, pieceId) across the entire workspace.
 * Never falls back to legacy member fields when m.pieces exists.
 */
export function resolvePieceDiagnostics(params: {
  workspace: Workspace;
  products: Product[];
  template: MatchingCollectionTemplate | null;
  failedRenderKeys?: Set<string>;
  emptyPrintableKeys?: Set<string>;
}): PieceDiagnostic[] {
  const { workspace, products, template, failedRenderKeys, emptyPrintableKeys } = params;
  const diagnostics: PieceDiagnostic[] = [];
  const totals = aggregateMatchingQuantities(workspace.members);

  for (const member of workspace.members) {
    const pieces = memberPieces(member);
    if (member.pieces !== undefined && pieces.length === 0) {
      diagnostics.push({
        memberId: member.id,
        pieceId: null,
        productId: "",
        code: "missing",
        action: "configure",
      });
      continue;
    }

    const targetsToInspect: Array<Piece | null> = pieces.length > 0 ? pieces.flatMap(pieceAreas) : [null];
    const multiAreaIds = new Set(pieces.filter(p => p.additionalPrintAreas?.length).map(p => p.id));
    for (const piece of targetsToInspect) {
      const pieceId = piece ? piece.id : null;
      const evalResult = evaluatePieceReadiness({
        member,
        piece,
        sharedLayers: workspace.layers,
        products,
        template,
      });
      const { view, p, v, target, art, blockingCode } = evalResult;
      const pid = view.productId || "";

      if (blockingCode) {
        let action: PieceIssueAction = "configure";
        if (blockingCode === "needsArtwork") action = "design";
        else if (blockingCode === "calibrationChanged") action = "calibration";
        diagnostics.push({
          memberId: member.id,
          pieceId, placementId: piece?.placementId,
          productId: pid,
          code: blockingCode,
          action,
        });
        continue;
      }

      if (p && !recipientEligible(p, member)) {
        diagnostics.push({
          memberId: member.id,
          pieceId, placementId: piece?.placementId,
          productId: pid,
          code: "ineligible",
          action: "configure",
        });
        continue;
      }

      if (v && target) {
        const demand = totals.get(JSON.stringify([pid, view.variantDocId, view.size])) ?? 0;
        if ((v.sizes[view.size] ?? 0) < demand) {
          diagnostics.push({
            memberId: member.id,
            pieceId, placementId: piece?.placementId,
            productId: pid,
            code: "stockChanged",
            action: "configure",
          });
          continue;
        }
      }

      if (needsTextReview(workspace.layers, view)) {
        diagnostics.push({
          memberId: member.id,
          pieceId, placementId: piece?.placementId,
          productId: pid,
          code: "nameCheck",
          action: "personalize",
        });
        continue;
      }

      if (v && target) {
        const projected = projectStudioArt(
          art,
          target.rect,
          !!v.modelId && !!(target.clip || target.mask),
        );
        if (projected.issues.length > 0) {
          for (const iss of projected.issues) {
            diagnostics.push({
              memberId: member.id,
              pieceId, placementId: piece?.placementId,
              productId: pid,
              code: iss.reason === "emptyPrintable" ? "noPrintableContent" : "bounds",
              action: "design",
              layerId: iss.layerId,
              layerIndex: iss.index,
              layerReason: iss.reason === "emptyPrintable" ? undefined : iss.reason,
            });
          }
          continue;
        }
      }

      const renderKey = piece && multiAreaIds.has(piece.id) ? JSON.stringify([piece.id, piece.placementId]) : pieceId ?? member.id;
      if (emptyPrintableKeys?.has(renderKey)) {
        diagnostics.push({
          memberId: member.id,
          pieceId, placementId: piece?.placementId,
          productId: pid,
          code: "noPrintableContent",
          action: "design",
        });
        continue;
      }
      if (failedRenderKeys?.has(renderKey)) {
        diagnostics.push({
          memberId: member.id,
          pieceId, placementId: piece?.placementId,
          productId: pid,
          code: "assetFailed",
          action: "design",
        });
      }
    }
  }

  return diagnostics;
}
