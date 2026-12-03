import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/server/cloudinaryServer";
import {
  filterPublicPhoneBrands,
  filterPublicPhoneModels,
  PHONE_BRANDS_COLLECTION,
  PHONE_MODELS_COLLECTION,
  type PhoneBrandRecord,
  type PhoneModelRecord,
} from "@/lib/phoneCase";
import {
  loadPhoneCaseProductForStore,
  type StoreReaderDbLike,
} from "@/lib/server/phoneCaseV2Reader";

export const dynamic = "force-dynamic";

/**
 * Public read-only hydrated phone case endpoint for V1 and V2 products.
 * Strictly returns published variants and approved calibration geometry only.
 * Unpublished drafts must use `/api/products/draft-preview` with Admin authorization.
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const productId = (sp.get("productId") || "").trim();
    const variantId = (sp.get("variantId") || "").trim() || undefined;

    if (!productId || !/^[\w-]{1,120}$/.test(productId)) {
      return NextResponse.json({ error: "invalid_product_id" }, { status: 400 });
    }

    const db = serverDb();
    const [loaded, brandsSnap, modelsSnap] = await Promise.all([
      loadPhoneCaseProductForStore({
        db: db as unknown as StoreReaderDbLike,
        productId,
        includeNonPublished: false,
        variantId,
      }),
      db.collection(PHONE_BRANDS_COLLECTION).get(),
      db.collection(PHONE_MODELS_COLLECTION).get(),
    ]);

    if (!loaded.product) {
      return NextResponse.json({ error: "product_not_found" }, { status: 404 });
    }

    if (loaded.product.is_active === false || loaded.product.isActive === false) {
      return NextResponse.json({ error: "product_unpublished" }, { status: 403 });
    }

    const brands: PhoneBrandRecord[] = filterPublicPhoneBrands(
      brandsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
    );
    const activeBrandIds = new Set(brands.map((b) => b.id));
    const models: PhoneModelRecord[] = filterPublicPhoneModels(
      modelsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
    ).filter((m) => activeBrandIds.has(m.brandId));
    const activeModelIds = new Set(models.map((m) => m.id));

    const publicVariants = loaded.variants.filter(
      (v) => activeBrandIds.has(v.brandId) && activeModelIds.has(v.modelId),
    );

    return NextResponse.json(
      {
        storageVersion: loaded.storageVersion,
        product: loaded.product,
        variants: publicVariants,
        calibrationsCount: Object.keys(loaded.calibrationsById).length,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "FAILED_TO_LOAD_VARIANT_GEOMETRY";
    console.error("[Store /api/phone-cases/variant-geometry] Error:", message);
    return NextResponse.json(
      { error: "variant_geometry_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
