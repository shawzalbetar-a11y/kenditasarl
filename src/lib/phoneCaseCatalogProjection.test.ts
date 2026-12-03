import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildPhoneCaseDetailHref,
  buildPhoneCaseStudioHref,
  extractPhoneCaseFilterOptions,
  filterAndSortPhoneCaseCards,
  projectPhoneCaseCatalogCards,
  selectFeaturedPhoneCaseCards,
  type RawPhoneCaseProductInput,
} from "./phoneCaseCatalogProjection";
import { resolvePhoneCaseVariantSelection, type PhoneBrandRecord, type PhoneModelRecord } from "./phoneCase";
import { getPlacementById, resolvePlacementDisplayDimensions } from "./printPlacementConfig";

const BRANDS: PhoneBrandRecord[] = [
  { id: "apple_iphone_f47831ee", name_ar: "Apple iPhone", name_tr: "Apple iPhone", name_en: "Apple iPhone", isActive: true, archived: false, sortOrder: 0 },
  { id: "samsung_02a68bcc", name_ar: "Samsung", name_tr: "Samsung", name_en: "Samsung", isActive: true, archived: false, sortOrder: 1 },
  { id: "disabled_brand", name_ar: "Disabled", name_tr: "Disabled", name_en: "Disabled", isActive: false, archived: false, sortOrder: 2 },
];

const MODELS: PhoneModelRecord[] = [
  { id: "apple_iphone_16_pro_1efb41cf", brandId: "apple_iphone_f47831ee", name_ar: "Apple iPhone 16 Pro", name_tr: "Apple iPhone 16 Pro", name_en: "Apple iPhone 16 Pro", isActive: true, archived: false, sortOrder: 0 },
  { id: "apple_iphone_16_6b034927", brandId: "apple_iphone_f47831ee", name_ar: "Apple iPhone 16", name_tr: "Apple iPhone 16", name_en: "Apple iPhone 16", isActive: true, archived: false, sortOrder: 1 },
  { id: "apple_iphone_16_pro_max_80a50237", brandId: "apple_iphone_f47831ee", name_ar: "Apple iPhone 16 Pro Max", name_tr: "Apple iPhone 16 Pro Max", name_en: "Apple iPhone 16 Pro Max", isActive: true, archived: false, sortOrder: 2 },
  { id: "samsung_no_product", brandId: "samsung_02a68bcc", name_ar: "Galaxy S24", name_tr: "Galaxy S24", name_en: "Galaxy S24", isActive: true, archived: false, sortOrder: 3 },
  { id: "disabled_model", brandId: "apple_iphone_f47831ee", name_ar: "Hidden Model", name_tr: "Hidden Model", name_en: "Hidden Model", isActive: false, archived: false, sortOrder: 4 },
];

function makeLive4VariantProduct(overrides?: Partial<RawPhoneCaseProductInput>): RawPhoneCaseProductInput {
  return {
    id: "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
    category: "phone_cases",
    category_id: "phone_cases",
    is_active: true,
    is_customizable: true,
    name_ar: "كفر صلب مخصص",
    name_tr: "Özel Sert Kılıf",
    name_en: "Custom Hard Case",
    base_price: 199,
    created_at: "2026-11-26T10:00:00.000Z",
    phone_case_meta: {
      selectionMode: "multi_model",
      caseType: "hard_2d_sublimation",
      material: "polycarbonate_alu_plate",
    },
    images: [
      { id: "img_16pro_blk_r", type: "ready", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_pro_1efb41cf", variantKey: "apple_iphone_16_pro_1efb41cf::#000000", url: "https://cdn.example/16pro_blk_ready.jpg" },
      { id: "img_16pro_blk_b", type: "blank", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_pro_1efb41cf", variantKey: "apple_iphone_16_pro_1efb41cf::#000000", url: "https://cdn.example/16pro_blk_blank.jpg", printArea: { physicalWidthCm: 7.5, physicalHeightCm: 16.12 } },
      { id: "img_16pro_wht_r", type: "ready", face: "front", colorHex: "#ffffff", modelId: "apple_iphone_16_pro_1efb41cf", variantKey: "apple_iphone_16_pro_1efb41cf::#ffffff", url: "https://cdn.example/16pro_wht_ready.jpg" },
      { id: "img_16pro_wht_b", type: "blank", face: "front", colorHex: "#ffffff", modelId: "apple_iphone_16_pro_1efb41cf", variantKey: "apple_iphone_16_pro_1efb41cf::#ffffff", url: "https://cdn.example/16pro_wht_blank.jpg", printArea: { physicalWidthCm: 7.5, physicalHeightCm: 15.47 } },
      { id: "img_16_blk_r", type: "ready", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_6b034927", variantKey: "apple_iphone_16_6b034927::#000000", url: "https://cdn.example/16_blk_ready.jpg" },
      { id: "img_16_blk_b", type: "blank", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_6b034927", variantKey: "apple_iphone_16_6b034927::#000000", url: "https://cdn.example/16_blk_blank.jpg", printArea: { physicalWidthCm: 7.5, physicalHeightCm: 15.67 } },
      { id: "img_16pm_blk_r", type: "ready", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_pro_max_80a50237", variantKey: "apple_iphone_16_pro_max_80a50237::#000000", url: "https://cdn.example/16pm_blk_ready.jpg" },
      { id: "img_16pm_blk_b", type: "blank", face: "front", colorHex: "#000000", modelId: "apple_iphone_16_pro_max_80a50237", variantKey: "apple_iphone_16_pro_max_80a50237::#000000", url: "https://cdn.example/16pm_blk_blank.jpg", printArea: { physicalWidthCm: 7.5, physicalHeightCm: 16.11 } },
    ],
    variants: [
      { id: "ddeb8b4e-161a-479d-b106-0170f5b734b9", brandId: "apple_iphone_f47831ee", modelId: "apple_iphone_16_pro_1efb41cf", hex: "#000000", colorName_ar: "أسود", colorName_tr: "Siyah", colorName_en: "Black", sizes: { Standard: 10 }, isActive: true, readyImageUrl: "https://cdn.example/16pro_blk_ready.jpg", blankImageUrl: "https://cdn.example/16pro_blk_blank.jpg" },
      { id: "a7000f9d-141e-43c3-b8c6-bd1e49cf40ca", brandId: "apple_iphone_f47831ee", modelId: "apple_iphone_16_pro_1efb41cf", hex: "#ffffff", colorName_ar: "أبيض", colorName_tr: "Beyaz", colorName_en: "White", price: 229, sizes: { Standard: 5 }, isActive: true, readyImageUrl: "https://cdn.example/16pro_wht_ready.jpg", blankImageUrl: "https://cdn.example/16pro_wht_blank.jpg" },
      { id: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb", brandId: "apple_iphone_f47831ee", modelId: "apple_iphone_16_6b034927", hex: "#000000", colorName_ar: "أسود", colorName_tr: "Siyah", colorName_en: "Black", sizes: { Standard: 10 }, isActive: true, readyImageUrl: "https://cdn.example/16_blk_ready.jpg", blankImageUrl: "https://cdn.example/16_blk_blank.jpg" },
      { id: "bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c", brandId: "apple_iphone_f47831ee", modelId: "apple_iphone_16_pro_max_80a50237", hex: "#000000", colorName_ar: "أسود", colorName_tr: "Siyah", colorName_en: "Black", price: 249, sizes: { Standard: 0 }, isActive: true, readyImageUrl: "https://cdn.example/16pm_blk_ready.jpg", blankImageUrl: "https://cdn.example/16pm_blk_blank.jpg" },
      { id: "hidden-var", brandId: "apple_iphone_f47831ee", modelId: "disabled_model", hex: "#000000", colorName_ar: "أسود", sizes: { Standard: 5 }, isActive: true, readyImageUrl: "https://cdn.example/hidden.jpg", blankImageUrl: "https://cdn.example/hidden.jpg" },
    ],
    ...overrides,
  };
}

test("CASE-06 Tasks 2 & 5: Default model projection creates 3 independent model cards, groups iPhone 16 Pro colors, isolates Ready/Blank & prices/stock", () => {
  const prod = makeLive4VariantProduct();
  const cardsAll = projectPhoneCaseCatalogCards({ products: [prod], brands: BRANDS, models: MODELS, mode: "all" });
  assert.equal(cardsAll.length, 3, "Expected 3 model cards: iPhone 16 Pro, iPhone 16, iPhone 16 Pro Max");

  const card16Pro = cardsAll.find((c) => c.modelId === "apple_iphone_16_pro_1efb41cf")!;
  const card16 = cardsAll.find((c) => c.modelId === "apple_iphone_16_6b034927")!;
  const card16ProMax = cardsAll.find((c) => c.modelId === "apple_iphone_16_pro_max_80a50237")!;

  assert.equal(card16Pro.colors.length, 2, "iPhone 16 Pro must group Black + White");
  assert.deepEqual(card16Pro.colors.map((c) => c.hex), ["#000000", "#ffffff"]);
  assert.equal(card16Pro.colors[0].price, 199);
  assert.equal(card16Pro.colors[1].price, 229);

  assert.equal(card16.colors.length, 1, "iPhone 16 must NOT show White");
  assert.equal(card16.colors[0].hex, "#000000");

  assert.equal(card16ProMax.colors.length, 1, "iPhone 16 Pro Max must NOT show White");
  assert.equal(card16ProMax.totalStock, 0);
  assert.equal(card16ProMax.minPrice, 249);

  // Ready mode uses strictly readyImageUrl; Blank mode uses strictly blankImageUrl
  const readyCards = projectPhoneCaseCatalogCards({ products: [prod], brands: BRANDS, models: MODELS, mode: "ready" });
  const blankCards = projectPhoneCaseCatalogCards({ products: [prod], brands: BRANDS, models: MODELS, mode: "blank" });
  assert.equal(readyCards.length, 3);
  assert.equal(blankCards.length, 3);
  assert.equal(readyCards[0].colors[0].imageUrlForMode.includes("ready"), true);
  assert.equal(blankCards[0].colors[0].imageUrlForMode.includes("blank"), true);

  // Disabled model/variant and unpublished products NEVER leak into catalog or filters
  const draftProd = makeLive4VariantProduct({ id: "draft_prod", is_active: false });
  const withDraft = projectPhoneCaseCatalogCards({ products: [prod, draftProd], brands: BRANDS, models: MODELS });
  assert.equal(withDraft.length, 3);
  const filterOpts = extractPhoneCaseFilterOptions(withDraft);
  assert.equal(filterOpts.brands.length, 1, "Samsung has no published cases so must not appear in published filters");
  assert.equal(filterOpts.models.some((m) => m.id === "disabled_model"), false);
});

test("CASE-06 Tasks 3 & 8: Display mode override (product/variant) & Featured homepage model selection + no cross-product merging", () => {
  const prodA = makeLive4VariantProduct();
  const prodB = makeLive4VariantProduct({
    id: "other_tpu_product",
    phone_case_meta: { caseType: "tpu_silicone", material: "tpu_soft", catalogDisplayMode: "model" },
    variants: [
      { id: "var_tpu_16pro", brandId: "apple_iphone_f47831ee", modelId: "apple_iphone_16_pro_1efb41cf", hex: "#000000", sizes: { Standard: 4 }, isActive: true, readyImageUrl: "https://cdn.example/tpu.jpg", blankImageUrl: "https://cdn.example/tpu_b.jpg" },
    ],
  });

  const combined = projectPhoneCaseCatalogCards({ products: [prodA, prodB], brands: BRANDS, models: MODELS });
  assert.equal(combined.filter((c) => c.modelId === "apple_iphone_16_pro_1efb41cf").length, 2, "Different product/material must stay separate");

  const variantMode = projectPhoneCaseCatalogCards({ products: [prodA], brands: BRANDS, models: MODELS, overrideDisplayMode: "variant" });
  assert.equal(variantMode.length, 4, "Variant mode produces 4 cards for 4 variants");

  const productMode = projectPhoneCaseCatalogCards({ products: [prodA], brands: BRANDS, models: MODELS, overrideDisplayMode: "product" });
  assert.equal(productMode.length, 1, "Product mode produces 1 card");

  const featuredExplicit = selectFeaturedPhoneCaseCards(
    [makeLive4VariantProduct({ phone_case_meta: { featuredModelIds: ["apple_iphone_16_pro_1efb41cf"] } })],
    BRANDS,
    MODELS,
  );
  assert.equal(featuredExplicit.length, 1);
  assert.equal(featuredExplicit[0].modelId, "apple_iphone_16_pro_1efb41cf");
});

test("CASE-06 Tasks 4, 6 & 9: Search, filters, URL navigation params, and Studio calibration dimension consistency per model", () => {
  const prod = makeLive4VariantProduct();
  const cards = projectPhoneCaseCatalogCards({ products: [prod], brands: BRANDS, models: MODELS });
  const searchRes = filterAndSortPhoneCaseCards(cards, { search: "Pro Max" });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].modelId, "apple_iphone_16_pro_max_80a50237");

  const inStockRes = filterAndSortPhoneCaseCards(cards, { inStockOnly: true });
  assert.equal(inStockRes.length, 2, "Out of stock iPhone 16 Pro Max filtered out");

  const detailHref = buildPhoneCaseDetailHref({
    productId: prod.id,
    brandId: "apple_iphone_f47831ee",
    modelId: "apple_iphone_16_6b034927",
    variantId: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb",
    colorHex: "#000000",
    mode: "blank",
  });
  assert.ok(detailHref.includes("modelId=apple_iphone_16_6b034927"));
  assert.ok(detailHref.includes("variantId=6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb"));
  assert.ok(detailHref.includes("type=blank"));

  const studioHref = buildPhoneCaseStudioHref({
    productId: prod.id,
    brandId: "apple_iphone_f47831ee",
    modelId: "apple_iphone_16_6b034927",
    variantId: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb",
    colorHex: "#000000",
  });
  assert.ok(studioHref.includes("/design-studio/c593db2e-c7db-4f72-8b99-7811b0e0a11c?"));

  // Selection persistence by URL params & color switch fallback
  const selExact = resolvePhoneCaseVariantSelection({
    brands: BRANDS,
    models: MODELS,
    variants: prod.variants,
    requestedVariantId: "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb",
  });
  assert.equal(selExact.selectedModelId, "apple_iphone_16_6b034927");

  // Switching from White iPhone 16 Pro to iPhone 16 falls back cleanly to iPhone 16's Black variant
  const selSwitch = resolvePhoneCaseVariantSelection({
    brands: BRANDS,
    models: MODELS,
    variants: prod.variants,
    requestedBrandId: "apple_iphone_f47831ee",
    requestedModelId: "apple_iphone_16_6b034927",
    requestedColor: "#ffffff",
  });
  assert.equal(selSwitch.selectedVariant?.id, "6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb");
  assert.equal(selSwitch.selectedVariant?.hex, "#000000");

  // Task 9: Display dimensions MUST follow selected variantKey/modelId, NEVER first #000000 blank image!
  const spec = getPlacementById("phone_full_back", "phone_case")!;
  const dim16ProBlack = resolvePlacementDisplayDimensions(spec, undefined, prod.images, "#000000", "apple_iphone_16_pro_1efb41cf::#000000", "apple_iphone_16_pro_1efb41cf");
  const dim16Black = resolvePlacementDisplayDimensions(spec, undefined, prod.images, "#000000", "apple_iphone_16_6b034927::#000000", "apple_iphone_16_6b034927");
  const dim16ProMaxBlack = resolvePlacementDisplayDimensions(spec, undefined, prod.images, "#000000", "apple_iphone_16_pro_max_80a50237::#000000", "apple_iphone_16_pro_max_80a50237");
  assert.equal(dim16ProBlack.heightCm, 16.12);
  assert.equal(dim16Black.heightCm, 15.67);
  assert.equal(dim16ProMaxBlack.heightCm, 16.11);
});

test("CASE-06 i18n: AR/EN/TR dictionaries maintain 100% key parity and Phone Case labels", () => {
  const ar = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "ar.json"), "utf8"));
  const en = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  const tr = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "tr.json"), "utf8"));

  assert.equal(ar.Header.phone_cases, "كفرات الهواتف");
  assert.equal(tr.Header.phone_cases, "Telefon Kılıfları");
  assert.equal(en.Header.phone_cases, "Phone Cases");
  assert.equal(ar.ProductPage.phoneCaseBackFace, "ظهر الكفر");
  assert.equal(tr.ProductPage.phoneCaseBackFace, "Arka Yüzey");
  assert.equal(en.ProductPage.phoneCaseBackFace, "Case Back");

  const collectKeys = (obj: any, prefix = ""): string[] =>
    Object.keys(obj)
      .sort()
      .flatMap((k) =>
        obj[k] && typeof obj[k] === "object" && !Array.isArray(obj[k])
          ? collectKeys(obj[k], `${prefix}${k}.`)
          : [`${prefix}${k}`],
      );

  assert.deepEqual(collectKeys(ar), collectKeys(en));
  assert.deepEqual(collectKeys(tr), collectKeys(en));
});
