import { NextResponse } from "next/server";
import { authorize, serverDb } from "../../../../lib/server/cloudinaryServer";
import { verifyDraftPreviewToken } from "../../../../lib/server/draftPreviewAuth";
import { resolveStorageVersion } from "../../../../lib/phoneCaseV2";
import {
  loadPhoneCaseProductForStore,
  type StoreReaderDbLike,
} from "../../../../lib/server/phoneCaseV2Reader";

export const dynamic = "force-dynamic";

/**
 * Server-authorized draft product preview endpoint for Store.
 * Never grants access on `productId` or `preview=true` alone.
 * Requires EITHER:
 * - Verified signed `previewToken` issued by Admin + live `admins/{uid}` check in Firestore, OR
 * - Valid Admin Firebase ID Token (`Authorization: Bearer <token>`) with `admins/{uid}` role.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const productId = (url.searchParams.get("productId") || "").trim();
    const previewToken = (url.searchParams.get("previewToken") || "").trim();

    if (!productId || !/^[\w-]{1,120}$/.test(productId)) {
      return NextResponse.json({ error: "invalid_product_id" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const db = serverDb();
    let verifiedAdminUid = "";

    // Option 1: Direct Admin Bearer authentication
    const authHeader = request.headers.get("authorization") || "";
    if (/^Bearer\s+/i.test(authHeader)) {
      const authResult = await authorize(request, true, false);
      if (typeof authResult === "string") {
        verifiedAdminUid = authResult;
      } else if (authResult === 503) {
        return NextResponse.json({ error: "auth_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }

    // Option 2: Signed Admin previewToken + live admin membership verification
    let verifiedTestMode = false;
    if (!verifiedAdminUid && previewToken) {
      const tokenCheck = verifyDraftPreviewToken(previewToken, productId);
      if (tokenCheck.valid) {
        const adminDoc = await db.doc(`admins/${tokenCheck.payload.uid}`).get();
        const role = adminDoc.exists ? adminDoc.get("role") : null;
        if (role === "admin" || role === "superadmin") {
          verifiedAdminUid = tokenCheck.payload.uid;
          verifiedTestMode = tokenCheck.payload.testMode === true;
        }
      }
    }

    if (!verifiedAdminUid) {
      return NextResponse.json(
        { error: "admin_preview_unauthorized" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const prodDoc = await db.doc(`products/${productId}`).get();
    if (!prodDoc.exists) {
      return NextResponse.json({ error: "product_not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const rawProdData = prodDoc.data() || {};
    if (resolveStorageVersion(rawProdData) === 2) {
      const loaded = await loadPhoneCaseProductForStore({
        db: db as unknown as StoreReaderDbLike,
        productId,
        includeNonPublished: true,
      });
      return NextResponse.json(
        {
          isDraftPreview: !verifiedTestMode,
          isAdminTestCheckout: verifiedTestMode,
          authorizedAdminUid: verifiedAdminUid,
          storageVersion: 2,
          product: loaded.product || { id: prodDoc.id, ...rawProdData },
          variants: loaded.variants,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const variantsSnap = await db.collection(`products/${productId}/variants`).get();
    const variants = variantsSnap.docs.map((v: any) => ({ id: v.id, ...v.data() }));

    return NextResponse.json(
      {
        isDraftPreview: !verifiedTestMode,
        isAdminTestCheckout: verifiedTestMode,
        authorizedAdminUid: verifiedAdminUid,
        storageVersion: 1,
        product: { id: prodDoc.id, ...rawProdData },
        variants,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "draft_preview_failed";
    console.error("[Store /api/products/draft-preview] Error:", message);
    return NextResponse.json(
      { error: "draft_preview_failed" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
