import { NextResponse } from "next/server";
import { authorize, serverDb } from "../../../../lib/server/cloudinaryServer";
import {
  digest,
  isPublicMatchingTemplate,
  type MatchingCollectionTemplate,
} from "../../../../lib/matchingCollections";
import {
  studioSchema,
  artFrame,
  allowedProducts,
  permitsPersonalization,
  expandMemberPieces,
  pieceToMemberView,
  countProductPieces,
} from "../../../../lib/matchingStudio";

export async function POST(request: Request) {
  const uid = await authorize(request, false, false);
  if (typeof uid === "number")
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: uid });
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 1800000)
    return NextResponse.json({ error: "DRAFT_TOO_LARGE" }, { status: 413 });
  let input;
  try {
    input = studioSchema.safeParse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "INVALID_DRAFT" }, { status: 400 });
  }
  if (!input.success)
    return NextResponse.json({ error: "INVALID_DRAFT" }, { status: 400 });
  const s = input.data,
    db = serverDb(),
    ref = db.collection("matching_bundle_drafts").doc(s.id);
  const allExpandedPieces = s.members.flatMap((m) => expandMemberPieces(m));
  if (
    allExpandedPieces.length > 30 ||
    new Set(allExpandedPieces.map((e) => e.piece.id)).size !== allExpandedPieces.length
  ) {
    return NextResponse.json({ error: "INVALID_DRAFT" }, { status: 400 });
  }
  try {
    const revision = await db.runTransaction(async (tx) => {
      const ptr = await tx.get(ref),
        previous = ptr.data();
      if (previous && previous.userId !== uid) throw Error("FORBIDDEN");
      if (
        previous &&
        (previous.studioVersion !== 2 ||
          previous.status !== "draft" ||
          previous.templateId !== s.templateId)
      )
        throw Error("BUNDLE_LOCKED");
      if ((previous?.masterRevision ?? 0) !== s.revision)
        throw Error("STALE_MASTER_REVISION");
      if (s.templateId) {
        const tpl = (
          await tx.get(
            db.collection("matching_collection_templates").doc(s.templateId),
          )
        ).data() as MatchingCollectionTemplate | undefined;
        if (!tpl || !isPublicMatchingTemplate(tpl) || tpl.slug !== s.slug)
          throw Error("TEMPLATE_NOT_PUBLISHED");
        if (s.policy && s.policy !== (tpl.designMode || "shared")) throw Error("DESIGN_POLICY");
        for (const m of s.members) {
          const role = tpl.suggestedRoles.find((r) => r.id === m.roleId);
          if (!role) throw Error("ROLE_REQUIRED");
          const pieces = expandMemberPieces(m);
          const targetsToCheck =
            pieces.length > 0
              ? pieces.map(({ piece }) => pieceToMemberView(m, piece))
              : [m];
          for (const target of targetsToCheck) {
            if (
              target.productId &&
              !allowedProducts(tpl, m.roleId)?.includes(target.productId)
            )
              throw Error("ROLE_REQUIRED");
            if (
              target.placementId &&
              role.placements?.length &&
              !role.placements.some(
                (p) =>
                  p.productId === target.productId &&
                  p.face === target.face &&
                  p.placementId === target.placementId,
              )
            )
              throw Error("ROLE_PLACEMENT");
            if (!permitsPersonalization(tpl, target)) throw Error("DESIGN_POLICY");
          }
        }
        for (const role of tpl.suggestedRoles) {
          const rows = s.members.filter((m) => m.roleId === role.id);
          const hasMultiPieceRow = rows.some((m) => m.pieces && m.pieces.length > 1);
          const count = hasMultiPieceRow
            ? rows.length
            : rows.reduce(
                (n, m) =>
                  n +
                  (m.pieces && m.pieces.length === 1
                    ? m.pieces[0].quantity
                    : m.quantity),
                0,
              );
          if (
            count < (role.minQuantity ?? (role.required === false ? 0 : 1)) ||
            count > (role.maxQuantity ?? 1) ||
            (!role.repeatable && rows.length > 1)
          )
            throw Error("ROLE_QUANTITY");
        }
      }
      const masterRef = previous
        ? db.collection("master_designs").doc(previous.masterDesignId)
        : db.collection("master_designs").doc();
      if (previous) {
        const master = await tx.get(masterRef);
        if (
          master.get("userId") !== uid ||
          master.get("revision") !== s.revision ||
          master.get("revisionHash") !== previous.masterRevisionHash
        )
          throw Error("STALE_MASTER_REVISION");
      }
      const before = await tx.get(ref.collection("items")),
        now = new Date().toISOString(),
        next = s.revision + 1;
      const canvasData = {
          version: "5.3.0",
          referenceBounds: artFrame,
          objects: s.layers,
        },
        revisionHash = digest({ canvasData, revision: next });
      tx.set(masterRef, {
        id: masterRef.id,
        userId: uid,
        title: s.title,
        revision: next,
        revisionHash,
        canvasData,
        assets: [],
        studioVersion: 2,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      tx.set(ref, {
        id: s.id,
        userId: uid,
        title: s.title,
        templateId: s.templateId,
        slug: s.slug,
        ...(s.policy && {policy:s.policy}),
        status: "draft",
        studioVersion: 2,
        itemCount: s.members.length,
        pieceCount: countProductPieces(s),
        masterRevision: next,
        masterRevisionHash: revisionHash,
        masterDesignId: masterRef.id,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      const keep = new Set(s.members.map((m) => m.id));
      for (const d of before.docs) if (!keep.has(d.id)) tx.delete(d.ref);
      s.members.forEach((m, index) =>
        tx.set(ref.collection("items").doc(m.id), {
          ...m,
          bundleId: s.id,
          studioVersion: 2,
          index,
        }),
      );
      return next;
    });
    return NextResponse.json({ id: s.id, revision });
  } catch (e) {
    const error = e instanceof Error ? e.message : "SAVE_FAILED";
    return NextResponse.json(
      { error },
      { status: error === "FORBIDDEN" ? 403 : 409 },
    );
  }
}
