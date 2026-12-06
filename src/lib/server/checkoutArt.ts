import { effectivePolicy, type PrintTemplate } from "../printTemplate";
import { editorFrame, faceCoordinates } from "../faceCoordinates";
import { createHash } from "node:crypto";
import { isColorMatch } from "../colorTranslations";
import {
  getPlacementsForGarment,
  isFaceMatching,
  resolveProductPlacements,
} from "../printPlacementConfig";
import {
  calculateCustomProductPrice,
  DEFAULT_PRICING_CONFIG,
} from "../pricing";
import { freePlacementBounds, placementBounds } from "../placementBounds";
import {
  resolveMugMeta,
  resolveProductStudioProfile,
} from "../productStudioProfile";
import { resolveImagePrintAreaGeometry } from "../coordinateMapping";
import type {
  PhoneBrandRecord,
  PhoneCaseVariantRecord,
  PhoneModelRecord,
} from "../phoneCase";
import {
  buildImmutablePhoneCaseSnapshot,
  isPhoneCaseProductData,
  verifyPhoneCaseDesignAgainstServerVariant,
  type ImmutablePhoneCaseSnapshot,
} from "../phoneCaseSnapshot";
import {
  resolvePhoneCasePreviewGeometry,
  type PhoneCasePreviewGeometry,
} from "../phoneCasePreviewGeometry";
import { objectHasPrintableIntersection } from "../printableContent";

type Data = Record<string, any>;
export type CheckDiagnostic = {
  checkName: string;
  productId?: string;
  variantId?: string;
  designId?: string;
  faceId?: string;
  placementId?: string;
  memberId?: string;
  memberLabel?: string;
  pieceId?: string;
  productTitle?: string;
  expected?: unknown;
  received?: unknown;
  reason?: string;
};
export class CheckoutError extends Error {
  status: number;
  line?: string;
  diag?: CheckDiagnostic;
  constructor(code: string, status = 409, diag?: CheckDiagnostic) {
    super(code);
    this.status = status;
    this.diag = diag;
  }
}
export function check(
  condition: unknown,
  code = "NEEDS_REVIEW",
  status = 409,
  diag?: CheckDiagnostic,
): asserts condition {
  if (!condition) {
    console.error(
      "[CHECKOUT CHECK FAILED]",
      code,
      status,
      diag ?? {},
      new Error().stack,
    );
    throw new CheckoutError(code, status, diag);
  }
}
export function id(value: unknown): string {
  check(
    typeof value === "string" &&
      value.length > 0 &&
      value.length <= 150 &&
      !/[\/\\\x00-\x1f]/.test(value) &&
      value !== "." &&
      value !== "..",
    "INVALID",
    400,
  );
  return value;
}
export function digest(value: unknown) {
  return createHash("sha256")
    .update(
      JSON.stringify(value, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      ),
    )
    .digest("hex");
}
export function money(value: unknown) {
  check(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 1e7,
  );
  return Math.round((value + Number.EPSILON) * 100);
}
function decode(value: any): Data {
  for (let i = 0; i < 3 && typeof value === "string"; i++) {
    try {
      value = JSON.parse(value);
    } catch {
      throw new CheckoutError("NEEDS_REVIEW");
    }
  }
  check(value && typeof value === "object" && !Array.isArray(value));
  return value;
}

export function settings(data: Data) {
  const defaults = DEFAULT_PRICING_CONFIG;
  const source = data.customization || {};
  const prices = (base: Data, overrides: Data) =>
    Object.fromEntries(
      Object.entries({ ...base, ...overrides }).map(([k, v]) => [k, money(v)]),
    );
  const rules = {
    ...defaults.customization.placement_rules!,
    ...source.placement_rules,
  };
  return {
    customization: {
      ...defaults.customization,
      ...source,
      face_prices: prices(
        defaults.customization.face_prices,
        source.face_prices,
      ),
      placement_prices: prices(
        defaults.customization.placement_prices!,
        source.placement_prices,
      ),
      placement_rules: {
        ...rules,
        extra_placement_same_face_price: money(
          rules.extra_placement_same_face_price,
        ),
        free_mode_fee: money(rules.free_mode_fee),
      },
      extra_text_price: money(
        source.extra_text_price ?? defaults.customization.extra_text_price,
      ),
      custom_upload_image_price: money(
        source.custom_upload_image_price ??
          defaults.customization.custom_upload_image_price,
      ),
    },
    delivery: {
      ...defaults.delivery,
      ...data.delivery,
      express: { ...defaults.delivery.express, ...data.delivery?.express },
    },
  };
}

const studioFonts = new Set([
  "sans-serif",
  "serif",
  "monospace",
  "system-ui",
  "Arial",
  "Cairo",
  "Montserrat",
  "Playfair Display",
  "Changa",
  "Alexandria",
  "Almarai",
  "Amiri",
  "Anton",
  "Aref Ruqaa",
  "Arial",
  "Bebas Neue",
  "Cairo",
  "Changa",
  "El Messiri",
  "Inter",
  "Lalezar",
  "Marhey",
  "Montserrat",
  "Open Sans",
  "Oswald",
  "Pacifico",
  "Permanent Marker",
  "Playfair Display",
  "Readex Pro",
  "Reem Kufi",
  "Righteous",
  "Roboto",
  "Rubik",
  "Tajawal",
  "Ubuntu",
]);
function font(value: unknown) {
  check(
    typeof value === "string" &&
      value
        .split(",")
        .every((f) => studioFonts.has(f.trim().replace(/^['"]|['"]$/g, ""))),
  );
}
function validateObjectGeometry(obj: Data) {
  const {
    left,
    top,
    width,
    height,
    scaleX = 1,
    scaleY = 1,
    angle = 0,
    originX = "left",
    originY = "top",
  } = obj;
  check(
    [left, top, width, height, scaleX, scaleY, angle].every(Number.isFinite) &&
      width >= 0 &&
      height >= 0 &&
      !obj.skewX &&
      !obj.skewY &&
      !obj.transformMatrix,
  );
  const anchors: Record<string, number> = {
    left: 0,
    top: 0,
    center: 0.5,
    right: 1,
    bottom: 1,
  };
  check(Object.hasOwn(anchors, originX) && Object.hasOwn(anchors, originY));
  if (obj.clipPath) {
    const clip = obj.clipPath;
    check(
      clip &&
        clip.absolutePositioned === true &&
        (clip.scaleX ?? 1) === 1 &&
        (clip.scaleY ?? 1) === 1 &&
        !clip.skewX &&
        !clip.skewY &&
        !clip.angle &&
        !clip.transformMatrix &&
        (clip.originX ?? "left") === "left" &&
        (clip.originY ?? "top") === "top" &&
        [clip.left, clip.top, clip.width, clip.height].every(Number.isFinite) &&
        clip.width > 0 &&
        clip.height > 0,
    );
  }
}

export type Art = {
  canvas_json: string;
  production_snapshot: string;
  selected_placement_ids: string[];
  placement_mode: string;
  print_method: string | null;
};
type Resource = (
  obj: Data,
) => Promise<{ id: string; url: string; price: number; upload: boolean }>;
export async function artwork(
  design: Data,
  variant: Data,
  color: string,
  product: Data,
  resource: Resource,
  explicitSource?: string,
  options?: {
    brand?: Partial<PhoneBrandRecord> | null;
    model?: Partial<PhoneModelRecord> | null;
    locale?: string;
  },
) {
  const snapshot = decode(design.production_snapshot);
  const isPhoneCase = isPhoneCaseProductData(product);
  const phoneVerification = isPhoneCase
    ? verifyPhoneCaseDesignAgainstServerVariant({
        productId: String(product.id ?? design.product_id ?? ""),
        product,
        variant: variant as PhoneCaseVariantRecord,
        design,
        brand: options?.brand,
        model: options?.model,
        locale: options?.locale || "en",
        requireSavedCoordinates: true,
      })
    : null;
  if (phoneVerification && !phoneVerification.ok) {
    check(false, "NEEDS_REVIEW", 409, {
      checkName: phoneVerification.code,
      productId: String(product.id ?? design.product_id ?? ""),
      variantId: String(variant?.id ?? design.variant_id ?? color ?? ""),
      reason: phoneVerification.message,
    });
  }
  const config =
    phoneVerification && phoneVerification.ok
      ? phoneVerification.effectiveConfig
      : product.customization_config;
  check(
    config?.faces && config.enabled !== false && snapshot.snapshotVersion === 1,
  );
  const template:PrintTemplate | undefined = config.builderTemplate;
  if(template) {
    check(snapshot.customization_config?.builderRevision === config.builderRevision);
    check(design.placement_mode !== "free" || template.allowFreeMode);
  }
  const usedPlacements = new Set<string>();
  const totals = {elements:0, uploads:0};
  const capturedAssets = new Map<string, { id: string; url: string; isCustomUpload: boolean }>();
  const raw = decode(design.canvas_json);
  const faces: Data = {};
  const sources = new Set<string>();
  for (const key of Object.keys(raw))
    if (key.includes(":::")) sources.add(key.split(":::")[0]);
  const exact = Array.from(sources).filter(
    (c) => isColorMatch(c, variant) || c.toLowerCase() === color.toLowerCase(),
  );
  check(exact.length <= 1);
  const source =
    exact[0] ??
    explicitSource ??
    (sources.size === 1 ? Array.from(sources)[0] : undefined);
  if (source) {
    check(sources.has(source), "NEEDS_REVIEW", 409, {
      checkName: "design_color_mismatch",
      productId: String(product.id ?? design.product_id ?? ""),
      variantId: String(variant?.id ?? design.variant_id ?? color ?? ""),
      reason: "Saved design color source does not match selected variant",
    });
  } else {
    check(
      !sources.size &&
        isColorMatch(design.color ?? design.variant_id?.split("_")[0], variant),
      "NEEDS_REVIEW",
      409,
      {
        checkName: "design_color_mismatch",
        productId: String(product.id ?? design.product_id ?? ""),
        variantId: String(variant?.id ?? design.variant_id ?? color ?? ""),
        reason: "Saved design color does not match selected variant",
      },
    );
  }
  const byColor = design.placements_by_color || {};
  const perColor = design.sync_placements_across_colors
    ? (byColor.synced_all ?? byColor.__synced__)
    : byColor[source ?? color.toLowerCase()];
  const originalSelection = design.selected_placement_ids ?? [];
  check(
    perColor !== undefined ||
      !originalSelection.length ||
      sources.size <= 1 ||
      design.sync_placements_across_colors ||
      source === design.color,
  );
  const selected = perColor ?? originalSelection;
  check(
    Array.isArray(selected) && selected.every((p) => typeof p === "string"),
  );
  const placements = getPlacementsForGarment(
    config.garmentType || product.category,
  );
  const { family } = resolveProductStudioProfile({ ...product, config });
  const method = design.print_method ?? config.defaultPrintMethod ?? product.default_print_method ?? null;
  const diagProductId = String(product.id ?? design.product_id ?? "");
  const diagVariantId = String(variant?.id ?? design.variant_id ?? color ?? "");
  const supportedMethods = isPhoneCase
    ? ["Sublimation"]
    : ["DTF", "Sublimation"];
  if (isPhoneCase) {
    check(method === "Sublimation", "NEEDS_REVIEW", 409, {
      checkName: "phone_case_print_method_policy",
      productId: diagProductId,
      variantId: diagVariantId,
      expected: ["Sublimation"],
      received: method,
      reason: "Phone cases support 2D Sublimation only in v1/CASE-04",
    });
  } else if (method) {
    check(supportedMethods.includes(method), "NEEDS_REVIEW", 409, {
      checkName: "print_method_supported",
      productId: diagProductId,
      variantId: diagVariantId,
      expected: supportedMethods,
      received: method,
      reason: "Unsupported print method",
    });
  }
  if (method && config.allowedPrintMethods)
    check(config.allowedPrintMethods.includes(method), "NEEDS_REVIEW", 409, {
      checkName: "print_method_allowed",
      productId: diagProductId,
      variantId: diagVariantId,
      expected: config.allowedPrintMethods,
      received: method,
      reason: "Print method not allowed for this product",
    });
  const effectivePlacementConfig = {
    ...config,
    printStrategy: config.printStrategy ?? product.print_strategy,
    defaultPrintMethod: config.defaultPrintMethod ?? product.default_print_method,
  };
  const enabledFaceIds = Object.keys(config.faces).filter(
    (f) => config.faces[f]?.enabled !== false,
  );
  const resolvedAllowed = template
    ? null
    : resolveProductPlacements({
        garmentType: config.garmentType || product.category,
        config: effectivePlacementConfig,
        rawImages: Array.isArray(product.images) ? product.images : undefined,
        availableFaces: enabledFaceIds,
        selectedColor: variant?.hex || variant?.color || color,
        printMethod: method || undefined,
      });
  const resolvedAllowedIds = resolvedAllowed
    ? new Set(resolvedAllowed.map((v) => v.id))
    : null;
  const valid = (p: string, face?: string) =>
    placements.some(
      (v) =>
        (template
          ? (config.allowedPlacements?.includes(p) ?? false)
          : resolvedAllowedIds!.has(p)) &&
        v.id === p &&
        (!face || isFaceMatching(v.targetFace, face)),
    );
  const invalidSelected = selected.filter((p: string) => !valid(p));
  check(invalidSelected.length === 0, "NEEDS_REVIEW", 409, {
    checkName: "selected_placements_allowed",
    productId: diagProductId,
    variantId: diagVariantId,
    placementId: invalidSelected[0],
    expected: resolvedAllowed ? Array.from(resolvedAllowedIds!) : config.allowedPlacements,
    received: selected,
    reason: "One or more selected placements are disabled, uncalibrated, or not authorized",
  });
  const flat: Data = {};
  const sourceKeys: Record<string, string> = {};
  let count = 0;
  const printAreas: Data = {};
  const coordinateFaces: Data = {};
  const revision = digest(config);
  const inherited = new Set<string>();
  if (source) {
    const rawKeys = Object.keys(raw).filter((k) => k.includes(":::"));
    for (const placement of selected) {
      const target = placements.find((p) => p.id === placement)!.targetFace;
      const candidates = rawKeys.filter((k) =>
        isFaceMatching(target, k.split(":::")[1]),
      );
      if (
        candidates.some((k) => k.startsWith(source + ":::")) ||
        !candidates.length
      )
        continue;
      check(candidates.length === 1);
      inherited.add(candidates[0]);
    }
  }
  const phoneCaseSnapshot: ImmutablePhoneCaseSnapshot | null =
    isPhoneCase && phoneVerification?.ok
      ? buildImmutablePhoneCaseSnapshot({
          productId: diagProductId,
          product,
          variant: variant as PhoneCaseVariantRecord,
          brand: options?.brand,
          model: options?.model,
          geometry: phoneVerification.geometry,
          placementMode: design.placement_mode === "free" ? "free" : "standard",
          selectedPlacementIds: selected,
          printMethod: method,
          locale: options?.locale || "en",
        })
      : null;
  const phoneMaskRes = phoneCaseSnapshot
    ? resolvePhoneCasePreviewGeometry(
        { phone_case_snapshot: phoneCaseSnapshot },
        {
          placementMode: design.placement_mode === "free" ? "free" : "standard",
          selectedPlacementIds: selected,
        },
      )
    : null;
  const phonePreviewGeo: PhoneCasePreviewGeometry | null =
    phoneMaskRes && phoneMaskRes.ok ? phoneMaskRes.geometry : null;

  for (const [key, encoded] of Object.entries(raw)) {
    const parts = key.split(":::");
    if (parts.length === 2 && parts[0] !== source && !inherited.has(key))
      continue;
    if (
      parts.length === 1 &&
      sources.size &&
      !isColorMatch(design.color, variant)
    )
      continue;
    check(parts.length <= 2);
    const face = parts[parts.length - 1];
    check(
      /^[a-zA-Z0-9_-]{1,64}$/.test(face) &&
        !Object.hasOwn(faces, face) &&
        !Object.hasOwn(Object.prototype, face),
    );
    const canonical = face === "mug_full_wrap" ? "front" : face;
    const faceId = Object.keys(config.faces).find(
      (f) => isFaceMatching(f, canonical) || f === canonical,
    );
    check(
      faceId && config.faces[faceId].enabled !== false,
      "NEEDS_REVIEW",
      409,
      {
        checkName: "face_enabled",
        productId: diagProductId,
        variantId: diagVariantId,
        faceId: face,
        expected: enabledFaceIds,
        received: face,
        reason: "Face is disabled or missing from product config",
      },
    );
    const configArea = config.faces[faceId].printArea;
    const blankImageForFace = Array.isArray(product.images)
      ? product.images.find(
          (img: Data) =>
            img?.type === "blank" &&
            isFaceMatching(img.face, faceId) &&
            (!isPhoneCase || !variant?.modelId || img.modelId === variant.modelId) &&
            isColorMatch(img.colorHex || img.color, variant),
        ) ||
        (isPhoneCase
          ? undefined
          : product.images.find(
              (img: Data) =>
                img?.type === "blank" && isFaceMatching(img.face, faceId),
            ))
      : undefined;
    const imageArea = blankImageForFace?.url
      ? resolveImagePrintAreaGeometry({
          config: config as any,
          faceId,
          currentImage: {
            imageId: blankImageForFace.id,
            imageUrl: blankImageForFace.url,
          },
        })
      : null;
    const saved =
      snapshot.printAreas?.[faceId] ??
      snapshot.customization_config?.faces?.[faceId]?.printArea;
    const matchesArea = (candidate: Data | null | undefined) =>
      !!candidate &&
      !!saved &&
      ["width", "height", "left", "top"].every(
        (k) => Number.isFinite(candidate[k]) && saved[k] === candidate[k],
      ) &&
      candidate.width > 0 &&
      candidate.height > 0;
    const area = matchesArea(imageArea) ? imageArea : configArea;
    check(matchesArea(area), "NEEDS_REVIEW", 409, {
      checkName: "print_area_match",
      productId: diagProductId,
      variantId: diagVariantId,
      faceId,
      expected: area,
      received: saved,
      reason: "Snapshot printArea does not match trusted product calibration",
    });
    printAreas[faceId] = area;
    const content = decode(encoded);
    check(Array.isArray(content.objects));
    if(content.mugPanoramaSheet) check(face==="mug_full_wrap" && family==="mug");
    if(face==="mug_full_wrap") check(content.width===1840 && content.height===760);
    for(const [key,nativeKey] of [["width","nativeWidth"],["height","nativeHeight"]]) {
      if(content[key]===undefined) continue;
      const native=area[nativeKey] ?? config.faces[faceId][nativeKey];
      check(Number.isFinite(content[key]) && content[key]>0 && content[key]<=16384);
      if(native && face!=="mug_full_wrap") check(content[key]===native);
    }
    const billable: Data[] = [];
    const surface = template?.faces.find(f=>f.id===faceId);
    if(template) check(surface && (face===surface.id || face==="mug_full_wrap") && (surface.space==="STANDALONE_SURFACE") === (face==="mug_full_wrap"));
    const usage = new Map<string,{elements:number,uploads:number,roots:number}>();
    let faceHasPrintable = false;
    const visit = async (obj: Data, depth: number, parentId?:string): Promise<Data | null> => {
      check(
        obj && typeof obj.type === "string" && depth <= 12 && ++count <= 1000,
      );
      if (
        ["mockup", "background", "guideline", "print_area_guide"].includes(
          obj.name,
        )
      )
        return null;
      check(
        [
          "textbox",
          "text",
          "i-text",
          "image",
          "group",
          "path",
          "rect",
          "circle",
          "ellipse",
          "line",
          "polygon",
          "polyline",
          "triangle",
        ].includes(obj.type),
      );
      const selection = selected.filter(p=>valid(p,canonical));
      const assigned = depth ? parentId : design.placement_mode==="free" ? surface?.placements[0]?.id :
        obj.assignedPlacementId || obj.placementId || (selection.length===1 ? selection[0] : undefined);
      const spec = surface?.placements.find(p=>p.id===assigned);
      const policy = template && effectivePolicy(template.policy,spec?.policy);
      const used = usage.get(assigned) ?? {elements:0,uploads:0,roots:0};
      if(template && policy) {
        check(spec && (design.placement_mode==="free" || selection.includes(spec.id)));
        usedPlacements.add(spec.id);
        check([obj.assignedPlacementId,obj.placementId].every(v=>!v || v===assigned));
        check(++totals.elements<=template.policy.maxElements && ++used.elements<=policy.maxElements);
        if(!depth)check(++used.roots===1 || policy.allowLayers);
        if(obj.type==="group")check(policy.allowLayers);
        if(["text","textbox","i-text"].includes(obj.type))check(policy.allowText);
        else if(obj.type!=="image" && obj.type!=="group")check(policy.allowStickers);
        usage.set(assigned,used);
      }
      const clean = { ...obj };
      if (clean.clipPath) {
        const clip = clean.clipPath;
        check(
          clip.type === "rect" &&
            !clip.inverted &&
            !clip.clipPath &&
            !/https?:|data:|"src"|"source"/i.test(JSON.stringify(clip)),
        );
      }
      check(!clean.filters?.length && !clean.resizeFilter);
      for (const k of [
        "assetPrice",
        "assetId",
        "originalAssetId",
        "originalAssetUrl",
        "assetName",
        "isCustomUpload",
        "filters",
        "resizeFilter",
      ])
        delete clean[k];
      // Reject unrecognized resource carriers instead of feeding them to Fabric's loaders.
      for (const [k, v] of Object.entries(clean)) {
        if (["src", "objects", "text", "styles"].includes(k)) continue;
        check(
          !/https?:|data:|url\s*\(/i.test(JSON.stringify(v)) &&
            !(v && typeof v === "object" && !Array.isArray(v) && "source" in v),
        );
      }
      if (clean.styles)
        check(
          !/https?:|data:|url\s*\(|"source"|"src"/i.test(
            JSON.stringify(clean.styles),
          ),
        );
      if (clean.fontFamily) font(clean.fontFamily);
      for (const row of Object.values(clean.styles ?? {}) as Data[]) {
        for (const style of Object.values(row) as Data[])
          if (style?.fontFamily) font(style.fontFamily);
      }
      if (!depth) {
        const selection = selected.filter((p) => valid(p, canonical));
        const pid =
          clean.assignedPlacementId ||
          clean.placementId ||
          (selection.length === 1 ? selection[0] : undefined);
        check(pid || selection.length < 2 || design.placement_mode === "free");
        const calibrated = config.calibratedPlacements?.[pid];
        const nw =
          area.nativeWidth ??
          config.faces[faceId].nativeWidth ??
          calibrated?.nativeWidth;
        const nh =
          area.nativeHeight ??
          config.faces[faceId].nativeHeight ??
          calibrated?.nativeHeight;
        let zone = area;
        if (face === "mug_full_wrap") {
          check(family === "mug");
          zone = { left: 0, top: 0, width: 1840, height: 760 };
        } else if (pid || design.placement_mode === "free") {
          check(Number.isFinite(nw) && nw > 0 && Number.isFinite(nh) && nh > 0);
          if (design.placement_mode === "free")
            zone = freePlacementBounds(config, family, faceId, nw, nh);
          else {
            const spec = placements.find((p) => p.id === pid);
            check(spec && valid(spec.id, canonical));
            const b = placementBounds(
              spec,
              config,
              family,
              faceId,
              nw,
              nh,
              false,
            );
            zone = {
              left: b.fabricLeft,
              top: b.fabricTop,
              width: b.fabricWidth,
              height: b.fabricHeight,
            };
            clean.assignedPlacementId = spec.id;
          }
        }
        validateObjectGeometry(clean);
        // Creative Freedom (MATCHING-03A5D): Elements may extend past the print boundary
        // and are non-destructively clipped to the approved zone/mask at preview and production.
        if (
          objectHasPrintableIntersection(
            clean,
            {
              left: Number(zone.left ?? 0),
              top: Number(zone.top ?? 0),
              width: Number(zone.width ?? 0),
              height: Number(zone.height ?? 0),
            },
            isPhoneCase ? phonePreviewGeo : null,
          )
        ) {
          faceHasPrintable = true;
        }
        // Non-destructive clip: keep original object transforms intact while bounding
        // printable pixels to the approved zone (phone cases use exact geometric mask).
        // With both case placements active the sheet uses the full case mask.
        // Keep each badge layer inside its own calibrated rectangle as well.
        const mixedPhoneBadge = family === "phone_case" && pid === "phone_lower_badge" &&
          selected.includes("phone_full_back");
        if (family === "phone_case" && !mixedPhoneBadge) {
          delete clean.clipPath;
        } else {
          clean.clipPath = {
            type: "rect",
            absolutePositioned: true,
            originX: "left",
            originY: "top",
            left: zone.left,
            top: zone.top,
            width: zone.width,
            height: zone.height,
            strokeWidth: 0,
          };
        }
      }
      for (const p of [clean.assignedPlacementId, clean.placementId].filter(
        Boolean,
      ))
        check(valid(p, canonical), "NEEDS_REVIEW", 409, {
          checkName: "object_placement_face_match",
          productId: diagProductId,
          variantId: diagVariantId,
          faceId,
          placementId: p,
          expected: canonical,
          received: p,
          reason: "Object placement is not valid for this face or product config",
        });
      if (
        obj.type === "image" ||
        obj.name === "sticker" ||
        obj.assetId ||
        obj.originalAssetId
      ) {
        const asset = await resource(obj);
        if(template && policy) {
          check(asset.upload ? policy.allowCustomerUpload : policy.allowStickers);
          if(asset.upload)check(++totals.uploads<=template.policy.maxUploads && ++used.uploads<=policy.maxUploads);
        }
        clean.originalAssetId = asset.id;
        clean.isCustomUpload = asset.upload;
        clean.assetPrice = asset.price;
        clean.name = asset.upload ? "user_upload" : "sticker";
        if (obj.type === "image") clean.src = asset.url;
        capturedAssets.set(`${asset.id}::${asset.url}`, {
          id: asset.id,
          url: asset.url,
          isCustomUpload: Boolean(asset.upload),
        });
      } else check(!clean.src);
      if (obj.objects) {
        check(obj.type === "group" && Array.isArray(obj.objects));
        clean.objects = [];
        for (const child of obj.objects) {
          const c = await visit(child, depth + 1, assigned);
          if (c) clean.objects.push(c);
        }
      }
      if(template && design.placement_mode==="free"){
        // The immutable free-mode frame has one output bucket named "free".
        delete clean.assignedPlacementId;
        delete clean.placementId;
      }
      if (
        !clean.objects?.length ||
        clean.assetPrice > 0 ||
        clean.assignedPlacementId ||
        clean.placementId
      )
        billable.push({
          ...clean,
          objects: undefined,
          assetPrice: money(clean.assetPrice ?? 0),
        });
      return clean;
    };
    const objects = [];
    for (const obj of content.objects) {
      const c = await visit(obj, 0);
      if (c) objects.push(c);
    }
    if (!objects.length) continue;
    check(faceHasPrintable, "NEEDS_REVIEW", 409, {
      checkName: "printable_content_required",
      productId: diagProductId,
      variantId: diagVariantId,
      faceId,
      expected: "at least one visible element intersecting approved print zone/mask",
      received: objects.length,
      reason: "Design has no visible printable content inside the approved print area",
    });
    const normalized: Data = { objects };
    for (const field of ["width", "height", "version", "mugPanoramaSheet"])
      if (content[field] !== undefined) normalized[field] = content[field];
    const hasV2Calibration =
      area.mirrorByMethod !== undefined ||
      area.mirrorMode !== undefined ||
      area.outputBleedMm !== undefined ||
      area.safeMarginMm !== undefined ||
      (family === "hat" && typeof area.mirrorHorizontal === "boolean");
    const requiresCompleteCoordinates = Boolean(template || hasV2Calibration);
    if (requiresCompleteCoordinates) {
      check(
        content.coordinates && typeof content.coordinates === "object",
        "NEEDS_REVIEW",
        409,
        {
          checkName: "missing_face_coordinates",
          productId: diagProductId,
          variantId: diagVariantId,
          faceId,
          expected: "valid face coordinates matching templateRevision",
          received: content.coordinates ?? null,
          reason: `Printable face "${face}" is missing valid coordinate reference`,
        },
      );
    }
    if (content.coordinates) {
      const wrap = face === "mug_full_wrap";
      const frame = editorFrame(face, wrap, content.width, content.height, revision);
      const nativeWidth = area.nativeWidth ?? config.faces[faceId].nativeWidth;
      const nativeHeight = area.nativeHeight ?? config.faces[faceId].nativeHeight;
      const trustedBasis = wrap ? content.mugPanoramaSheet === true && selected.includes("mug_full_wrap")
        : nativeWidth === content.width && nativeHeight === content.height;
      const ids = Array.from(new Set<string>([...selected, ...objects.map(o => o.assignedPlacementId || o.placementId).filter(Boolean)]));
      const effectiveConfigForFace =
        area === configArea
          ? config
          : {
              ...config,
              faces: {
                ...config.faces,
                [faceId]: {
                  ...config.faces[faceId],
                  printArea: area,
                },
              },
            };
      const trusted = frame && trustedBasis && faceCoordinates(frame, effectiveConfigForFace, family, product.category,
        ids, design.placement_mode === "free", design.print_method ?? config.defaultPrintMethod ?? null);
      if (hasV2Calibration) {
        const enforcesLegacyBleedZero =
          family === "hat" ||
          family === "phone_case" ||
          area.outputBleedMm !== undefined ||
          area.safeMarginMm !== undefined;
        check(
          !(typeof area.outputBleedMm === "number" && area.outputBleedMm > 0) &&
            (!enforcesLegacyBleedZero ||
              (!(typeof area.bleed === "number" && area.bleed > 0) &&
                !(typeof area.bleedMm === "number" && area.bleedMm > 0))),
          "NEEDS_REVIEW",
          409,
          {
            checkName: "output_bleed_unsupported",
            productId: diagProductId,
            variantId: diagVariantId,
            faceId,
            expected: 0,
            received: enforcesLegacyBleedZero
              ? (area.outputBleedMm ?? area.bleed ?? area.bleedMm)
              : area.outputBleedMm,
            reason: "External outputBleedMm > 0 is not supported for direct print release",
          },
        );
        check(trusted && typeof trusted === "object", "NEEDS_REVIEW", 409, {
          checkName: "coordinates_trusted",
          productId: diagProductId,
          variantId: diagVariantId,
          faceId,
          expected: "valid faceCoordinates",
          received: trusted ?? null,
          reason: "Could not resolve trusted coordinate contract for calibrated product",
        });
        const trustedCoords = trusted as NonNullable<Exclude<typeof trusted, false>>;
        check(
          trustedCoords.mirror === "NONE" || trustedCoords.mirror === "OUTPUT_HORIZONTAL",
          "NEEDS_REVIEW",
          409,
          {
            checkName: "mirror_decision_required",
            productId: diagProductId,
            variantId: diagVariantId,
            faceId,
            expected: ["NONE", "OUTPUT_HORIZONTAL"],
            received: trustedCoords.mirror ?? null,
            reason: "Explicit mirror decision is required for calibrated print production",
          },
        );
        const invalidAspectPlacement = trustedCoords.placements.find(
          (p) =>
            !(
              typeof p.widthCm === "number" &&
              typeof p.heightCm === "number" &&
              p.widthCm > 0 &&
              p.heightCm > 0 &&
              Math.abs(p.widthCm / p.heightCm / (p.rect.width / p.rect.height) - 1) <= 0.001
            ),
        );
        check(
          !invalidAspectPlacement,
          "NEEDS_REVIEW",
          409,
          {
            checkName: "aspect_ratio_locked",
            productId: diagProductId,
            variantId: diagVariantId,
            faceId,
            placementId: invalidAspectPlacement?.id,
            expected: "<= 0.1% physical/pixel ratio delta",
            received: trustedCoords.placements.map((p) => ({
              id: p.id,
              widthCm: p.widthCm,
              heightCm: p.heightCm,
              rect: p.rect,
            })),
            reason: "Physical cm and pixel rect aspect ratios diverge beyond 0.1%",
          },
        );
      }
      const validRects =
        !!trusted &&
        trusted.placements.every(
          ({ rect: r }) =>
            Number.isFinite(r.left) &&
            Number.isFinite(r.top) &&
            r.left >= 0 &&
            r.top >= 0 &&
            r.width > 0 &&
            r.height > 0 &&
            r.left + r.width <= content.width &&
            r.top + r.height <= content.height,
        );
      const coordinatesMatch = validRects && digest(content.coordinates) === digest(trusted);
      if (requiresCompleteCoordinates) {
        check(coordinatesMatch, "NEEDS_REVIEW", 409, {
          checkName: "coordinates_digest_mismatch",
          productId: diagProductId,
          variantId: diagVariantId,
          faceId,
          expected: trusted ?? null,
          received: content.coordinates,
          reason: `Submitted coordinates for face "${face}" do not match current product calibration`,
        });
      }
      // Preserve checkout for an unverified legacy reference; v2 calibrated & template products fail above.
      if (coordinatesMatch && trusted) {
        normalized.coordinates = trusted;
        coordinateFaces[face] = trusted;
      }
    }
    if(template) check(normalized.coordinates);
    faces[face] = JSON.stringify(normalized);
    flat[face] = { objects: billable };
    sourceKeys[face] = key;
  }
  check(Object.keys(faces).length, "NEEDS_REVIEW", 409, {
    checkName: "non_empty_faces",
    productId: diagProductId,
    variantId: diagVariantId,
    expected: ">= 1 non-empty face",
    received: 0,
    reason: "Design contains no printable objects",
  });
  if (template && design.placement_mode !== "free")
    check(
      selected.length === new Set(selected).size &&
        selected.every((p) => usedPlacements.has(p)),
      "NEEDS_REVIEW",
      409,
      {
        checkName: "template_used_placements",
        productId: diagProductId,
        variantId: diagVariantId,
        expected: Array.from(usedPlacements),
        received: selected,
        reason: "Template requires every selected placement to contain artwork",
      },
    );
  const art: Art = {
    canvas_json: JSON.stringify(faces),
    production_snapshot: JSON.stringify({
      snapshotVersion: 1,
      editorVersion: 1,
      customization_config: config,
      printAreas,
      ...(Object.keys(coordinateFaces).length ? { coordinateFaces } : {}),
      selectedPlacementIds: selected,
      ...(family === "mug"
        ? { mug_meta: template?.mugMeta ?? resolveMugMeta({ ...product, config }) }
        : {}),
      ...(phoneCaseSnapshot ? { phone_case_snapshot: phoneCaseSnapshot } : {}),
      ...(isPhoneCase && capturedAssets.size > 0
        ? { assets: Array.from(capturedAssets.values()) }
        : {}),
    }),
    selected_placement_ids: selected,
    placement_mode: design.placement_mode === "free" ? "free" : "standard",
    print_method: method,
  };
  return { art, flat, sourceKeys };
}

export function priceCustom(
  base: number,
  flat: Data,
  art: Art,
  config: ReturnType<typeof settings>,
  garmentType: string,
  locale: string,
) {
  const calc = calculateCustomProductPrice({
    basePrice: base,
    facesData: flat,
    selectedPlacementIds: art.selected_placement_ids,
    isFreeMode: art.placement_mode === "free",
    pricingConfig: config,
    garmentType,
    locale,
  });
  const minor = Math.round(calc.totalPrice / 100) * 100;
  const parts: { type: string; id: string; minor: number; label?: string }[] =
    calc.breakdown.map((p) => ({
      type: p.type,
      id: p.id,
      minor: p.price,
      label: p.name,
    }));
  if (minor !== calc.totalPrice)
    parts.push({
      type: "rounding",
      id: "rounding",
      minor: minor - calc.totalPrice,
    });
  return { minor, parts };
}
