import { templateConfig, publishedTemplateSchema } from "../printTemplate";
import { isMockStorageEnabled } from "./mockStorage";
import {
  calculateVersionedPrice,
  getDefaultPricingPolicy,
  type PricingPolicyDefinition,
  type CartLineForPricing,
} from "../versionedPricing";
import {
  evaluateExpressEligibility,
  type ExpressZonePolicyDefinition,
} from "../shippingZones";
import { createHash } from "node:crypto";
import {
  FieldValue,
  type DocumentData,
  type Transaction,
} from "firebase-admin/firestore";
import { authorize, serverDb, serverAuth } from "./cloudinaryServer";
import {
  artwork,
  check,
  CheckoutError,
  digest,
  id,
  money,
  priceCustom,
  settings,
} from "./checkoutArt";
import { areSizesEquivalent, isColorMatch, normalizeSize } from "../colorTranslations";
import { normalizeGarmentType, resolveBlankImageUrlForFace } from "../printPlacementConfig";
import { logServerError } from "./serverErrorLog";
import { dispatchOrderEvent } from "./orderNotifications";
import { getDrivingDistance } from "./shippingDistance";
import { boundedBody } from "./imageUpload";
import { verifyDraftPreviewToken } from "./draftPreviewAuth";
import {
  getLocalizedPhoneCatalogName,
  makePhoneCaseVariantKey,
  resolvePhoneCaseVariantGeometry,
  type PhoneBrandRecord,
  type PhoneCaseVariantRecord,
  type PhoneModelRecord,
} from "../phoneCase";
import {
  buildImmutablePhoneCaseSnapshot,
  getLocalizedColorName,
  isPhoneCaseProductData,
} from "../phoneCaseSnapshot";
import {
  buildHydratedProductForV2Variant,
  resolveStorageVersion,
} from "../phoneCaseV2";
import {
  isV2VariantPublished,
  resolvePhoneCaseGeometryInCheckoutTx,
  type DocRefLike,
  type StoreTxLike,
} from "./phoneCaseV2Reader";

type Data = DocumentData;
const version = 1;
const maxLines = 30;
const revision = (snap: {
  updateTime?: { seconds: number; nanoseconds: number };
}) =>
  snap.updateTime
    ? [snap.updateTime.seconds, snap.updateTime.nanoseconds].join(".")
    : "missing";

function fields(input: Data, allowed: string[]) {
  check(
    input &&
      typeof input === "object" &&
      !Array.isArray(input) &&
      Object.keys(input).every((k) => allowed.includes(k)),
    "INVALID",
    400,
  );
}
function amount(q: number) {
  check(Number.isSafeInteger(q) && q >= 1 && q <= 999, "INVALID", 400);
}
export function resolveSku(
  raw: Data,
  variants: FirebaseFirestore.QuerySnapshot,
  isPhoneCase = false,
  options: { storageVersion?: 1 | 2; allowAdminDraftVariant?: boolean } = {},
) {
  const legacy = id(raw.variant_id);
  if (raw.size != null) id(raw.size);
  if (raw.color != null) id(raw.color);
  if (raw.variant_doc_id != null) id(raw.variant_doc_id);
  if (raw.brand_id != null) id(raw.brand_id);
  if (raw.model_id != null) id(raw.model_id);
  const split = legacy.lastIndexOf("_");
  const size = raw.size || (split > 0 ? legacy.slice(split + 1) : "") || (isPhoneCase ? "Standard" : "");
  const color = raw.color || (split > 0 ? legacy.slice(0, split) : "");
  const isV2PhoneCase = isPhoneCase && options.storageVersion === 2;
  const allowDraft = options.allowAdminDraftVariant === true;
  const diagProductId = typeof raw.product_id === "string" ? raw.product_id : undefined;
  const diagVariantId = typeof raw.variant_doc_id === "string" ? raw.variant_doc_id : legacy;

  const variantMatchedDocs: Array<{ doc: FirebaseFirestore.QueryDocumentSnapshot; data: Data; sizes: string[] }> = [];
  let sawInactivePhoneVariant = false;
  let sawPhoneModelMismatch = false;
  let sawPhoneColorMismatch = false;

  const matches = variants.docs.flatMap((v) => {
    const data = v.data();
    if (isPhoneCase) {
      if (raw.variant_doc_id ? raw.variant_doc_id !== v.id : v.id !== legacy) {
        return [];
      }
      if (isV2PhoneCase) {
        if (!allowDraft && !isV2VariantPublished(data)) {
          sawInactivePhoneVariant = true;
          return [];
        }
      } else {
        if (data.isActive === false) {
          sawInactivePhoneVariant = true;
          return [];
        }
      }
      if (!data.brandId || !data.modelId) {
        sawPhoneModelMismatch = true;
        return [];
      }
      if (raw.brand_id && raw.brand_id !== data.brandId) {
        sawPhoneModelMismatch = true;
        return [];
      }
      if (raw.model_id && raw.model_id !== data.modelId) {
        sawPhoneModelMismatch = true;
        return [];
      }
      if (raw.color && !isColorMatch(raw.color, data)) {
        sawPhoneColorMismatch = true;
        return [];
      }
    } else {
      if (
        raw.variant_doc_id
          ? raw.variant_doc_id !== v.id
          : v.id !== legacy && !isColorMatch(color, data)
      )
        return [];
      if (raw.color && !isColorMatch(raw.color, data)) return [];
      if (
        v.id !== legacy &&
        split > 0 &&
        (!isColorMatch(legacy.slice(0, split), data) ||
          !areSizesEquivalent(legacy.slice(split + 1), size))
      )
        return [];
    }
    const hasMappedSizes = Boolean(data.sizes && Object.keys(data.sizes).length > 0);
    const sizes = hasMappedSizes
      ? Object.keys(data.sizes)
      : [data.size || (typeof data.stock === "number" ? "Standard" : "")].filter(Boolean);
    variantMatchedDocs.push({ doc: v, data, sizes });
    const targetSize = size || data.size;
    let matchedKeys = sizes.filter((k) => normalizeSize(k) === normalizeSize(targetSize));
    if (matchedKeys.length === 0 && targetSize) {
      const aliasMatches = sizes.filter((k) => areSizesEquivalent(k, targetSize));
      if (aliasMatches.length === 1) {
        matchedKeys = aliasMatches;
      }
    }
    return matchedKeys.map((k) => {
      const stock = hasMappedSizes ? data.sizes[k] : data.stock;
      check(Number.isSafeInteger(stock) && stock >= 0, "NEEDS_REVIEW", 409, {
        checkName: "sku_invalid_stock",
        productId: diagProductId,
        variantId: v.id,
        expected: "non-negative integer stock",
        received: stock,
        reason: "Variant stock value is invalid",
      });
      return {
        doc: v,
        data,
        size: k,
        color: data.hex || data.color || data.colorName_en,
        stock,
      };
    });
  });

  if (matches.length !== 1 || !matches[0].color) {
    let checkName = "sku_not_found";
    let reason = "Selected product variant could not be resolved";
    let expected: unknown = undefined;
    if (matches.length > 1) {
      checkName = "sku_ambiguous";
      reason = "Multiple product variants matched the selected SKU";
    } else if (isPhoneCase) {
      if (sawInactivePhoneVariant) {
        checkName = "sku_variant_inactive";
        reason = "Selected phone case variant is inactive or unpublished";
      } else if (sawPhoneModelMismatch) {
        checkName = "sku_phone_model_mismatch";
        reason = "Selected phone model or brand does not match variant";
      } else if (sawPhoneColorMismatch) {
        checkName = "sku_color_unavailable";
        reason = "Selected phone case color does not match variant";
      } else if (variantMatchedDocs.length > 0) {
        checkName = "sku_size_unavailable";
        expected = variantMatchedDocs[0].sizes;
        reason = "Selected phone case size is unavailable";
      } else {
        checkName = "sku_phone_variant_not_found";
        reason = "Selected phone case variant does not exist";
      }
    } else if (variantMatchedDocs.length > 0) {
      checkName = "sku_size_unavailable";
      expected = variantMatchedDocs.flatMap((m) => m.sizes);
      reason = "Selected size is not available for this variant";
    } else {
      checkName = "sku_color_unavailable";
      expected = variants.docs.map((d) => d.data().hex || d.data().color || d.id).filter(Boolean);
      reason = "Selected color or variant is not available for this product";
    }
    check(false, "NEEDS_REVIEW", 409, {
      checkName,
      productId: diagProductId,
      variantId: diagVariantId,
      expected,
      received: {
        color: color || null,
        size: size || null,
        ...(isPhoneCase ? { brandId: raw.brand_id || null, modelId: raw.model_id || null } : {}),
      },
      reason,
    });
  }
  return matches[0];
}
function isSafeAssetUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") {
      const host = parsed.hostname.toLowerCase();
      // Block loopback (IPv4 127.0.0.0/8, 0.0.0.0, localhost, and subdomains)
      if (
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host === "0.0.0.0" ||
        /^127\./.test(host)
      ) {
        return false;
      }
      // Block IPv6 loopback and IPv6-mapped IPv4 (::1, [::1], ::ffff:...)
      if (
        host === "::1" ||
        host === "[::1]" ||
        host.includes("::ffff") ||
        host.startsWith("[::ffff")
      ) {
        return false;
      }
      // Block internal, local, and metadata domains
      if (
        host.endsWith(".local") ||
        host.endsWith(".internal") ||
        host.endsWith(".lan") ||
        host.endsWith(".corp") ||
        host === "metadata.google.internal" ||
        host.endsWith(".metadata.google.internal")
      ) {
        return false;
      }
      // Block link-local / cloud metadata (169.254.0.0/16)
      if (/^169\.254\./.test(host)) {
        return false;
      }
      // Block private IPv4 ranges (RFC 1918) and carrier-grade NAT (RFC 6598)
      if (
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
        /^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./.test(host)
      ) {
        return false;
      }
      return true;
    }
    if (isMockStorageEnabled() && parsed.protocol === "http:") {
      const host = parsed.hostname.toLowerCase();
      const port = parsed.port;
      if ((host === "localhost" || host === "127.0.0.1") && (port === "3000" || port === "")) {
        return /^\/(api\/mock-storage|images\/stickers)\//.test(parsed.pathname);
      }
    }
  } catch {
    return false;
  }
  return false;
}

function isItemWithinFirestoreBudget(item: Data) {
  const jsonBytes = Buffer.byteLength(JSON.stringify(item));
  const unescapedRawBytes =
    Buffer.byteLength(
      JSON.stringify({
        ...item,
        canvas_json: null,
        production_snapshot: null,
      }),
    ) +
    Buffer.byteLength(String(item.canvas_json ?? "")) +
    Buffer.byteLength(String(item.production_snapshot ?? ""));
  return unescapedRawBytes < 850000 && jsonBytes < 980000;
}

function assetResolver(tx: Transaction, uid: string, guestUid?: string) {
  const db = serverDb();
  return async (obj: Data) => {
    const ref = obj.originalAssetId || obj.assetId;
    const urls = [
      obj.src,
      obj.originalAssetUrl,
      typeof ref === "string" && isSafeAssetUrl(ref) ? ref : null,
    ].filter(Boolean);
    check(
      urls.every((u) => typeof u === "string" && isSafeAssetUrl(u)) &&
        new Set(urls).size <= 1,
      "NEEDS_REVIEW",
      409,
      {
        checkName: "asset_url_consistency",
        expected: "single safe asset URL",
        received: { count: new Set(urls).size, ref: typeof ref === "string" ? ref.slice(0, 80) : null },
        reason: "Asset URLs missing, unsafe, or mismatched",
      },
    );
    const url = urls[0];
    let asset: FirebaseFirestore.DocumentSnapshot | undefined;
    if (ref && !urls.includes(ref)) {
      asset = await tx.get(db.collection("design_assets").doc(id(ref)));
      check(asset.exists, "NEEDS_REVIEW", 409, {
        checkName: "asset_doc_exists",
        expected: ref,
        received: null,
        reason: "Referenced design asset document does not exist",
      });
    } else if (url) {
      const rows = await tx.get(
        db.collection("design_assets").where("url", "==", url).limit(2),
      );
      check(rows.size <= 1, "NEEDS_REVIEW", 409, {
        checkName: "asset_url_unique",
        expected: "<= 1 design_assets match",
        received: rows.size,
        reason: "Ambiguous duplicate design_assets records for URL",
      });
      asset = rows.docs[0];
    }
    if (asset?.exists) {
      const a = asset.data()!;
      check(
        (!url || a.url === url) &&
          a.is_active !== false &&
          a.published !== false &&
          isSafeAssetUrl(a.url),
        "NEEDS_REVIEW",
        409,
        {
          checkName: "asset_doc_active_and_matching",
          expected: { url: a.url, is_active: true, published: true },
          received: { url, is_active: a.is_active, published: a.published },
          reason: "Catalog asset is inactive, unpublished, or URL mismatch",
        },
      );
      money(a.price ?? 0);
      return { id: asset.id, url: a.url, price: a.price ?? 0, upload: false };
    }
    check(url && obj.type === "image", "NEEDS_REVIEW", 409, {
      checkName: "custom_upload_image_type",
      expected: "type=image with valid url",
      received: { type: obj.type, hasUrl: !!url },
      reason: "Non-catalog asset must be an image with valid URL",
    });
    const key = createHash("sha256").update(url).digest("hex");
    const owned =
      (await tx.get(db.doc(`upload_receipts/${key}/owners/${uid}`))).get(
        "url",
      ) === url;
    if (!owned)
      check(
        guestUid &&
          (
            await tx.get(db.doc(`upload_receipts/${key}/owners/${guestUid}`))
          ).get("url") === url,
        "NEEDS_REVIEW",
        409,
        {
          checkName: "upload_receipt_ownership",
          expected: "upload receipt owned by authenticated or guest session",
          received: { hasGuestUid: !!guestUid },
          reason: "Upload receipt missing or not owned by user",
        },
      );
    return { id: url, url, price: 0, upload: true };
  };
}

async function line(
  tx: Transaction,
  uid: string,
  input: Data,
  cfg: ReturnType<typeof settings>,
  locale: string,
  cartId?: string,
  guestUid?: string,
) {
  amount(input.quantity);
  const db = serverDb();
  const product = await tx.get(
    db.collection("products").doc(id(input.product_id)),
  );
  const p = product.data();
  check(p);
  const isPublishedProduct = Boolean(
    (p.is_active === true || p.isActive === true) &&
      p.is_active !== false &&
      p.isActive !== false,
  );
  let authorizedAdminTestToken: string | null = null;
  const candidateToken =
    typeof input.admin_test_token === "string"
      ? input.admin_test_token.trim()
      : "";
  if (candidateToken) {
    const tokenRes = verifyDraftPreviewToken(candidateToken, product.id);
    if (
      tokenRes.valid &&
      tokenRes.payload.testMode === true &&
      tokenRes.payload.uid === uid
    ) {
      const adminDoc = await tx.get(db.doc(`admins/${uid}`));
      const role = adminDoc.exists ? adminDoc.get("role") : null;
      if (role === "admin" || role === "superadmin") {
        authorizedAdminTestToken = candidateToken;
      }
    }
  }
  check(isPublishedProduct || Boolean(authorizedAdminTestToken), "NEEDS_REVIEW", 409, {
    checkName: "product_unavailable",
    productId: product.id,
    reason: "Product is inactive or unpublished",
  });
  const isPhoneCase = isPhoneCaseProductData(p);
  const storageVersion = isPhoneCase ? resolveStorageVersion(p) : 1;
  const variantsSnap = await tx.get(product.ref.collection("variants"));
  const isSingleVariantProduct = variantsSnap.size <= 1;
  const sku = resolveSku(
    input,
    variantsSnap,
    isPhoneCase,
    {
      storageVersion,
      allowAdminDraftVariant: Boolean(authorizedAdminTestToken),
    },
  );
  const resolvedProductFamily = isPhoneCase
    ? "phone_case"
    : normalizeGarmentType(
        p.customization_config?.garmentType ||
          p.productType ||
          p.category_id ||
          p.category ||
          "",
      );
  let phoneBrandData: Partial<PhoneBrandRecord> | null = null;
  let phoneModelData: Partial<PhoneModelRecord> | null = null;
  let phoneGeoRes: ReturnType<typeof resolvePhoneCaseVariantGeometry> | null = null;
  let phoneHydratedProduct: Record<string, any> | null = null;
  if (isPhoneCase) {
    const db = serverDb();
    const [brandSnap, modelSnap] = await Promise.all([
      tx.get(db.collection("phone_brands").doc(id(sku.data.brandId))),
      tx.get(db.collection("phone_models").doc(id(sku.data.modelId))),
    ]);
    const bData = brandSnap.data();
    const mData = modelSnap.data();
    check(
      brandSnap.exists &&
        modelSnap.exists &&
        bData?.isActive === true &&
        bData?.archived !== true &&
        mData?.isActive === true &&
        mData?.archived !== true &&
        (!mData?.brandId || mData.brandId === sku.data.brandId),
      "NEEDS_REVIEW",
      409,
      {
        checkName: "phone_brand_or_model_inactive",
        productId: product.id,
        variantId: sku.doc.id,
        reason: "Phone brand or model is inactive, archived, or mismatched",
      },
    );
    phoneBrandData = { id: brandSnap.id, ...(bData as any) };
    phoneModelData = { id: modelSnap.id, ...(mData as any) };
    const txResolved = await resolvePhoneCaseGeometryInCheckoutTx({
      tx: tx as unknown as StoreTxLike,
      productRef: product.ref as unknown as DocRefLike,
      productData: p,
      variantId: sku.doc.id,
      variantData: sku.data,
      isAdminTestCheckout: Boolean(authorizedAdminTestToken),
      locale,
    });
    phoneGeoRes = txResolved.geometry;
    if (txResolved.storageVersion === 2 && txResolved.calibrationDoc) {
      phoneHydratedProduct = buildHydratedProductForV2Variant({
        parentProduct: { ...p, id: product.id },
        variant: { id: sku.doc.id, ...(sku.data as any) },
        calibration: txResolved.calibrationDoc,
      });
    }
    check(phoneGeoRes.ok, "NEEDS_REVIEW", 409, {
      checkName: "phone_geometry_invalid",
      productId: product.id,
      variantId: sku.doc.id,
      reason: phoneGeoRes.ok ? undefined : phoneGeoRes.message,
    });
  }
  const kind = input.design_type ?? (input.design_id ? "custom" : undefined);
  check(["blank", "ready", "custom"].includes(kind));
  const base = money(sku.data.price ?? p.base_price);
  const designId = input.design_id ? id(input.design_id) : null;
  check(
    kind !== "blank" ||
      (!designId && !input.canvas_json && !input.production_snapshot),
  );
  const saved = cartId
    ? (await tx.get(db.collection("checkout_art").doc(cartId))).data()
    : undefined;
  if (cartId && input.schema_version === version && kind !== "blank")
    check(saved);
  if (saved)
    check(
      saved.uid === uid &&
        saved.product_id === product.id &&
        saved.variant_doc_id === sku.doc.id &&
        saved.size === sku.size &&
        saved.design_id === designId,
    );
  let locked = null;
  let blankImages: Record<string, string> = {};
  let resolvedMugMeta: Record<string, any> | null =
    resolvedProductFamily === "mug" && p.mug_meta && typeof p.mug_meta === "object"
      ? p.mug_meta
      : null;
  let price = {
    minor: base,
    parts: [{ type: "base", id: "base_product", minor: base }],
  };
  let designRevision = "";
  const previews: Record<string, string> = {};
  let preview =
    (isPhoneCase && phoneGeoRes?.ok
      ? (kind === "blank"
          ? phoneGeoRes.blankImageUrl
          : phoneGeoRes.readyImageUrl)
      : (kind === "blank"
          ? (sku.data.blank_image_front ?? sku.data.mockup_front)
          : sku.data.image_front)) ?? null;
  let readyAssets: { face: string; url: string }[] | null = null;
  if (kind === "ready" && !designId) {
    const published = (p.images ?? []).filter(
      (image: Data) =>
        image?.type === "ready" &&
        (!isPhoneCase || !image.modelId || image.modelId === sku.data.modelId) &&
        (!image.colorHex || isColorMatch(image.colorHex, sku.data)) &&
        typeof image.url === "string" &&
        /^https:\/\//.test(image.url),
    );
    if (isPhoneCase && phoneGeoRes?.ok && !published.length && /^https:\/\//.test(phoneGeoRes.readyImageUrl)) {
      readyAssets = [{ face: "front", url: phoneGeoRes.readyImageUrl }];
      if (saved) check(digest(readyAssets) === saved.art_version);
      preview = phoneGeoRes.readyImageUrl;
    } else {
      check(published.length);
      readyAssets = published.map((image: Data) => ({
        face: id(image.face),
        url: image.url,
      }));
      if (saved) check(digest(readyAssets) === saved.art_version);
      preview =
        published.find((image: Data) => image.face === "front")?.url ??
        published[0].url;
    }
  }
  if (kind === "custom" || designId) {
    check(designId);
    const design = await tx.get(db.collection("designs").doc(designId));
    const d = design.data();
    check(d);
    if (kind === "ready") {
      check(
        (p.linked_ready_designs ?? []).includes(designId) ||
          p.ready_design_id === designId,
      );
      check(d.is_template === true);
    } else
      check(
        d.user_id === uid &&
          d.product_id === product.id &&
          d.is_template !== true,
        "FORBIDDEN",
        403,
      );
    designRevision = revision(design);
    let effective = saved
      ? { ...saved.art, user_id: uid, color: sku.color, product_id: product.id }
      : d;
    if (!saved && cartId && kind === "custom") {
      if (input.canvas_json || input.production_snapshot) {
        check(input.canvas_json && input.production_snapshot);
        effective = {
          ...d,
          canvas_json: input.canvas_json,
          production_snapshot: input.production_snapshot,
          color: input.color ?? d.color,
          placement_mode: input.placement_mode ?? d.placement_mode,
          selected_placement_ids:
            input.selected_placement_ids ?? d.selected_placement_ids,
        };
      } else {
        const millis = (v: any) =>
          typeof v?.toMillis === "function"
            ? v.toMillis()
            : typeof v === "string"
              ? Date.parse(v)
              : NaN;
        const added = millis(input.created_at),
          edited = millis(d.updated_at);
        check(
          !(
            Number.isFinite(added) &&
            Number.isFinite(edited) &&
            edited > added
          ),
        );
      }
    }
    const resolveAsset = assetResolver(
      tx,
      kind === "ready" && d.user_id ? id(d.user_id) : uid,
      kind === "ready" ? undefined : saved?.guestUid || guestUid,
    );
    let artProduct = p;
    if (p.print_template_revision && kind === "custom") {
      if (saved) {
        // Only server-owned checkout_art can pin a previously accepted configuration.
        const pinned = JSON.parse(saved.art.production_snapshot).customization_config;
        check(pinned?.faces);
        artProduct = {...p, customization_config:pinned};
      } else {
        const revision = p.print_template_revision;
        check(typeof revision === "string" && /^[a-f0-9]{64}$/.test(revision));
        const doc = await tx.get(product.ref.collection("print_template_revisions").doc(revision));
        const parsed = publishedTemplateSchema.safeParse(doc.data());
        check(parsed.success && parsed.data.revision === revision);
        const template = parsed.data.definition;
        check(template.productId === product.id && digest(template) === revision);
        check(template.variantIds.includes(sku.doc.id));
        artProduct = {...p, customization_config:templateConfig(template, revision)};
      }
    }
    const { art, flat, sourceKeys } = await artwork(
      effective,
      { id: sku.doc.id, ...sku.data },
      sku.color,
      { ...(phoneHydratedProduct ?? artProduct), id: product.id },
      resolveAsset,
      saved ? undefined : input.art_source,
      isPhoneCase
        ? {
            brand: phoneBrandData,
            model: phoneModelData,
            locale,
          }
        : undefined,
    );
    const resolvedBlankImages: Record<string, string> = {};
    const savedSnapshotObj = (() => {
      try {
        return saved?.art?.production_snapshot
          ? JSON.parse(saved.art.production_snapshot)
          : null;
      } catch {
        return null;
      }
    })();
    if (
      resolvedProductFamily === "mug" &&
      !resolvedMugMeta &&
      (d.mug_meta || savedSnapshotObj?.mug_meta)
    ) {
      resolvedMugMeta = d.mug_meta || savedSnapshotObj?.mug_meta || null;
    }
    for (const [face, sourceKey] of Object.entries(sourceKeys)) {
      if (face === "mug_full_wrap") continue;
      const fromSaved =
        savedSnapshotObj?.blank_images?.[face] ||
        savedSnapshotObj?.matching_blank_images?.[face];
      const fromDesign =
        d.blank_images?.[face] || d.blank_images?.[sourceKey];
      if (isPhoneCase && phoneGeoRes?.ok && isSafeAssetUrl(phoneGeoRes.blankImageUrl)) {
        resolvedBlankImages[face] = phoneGeoRes.blankImageUrl;
      } else if (isSafeAssetUrl(fromSaved)) {
        resolvedBlankImages[face] = fromSaved;
      } else if (isSafeAssetUrl(fromDesign)) {
        resolvedBlankImages[face] = fromDesign;
      } else {
        const resolvedUrl = resolveBlankImageUrlForFace({
          rawImages: p.images,
          targetFace: face,
          selectedColor: sku.color,
          variantData: sku.data,
          allowSingleColorFallback: isSingleVariantProduct,
          isPhoneCase,
          phoneBlankUrl: phoneGeoRes?.ok ? phoneGeoRes.blankImageUrl : null,
        });
        if (isSafeAssetUrl(resolvedUrl)) {
          resolvedBlankImages[face] = resolvedUrl;
        }
      }
    }

    if (!saved && kind === "custom") {
      const isMatchingBundleDesign =
        Boolean(d.personalization_mode) &&
        Boolean(d.bundle_id) &&
        d.bundle_id === input.bundle_id &&
        d.bundle_item_id === input.bundle_item_id &&
        designId === "bundle_" + d.bundle_id + "_" + d.bundle_item_id;
      const needsSnapshotUpdate =
        isMatchingBundleDesign ||
        Object.keys(resolvedBlankImages).length > 0 ||
        Boolean(resolvedMugMeta);
      if (needsSnapshotUpdate) {
        const snapshot = JSON.parse(art.production_snapshot);
        if (Object.keys(resolvedBlankImages).length > 0) {
          snapshot.blank_images = resolvedBlankImages;
        }
        if (resolvedMugMeta) {
          snapshot.mug_meta = resolvedMugMeta;
        }
        if (isMatchingBundleDesign) {
          // Pin the recipient alongside the already materialized layers, under the same art hash.
          if (Object.keys(resolvedBlankImages).length > 0) {
            snapshot.matching_blank_images = resolvedBlankImages;
          }
          snapshot.matching_recipient = {
            memberId:d.member_id || d.bundle_item_id, pieceId:d.piece_id || d.bundle_item_id, roleId:d.role_id, roleLabel:d.role_label || null, displayName:d.recipient_name,
            ...(Array.isArray(d.print_areas) && {printAreas: d.print_areas}),
            gender:d.recipient_gender, ageGroup:d.recipient_age_group, mode:d.personalization_mode,
            ...(d.personalization_mode === "text" && {values:d.personalized_values, colors:d.personalized_colors, weights:d.personalized_weights || {}}),
          };
        }
        art.production_snapshot = JSON.stringify(snapshot);
      }
    }
    locked = saved?.art ?? art;
    blankImages = resolvedBlankImages;
    if (kind === "custom")
      price = priceCustom(
        base,
        flat,
        art,
        cfg,
        artProduct.customization_config.garmentType ||
          (isPhoneCase ? "phone_case" : p.category_id || p.category),
        locale,
      );
    if (saved) Object.assign(previews, saved.preview_images);
    else
      for (const [face, key] of Object.entries(sourceKeys)) {
        const url =
          d.preview_images?.[key] ??
          (face === "front" && isColorMatch(d.color, sku.data)
            ? d.preview_image_url
            : null);
        if (!isSafeAssetUrl(url)) continue;
        if (kind === "ready") previews[face] = url;
        else
          try {
            previews[face] = (
              await resolveAsset({ type: "image", src: url })
            ).url;
          } catch (e) {
            if (!(e instanceof CheckoutError)) throw e;
          }
      }
    preview = previews.front ?? Object.values(previews)[0] ?? null;
  }
  const artVersion = digest(locked ?? readyAssets);
  // A previously accepted cart version is never silently replaced by an edited source.
  if (saved)
    check(saved.art_version === digest(saved.art ?? saved.ready_assets));
  const phoneCaseItemMeta =
    isPhoneCase && phoneGeoRes?.ok
      ? {
          product_family: "phone_case" as const,
          garment_type: "phone_case" as const,
          brand_id: phoneGeoRes.brandId,
          model_id: phoneGeoRes.modelId,
          variant_key: makePhoneCaseVariantKey(
            phoneGeoRes.modelId,
            sku.data.hex || sku.color,
          ),
          brand_name:
            getLocalizedPhoneCatalogName(phoneBrandData as PhoneBrandRecord, locale) ||
            phoneGeoRes.brandId,
          brand_name_ar: phoneBrandData?.name_ar ?? null,
          brand_name_tr: phoneBrandData?.name_tr ?? null,
          brand_name_en: phoneBrandData?.name_en ?? null,
          model_name:
            getLocalizedPhoneCatalogName(phoneModelData as PhoneModelRecord, locale) ||
            phoneGeoRes.modelId,
          model_name_ar: phoneModelData?.name_ar ?? null,
          model_name_tr: phoneModelData?.name_tr ?? null,
          model_name_en: phoneModelData?.name_en ?? null,
          color_name: getLocalizedColorName(sku.data, locale) || sku.color,
          color_name_ar: sku.data.colorName_ar ?? null,
          color_name_tr: sku.data.colorName_tr ?? null,
          color_name_en: sku.data.colorName_en ?? null,
          case_type: sku.data.caseType || p.phone_case_meta?.caseType || null,
          material: sku.data.material || p.phone_case_meta?.material || null,
          print_mask_id: phoneGeoRes.maskId,
          mask_revision: phoneGeoRes.maskRevision,
          calibration_revision: phoneGeoRes.calibrationRevision,
          ready_image_url: phoneGeoRes.readyImageUrl,
          blank_image_url: phoneGeoRes.blankImageUrl,
        }
      : null;
  const readyPhoneCaseSnapshot =
    readyAssets && isPhoneCase && phoneGeoRes?.ok
      ? buildImmutablePhoneCaseSnapshot({
          productId: product.id,
          product: p,
          variant: { id: sku.doc.id, ...sku.data } as PhoneCaseVariantRecord,
          brand: phoneBrandData,
          model: phoneModelData,
          geometry: phoneGeoRes,
          placementMode: null,
          selectedPlacementIds: [],
          printMethod: phoneGeoRes.printArea.printMethod || "Sublimation",
          locale,
        })
      : null;
  const resolvedColorMeta = {
    color_name: getLocalizedColorName(sku.data, locale) || sku.color,
    color_name_ar: sku.data.colorName_ar ?? null,
    color_name_tr: sku.data.colorName_tr ?? null,
    color_name_en: sku.data.colorName_en ?? null,
  };
  let phoneCasePreviewClip: {
    outerPrintableRect: {
      left: number;
      top: number;
      width: number;
      height: number;
    };
    composedSvgPathNormalized: string | null;
    overlayMaskUrl: string | null;
  } | null = null;
  let phoneSnapObj = null;
  if (isPhoneCase && phoneGeoRes?.ok) {
    const rawSnap = locked?.production_snapshot;
    if (typeof rawSnap === "string") {
      try {
        phoneSnapObj = JSON.parse(rawSnap)?.phone_case_snapshot ?? null;
      } catch {}
    }
    if (!phoneSnapObj && readyPhoneCaseSnapshot) {
      phoneSnapObj = readyPhoneCaseSnapshot;
    }
    const rect = phoneSnapObj?.outerPrintableRect ?? phoneGeoRes.studioGeometry.printRect;
    if (rect && typeof rect.width === "number" && rect.width > 0) {
      phoneCasePreviewClip = {
        outerPrintableRect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        composedSvgPathNormalized:
          typeof phoneSnapObj?.composedSvgPathNormalized === "string"
            ? phoneSnapObj.composedSvgPathNormalized
            : null,
        overlayMaskUrl:
          typeof phoneSnapObj?.overlayMaskUrl === "string"
            ? phoneSnapObj.overlayMaskUrl
            : null,
      };
    }
  }
  const skuKey = digest([product.id, sku.doc.id, sku.size]);
  const item = {
    schema_version: version,
    product_id: product.id,
    product_name: p["name_" + locale] ?? p.name_en ?? product.id,
    variant_id: sku.color + "_" + sku.size,
    variant_doc_id: sku.doc.id,
    color: sku.color,
    ...resolvedColorMeta,
    size: sku.size,
    sku: skuKey,
    product_family: resolvedProductFamily,
    garment_type: resolvedProductFamily,
    ...(resolvedMugMeta ? { mug_meta: resolvedMugMeta } : {}),
    ...(phoneCaseItemMeta ?? {}),
    quantity: input.quantity,
    unit_price: price.minor / 100,
    unit_minor: price.minor,
    currency: "TRY",
    design_type: kind,
    design_id: designId,
    art_version: artVersion,
    ...(input.art_source ? { art_source: input.art_source } : {}),
    preview_image_url: preview,
    preview_images: previews,
    ...(Object.keys(blankImages).length && {blank_images: blankImages}),
    canvas_json: locked?.canvas_json ?? null,
    production_snapshot:
      locked?.production_snapshot ??
      (readyAssets
        ? JSON.stringify({
            snapshotVersion: 1,
            ready_assets: readyAssets,
            ...(readyPhoneCaseSnapshot
              ? { phone_case_snapshot: readyPhoneCaseSnapshot }
              : {}),
          })
        : null),
    selected_placement_ids: locked?.selected_placement_ids ?? [],
    print_method:
      locked?.print_method ??
      (phoneCaseItemMeta
        ? (phoneGeoRes?.ok ? phoneGeoRes.printArea.printMethod : null) ||
          "Sublimation"
        : null),
    placement_mode: locked?.placement_mode ?? null,
    snapshot_version: locked || readyAssets ? 1 : null,
    is_immutable_snapshot: !!(locked || readyAssets),
    breakdown: price.parts,
    ...(authorizedAdminTestToken
      ? { admin_test_token: authorizedAdminTestToken }
      : {}),
    ...(input.bundle_id ? { bundle_id: String(input.bundle_id) } : {}),
    ...(input.bundle_item_id
      ? { bundle_item_id: String(input.bundle_item_id) }
      : {}),
    ...(input.role_label ? { role_label: String(input.role_label) } : {}),
    ...(typeof input.bundle_title === "string" && input.bundle_title
      ? { bundle_title: input.bundle_title.slice(0, 200) }
      : {}),
    ...(typeof input.bundle_template_id === "string" && input.bundle_template_id
      ? { bundle_template_id: String(input.bundle_template_id) }
      : {}),
    ...(typeof input.bundle_member_id === "string" && input.bundle_member_id
      ? { bundle_member_id: String(input.bundle_member_id) }
      : {}),
    ...(typeof input.bundle_member_name === "string" && input.bundle_member_name
      ? { bundle_member_name: input.bundle_member_name.slice(0, 100) }
      : {}),
    ...(typeof input.bundle_role_id === "string" && input.bundle_role_id
      ? { bundle_role_id: String(input.bundle_role_id) }
      : {}),
    ...(typeof input.bundle_personalization_mode === "string" &&
    ["shared", "text", "independent"].includes(input.bundle_personalization_mode)
      ? { bundle_personalization_mode: input.bundle_personalization_mode }
      : {}),
    ...(Number.isSafeInteger(input.bundle_member_index) && input.bundle_member_index >= 0
      ? { bundle_member_index: input.bundle_member_index }
      : {}),
    ...(Number.isSafeInteger(input.bundle_piece_index) && input.bundle_piece_index >= 0
      ? { bundle_piece_index: input.bundle_piece_index }
      : {}),
    ...(phoneCaseItemMeta?.blank_image_url
      ? { blank_image_url: phoneCaseItemMeta.blank_image_url }
      : isSafeAssetUrl(blankImages.front)
        ? { blank_image_url: blankImages.front }
        : isSafeAssetUrl(input.blank_image_url)
          ? { blank_image_url: input.blank_image_url }
          : {}),
    ...(input.master_design_id
      ? { master_design_id: String(input.master_design_id) }
      : {}),
    ...(typeof input.master_revision === "number"
      ? { master_revision: input.master_revision }
      : {}),
    ...(input.master_revision_hash
      ? { master_revision_hash: String(input.master_revision_hash) }
      : {}),
    ...(input.instance_revision_id
      ? { instance_revision_id: String(input.instance_revision_id) }
      : {}),
  };
  const summary = {
    name: p["name_" + locale] ?? p.name_en ?? product.id,
    product_id: item.product_id,
    variant_id: item.variant_id,
    variant_doc_id: sku.doc.id,
    size: sku.size,
    color: sku.color,
    ...resolvedColorMeta,
    design_type: item.design_type,
    design_id: item.design_id,
    print_method: item.print_method,
    placement_mode: item.placement_mode,
    selected_placement_ids: item.selected_placement_ids,
    preview_image_url: item.preview_image_url,
    ...(item.preview_images && Object.keys(item.preview_images).length
      ? { preview_images: item.preview_images }
      : {}),
    blank_image_url: item.blank_image_url ?? null,
    ...(item.blank_images && {blank_images: item.blank_images}),
    product_family: resolvedProductFamily,
    garment_type: resolvedProductFamily,
    ...(resolvedMugMeta ? { mug_meta: resolvedMugMeta } : {}),
    canvas_json: item.canvas_json,
    ...(phoneCasePreviewClip
      ? { phone_case_preview_clip: phoneCasePreviewClip }
      : {}),
    ...(item.bundle_id ? { bundle_id: item.bundle_id } : {}),
    ...(item.bundle_item_id ? { bundle_item_id: item.bundle_item_id } : {}),
    ...(item.bundle_member_id ? { bundle_member_id: item.bundle_member_id } : {}),
    ...(item.bundle_member_name ? { bundle_member_name: item.bundle_member_name } : {}),
    ...(item.bundle_role_id ? { bundle_role_id: item.bundle_role_id } : {}),
    ...(item.bundle_personalization_mode
      ? { bundle_personalization_mode: item.bundle_personalization_mode }
      : {}),
    ...(typeof item.bundle_member_index === "number"
      ? { bundle_member_index: item.bundle_member_index }
      : {}),
    ...(typeof item.bundle_piece_index === "number"
      ? { bundle_piece_index: item.bundle_piece_index }
      : {}),
    ...(item.bundle_template_id ? { bundle_template_id: item.bundle_template_id } : {}),
    ...(item.role_label ? { role_label: item.role_label } : {}),
    ...(item.bundle_title ? { bundle_title: item.bundle_title } : {}),
    ...(phoneCaseItemMeta
      ? {
          product_family: "phone_case",
          brand_id: phoneCaseItemMeta.brand_id,
          model_id: phoneCaseItemMeta.model_id,
          brand_name: phoneCaseItemMeta.brand_name,
          model_name: phoneCaseItemMeta.model_name,
          color_name: phoneCaseItemMeta.color_name,
          case_type: phoneCaseItemMeta.case_type,
          material: phoneCaseItemMeta.material,
        }
      : {}),
    quantity: input.quantity,
    minor: price.minor,
    old_minor:
      typeof input.unit_price === "number"
        ? money(input.unit_price)
        : price.minor,
    breakdown: price.parts,
    art_version: artVersion,
    sku: skuKey,
  };
  return {
    item,
    summary,
    phonePreviewSnapshot: phoneSnapObj,
    sku,
    art: locked,
    readyAssets,
    versions: [revision(product), revision(sku.doc), designRevision],
  };
}

async function add(uid: string, body: Data, guestUid?: string) {
  fields(body, ["lines"]);
  check(
    Array.isArray(body.lines) &&
      body.lines.length &&
      body.lines.length <= maxLines,
    "INVALID",
    400,
  );
  const db = serverDb();
  return db.runTransaction(async (tx) => {
    const cfg = settings(
      (await tx.get(db.doc("settings/pricing"))).data() ?? {},
    );
    const result = [];
    const replaceRefsToDelete: FirebaseFirestore.DocumentReference[] = [];
    for (let lineIndex = 0; lineIndex < body.lines.length; lineIndex++) {
      const input = body.lines[lineIndex];
      fields(input, [
        "product_id",
        "variant_id",
        "variant_doc_id",
        "brand_id",
        "model_id",
        "admin_test_token",
        "locale",
        "replace_cart_item_id",
        "color",
        "size",
        "quantity",
        "design_id",
        "design_type",
        "art_source",
        "bundle_id",
        "bundle_item_id",
        "role_label",
        "bundle_title",
        "bundle_template_id",
        "bundle_member_id",
        "bundle_member_name",
        "bundle_role_id",
        "bundle_personalization_mode",
        "bundle_member_index",
        "bundle_piece_index",
        "blank_image_url",
        "master_design_id",
        "master_revision",
        "master_revision_hash",
        "instance_revision_id",
      ]);
      const lineLocale =
        typeof input.locale === "string" && ["ar", "tr", "en"].includes(input.locale)
          ? input.locale
          : "en";
      if (input.replace_cart_item_id != null) {
        const replaceId = id(input.replace_cart_item_id);
        const replaceRef = db.collection("cart_items").doc(replaceId);
        const replaceSnap = await tx.get(replaceRef);
        if (replaceSnap.exists && replaceSnap.get("user_id") === uid) {
          replaceRefsToDelete.push(replaceRef);
        }
      }
      try {
        result.push(await line(tx, uid, input, cfg, lineLocale, undefined, guestUid));
      } catch (e) {
        if (e instanceof CheckoutError && e.line == null) e.line = String(lineIndex);
        throw e;
      }
    }
    check(
      Buffer.byteLength(JSON.stringify(result.map((r) => r.item))) < 4000000,
      "NEEDS_REVIEW",
      409,
      {
        checkName: "cart_batch_payload_budget",
        expected: "< 4000000 bytes",
        received: Buffer.byteLength(JSON.stringify(result.map((r) => r.item))),
        reason: "Cart batch exceeds transaction size budget",
      },
    );
    // Validate repeated variants inside the same authoritative cart transaction.
    const requested = new Map<string, number>();
    for (const {item, sku} of result) {
      const quantity=(requested.get(item.sku)||0)+item.quantity;
      check(quantity <= sku.stock, "NO_STOCK", 409, {
        checkName: "sku_stock_exceeded",
        productId: String(item.product_id ?? ""),
        variantId: String(item.variant_doc_id ?? item.variant_id ?? ""),
        expected: sku.stock,
        received: quantity,
        reason: "Requested quantity exceeds available stock",
      });
      requested.set(item.sku,quantity);
    }
    const ids = [];
    for (const { item, art, readyAssets } of result) {
      check(isItemWithinFirestoreBudget(item), "NEEDS_REVIEW", 409, {
        checkName: "cart_item_payload_budget",
        productId: String(item.product_id ?? ""),
        variantId: String(item.variant_doc_id ?? item.variant_id ?? ""),
        expected: "raw < 850000 bytes & json < 980000 bytes",
        received: Buffer.byteLength(JSON.stringify(item)),
        reason: "Cart item payload exceeds Firestore document safety budget",
      });
      const ref = db.collection("cart_items").doc();
      if (art || readyAssets)
        tx.create(db.collection("checkout_art").doc(ref.id), {
          schema_version: version,
          uid,
          product_id: item.product_id,
          variant_doc_id: item.variant_doc_id,
          size: item.size,
          design_id: item.design_id,
          art_version: item.art_version,
          art,
          ready_assets: readyAssets,
          preview_images: item.preview_images,
          guestUid: guestUid ?? null,
        });
      tx.create(ref, {
        ...item,
        user_id: uid,
        created_at: FieldValue.serverTimestamp(),
      });
      ids.push(ref.id);
    }
    for (const oldRef of replaceRefsToDelete) {
      tx.delete(oldRef);
      tx.delete(db.collection("checkout_art").doc(oldRef.id));
    }
    return { ids };
  });
}

async function prepare(
  tx: Transaction,
  uid: string,
  addressId: string,
  method: string,
  locale: string,
  distance: number,
  addressRevision: string,
) {
  const db = serverDb();
  const address = await tx.get(db.collection("addresses").doc(addressId));
  check(address.get("user_id") === uid, "FORBIDDEN", 403);
  const fullAddress = address.get("full_address");
  check(
    typeof fullAddress === "string" &&
      fullAddress.trim().length > 0 &&
      fullAddress.length <= 4000,
    "DELIVERY",
  );
  check(revision(address) === addressRevision, "REFRESH");
  const rules = await tx.get(db.doc("settings/pricing"));
  const cfg = settings(rules.data() ?? {});
  const cart = await tx.get(
    db
      .collection("cart_items")
      .where("user_id", "==", uid)
      .limit(maxLines + 1),
  );
  check(cart.size > 0 && cart.size <= maxLines, "CART_SIZE");
  const rows: any[] = [];
  const stocks = new Map<
    string,
    {
      ref: FirebaseFirestore.DocumentReference;
      stock: number;
      quantity: number;
      size: string;
      mapped: boolean;
      syncTopLevelStock: boolean;
    }
  >();
  for (const doc of cart.docs) {
    try {
      const l = await line(tx, uid, doc.data(), cfg, locale, doc.id);
      const { item, sku } = l;
      check(isItemWithinFirestoreBudget(item), "NEEDS_REVIEW", 409, {
        checkName: "prepare_item_payload_budget",
        productId: String(item.product_id ?? ""),
        variantId: String(item.variant_doc_id ?? item.variant_id ?? ""),
        expected: "raw < 850000 bytes & json < 980000 bytes",
        received: Buffer.byteLength(JSON.stringify(item)),
        reason: "Cart item exceeds Firestore document safety budget during quote/confirm",
      });
      const previous = stocks.get(item.sku);
      const quantity = (previous?.quantity ?? 0) + item.quantity;
      check(quantity <= sku.stock, "NO_STOCK");
      stocks.set(item.sku, {
        ref: sku.doc.ref,
        size: sku.size,
        stock: sku.stock,
        quantity,
        mapped: !!sku.data.sizes,
        syncTopLevelStock: typeof sku.data.stock === "number" || item.product_family === "phone_case",
      });
      rows.push({ ...l, doc });
    } catch (e) {
      if (e instanceof CheckoutError) {
        e.line = doc.id;
        const raw = doc.data() || {};
        e.diag = {
          ...(e.diag ?? {}),
          checkName:
            e.diag?.checkName ||
            (e.message === "NO_STOCK" ? "sku_stock_exceeded" : e.message),
          ...(raw.bundle_member_id
            ? { memberId: String(raw.bundle_member_id) }
            : {}),
          ...(raw.bundle_member_name || raw.role_label
            ? {
                memberLabel: String(
                  raw.bundle_member_name || raw.role_label,
                ),
              }
            : {}),
          ...(raw.bundle_item_id
            ? { pieceId: String(raw.bundle_item_id) }
            : {}),
          productId:
            e.diag?.productId ||
            (raw.product_id ? String(raw.product_id) : undefined),
          ...(raw.product_name
            ? { productTitle: String(raw.product_name) }
            : {}),
        };
      }
      throw e;
    }
  }
  check(
    Buffer.byteLength(JSON.stringify(rows.map((r) => r.item))) < 4000000,
    "NEEDS_REVIEW",
    409,
    {
      checkName: "prepare_batch_payload_budget",
      expected: "< 4000000 bytes",
      received: Buffer.byteLength(JSON.stringify(rows.map((r) => r.item))),
      reason: "Order items exceed transaction payload budget",
    },
  );
  const subtotal = rows.reduce(
    (n, r) => n + r.item.unit_minor * r.item.quantity,
    0,
  );
  const d = cfg.delivery;
  let shipping =
    d.is_free_shipping_enabled && subtotal >= money(d.free_shipping_threshold)
      ? 0
      : money(d.fixed_shipping_fee);

  let shippingSnapshot: any = null;
  let activeShippingPolicyRevision: string | null = null;

  if (method === "express") {
    let evaluatedFromZone = false;
    try {
      const zonePointerDoc = await tx.get(db.doc("shipping_zone_policies/default"));
      if (zonePointerDoc.exists && zonePointerDoc.get("activeRevisionId")) {
        const revId = zonePointerDoc.get("activeRevisionId");
        activeShippingPolicyRevision = revId;
        const revDoc = await tx.get(
          db.doc(`shipping_zone_policies/default/revisions/${revId}`)
        );
        if (revDoc.exists && (revDoc.get("definition") || revDoc.get("definitionJson"))) {
          const revData = revDoc.data();
          const activePolicy = (revData?.definition || (revData?.definitionJson ? JSON.parse(revData.definitionJson) : null)) as ExpressZonePolicyDefinition;

          // Phase 06B-R: Server Address Verification check
          const addressLat = Number(address.get("lat"));
          const addressLng = Number(address.get("lng"));
          const verificationDoc = await tx.get(db.doc(`address_verifications/${addressId}`));
          let resolvedLocationSource = "unverified";
          if (verificationDoc.exists) {
            const vData = verificationDoc.data();
            const tolerance = 0.0001;
            if (
              vData?.userId === uid &&
              vData?.status === "verified" &&
              (!vData?.expiresAt || new Date(vData.expiresAt).getTime() > Date.now()) &&
              Math.abs(Number(vData?.lat) - addressLat) < tolerance &&
              Math.abs(Number(vData?.lng) - addressLng) < tolerance
            ) {
              resolvedLocationSource = vData.verificationSource || "admin_verified";
            }
          }

          if (resolvedLocationSource === "unverified") {
            throw new CheckoutError("ADDRESS_VERIFICATION_REQUIRED", 400);
          }

          const evaluation = evaluateExpressEligibility({
            policy: activePolicy,
            address: {
              lat: addressLat,
              lng: addressLng,
              location_source: resolvedLocationSource,
            },
            basketSubtotalMinor: Math.round(subtotal * 100),
            currentDate: new Date(),
          });

          if (!evaluation.eligible) {
            throw new CheckoutError(evaluation.reasonCode, 400);
          }

          shipping = money(evaluation.feeMinor / 100);
          shippingSnapshot = {
            method: "express",
            zone_id: evaluation.zoneId,
            zoneId: evaluation.zoneId,
            zone_title: evaluation.zoneTitle,
            zoneTitle: evaluation.zoneTitle,
            fee_minor: evaluation.feeMinor,
            feeMinor: evaluation.feeMinor,
            policy_revision: revId,
            eta_description: evaluation.etaDescription || null,
            etaDescription: evaluation.etaDescription || null,
            location_source: resolvedLocationSource,
          };
          evaluatedFromZone = true;
        }
      }
    } catch (e) {
      if (e instanceof CheckoutError) throw e;
    }

    if (!evaluatedFromZone) {
      const e = d.express;
      check(
        e.is_active === true && Number.isFinite(distance) && distance <= e.max_km,
        "DELIVERY",
      );
      shipping =
        Math.round(
          (money(e.base_fee) +
            money(e.flat_tier_fee) +
            Math.max(0, distance - e.flat_tier_km) * money(e.price_per_km)) /
            100,
        ) * 100;
      shippingSnapshot = {
        method: "express",
        zone_id: "legacy_distance",
        fee_minor: shipping,
        distance_km: distance,
      };
    }
  } else {
    shippingSnapshot = {
      method: "shipping",
      fee_minor: shipping,
      is_free: shipping === 0,
    };
  }
  check(Number.isSafeInteger(subtotal + shipping));

  // 05B Versioned Pricing in Shadow Mode (telemetry only, non-intrusive)
  let activePolicyDef: PricingPolicyDefinition = getDefaultPricingPolicy();
  let activePolicyRevisionId: string = "default_baseline";
  try {
    const policyPointerDoc = await tx.get(db.doc("pricing_policies/default"));
    if (policyPointerDoc.exists && policyPointerDoc.get("activeRevisionId")) {
      const revId = policyPointerDoc.get("activeRevisionId");
      const revDoc = await tx.get(
        db.doc(`pricing_policies/default/revisions/${revId}`),
      );
      if (revDoc.exists && revDoc.get("definition")) {
        activePolicyDef = revDoc.get("definition");
        activePolicyRevisionId = revId;
      }
    }
  } catch {
    // If pointer does not exist yet, fallback cleanly
  }

  const pricingLines: CartLineForPricing[] = rows.map((r) => {
    const basePart =
      r.item.breakdown?.find((b: any) => b.type === "base")?.minor ??
      r.item.unit_minor;
    return {
      lineId: r.doc.id,
      productId: r.item.product_id,
      variantId: r.item.variant_id,
      variantDocId: r.item.variant_doc_id,
      color: r.item.color,
      size: r.item.size,
      designType: r.item.design_type,
      basePriceMinor: basePart,
      readyPriceMinor:
        r.item.design_type === "ready" ? r.item.unit_minor : undefined,
      quantity: r.item.quantity,
      selectedPlacementIds: r.item.selected_placement_ids,
      printMethod: r.item.print_method ?? undefined,
      assets: (r.item.breakdown || [])
        .filter((b: any) => b.type === "sticker")
        .map((b: any) => ({
          id: b.id,
          priceMinor: b.minor,
        })),
    };
  });

  const versionedResult = calculateVersionedPrice(pricingLines, activePolicyDef);

  const shadowQuote = {
    policy_revision_id: activePolicyRevisionId,
    engine_03b_subtotal_minor: subtotal,
    engine_05b_subtotal_minor: versionedResult.subtotalMinor,
    diff_minor: versionedResult.subtotalMinor - subtotal,
    line_count: rows.length,
    lines: versionedResult.lines.map((vl, idx) => ({
      line_id: rows[idx].doc.id,
      sku: rows[idx].item.sku,
      engine_03b_unit_minor: rows[idx].item.unit_minor,
      engine_05b_unit_minor: vl.unitMinor,
      engine_03b_line_minor:
        rows[idx].item.unit_minor * rows[idx].item.quantity,
      engine_05b_line_minor: vl.totalMinor,
      diff_minor:
        vl.totalMinor - rows[idx].item.unit_minor * rows[idx].item.quantity,
      applied_rules: vl.appliedRules,
    })),
  };

const DESIGN_APPROVAL_TEXT_VERSION = "2026-03-01-v1";

  const customRows = rows.filter(
    (r) =>
      r.item.design_type === "custom" ||
      Boolean(r.item.canvas_json) ||
      Boolean(r.item.bundle_id),
  );
  const requiresDesignApproval = customRows.length > 0;
  const approvedDesignRefs = customRows.map((r) => ({
    line_id: r.doc.id,
    product_id: r.item.product_id,
    variant_id: r.item.variant_doc_id || r.item.variant_id,
    bundle_id: r.item.bundle_id ?? null,
    piece_id: r.item.bundle_item_id ?? null,
    art_version: r.item.art_version ?? null,
    design_hash: digest([
      r.item.canvas_json ?? null,
      r.item.production_snapshot ?? null,
      r.item.selected_placement_ids ?? null,
      r.item.placement_mode ?? null,
      r.item.color ?? null,
      r.item.size ?? null,
      r.item.quantity ?? 1,
    ]),
  }));
  const designApprovalFingerprint = requiresDesignApproval
    ? digest(approvedDesignRefs)
    : null;

  const summary = {
    schema_version: version,
    currency: "TRY",
    lines: rows.map((r) => ({ id: r.doc.id, ...r.summary })),
    subtotal,
    shipping,
    total: subtotal + shipping,
    price_revision: revision(rules),
    shipping_snapshot: shippingSnapshot,
    shipping_policy_revision: activeShippingPolicyRevision,
    requires_design_approval: requiresDesignApproval,
    design_approval_fingerprint: designApprovalFingerprint,
    design_approval_version: DESIGN_APPROVAL_TEXT_VERSION,
  };
  const fingerprint = digest([
    uid,
    addressId,
    addressRevision,
    method,
    locale,
    summary,
    rows.map((r) => [revision(r.doc), r.versions]),
  ]);
  const deliveryAddress = Object.fromEntries(
    ["label", "full_name", "phone", "full_address", "lat", "lng"]
      .map((k) => [k, address.get(k)])
      .filter(([, v]) => typeof v === "string" || typeof v === "number"),
  );
  return {
    rows,
    stocks,
    summary,
    fingerprint,
    deliveryAddress,
    shadowQuote,
    activePolicyRevisionId,
    requiresDesignApproval,
    designApprovalFingerprint,
    approvedDesignRefs,
  };
}

async function quote(uid: string, body: Data) {
  fields(body, ["address_id", "method", "locale"]);
  const addr = id(body.address_id);
  const { method, locale } = body;
  check(
    ["shipping", "express"].includes(method) &&
      ["ar", "tr", "en"].includes(locale),
    "INVALID",
    400,
  );
  const db = serverDb();
  const address = await db.collection("addresses").doc(addr).get();
  check(address.get("user_id") === uid, "FORBIDDEN", 403);
  let distance = 0;
  if (method === "express") {
    const data = address.data() || {};
    const lat = Number(data.lat);
    const lng = Number(data.lng);
    check(
      Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180,
      "DELIVERY",
    );
    const a = Number(process.env.STORE_ORIGIN_LAT),
      b = Number(process.env.STORE_ORIGIN_LNG);
    if (
      Number.isFinite(a) &&
      Number.isFinite(b) &&
      Math.abs(a) <= 90 &&
      Math.abs(b) <= 180
    ) {
      distance = await getDrivingDistance(a, b, lat, lng).catch(() => 0);
    }
  }
  return db.runTransaction(async (tx) => {
    const {
      rows,
      deliveryAddress,
      summary,
      fingerprint,
      shadowQuote,
      activePolicyRevisionId,
      requiresDesignApproval,
      designApprovalFingerprint,
    } = await prepare(
      tx,
      uid,
      addr,
      method,
      locale,
      distance,
      revision(address),
    );
    const ref = db.collection("checkout_quotes").doc();
    const expires = Date.now() + 5 * 60000;
    tx.create(ref, {
      schema_version: version,
      uid,
      address_id: addr,
      address_revision: revision(address),
      distance,
      method,
      locale,
      fingerprint,
      expires,
      shadow_quote: shadowQuote,
      pricing_policy_revision: activePolicyRevisionId,
      shipping_policy_revision: summary.shipping_policy_revision ?? null,
      shipping_snapshot: summary.shipping_snapshot ?? null,
      requires_design_approval: requiresDesignApproval,
      design_approval_fingerprint: designApprovalFingerprint,
      design_approval_version: summary.design_approval_version,
    });
    const previewSummary = {
      ...summary,
      lines: summary.lines.map((line, index) => {
        const phoneSnapshot = rows[index].phonePreviewSnapshot;
        return phoneSnapshot
          ? { ...line, production_snapshot: JSON.stringify({ phone_case_snapshot: phoneSnapshot }) }
          : line;
      }),
    };
    const responseSummary =
      Buffer.byteLength(JSON.stringify(previewSummary), "utf8") <= 850000
        ? previewSummary
        : {
            ...previewSummary,
            lines: previewSummary.lines.map(({ canvas_json: _cj, ...rest }: any) => rest),
          };
    return {
      ...responseSummary,
      delivery_address: { label: deliveryAddress.label, full_address: deliveryAddress.full_address },
      quote_id: ref.id,
      expires,
    };
  });
}

async function confirm(uid: string, body: Data) {
  fields(body, [
    "quote_id",
    "key",
    "accepted",
    "design_approved",
    "design_approval_fingerprint",
    "design_approval_version",
  ]);
  check(
    body.accepted === true &&
      typeof body.key === "string" &&
      /^[\w-]{16,100}$/.test(body.key),
    "ACCEPT_REQUIRED",
    400,
  );
  const db = serverDb();
  const quoteRef = db.collection("checkout_quotes").doc(id(body.quote_id));
  const replay = db
    .collection("checkout_attempts")
    .doc(digest([uid, body.key]));
  return db.runTransaction(async (tx) => {
    const attempt = await tx.get(replay);
    if (attempt.exists) {
      check(attempt.get("quote_id") === quoteRef.id, "KEY_CONFLICT");
      return { order_id: attempt.get("order_id") };
    }
    const q = (await tx.get(quoteRef)).data();
    check(q?.uid === uid, "FORBIDDEN", 403);
    check(!q.order_id && Date.now() < q.expires, "REFRESH");
    const {
      rows,
      stocks,
      summary,
      fingerprint,
      deliveryAddress,
      activePolicyRevisionId,
      requiresDesignApproval,
      designApprovalFingerprint,
      approvedDesignRefs,
    } = await prepare(
        tx,
        uid,
        q.address_id,
        q.method,
        q.locale,
        q.distance,
        q.address_revision,
      );
    check(fingerprint === q.fingerprint, "REFRESH");
    if (requiresDesignApproval) {
      check(body.design_approved === true, "DESIGN_APPROVAL_REQUIRED", 400);
      check(
        typeof body.design_approval_fingerprint === "string" &&
          body.design_approval_fingerprint === designApprovalFingerprint &&
          q.design_approval_fingerprint === designApprovalFingerprint,
        "DESIGN_APPROVAL_STALE",
        409,
      );
    }
    const counter = db.doc("counters/orders");
    const old = (await tx.get(counter)).data();
    const currentVal =
      typeof old?.current_value === "number"
        ? old.current_value
        : typeof old?.next_number === "number"
          ? old.next_number - 1
          : undefined;
    const number = currentVal !== undefined ? currentVal + 1 : 1000;
    check(Number.isSafeInteger(number) && number >= 1000);
    const order = db.collection("orders").doc();
    const bundleSummaryMap = new Map<
      string,
      {
        bundle_id: string;
        bundle_title: string | null;
        bundle_template_id: string | null;
        memberKeys: Set<string>;
        piece_count: number;
        total_quantity: number;
        subtotal_minor: number;
      }
    >();
    for (const r of rows) {
      const bId = r.item.bundle_id;
      if (!bId) continue;
      const memberKey =
        r.item.bundle_member_id || r.item.bundle_item_id || r.doc.id;
      const existing = bundleSummaryMap.get(bId);
      if (existing) {
        existing.memberKeys.add(memberKey);
        existing.piece_count += 1;
        existing.total_quantity += r.item.quantity;
        existing.subtotal_minor += r.item.unit_minor * r.item.quantity;
        if (!existing.bundle_title && r.item.bundle_title) {
          existing.bundle_title = r.item.bundle_title;
        }
        if (!existing.bundle_template_id && r.item.bundle_template_id) {
          existing.bundle_template_id = r.item.bundle_template_id;
        }
      } else {
        bundleSummaryMap.set(bId, {
          bundle_id: bId,
          bundle_title: r.item.bundle_title ?? null,
          bundle_template_id: r.item.bundle_template_id ?? null,
          memberKeys: new Set([memberKey]),
          piece_count: 1,
          total_quantity: r.item.quantity,
          subtotal_minor: r.item.unit_minor * r.item.quantity,
        });
      }
    }
    const matchingBundlesSummary = Array.from(bundleSummaryMap.values()).map(
      (entry) => ({
        bundle_id: entry.bundle_id,
        bundle_title: entry.bundle_title,
        bundle_template_id: entry.bundle_template_id,
        member_count: entry.memberKeys.size,
        piece_count: entry.piece_count,
        total_quantity: entry.total_quantity,
        subtotal_minor: entry.subtotal_minor,
      }),
    );
    tx.create(order, {
      schema_version: version,
      user_id: uid,
      order_number: "ORD-" + number,
      status: "pending",
      payment_method: "cod",
      payment_status: "pending_cod",
      created_at: FieldValue.serverTimestamp(),
      address_id: q.address_id,
      address_snapshot: deliveryAddress,
      delivery_method: q.method,
      locale: q.locale,
      subtotal: summary.subtotal / 100,
      total: summary.total / 100,
      delivery_fee: summary.shipping / 100,
      currency: "TRY",
      subtotal_minor: summary.subtotal,
      total_minor: summary.total,
      delivery_minor: summary.shipping,
      quote_id: quoteRef.id,
      price_revision: summary.price_revision,
      pricing_policy_revision:
        q.pricing_policy_revision ?? activePolicyRevisionId ?? null,
      shipping_policy_revision:
        q.shipping_policy_revision ?? summary.shipping_policy_revision ?? null,
      shipping_snapshot:
        q.shipping_snapshot ?? summary.shipping_snapshot ?? null,
      shadow_quote_summary: q.shadow_quote
        ? {
            policy_revision_id: q.shadow_quote.policy_revision_id,
            diff_minor: q.shadow_quote.diff_minor,
          }
        : null,
      ...(matchingBundlesSummary.length
        ? {
            matching_bundles: matchingBundlesSummary,
            has_matching_bundles: true,
          }
        : {}),
      ...(rows.some((r) => Boolean(r.item.admin_test_token))
        ? { is_admin_test_order: true }
        : {}),
      ...(requiresDesignApproval
        ? {
            design_approval: {
              approved: true,
              approved_at: FieldValue.serverTimestamp(),
              approved_at_iso: new Date().toISOString(),
              text_version:
                typeof body.design_approval_version === "string" &&
                body.design_approval_version.trim()
                  ? body.design_approval_version.trim().slice(0, 64)
                  : summary.design_approval_version,
              locale: q.locale,
              fingerprint: designApprovalFingerprint,
              approved_item_count: approvedDesignRefs.length,
              approved_designs: approvedDesignRefs,
            },
          }
        : {}),
    });
    tx.set(counter, { current_value: number }, { merge: true });
    for (const { doc, item } of rows) {
      tx.create(order.collection("items").doc(doc.id), item);
      tx.delete(doc.ref);
    }
    for (const s of Array.from(stocks.values())) {
      const nextStock = s.stock - s.quantity;
      tx.set(
        s.ref,
        {
          stock_revision: FieldValue.increment(1),
          ...(s.mapped ? { sizes: { [s.size]: nextStock } } : {}),
          ...(s.syncTopLevelStock || !s.mapped ? { stock: nextStock } : {}),
        },
        { merge: true },
      );
    }
    tx.create(replay, {
      schema_version: version,
      uid,
      quote_id: quoteRef.id,
      order_id: order.id,
    });
    tx.update(quoteRef, { order_id: order.id });
    tx.create(db.collection("order_notifications").doc(order.id), {
      schema_version: version,
      order_id: order.id,
      status: "pending",
      event: "order_created",
    });
    return { order_id: order.id };
  });
}

export async function checkoutRequest(
  request: Request,
  action: "add" | "quote" | "confirm",
) {
  try {
    const uid = await authorize(request, false, false);
    if (typeof uid === "number")
      return Response.json({ error: "AUTH" }, { status: uid });
    const bytes = await boundedBody(request, 64000).catch(
      (e: { status?: number }) => {
        throw new CheckoutError("INVALID", e.status === 413 ? 413 : 400);
      },
    );
    let input;
    try {
      input = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new CheckoutError("INVALID", 400);
    }
    fields(
      input,
      action === "add"
        ? ["lines"]
        : action === "quote"
          ? ["address_id", "method", "locale"]
          : [
              "quote_id",
              "key",
              "accepted",
              "design_approved",
              "design_approval_fingerprint",
              "design_approval_version",
            ],
    );
    let guestUid;
    if (action === "add" && request.headers.has("X-Upload-Session")) {
      const guest = await serverAuth()
        .verifyIdToken(request.headers.get("X-Upload-Session")!, true)
        .catch(() => null);
      check(guest?.firebase.sign_in_provider === "anonymous", "AUTH", 403);
      guestUid = guest.uid;
    }
    const result =
      action === "add"
        ? await add(uid, input, guestUid)
        : await { quote, confirm }[action](uid, input);
    if ("order_id" in result)
      await dispatchOrderEvent(result.order_id).catch(() => {});
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const diag = e instanceof CheckoutError ? e.diag : undefined;
    if (!(e instanceof CheckoutError)) {
      logServerError(`checkout.${action}`, e);
    }
    return Response.json(
      {
        error: e instanceof CheckoutError ? e.message : "UNAVAILABLE",
        line: e instanceof CheckoutError ? e.line : undefined,
        ...(diag?.checkName ? { checkName: diag.checkName } : {}),
        ...(diag?.faceId ? { faceId: diag.faceId } : {}),
        ...(diag?.placementId ? { placementId: diag.placementId } : {}),
        ...(diag?.memberId ? { memberId: diag.memberId } : {}),
        ...(diag?.memberLabel ? { memberLabel: diag.memberLabel } : {}),
        ...(diag?.pieceId ? { pieceId: diag.pieceId } : {}),
        ...(diag?.productId ? { productId: diag.productId } : {}),
        ...(diag?.productTitle ? { productTitle: diag.productTitle } : {}),
      },
      { status: e instanceof CheckoutError ? e.status : 503 },
    );
  }
}
