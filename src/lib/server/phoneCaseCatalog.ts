import { serverDb } from "./cloudinaryServer";
import {
  filterPublicPhoneBrands,
  filterPublicPhoneModels,
  PHONE_BRANDS_COLLECTION,
  PHONE_MODELS_COLLECTION,
  type PhoneBrandRecord,
  type PhoneCaseVariantRecord,
  type PhoneModelRecord,
} from "../phoneCase";
import {
  isPhoneCaseCategoryValue,
  type RawPhoneCaseProductInput,
} from "../phoneCaseCatalogProjection";
import { resolveStorageVersion } from "../phoneCaseV2";
import { loadV2CatalogModelsAsVariants, type DocRefLike } from "./phoneCaseV2Reader";

/**
 * Lightweight public Storefront loader for published Phone Case products & catalog.
 * Excludes heavy dynamic geometry masks (`masks`, `exclusions`, `image_geometries`)
 * so hundreds of models can be served cleanly and fast.
 */
export async function fetchPublishedPhoneCaseCatalogData(): Promise<{
  products: RawPhoneCaseProductInput[];
  brands: PhoneBrandRecord[];
  models: PhoneModelRecord[];
}> {
  const db = serverDb();
  const [prodSnap1, prodSnap2, brandsSnap, modelsSnap] = await Promise.all([
    db.collection("products").where("category_id", "==", "phone_cases").get(),
    db.collection("products").where("category", "==", "phone_cases").get(),
    db.collection(PHONE_BRANDS_COLLECTION).get(),
    db.collection(PHONE_MODELS_COLLECTION).get(),
  ]);

  const brands = filterPublicPhoneBrands(
    brandsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        name_ar: String(d.name_ar || d.name_en || d.name_tr || doc.id),
        name_tr: String(d.name_tr || d.name_en || d.name_ar || doc.id),
        name_en: String(d.name_en || d.name_tr || d.name_ar || doc.id),
        ...(typeof d.logoUrl === "string" && d.logoUrl ? { logoUrl: d.logoUrl } : {}),
        isActive: d.isActive !== false,
        archived: d.archived === true,
        sortOrder: Number(d.sortOrder ?? 0),
      };
    }),
  );

  const activeBrandSet = new Set(brands.map((b) => b.id));
  const models = filterPublicPhoneModels(
    modelsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        brandId: String(d.brandId || ""),
        name_ar: String(d.name_ar || d.name_en || d.name_tr || doc.id),
        name_tr: String(d.name_tr || d.name_en || d.name_ar || doc.id),
        name_en: String(d.name_en || d.name_tr || d.name_ar || doc.id),
        ...(typeof d.referenceImageUrl === "string" && d.referenceImageUrl
          ? { referenceImageUrl: d.referenceImageUrl }
          : {}),
        isActive: d.isActive !== false,
        archived: d.archived === true,
        sortOrder: Number(d.sortOrder ?? 0),
      };
    }),
  ).filter((m) => activeBrandSet.has(m.brandId));

  const docMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  prodSnap1.docs.forEach((d) => docMap.set(d.id, d));
  prodSnap2.docs.forEach((d) => docMap.set(d.id, d));

  const activeDocs = Array.from(docMap.values()).filter((d) => {
    const data = d.data() || {};
    if (data.is_active === false || data.isActive === false) return false;
    return isPhoneCaseCategoryValue(data.category_id) || isPhoneCaseCategoryValue(data.category);
  });

  const activeBrandIds = new Set(brands.map((b) => b.id));
  const activeModelIds = new Set(models.map((m) => m.id));

  const products: RawPhoneCaseProductInput[] = await Promise.all(
    activeDocs.map(async (prodDoc) => {
      const data = prodDoc.data() || {};
      const storageVersion = resolveStorageVersion(data);
      let variants: PhoneCaseVariantRecord[] = [];

      if (storageVersion === 2) {
        variants = await loadV2CatalogModelsAsVariants({
          productRef: prodDoc.ref as unknown as DocRefLike,
          activeBrandIds,
          activeModelIds,
        });
      } else {
        const varSnap = await prodDoc.ref.collection("variants").get();
        variants = varSnap.docs.map((vd) => {
          const v = vd.data() || {};
          return {
            id: vd.id,
            brandId: String(v.brandId || ""),
            modelId: String(v.modelId || ""),
            caseType: v.caseType,
            material: v.material,
            hex: String(v.hex || v.color || "#000000"),
            colorName_ar: v.colorName_ar,
            colorName_tr: v.colorName_tr,
            colorName_en: v.colorName_en,
            price: v.price ?? null,
            sizes: v.sizes,
            stock: v.stock,
            isActive: v.isActive !== false,
            readyImageUrl: v.readyImageUrl,
            blankImageUrl: v.blankImageUrl,
            image_front: v.image_front,
            image_back: v.image_back,
            galleryImageUrls: Array.isArray(v.galleryImageUrls) ? v.galleryImageUrls : undefined,
            printMaskId: v.printMaskId,
          };
        });
      }

      const meta = data.phone_case_meta || data.customization_config?.phone_case_meta || {};

      // Strip masks/geometries/canvas blobs from raw images when projecting cards
      const compactImages = Array.isArray(data.images)
        ? data.images
            .filter((img: any) => img && img.url)
            .map((img: any) => ({
              url: img.url,
              type: img.type,
              face: img.face,
              colorHex: img.colorHex,
              variantKey: img.variantKey,
              brandId: img.brandId,
              modelId: img.modelId,
              galleryExtra: img.galleryExtra === true,
            }))
        : [];

      const createdAt =
        data.created_at?.toDate
          ? data.created_at.toDate().toISOString()
          : data.created_at || new Date(0).toISOString();

      return {
        id: prodDoc.id,
        category: data.category,
        category_id: data.category_id,
        is_active: data.is_active !== false,
        is_customizable: data.is_customizable !== false,
        name_ar: data.name_ar || "",
        name_tr: data.name_tr || "",
        name_en: data.name_en || "",
        base_price: Number(data.base_price ?? 0),
        badge: data.badge,
        sales_count: Number(data.sales_count ?? 0),
        created_at: createdAt,
        ready_design_id: data.ready_design_id,
        linked_ready_designs: Array.isArray(data.linked_ready_designs)
          ? data.linked_ready_designs
          : undefined,
        images: compactImages,
        phone_case_meta: {
          catalogDisplayMode: meta.catalogDisplayMode,
          featuredModelIds: Array.isArray(meta.featuredModelIds) ? meta.featuredModelIds : undefined,
          caseType: meta.caseType,
          material: meta.material,
          selectionMode: meta.selectionMode,
        },
        variants,
      };
    }),
  );

  return { products, brands, models };
}
