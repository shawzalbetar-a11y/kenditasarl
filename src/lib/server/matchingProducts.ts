import { resolvePhoneCaseGeometryInCheckoutTx } from './phoneCaseV2Reader';
import { isPhoneCaseProductData } from '../phoneCaseSnapshot';
import { buildEffectivePhoneCaseCustomizationConfig, buildImmutablePhoneCaseSnapshot } from '../phoneCaseSnapshot';
import { buildHydratedProductForV2Variant, resolveStorageVersion, normalizeVariantStock } from '../phoneCaseV2';
import { templateConfig, publishedTemplateSchema } from '../printTemplate';
import { faceCoordinates, editorFrame, serializeEditorFace, templateRevision } from '../faceCoordinates';
import { PRINT_CONFIG, getPlacementsForGarment, isFaceMatching } from '../printPlacementConfig';
import { projectStudioArt } from '../matchingStudio';
import { buildPhoneCaseClipSvgPath } from '../phoneCaseGeometry';
import { resolvePhoneCasePreviewGeometry } from '../phoneCasePreviewGeometry';
import {resolveImagePrintAreaGeometry} from '../coordinateMapping';
import {isColorMatch} from '../colorTranslations';
import { digest, adaptMasterDesignToTargetPlacement, type MatchingBundleItem, type MasterCanvasData } from '../matchingCollections';
export function matchingOfferKey(price:number|null, stock:number, size:string) {
    return templateRevision({price,stock,size});
}
export async function matchingProductContext(db: FirebaseFirestore.Firestore, productId: string, variantId: string, loaded?:{product:FirebaseFirestore.DocumentSnapshot;variant:FirebaseFirestore.DocumentSnapshot}, studio=false) {
    const ref = db.collection('products').doc(productId), p = loaded?.product ?? await ref.get(), v = loaded?.variant ?? await ref.collection('variants').doc(variantId).get();
    if (!p.exists || !v.exists)
        throw Error('PRODUCT_NOT_FOUND');
    const product: any = { ...p.data(), id: p.id }, variant: any = { ...v.data(), id: v.id };
    if (product.is_active !== true || product.archived || variant.isActive === false || variant.archived)
        throw Error('PRODUCT_NOT_ELIGIBLE');
    let config = product.customization_config, phone: any = null;
    let publishedImages: Record<string,string> = {};
    if (isPhoneCaseProductData(product)) {
        const resolved = await resolvePhoneCaseGeometryInCheckoutTx({ tx: { get: (r: any) => r.get() }, productRef: ref as any, productData: product, variantId, variantData: variant, isAdminTestCheckout: false, locale: 'en' });
        if (!resolved.geometry.ok)
            throw Error('CALIBRATION');
        if (resolved.calibrationDoc)
            Object.assign(product, buildHydratedProductForV2Variant({ parentProduct: product, variant, calibration: resolved.calibrationDoc }));
        phone = resolved.geometry;
        // The production snapshot has a geometric mask. A raster-only or arbitrary SVG path
        // needs an equivalent production representation before it can be offered in Matching.
        if (studio && ((phone.mask.kind === "png_alpha_mask" && phone.mask.maskSemantic === "alpha_opaque_printable") ||
            phone.mask.exclusions.some((e:any) => e.shape === "path" || (e.shape === "polygon" && !(e.points?.length >= 3))) ||
            (phone.mask.outerShape === "polygon" && !(phone.mask.outerPolygonPoints?.length >= 3))))
            throw Error('MASK_UNSUPPORTED');
        if (studio && (phone.printArea.printMethod !== "Sublimation" || phone.outputBleedMm > 0 ||
            (product.phone_case_meta?.printTechnology || "2d_sublimation") !== "2d_sublimation"))
            throw Error('PHONE_PROCESS_UNSUPPORTED');
        config = buildEffectivePhoneCaseCustomizationConfig(product.customization_config, phone);
    }
    else if (product.print_template_revision) {
        const rev = product.print_template_revision, doc = await ref.collection('print_template_revisions').doc(rev).get(), parsed = publishedTemplateSchema.safeParse(doc.data());
        if (!parsed.success || parsed.data.revision !== rev || parsed.data.definition.productId !== productId || digest(parsed.data.definition) !== rev || !parsed.data.definition.variantIds.includes(variantId))
            throw Error('TEMPLATE_STALE');
        config = templateConfig(parsed.data.definition, rev);
        publishedImages = Object.fromEntries(parsed.data.definition.faces.map(f=>[f.id,f.mockup]));
    }
    if (!config?.faces || config.enabled === false)
        throw Error('PRODUCT_NOT_ELIGIBLE');
    const raw = config.garmentType || product.category_id;
    const garment = ({ tshirts: 'tshirt', hoodies: 'hoodie', hats: 'hat', mugs: 'mug' } as Record<string, string>)[raw] || raw;
    const family = phone ? 'phone_case' : ['hat', 'mug'].includes(garment) ? garment : 'apparel';
    if (!phone && !Object.hasOwn(PRINT_CONFIG, garment))
        throw Error('UNSUPPORTED_PRODUCT');
    const revision = await templateRevision(config), targets: any[] = [];
    const blankForFace=(face:string)=>{
        const blanks=(product.images||[]).filter((i:any)=>i.type==='blank'&&isFaceMatching(i.face,face));
        return blanks.find((i:any)=>isColorMatch(i.colorHex||i.color,variant))||blanks.find((i:any)=>!i.colorHex&&!i.color);
    };
    // Checkout hashes the published configuration, then resolves the selected mockup's native frame.
    if(studio && !phone && !product.print_template_revision && config.image_geometries){
        const faces={...config.faces};
        for(const [face,original] of Object.entries<any>(faces)){
            const blank=blankForFace(face);
            if(original.printArea&&blank?.url)faces[face]={...original,printArea:resolveImagePrintAreaGeometry({config,faceId:face,currentImage:{imageId:blank.id,imageUrl:blank.url}})};
        }
        config={...config,faces};
    }
    for (const spec of getPlacementsForGarment(garment)) {
        if(studio&&spec.id==='mug_full_wrap')continue;
        if (config.allowedPlacements?.length && !config.allowedPlacements.includes(spec.id))
            continue;
        const face = Object.keys(config.faces).find(f => isFaceMatching(f, spec.targetFace) && config.faces[f]?.enabled !== false);
        if (!face)
            continue;
        const a = config.faces[face].printArea;
        if (studio && !phone && !config.calibratedPlacements?.[spec.id]) continue;
        if (!a || ![a.nativeWidth, a.nativeHeight, a.physicalWidthCm, a.physicalHeightCm].every(n => Number.isFinite(n) && n > 0))
            continue;
        const frame = editorFrame(face, false, a.nativeWidth, a.nativeHeight, revision);
        if (!frame)
            continue;
        const coordinates = faceCoordinates(frame, config, family, garment, [spec.id], false, a.printMethod || config.defaultPrintMethod);
        const pl = coordinates?.placements[0];
        if (!pl?.widthCm || !pl.heightCm || !coordinates?.targetDPI || !['DTF', 'Sublimation'].includes(coordinates.printMethod || '') || Math.abs(pl.widthCm / pl.heightCm / (pl.rect.width / pl.rect.height) - 1) > .001)
            continue;
        const image = phone?.blankImageUrl || publishedImages[face] || blankForFace(face)?.url ||
            variant.base_images?.[face] || variant['blank_image_'+face] || variant['mockup_'+face] || product.base_images?.[face] || '';
        const clip = phone && buildPhoneCaseClipSvgPath(phone.studioGeometry,spec.id,frame.width,frame.height,config.calibratedPlacements?.phone_lower_badge);
        const geometryFamily = studio ? await templateRevision({family, garment, face, placement:spec.id, space:frame.space,
            method:coordinates.printMethod, mirror:coordinates.mirror, clip:clip || null, mask:phone ? {kind:phone.mask.kind, image:phone.mask.maskImageUrl || null, native:[phone.mask.nativeWidth,phone.mask.nativeHeight], outer:phone.mask.outerPrintableRect, exclusions:phone.mask.exclusions, semantic:phone.mask.maskSemantic} : null,
            model:phone?.modelId || null}) : undefined;
        const geometryKey = studio ? await templateRevision({geometryFamily, ...(phone && {productId, variantId, brand:phone.brandId, model:phone.modelId, calibration:phone.calibrationRevision, maskId:phone.maskId, maskRevision:phone.maskRevision}), width:frame.width, height:frame.height,
            placement:pl, dpi:coordinates.targetDPI, area:[a.left,a.top,a.width,a.height,a.physicalWidthCm,a.physicalHeightCm,a.bleed,a.safeMarginMm,a.outputBleedMm]}) : undefined;
        targets.push({ ...(studio && {geometryKey,geometryFamily}), face, placementId: spec.id, rect: { x: pl.rect.left, y: pl.rect.top, width: pl.rect.width, height: pl.rect.height }, coordinates,
            image, width:frame.width,height:frame.height,method:coordinates.printMethod, ...(clip ? {clip} : {}), ...(phone?.mask.kind==='png_alpha_mask' && !clip && phone.mask.maskImageUrl ? {mask:phone.mask.maskImageUrl} : {}) });
    }
    if (!targets.length)
        throw Error('CALIBRATION');
    return { product, variant, config, phone, family, garment, revision, targets };
}
export async function deriveMatchingDesign(context: Awaited<ReturnType<typeof matchingProductContext>>, master: {
    canvasData: MasterCanvasData;
}, item: MatchingBundleItem, adjusted = true, studioFrame = false) {
    const { product, variant, config, phone, family, garment, revision } = context;
    const target = context.targets.find(t => t.face === item.face && t.placementId === item.placementId);
    if (!target)
        throw Error('ROLE_PLACEMENT');
    if (item.templateRevisionId !== revision)
        throw Error('TEMPLATE_STALE');
    const phoneSnapshot = phone ? buildImmutablePhoneCaseSnapshot({ productId: product.id, product, variant, geometry: phone, placementMode: 'standard', selectedPlacementIds: [item.placementId], printMethod: 'Sublimation', locale: 'en' }) : null;
    const phoneGeoRes = phoneSnapshot ? resolvePhoneCasePreviewGeometry({ phone_case_snapshot: phoneSnapshot }, { placementMode: 'standard', selectedPlacementIds: [item.placementId] }) : null;
    const adaptation = studioFrame
      ? projectStudioArt(master.canvasData.objects, target.rect, !!phone && !!(target.clip || target.mask), phoneGeoRes && phoneGeoRes.ok ? phoneGeoRes.geometry : null)
      : adaptMasterDesignToTargetPlacement(master, target.rect, adjusted ? (item.adaptation || {}) : {});
    if (adaptation.validationStatus !== 'valid')
        throw Error('EMPTY_PRINTABLE_AREA');
    const frame = target.coordinates.frame;
    const saved = serializeEditorFace({ version: '5.3.0', objects: adaptation.adaptedObjects.map(o => ({ ...o, assignedPlacementId: item.placementId })) }, { face: item.face, panorama: false, nativeWidth: frame.width, nativeHeight: frame.height, canvasWidth: frame.width, canvasHeight: frame.height }, { revision, config, family, garment, selected: [item.placementId], free: false, method: target.coordinates.printMethod });
    const color = variant.hex || variant.color_hex || variant.color;
    if (!color || String(color).toLowerCase() !== item.color.toLowerCase())
        throw Error('VARIANT_MISMATCH');
    return { product_id: product.id, variant_id: variant.id, variant_doc_id: variant.id, color, size: item.size, ...(variant.variantKey || variant.variant_key ? { variant_key: variant.variantKey || variant.variant_key } : {}), ...(variant.sku ? { sku: variant.sku } : {}), ...(phoneSnapshot ? { brand_id: phoneSnapshot.brandId, model_id: phoneSnapshot.modelId, variant_key: phoneSnapshot.variantKey, phone_case_snapshot: phoneSnapshot } : {}), canvas_json: JSON.stringify({ [item.face]: saved }), production_snapshot: JSON.stringify({ snapshotVersion: 1, editorVersion: 1, customization_config: config, printAreas: { [item.face]: config.faces[item.face].printArea }, coordinateFaces: { [item.face]: saved.coordinates }, ...(phoneSnapshot ? { phone_case_snapshot: phoneSnapshot } : {}) }), placement_mode: 'standard', selected_placement_ids: [item.placementId], print_method: target.coordinates.printMethod };
}
type MatchingDesign = Awaited<ReturnType<typeof deriveMatchingDesign>>;

export function combineMatchingDesigns(context: Awaited<ReturnType<typeof matchingProductContext>>, designs: MatchingDesign[]): MatchingDesign {
    const first = designs[0];
    if (!first) throw Error('EMPTY_ARTWORK');
    if (designs.length === 1) return first;
    const selected = designs.flatMap(design => design.selected_placement_ids);
    if (new Set(selected).size !== selected.length || selected.includes('mug_full_wrap') ||
        designs.some(design => design.print_method !== first.print_method)) throw Error('ROLE_PLACEMENT');
    const byFace = new Map<string, Record<string, any>[]>();
    for (const design of designs) {
        for (const [face, value] of Object.entries(JSON.parse(design.canvas_json))) {
            const objects = (value as {objects: Record<string, any>[]}).objects;
            byFace.set(face, [...(byFace.get(face) || []), ...objects]);
        }
    }
    const faces: Record<string, Record<string, any>> = {};
    const snapshot = JSON.parse(first.production_snapshot);
    for (const [face, objects] of Array.from(byFace)) {
        const frame = context.targets.find(target => target.face === face)!.coordinates.frame;
        const saved = serializeEditorFace({version: '5.3.0', objects}, {
            face, panorama: false, nativeWidth: frame.width, nativeHeight: frame.height, canvasWidth: frame.width, canvasHeight: frame.height,
        }, {revision: context.revision, config: context.config, family: context.family, garment: context.garment,
            selected, free: false, method: first.print_method});
        if (!saved.coordinates) throw Error('CALIBRATION');
        faces[face] = saved;
        snapshot.printAreas[face] = context.config.faces[face].printArea;
        snapshot.coordinateFaces[face] = saved.coordinates;
    }
    const phone = context.phone && buildImmutablePhoneCaseSnapshot({productId: context.product.id, product: context.product,
        variant: context.variant, geometry: context.phone, placementMode: 'standard', selectedPlacementIds: selected,
        printMethod: 'Sublimation', locale: 'en'});
    if (phone) snapshot.phone_case_snapshot = phone;
    return {...first, ...(phone && {phone_case_snapshot: phone}), selected_placement_ids: selected,
        canvas_json: JSON.stringify(faces), production_snapshot: JSON.stringify(snapshot)};
}

export function matchingVariantStock(product: any, variant: any, size: string) {
    return resolveStorageVersion(product) === 2 ? normalizeVariantStock(variant) : Number(variant.sizes?.[size] ?? variant.stock ?? 0);
}
