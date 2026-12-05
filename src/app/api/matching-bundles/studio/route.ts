import { NextResponse } from "next/server";
import { authorize, serverDb } from "../../../../lib/server/cloudinaryServer";
import { logServerError } from "../../../../lib/server/serverErrorLog";
import {
  digest,
  isPublicMatchingTemplate,
  type MatchingCollectionTemplate,
} from "../../../../lib/matchingCollections";
import {
  studioSchema, studioCopySchema, studioLockReason, workspaceFromAccount,
  artFrame,
  allowedProducts,
  permitsPersonalization,
  expandMemberPieces,
  pieceToMemberView, pieceAreas,
  countProductPieces,
} from "../../../../lib/matchingStudio";

export async function POST(request: Request) {
  const uid = await authorize(request, false, false);
  if (typeof uid === "number")
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: uid });
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 1800000)
    return NextResponse.json({ error: "DRAFT_TOO_LARGE" }, { status: 413 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({error: "INVALID_DRAFT"}, {status: 400});
  }
  const copy = studioCopySchema.safeParse(payload);
  const input = studioSchema.safeParse(payload);
  if (!input.success && !copy.success)
    return NextResponse.json({error: "INVALID_DRAFT"}, {status: 400});
  const id = copy.success ? copy.data.id : input.data!.id;
  try {
    const db = serverDb();
    const ref = db.collection("matching_bundle_drafts").doc(id);
    const revision = await db.runTransaction(async (tx) => {
      const previous = (await tx.get(ref)).data();
      if (previous && previous.userId !== uid) throw Error("FORBIDDEN");
      let s = input.data;
      let legacyCopy = false;
      let assets: unknown[] = [];
      if (copy.success) {
        if (id === copy.data.copyFrom) throw Error("INVALID_DRAFT");
        const sourceRef = db.collection("matching_bundle_drafts").doc(copy.data.copyFrom);
        const source = (await tx.get(sourceRef)).data();
        if (!source) throw Error("NOT_FOUND");
        if (source.userId !== uid) throw Error("FORBIDDEN");
        legacyCopy = source.studioVersion !== 2;
        if (previous) {
          if (previous.copySourceId === sourceRef.id && !studioLockReason(previous))
            return previous.masterRevision;
          throw Error("COPY_ID_CONFLICT");
        }
        const master = await tx.get(db.collection("master_designs").doc(source.masterDesignId));
        if (!master.exists || master.get("userId") !== uid) throw Error("FORBIDDEN");
        if (master.get("revision") !== source.masterRevision || master.get("revisionHash") !== source.masterRevisionHash)
          throw Error("STALE_MASTER_REVISION");
        assets = master.get("assets") ?? [];
        const children = await tx.get(sourceRef.collection("items"));
        const items = children.empty ? source.items || [] : children.docs.map(d => d.data());
        const design = workspaceFromAccount({...source, id: sourceRef.id, items}, master.get("canvasData"));
        s = {...design, id, revision: 0};
      }
      if (!s) throw Error("INVALID_DRAFT");
      const pieces = s.members.flatMap(expandMemberPieces);
      if (pieces.length > 30 || new Set(pieces.map(e => e.piece.id)).size !== pieces.length)
        throw Error("INVALID_DRAFT");
      if (previous) {
        const reason = studioLockReason(previous);
        if (reason) throw Error(reason);
        if (previous.studioVersion !== 2) throw Error("DRAFT_VERSION_MISMATCH");
        if ((previous.templateId ?? null) !== s.templateId) throw Error("DRAFT_TEMPLATE_MISMATCH");
      }
      if ((previous?.masterRevision ?? 0) !== s.revision)
        throw Error("STALE_MASTER_REVISION");
      if (s.templateId) {
        const tpl = (
          await tx.get(
            db.collection("matching_collection_templates").doc(s.templateId),
          )
        ).data() as MatchingCollectionTemplate | undefined;
        if (!tpl || !isPublicMatchingTemplate(tpl) || (!legacyCopy && tpl.slug !== s.slug))
          throw Error("TEMPLATE_NOT_PUBLISHED");
        if (legacyCopy) s = {...s, slug:tpl.slug, policy:s.policy ?? tpl.designMode ?? "shared"};
        if (s.policy && s.policy !== (tpl.designMode || "shared")) throw Error("DESIGN_POLICY");
        for (const m of s.members) {
          const role = tpl.suggestedRoles.find((r) => r.id === m.roleId);
          if (!role) throw Error("ROLE_REQUIRED");
          const pieces = expandMemberPieces(m);
          const targetsToCheck =
            pieces.length > 0
              ? pieces.flatMap(({ piece }) => pieceAreas(piece).map(area => pieceToMemberView(m, area)))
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
        assets = master.get("assets") ?? [];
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
        assets,
        studioVersion: 2,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      const copySourceId = copy.data?.copyFrom ?? previous?.copySourceId;
      tx.set(ref, {
        id: s.id,
        userId: uid,
        title: s.title,
        templateId: s.templateId,
        slug: s.slug,
        ...(s.policy && {policy:s.policy}),
        status: "draft",
        ...(copySourceId && {copySourceId}),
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
    return NextResponse.json({ id, revision });
  } catch (e) {
    const error = e instanceof Error ? e.message : "SAVE_FAILED";
    const conflicts = ["BUNDLE_LOCKED", "CONVERSION_IN_PROGRESS", "BUNDLE_ALREADY_CONVERTED", "BUNDLE_ORDERED",
      "DRAFT_READY", "COPY_ID_CONFLICT", "STALE_MASTER_REVISION", "DRAFT_VERSION_MISMATCH", "DRAFT_TEMPLATE_MISMATCH",
      "TEMPLATE_NOT_PUBLISHED", "DESIGN_POLICY", "ROLE_REQUIRED", "ROLE_PLACEMENT", "ROLE_QUANTITY"];
    const status = error === "FORBIDDEN" ? 403 : error === "NOT_FOUND" ? 404 : error === "INVALID_DRAFT" ? 400 :
      conflicts.includes(error) ? 409 : 500;
    if (status === 500) {
      logServerError("POST /api/matching-bundles/studio", e);
    }
    return NextResponse.json(
      {error: status === 500 ? "SAVE_FAILED" : error}, {status},
    );
  }
}
