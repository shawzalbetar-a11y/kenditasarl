import { NextResponse } from "next/server";
import { serverDb } from "../../../lib/server/cloudinaryServer";
import {
  filterPublicPhoneBrands,
  filterPublicPhoneModels,
  PHONE_BRANDS_COLLECTION,
  PHONE_MODELS_COLLECTION,
  type PhoneBrandRecord,
  type PhoneModelRecord,
} from "../../../lib/phoneCase";

export const dynamic = "force-dynamic";

/**
 * Public read-only phone brand & model catalog endpoint for Store.
 * Returns strictly active, unarchived display fields only — never drafts or internal metadata.
 */
export async function GET() {
  try {
    const db = serverDb();
    const [brandsSnap, modelsSnap] = await Promise.all([
      db.collection(PHONE_BRANDS_COLLECTION).get(),
      db.collection(PHONE_MODELS_COLLECTION).get(),
    ]);

    const rawBrands: PhoneBrandRecord[] = brandsSnap.docs.map((doc) => {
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
    });

    const rawModels: PhoneModelRecord[] = modelsSnap.docs.map((doc) => {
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
    });

    const brands = filterPublicPhoneBrands(rawBrands);
    const activeBrandSet = new Set(brands.map((b) => b.id));
    const models = filterPublicPhoneModels(rawModels).filter((m) => activeBrandSet.has(m.brandId));

    return NextResponse.json(
      { brands, models },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "FAILED_TO_LOAD_PHONE_CATALOG";
    console.error("[Store /api/phone-catalog] Error:", message);
    return NextResponse.json(
      { error: "phone_catalog_unavailable", brands: [], models: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
