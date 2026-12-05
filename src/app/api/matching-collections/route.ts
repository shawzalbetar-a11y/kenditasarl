import {matchingCollectionTemplateSchema,isPublicMatchingTemplate} from '../../../lib/matchingCollections';
import {isColorMatch} from '../../../lib/colorTranslations';
const imageUrl=(url:unknown):url is string=>typeof url==="string" && /^https:\/\/[^\s]+$/i.test(url);
import {productDemographics} from '../../../lib/matchingDemographics';
import { NextResponse } from 'next/server';
import { serverDb } from '../../../lib/server/cloudinaryServer';
import { logServerError } from '../../../lib/server/serverErrorLog';
import {discoverPage} from '../../../lib/server/matchingDiscovery';
import { matchingProductContext, matchingVariantStock, matchingOfferKey } from '../../../lib/server/matchingProducts';
import {getLocalizedColorName} from '../../../lib/colorTranslations';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const url = new URL(request.url);
    const mode = url.searchParams.get('catalog') === '1'
        ? 'catalog'
        : url.searchParams.get('studio') === '1'
            ? 'studio'
            : 'discover';
    try {
        const db = serverDb();
        if (url.searchParams.get('catalog') === '1') {
            let q = db.collection('products').where('is_active', '==', true).orderBy('__name__').limit(20);
            if (url.searchParams.get('after'))
                q = q.startAfter(url.searchParams.get('after'));
            const pid = url.searchParams.get('product');
            const docs = pid ? [await db.collection('products').doc(pid).get()] : (await q.get()).docs;
            const products = [];
            for (const doc of docs) {
                if (!doc.exists || doc.get('is_active') !== true || doc.get('archived'))
                    continue;
                let vq = doc.ref.collection('variants').orderBy('__name__').limit(50);
                if (pid && url.searchParams.get('variantAfter'))
                    vq = vq.startAfter(url.searchParams.get('variantAfter'));
                const vs = await vq.get(), variants = [], invalidCalibration:string[]=[], calibrationIssues:Record<string,string>={};
                const identities = new Map<string,FirebaseFirestore.DocumentData|undefined>();
                const identity = async (path:string) => {
                    if(!identities.has(path)) identities.set(path,(await db.doc(path).get()).data());
                    return identities.get(path);
                };
                const locales=['ar','tr','en'] as const;
                const names=(v:FirebaseFirestore.DocumentData)=>Object.fromEntries(locales.map(l=>[l,v['name_'+l]||v.name||v.name_en||v.name_tr||v.name_ar||'']));
                for (const v of vs.docs) {
                    try {
                        const c = await matchingProductContext(db, doc.id, v.id,{product:doc,variant:v},true), color = c.variant.hex || c.variant.color_hex || c.variant.color;
                        if (!color)
                            continue;
                        const hasVariantSizes = c.variant.sizes && Object.keys(c.variant.sizes).length > 0;
                        const sizes = c.phone
                            ? { Standard: matchingVariantStock(c.product, c.variant, 'Standard') }
                            : hasVariantSizes
                                ? c.variant.sizes
                                : c.variant.size
                                    ? { [c.variant.size]: matchingVariantStock(c.product, c.variant, c.variant.size) }
                                    : typeof c.variant.stock === 'number'
                                        ? { Standard: matchingVariantStock(c.product, c.variant, 'Standard') }
                                        : {};
                        let phoneFields={};
                        if(c.phone){
                            const [brand,model]=await Promise.all([identity('phone_brands/'+c.phone.brandId),identity('phone_models/'+c.phone.modelId)]);
                            if(brand?.isActive!==true||model?.isActive!==true||brand.archived||model.archived||model.brandId!==c.phone.brandId)continue;
                            phoneFields={brand:names(brand),model:names(model),brandId:c.phone.brandId,modelId:c.phone.modelId};
                        }
                        const colorNames=Object.fromEntries(locales.map(l=>[l,c.variant['colorName_'+l]||getLocalizedColorName(color,l)]));
                        const images=(c.product.images||[]).filter((im:any)=>imageUrl(im.url) && (!im.variantKey || im.variantKey===c.variant.variantKey || im.variantKey===c.variant.variant_key) && (!c.phone || im.variantKey && im.variantKey===(c.variant.variantKey || c.variant.variant_key) || im.modelId===c.phone.modelId && (!im.brandId || im.brandId===c.phone.brandId)) && (!(im.colorHex||im.color) || isColorMatch(im.colorHex||im.color,c.variant)));
                        const fallback=[c.variant.readyImageUrl,c.variant.image_front,c.variant.blankImageUrl,
                            ...images.filter((im:any)=>im.type==='ready').map((im:any)=>im.url),...images.map((im:any)=>im.url),c.targets[0]?.image].filter(imageUrl);
                        const audienceImages=Object.fromEntries((doc.get('matching_presentation')?.images || []).filter((im:any)=>im.variantId===v.id && imageUrl(im.url)).map((im:any)=>[im.audience,im.url]));
                        const price=c.variant.price ?? c.product.base_price ?? null;
                        const offerKeys=Object.fromEntries(await Promise.all(Object.entries(sizes).map(async ([size,stock])=>[size,await matchingOfferKey(price,Number(stock),size)])));
                        variants.push({ offerKeys, presentationImage:fallback[0], presentationFallbacks:Array.from(new Set(fallback)), audienceImages, docId: v.id, variantKey: c.variant.variantKey || c.variant.variant_key, sku: c.variant.sku, color,names:colorNames, sizes, revision: c.revision,price,...phoneFields,
                            targets: c.targets.map(({coordinates,...target})=>({...target,missingDtfMirror:coordinates.printMethod==="DTF" && coordinates.mirror==null})) });
                    }
                    catch (error) {
                        const reason=error instanceof Error ? error.message : '';
                        if (reason === "MASK_UNSUPPORTED" || reason === "PHONE_PROCESS_UNSUPPORTED") {
                            invalidCalibration.push(v.id);
                            calibrationIssues[v.id] = reason === "MASK_UNSUPPORTED" ? "maskUnsupported" : "phoneProcessUnsupported";
                        } else if(['CALIBRATION','TEMPLATE_STALE','UNSUPPORTED_PRODUCT'].includes(reason)) invalidCalibration.push(v.id);
                        else if(!['PRODUCT_NOT_ELIGIBLE','PRODUCT_NOT_FOUND'].includes(reason)) throw error;
                    }
                }
                const p = doc.data()!;
                products.push({ id: doc.id, name_ar: p.name_ar || p.name || p.name_en || '', name_tr: p.name_tr || p.name || p.name_en || '', name_en: p.name_en || p.name || p.name_tr || '',
                    ...productDemographics(p),presentationAudiences:p.matching_presentation?.audiences,invalidCalibration,calibrationIssues,category:p.category_id||p.category||'',audience:p.audience||p.gender||'', variants, variantCursor: vs.size === 50 ? vs.docs[49].id : null });
            }
            return NextResponse.json({ products, nextCursor: !pid && docs.length === 20 ? docs[19].id : null }, { headers: { 'Cache-Control': 'no-store' } });
        }
        let slug=url.searchParams.get('slug');
        const id=url.searchParams.get('templateId');
        if(id&&!slug && url.searchParams.get('studio')!=='1'){
            const doc=await db.collection('matching_collection_templates').doc(id).get();
            if(!doc.exists||doc.get('isActive')!==true||!doc.get('slug'))return NextResponse.json({templates:[],nextCursor:null});
            slug=doc.get('slug');
        }
        if(url.searchParams.get('studio')==='1' && (id||slug)){
            const query=db.collection('matching_collection_templates');
            const doc=id ? await query.doc(id).get() : (await query.where('slug','==',slug).where('isActive','==',true).limit(1).get()).docs[0];
            const parsed=matchingCollectionTemplateSchema.safeParse(doc?.exists ? {...doc.data(),id:doc.id} : null);
            return NextResponse.json({templates:parsed.success && isPublicMatchingTemplate(parsed.data) ? [parsed.data] : []},{headers:{'Cache-Control':'no-store'}});
        }
        const result=await discoverPage(db,url.searchParams.get('cursor'),slug);
        return NextResponse.json(result,{headers:{'Cache-Control':'private, max-age=15'}});

    }
    catch (err) {
        logServerError('GET /api/matching-collections', err, { mode });
        return NextResponse.json({ error: 'LOAD_FAILED' }, { status: 500 });
    }
}
