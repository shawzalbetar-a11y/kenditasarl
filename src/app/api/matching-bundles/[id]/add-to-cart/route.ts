import {recipientEligible,recipientSizeEligible} from '../../../../../lib/matchingDemographics';
import { NextResponse } from 'next/server';
import { authorize, serverDb } from '../../../../../lib/server/cloudinaryServer';
import { checkoutRequest } from '../../../../../lib/server/checkout';
import { digest, matchingBundleItemSchema, validateMatchingRoles, aggregateMatchingQuantities, type MatchingCollectionTemplate } from '../../../../../lib/matchingCollections';
import { matchingProductContext, matchingOfferKey, deriveMatchingDesign, combineMatchingDesigns, matchingVariantStock } from '../../../../../lib/server/matchingProducts';
import { buildImmutablePhoneCaseSnapshot } from '../../../../../lib/phoneCaseSnapshot';
import { resolvePhoneCasePreviewGeometry } from '../../../../../lib/phoneCasePreviewGeometry';
import { memberSchema, needsTextReview, permitsPersonalization, projectStudioArt, expandMemberPieces, pieceFinalArt, pieceAreas, pieceToMemberView, type Member, type Piece } from '../../../../../lib/matchingStudio';
import ar from '../../../../../../messages/ar.json';
import tr from '../../../../../../messages/tr.json';
import en from '../../../../../../messages/en.json';

class BundlePieceError extends Error {
    code: string;
    memberId: string;
    memberLabel: string;
    pieceId: string;
    productId: string;
    productTitle?: string;
    placementId?: string;
    size?: string;
    constructor(
        code: string,
        meta: {
            memberId: string;
            memberLabel: string;
            pieceId: string;
            productId: string;
            productTitle?: string;
            placementId?: string;
            size?: string;
        },
    ) {
        super(code);
        this.code = code;
        this.memberId = meta.memberId;
        this.memberLabel = meta.memberLabel;
        this.pieceId = meta.pieceId;
        this.productId = meta.productId;
        this.placementId = meta.placementId;
        this.productTitle = meta.productTitle;
        this.size = meta.size;
    }
}

function resolveRoleLabel(
    member: Member,
    template: MatchingCollectionTemplate | null,
    locale: 'ar' | 'tr' | 'en',
    labels: Record<string, string>,
) {
    return (
        member.roleLabel ||
        template?.suggestedRoles.find((r) => r.id === member.roleId)?.label[locale] ||
        labels[member.roleId === 'custom' ? 'other' : member.roleId] ||
        labels.other
    );
}

function resolveMemberDisplayLabel(
    member: Member,
    template: MatchingCollectionTemplate | null,
    locale: 'ar' | 'tr' | 'en',
    labels: Record<string, string>,
) {
    return member.personalName || resolveRoleLabel(member, template, locale, labels);
}

export async function POST(request: Request, { params }: {
    params: {
        id: string;
    };
}) {
    const uid = await authorize(request, false, false);
    if (typeof uid === 'number')
        return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: uid });
    const db = serverDb(), ref = db.collection('matching_bundle_drafts').doc(params.id);
    const body = await request.json().catch(() => ({}));
    const locale:'ar'|'tr'|'en'=body?.locale==='ar'?'ar':body?.locale==='tr'?'tr':'en';
    const labels:Record<string,string>=({ar,tr,en})[locale].MatchingStudio;
    if (body?.userId && body.userId !== uid)
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    const hash = digest({ bundleId: params.id, body }), key = request.headers.get('x-idempotency-key') || request.headers.get('idempotency-key') || hash;
    let claimed = false;
    try {
        const claim = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref), b = snap.data();
            if (!b)
                throw Error('NOT_FOUND');
            if (b.userId !== uid)
                throw Error('FORBIDDEN');
            if (b.status === 'added_to_cart') {
                if (b.lastIdempotencyKey === key && b.lastPayloadHash === hash)
                    return { replay: true, b, master: null, items: [], members:[], template: null };
                throw Error('BUNDLE_ALREADY_CONVERTED');
            }
            if (!['draft', 'ready'].includes(b.status))
                throw Error('CONVERSION_IN_PROGRESS');
            const m = await tx.get(db.collection('master_designs').doc(b.masterDesignId)), master = m.data();
            if (!master || master.userId !== uid)
                throw Error('FORBIDDEN');
            if (master.revision !== b.masterRevision || master.revisionHash !== b.masterRevisionHash)
                throw Error('STALE_MASTER_REVISION');
            const children = await tx.get(ref.collection('items'));
            const studio=b.studioVersion===2;
            const members:Member[]=studio?children.docs.map(d=>memberSchema.strip().parse(d.data())).sort((a:any,c:any)=>(a.index??0)-(c.index??0)):[];
            const items = studio?[]:children.docs.map(d => matchingBundleItemSchema.parse(d.data()));
            if (!children.size || children.size > 30)
                throw Error('EMPTY_BUNDLE');
            let template: MatchingCollectionTemplate | null = null;
            if (b.templateId) {
                const t = await tx.get(db.collection('matching_collection_templates').doc(b.templateId));
                if (!t.exists)
                    throw Error('TEMPLATE_NOT_PUBLISHED');
                template = t.data() as MatchingCollectionTemplate;
                if(studio && b.policy && b.policy!==(template.designMode || "shared")) throw Error("DESIGN_POLICY");
                validateMatchingRoles(template, studio?members:items);
            }
            if (studio) {
                const expandedAll = members.flatMap((member) =>
                    expandMemberPieces(member).map(({ piece }) => ({ member, piece })),
                );
                if (!expandedAll.length || expandedAll.length > 30) throw Error('EMPTY_BUNDLE');
                if (new Set(expandedAll.map((e) => e.piece.id)).size !== expandedAll.length) {
                    throw Error('INCOMPLETE_BUNDLE');
                }
                for (const member of members) {
                    const memberLabel = resolveMemberDisplayLabel(member, template, locale, labels);
                    const memberExpanded = expandMemberPieces(member);
                    if (!memberExpanded.length) {
                        throw new BundlePieceError('INCOMPLETE_BUNDLE', {
                            memberId: member.id,
                            memberLabel,
                            pieceId: member.id,
                            productId: member.productId || '',
                        });
                    }
                    for (const { piece } of memberExpanded) {
                        const meta = {
                            memberId: member.id,
                            memberLabel,
                            pieceId: piece.id,
                            productId: piece.productId,
                            size: piece.size,
                        };
                        if (!piece.productId || !piece.variantDocId || !piece.size || !piece.revision || !piece.placementId) {
                            throw new BundlePieceError('INCOMPLETE_BUNDLE', meta);
                        }
                        for (const area of pieceAreas(piece)) {
                            const view = pieceToMemberView(member, area);
                            if (!permitsPersonalization(template, view)) {
                                throw new BundlePieceError('DESIGN_POLICY', meta);
                            }
                            if (needsTextReview(master.canvasData.objects, view)) {
                                throw new BundlePieceError('PERSONALIZED_TEXT_REVIEW', meta);
                            }
                        }
                    }
                }
            }
            tx.update(ref, { status: 'converting', lastIdempotencyKey: key, lastPayloadHash: hash, conversionStartedAt: new Date().toISOString() });
            return { replay: false, b, master, items, members, template };
        });
        if (claim.replay)
            return NextResponse.json({ ok: true, cartItemIds: claim.b.cartItemIds, bundleId: params.id, idempotentReplay: true });
        claimed = true;

        type PreparedEntry = {
            id: string;
            item: ReturnType<typeof matchingBundleItemSchema.parse>;
            design: Awaited<ReturnType<typeof deriveMatchingDesign>>;
            recipient: Record<string, any>;
            lineMeta: Record<string, any>;
        };

        const expandedMemberRows = claim.members.flatMap((member, memberIndex) =>
            expandMemberPieces(member).map(({ piece, isLegacySingle }, pieceIndex) => ({
                member,
                piece,
                isLegacySingle,
                memberIndex,
                pieceIndex,
            })),
        );
        const totals = aggregateMatchingQuantities([
            ...claim.items,
            ...expandedMemberRows.map((entry) => entry.piece),
        ]);
        const prepared: PreparedEntry[] = [];

        for (const legacyItem of claim.items) {
            const source = claim.master as any;
            const context = await matchingProductContext(db, legacyItem.productId, legacyItem.variantDocId, undefined, false);
            const demand = totals.get(JSON.stringify([legacyItem.productId, legacyItem.variantDocId, legacyItem.size]))!;
            if (matchingVariantStock(context.product, context.variant, legacyItem.size) < demand)
                throw Error('OUT_OF_STOCK');
            const design = await deriveMatchingDesign(context, source, legacyItem, claim.template?.designMode !== 'shared', false);
            const id = `bundle_${params.id}_${legacyItem.id}`;
            prepared.push({
                id,
                item: legacyItem,
                design,
                recipient: {},
                lineMeta: {
                    bundle_title: claim.b.title || '',
                    ...(claim.b.templateId ? { bundle_template_id: String(claim.b.templateId) } : {}),
                },
            });
        }

        for (const { member, piece, isLegacySingle, memberIndex, pieceIndex } of expandedMemberRows) {
            const memberLabel = resolveMemberDisplayLabel(member, claim.template, locale, labels);
            const roleLabel = resolveRoleLabel(member, claim.template, locale, labels);
            const baseMeta = {
                memberId: member.id,
                memberLabel,
                pieceId: piece.id,
                productId: piece.productId,
                size: piece.size,
            };
            let context: Awaited<ReturnType<typeof matchingProductContext>>;
            try {
                context = await matchingProductContext(db, piece.productId, piece.variantDocId, undefined, true);
            } catch (err) {
                const code = err instanceof Error ? err.message : 'PRODUCT_NOT_ELIGIBLE';
                throw new BundlePieceError(code, baseMeta);
            }
            const productTitle =
                context.product['name_' + locale] ||
                context.product.name_en ||
                context.product.name_ar ||
                context.product.name ||
                piece.productId;
            const pieceMeta = { ...baseMeta, productTitle };
            const memberView = pieceToMemberView(member, piece);
            if (!recipientEligible(context.product, memberView) || !recipientSizeEligible(context.product, memberView, piece.size)) {
                throw new BundlePieceError('RECIPIENT_ELIGIBILITY', pieceMeta);
            }
            const demand = totals.get(JSON.stringify([piece.productId, piece.variantDocId, piece.size]))!;
            const availableStock = matchingVariantStock(context.product, context.variant, piece.size);
            if (availableStock < demand) {
                throw new BundlePieceError('OUT_OF_STOCK', pieceMeta);
            }
            if (
                piece.offerKey &&
                piece.offerKey !==
                    (await matchingOfferKey(
                        context.variant.price ?? context.product.base_price ?? null,
                        availableStock,
                        piece.size,
                    ))
            ) {
                throw new BundlePieceError('PRICE_CHANGED', pieceMeta);
            }
            const itemId = isLegacySingle ? member.id : piece.id;
            const areaEntries = [];
            for (const area of pieceAreas(piece)) {
                const areaMeta = {...pieceMeta, placementId: area.placementId};
                const target = context.targets.find((t) => t.face === area.face && t.placementId === area.placementId);
                if (
                    !target ||
                    !target.image ||
                    context.revision !== area.revision ||
                    (area.geometryKey && area.geometryKey !== target.geometryKey) ||
                    (area.geometryFamily && area.geometryFamily !== target.geometryFamily)
                ) {
                    throw new BundlePieceError('TEMPLATE_STALE', areaMeta);
                }
                if (target.coordinates.printMethod === 'DTF' && target.coordinates.mirror == null) {
                    throw new BundlePieceError('CALIBRATION', areaMeta);
                }
                const objects = pieceFinalArt((claim.master as any).canvasData.objects, area);
                if (!objects.length) {
                    throw new BundlePieceError('EMPTY_ARTWORK', areaMeta);
                }
                const source = { canvasData: { ...(claim.master as any).canvasData, objects } };
                const piecePhoneSnap = context.phone
                    ? buildImmutablePhoneCaseSnapshot({
                        productId: context.product.id,
                        product: context.product,
                        variant: context.variant,
                        geometry: context.phone,
                        placementMode: 'standard',
                        selectedPlacementIds: [area.placementId],
                        printMethod: 'Sublimation',
                        locale: 'en',
                    })
                    : null;
                const piecePhoneGeoRes = piecePhoneSnap
                    ? resolvePhoneCasePreviewGeometry(
                        { phone_case_snapshot: piecePhoneSnap },
                        { placementMode: 'standard', selectedPlacementIds: [area.placementId] },
                    )
                    : null;
                const adapted = projectStudioArt(
                    objects,
                    target.rect,
                    !!context.phone && !!(target.clip || target.mask),
                    piecePhoneGeoRes && piecePhoneGeoRes.ok ? piecePhoneGeoRes.geometry : null,
                );
                if (adapted.validationStatus !== 'valid') {
                    throw new BundlePieceError('EMPTY_PRINTABLE_AREA', areaMeta);
                }
                const now = new Date().toISOString();
                const variant = context.variant;
                const item = matchingBundleItemSchema.parse({
                    id: itemId,
                    bundleId: params.id,
                    roleId: member.roleId,
                    roleLabel,
                    productId: area.productId,
                    productTitle: context.product.name_en || context.product.name_ar || context.product.name || area.productId,
                    variantId: area.variantDocId,
                    variantDocId: area.variantDocId,
                    color: variant.hex || variant.color_hex || variant.color,
                    size: area.size,
                    quantity: area.quantity,
                    templateRevisionId: area.revision,
                    face: area.face,
                    placementId: area.placementId,
                    targetPlacementRect: target.rect,
                    mapping: adapted.mapping,
                    canvasJson: adapted.canvasJson,
                    validationStatus: adapted.validationStatus,
                    createdAt: now,
                    updatedAt: now,
                });
                let design: Awaited<ReturnType<typeof deriveMatchingDesign>>;
                try {
                    design = await deriveMatchingDesign(context, source, item, claim.template?.designMode !== 'shared', true);
                } catch (err) {
                    const code = err instanceof Error ? err.message : 'ADD_TO_CART_FAILED';
                    throw new BundlePieceError(code, areaMeta);
                }
                areaEntries.push({ item, design, target, mode: area.personalization.mode });
            }
            const { item, target } = areaEntries[0];
            const design = combineMatchingDesigns(context, areaEntries.map(entry => entry.design));
            const id = `bundle_${params.id}_${itemId}`;
            prepared.push({
                id,
                item,
                design,
                recipient: {
                    print_areas: areaEntries.map(({item, mode}) => ({face: item.face, placementId: item.placementId, mode})),
                    blank_images: Object.fromEntries(areaEntries.map(({target}) => [target.face, target.image])),
                    member_id: member.id,
                    piece_id: piece.id,
                    role_id: member.roleId,
                    recipient_name: member.personalName,
                    recipient_gender: member.gender ?? null,
                    recipient_age_group: member.ageGroup ?? null,
                    personalization_mode: piece.personalization.mode,
                    ...(target.image ? { blank_image_url: target.image } : {}),
                    ...(piece.personalization.mode === 'text'
                        ? {
                              personalized_values: piece.personalization.values,
                              personalized_colors: piece.personalization.colors || {},
                              personalized_weights: piece.personalization.weights || {},
                          }
                        : {}),
                },
                lineMeta: {
                    bundle_title: claim.b.title || '',
                    ...(claim.b.templateId ? { bundle_template_id: String(claim.b.templateId) } : {}),
                    bundle_member_id: member.id,
                    ...(member.personalName ? { bundle_member_name: member.personalName } : {}),
                    bundle_role_id: member.roleId,
                    bundle_personalization_mode: piece.personalization.mode,
                    bundle_member_index: memberIndex,
                    bundle_piece_index: pieceIndex,
                    ...(target.image ? { blank_image_url: target.image } : {}),
                },
            });
        }

        const batch = db.batch(), now = new Date().toISOString();
        for (const { id, item, design, recipient } of prepared)
            batch.set(db.collection('designs').doc(id), { ...design, ...recipient, user_id: uid, is_template: false, design_type: 'custom', created_at: now, updated_at: now, master_design_id: claim.b.masterDesignId, master_revision: claim.b.masterRevision, master_revision_hash: claim.b.masterRevisionHash, bundle_id: params.id, bundle_item_id: item.id, role_label: item.roleLabel || null });
        await batch.commit();
        const lines = prepared.map(({ id, item, design, lineMeta }) => ({ locale, product_id: item.productId, variant_id: `${item.color}_${item.size}`, variant_doc_id: item.variantDocId, color: item.color, size: item.size, quantity: item.quantity, design_id: id, design_type: 'custom', ...(design.brand_id ? { brand_id: design.brand_id, model_id: design.model_id } : {}), bundle_id: params.id, bundle_item_id: item.id, role_label: item.roleLabel, master_design_id: claim.b.masterDesignId, master_revision: claim.b.masterRevision, master_revision_hash: claim.b.masterRevisionHash, instance_revision_id: item.templateRevisionId, ...lineMeta }));
        const response = await checkoutRequest(new Request('http://localhost/api/cart/add', { method: 'POST', headers: { 'content-type': 'application/json', authorization: request.headers.get('authorization') || '', ...(request.headers.has('X-Upload-Session')?{'X-Upload-Session':request.headers.get('X-Upload-Session')!}:{}) }, body: JSON.stringify({ lines }) }), 'add');
        const result = await response.json();
        if (!response.ok || result.error) {
            if (response.status < 500)
                await ref.update({ status: 'draft', updatedAt: now });
            claimed = false;
            const failedIdx = result.line != null ? Number(result.line) : NaN;
            const failedEntry = Number.isInteger(failedIdx) && failedIdx >= 0 ? prepared[failedIdx] : undefined;
            return NextResponse.json(
                {
                    error: result.error || 'ADD_TO_CART_FAILED',
                    line: result.line,
                    ...(result.checkName ? { checkName: result.checkName } : {}),
                    ...(result.faceId ? { faceId: result.faceId } : {}),
                    ...(result.placementId ? { placementId: result.placementId } : {}),
                    ...(failedEntry
                        ? {
                              memberId: failedEntry.recipient?.member_id,
                              memberLabel: failedEntry.recipient?.recipient_name || failedEntry.item.roleLabel,
                              pieceId: failedEntry.recipient?.piece_id || failedEntry.item.id,
                              productId: failedEntry.item.productId,
                              productTitle: failedEntry.item.productTitle,
                              size: failedEntry.item.size,
                              ...(!result.faceId && failedEntry.item.face ? { faceId: failedEntry.item.face } : {}),
                              ...(!result.placementId && failedEntry.item.placementId ? { placementId: failedEntry.item.placementId } : {}),
                          }
                        : {}),
                },
                { status: response.status },
            );
        }
        // If finalization fails after a successful cart transaction, retain converting;
        // retries must not duplicate cart lines. Reconciliation is explicit.
        claimed = false;
        await ref.update({ status: 'added_to_cart', cartItemIds: result.ids, lastIdempotencyKey: key, lastPayloadHash: hash, updatedAt: now });
        return NextResponse.json({ ok: true, cartItemIds: result.ids, bundleId: params.id, itemCount: lines.length });
    }
    catch (e) {
        if (claimed)
            await ref.update({ status: 'draft', updatedAt: new Date().toISOString() }).catch(() => { });
        if (e instanceof BundlePieceError) {
            return NextResponse.json(
                {
                    error: e.code,
                    memberId: e.memberId,
                    memberLabel: e.memberLabel,
                    pieceId: e.pieceId,
                    productId: e.productId,
                    placementId: e.placementId,
                    productTitle: e.productTitle,
                    size: e.size,
                },
                { status: e.code === 'FORBIDDEN' ? 403 : e.code === 'NOT_FOUND' ? 404 : 409 },
            );
        }
        const error = e instanceof Error ? e.message : 'ADD_TO_CART_FAILED';
        return NextResponse.json({ error }, { status: error === 'FORBIDDEN' ? 403 : error === 'NOT_FOUND' ? 404 : 409 });
    }
}
