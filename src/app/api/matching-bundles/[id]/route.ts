import { NextResponse } from "next/server";
import { studioLockReason } from "../../../../lib/matchingStudio";
import { authorize, serverDb } from "../../../../lib/server/cloudinaryServer";
import { logServerError } from "../../../../lib/server/serverErrorLog";
import {
  matchingBundleDraftSchema,
  type MatchingBundleDraft,
} from "../../../../lib/matchingCollections";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const uid = await authorize(request, false, false);
  if (typeof uid === "number") {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: uid });
  }

  try {
    const db = serverDb();
    const bundleRef = db.collection("matching_bundle_drafts").doc(params.id);
    const snap = await bundleRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    const data = snap.data()!;
    if (data.userId !== uid) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    if (new URL(request.url).searchParams.has("lifecycle")) {
      return NextResponse.json({lockReason: studioLockReason(data)}, {headers: {"Cache-Control":"no-store"}});
    }
    const itemsSnap = await bundleRef.collection("items").get();
    const items = itemsSnap.docs.map((d) => d.data());
    let master;
    if(new URL(request.url).searchParams.has('studio')){
      const doc=await db.collection('master_designs').doc(data.masterDesignId).get();
      if(!doc.exists || doc.get('userId')!==uid)return NextResponse.json({error:'FORBIDDEN'},{status:403});
      if(doc.get('revisionHash')!==data.masterRevisionHash || doc.get('revision')!==data.masterRevision)
        return NextResponse.json({error:'STALE_MASTER_REVISION'},{status:409});
      master=doc.data();
    }

    return NextResponse.json({
      ...(master?{master}:{}),bundle: {
        id: snap.id,
        ...data,
        items: items.length > 0 ? items : (data.items || []),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: any) {
    logServerError("GET /api/matching-bundles/[id]", err);
    return NextResponse.json(
      { error: err.message || "Failed to load bundle" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  const uid = await authorize(request, false, false);
  if (typeof uid === "number") {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: uid });
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    }
    if (body.userId && body.userId !== uid) {
      return NextResponse.json({ error: "FORBIDDEN", message: "User ID mismatch" }, { status: 403 });
    }
    const db = serverDb();
    const bundleRef = db.collection("matching_bundle_drafts").doc(params.id);
    const snap = await bundleRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    if (snap.data()?.userId !== uid) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const now = new Date().toISOString();
    const parsed = matchingBundleDraftSchema.safeParse({
      id: params.id,
      userId: uid,
      title: body.title || snap.data()?.title,
      occasion: body.occasion || snap.data()?.occasion,
      templateId: body.templateId || snap.data()?.templateId,
      masterDesignId: body.masterDesignId || snap.data()?.masterDesignId,
      masterRevision: body.masterRevision || snap.data()?.masterRevision || 1,
      masterRevisionHash:
        body.masterRevisionHash || snap.data()?.masterRevisionHash,
      status: "draft",
      items: Array.isArray(body.items)?body.items.map((item:any)=>({...item,bundleId:params.id})):[],
      createdAt: snap.data()?.createdAt || now,
      updatedAt: now,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_BUNDLE_DRAFT", details: parsed.error.issues },
        { status: 400 }
      );
    }

    await db.runTransaction(async (tx) => {
      const current=await tx.get(bundleRef);
      if(current.exists && (current.get('studioVersion')===2 || current.get('userId')!==uid || !['draft','ready'].includes(current.get('status')))) throw Error('BUNDLE_LOCKED');
      const master=await tx.get(db.collection('master_designs').doc(parsed.data.masterDesignId));
      if(!master.exists || master.get('userId')!==uid) throw Error('FORBIDDEN');
      if(master.get('revision')!==parsed.data.masterRevision || master.get('revisionHash')!==parsed.data.masterRevisionHash) throw Error('STALE_MASTER_REVISION');
      const oldItems=await tx.get(bundleRef.collection('items'));
      const nextIds=new Set(parsed.data.items.map(i=>i.id));
      if(nextIds.size!==parsed.data.items.length) throw Error('DUPLICATE_ITEM');
      for(const doc of oldItems.docs)if(!nextIds.has(doc.id))tx.delete(doc.ref);

      tx.set(bundleRef, {
        id: parsed.data.id,
        userId: parsed.data.userId,
        title: parsed.data.title,
        occasion: parsed.data.occasion,
        templateId: parsed.data.templateId || null,
        masterDesignId: parsed.data.masterDesignId,
        masterRevision: parsed.data.masterRevision,
        masterRevisionHash: parsed.data.masterRevisionHash,
        status: parsed.data.status,
        itemCount: parsed.data.items.length,
        createdAt: parsed.data.createdAt,
        updatedAt: parsed.data.updatedAt,
      });

      // Update items
      for (const item of parsed.data.items) {
        const itemRef = bundleRef.collection("items").doc(item.id);
        tx.set(itemRef, item);
      }
    });

    return NextResponse.json({ bundle: parsed.data }, { status: 200 });
  } catch (err: any) {
    logServerError("PUT /api/matching-bundles/[id]", err);
    return NextResponse.json(
      { error: err.message || "Failed to update bundle" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const uid = await authorize(request, false, false);
  if (typeof uid === "number") {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: uid });
  }

  try {
    const db = serverDb();
    const bundleRef = db.collection("matching_bundle_drafts").doc(params.id);
    const snap = await bundleRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    if (snap.data()?.userId !== uid) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    await db.runTransaction(async tx=>{
      const current=await tx.get(bundleRef);
      if(current.get('userId')!==uid || !['draft','ready'].includes(current.get('status')))throw Error('BUNDLE_LOCKED');
      const items=await tx.get(bundleRef.collection('items'));
      for(const item of items.docs)tx.delete(item.ref);
      tx.delete(bundleRef);
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    logServerError("DELETE /api/matching-bundles/[id]", err);
    return NextResponse.json(
      { error: err.message || "Failed to delete bundle" },
      { status: 500 }
    );
  }
}
