import { isPhoneCaseProductData } from '../phoneCaseSnapshot';
import { matchingCollectionTemplateSchema, isPublicMatchingTemplate, matchingReadiness } from '../matchingCollections';
import type { DiscoveryProduct, DiscoverySet } from '../matchingDiscovery';
import { matchingProductContext } from './matchingProducts';
async function productOption(doc: FirebaseFirestore.DocumentSnapshot): Promise<DiscoveryProduct | null> {
    const p = doc.data();
    if (!p || p.is_active !== true || p.archived)
        return null;
    const variants: DiscoveryProduct['variants'] = [], prices: number[] = [];
    let query = doc.ref.collection('variants').orderBy('__name__').limit(40);
    let thumbnail = p.images?.find((i: any) => i.url)?.url || '';
    while (true) {
        const page = await query.get();
        const phone = isPhoneCaseProductData(p);
        const identities = new Map<string, FirebaseFirestore.DocumentData>();
        if (phone) {
            const paths = new Set<string>();
            for (const variant of page.docs) {
                const { brandId, modelId } = variant.data();
                if (typeof brandId === 'string' && typeof modelId === 'string' && !brandId.includes('/') && !modelId.includes('/') && brandId && modelId) {
                    paths.add('phone_brands/' + brandId);
                    paths.add('phone_models/' + modelId);
                }
            }
            if (paths.size) {
                const records = await doc.ref.firestore.getAll(...Array.from(paths, id => doc.ref.firestore.doc(id)));
                for (const record of records) {
                    const data = record.data();
                    if (data?.isActive === true && !data.archived)
                        identities.set(record.ref.path, data);
                }
            }
        }
        for (const v of page.docs) {
            try {
                if (phone) {
                    const { brandId, modelId } = v.data();
                    const model = identities.get('phone_models/' + modelId);
                    if (!identities.has('phone_brands/' + brandId) || !model || model.brandId && model.brandId !== brandId)
                        continue;
                }
                const ctx = await matchingProductContext(doc.ref.firestore, doc.id, v.id, { product: doc, variant: v });
                const data = ctx.variant;
                const stock = data.sizes ? Object.values(data.sizes).reduce<number>((n, s) => n + Math.max(0, Number(s) || 0), 0) : Number(data.stock || 0);
                const price = data.price ?? p.base_price;
                if (typeof price === 'number')
                    prices.push(price);
                thumbnail ||= data.blankImageUrl || '';
                variants.push({ id: v.id, color: data.hex || data.color_hex || data.color || '', stock, placements: ctx.targets.map(t => t.face + '/' + t.placementId) });
            }
            catch (e) {
                if (!(e instanceof Error) || !['PRODUCT_NOT_FOUND', 'PRODUCT_NOT_ELIGIBLE', 'CALIBRATION', 'UNSUPPORTED_PRODUCT', 'TEMPLATE_STALE'].includes(e.message))
                    throw e;
            }
        }
        if (page.size < 40)
            break;
        query = query.startAfter(page.docs[39]);
    }
    return variants.length ? { id: doc.id, category: p.category_id || p.category || '', name: { ar: p.name_ar || p.name || p.name_en || doc.id, en: p.name_en || p.name || p.name_tr || doc.id, tr: p.name_tr || p.name || p.name_en || doc.id }, image: thumbnail, price: prices.length ? Math.min(...prices) : null, variants } : null;
}
export async function discoverPage(db: FirebaseFirestore.Firestore, cursor: string | null, slug: string | null) {
    let query = db.collection('matching_collection_templates').where('isActive', '==', true);
    if (slug)
        query = query.where('slug', '==', slug);
    query = query.orderBy('__name__').limit(12);
    if (cursor)
        query = query.startAfter(cursor);
    const page = await query.get();
    const templates = page.docs.flatMap(d => {
        const parsed = matchingCollectionTemplateSchema.safeParse({ ...d.data(), id: d.id });
        return parsed.success && isPublicMatchingTemplate(parsed.data) && matchingReadiness(parsed.data).length === 0 ? [parsed.data] : [];
    });
    const ids = Array.from(new Set(templates.flatMap(t => t.allowedProductIds)));
    const options = new Map<string, DiscoveryProduct>();
    for (let i = 0; i < ids.length; i += 40) {
        const docs = await db.getAll(...ids.slice(i, i + 40).map(id => db.collection('products').doc(id)));
        await Promise.all(docs.map(async (d) => { const p = await productOption(d); if (p)
            options.set(p.id, p); }));
    }
    const sets: DiscoverySet[] = [];
    for (const t of templates) {
        const roleIds = Array.from(new Set(t.suggestedRoles.flatMap(role => role.productIds ?? (role.defaultProductId ? [role.defaultProductId] : t.allowedProductIds))));
        const products = roleIds.flatMap(id => options.has(id) ? [options.get(id)!] : []);
        if (matchingReadiness(t, new Set(products.map(p => p.id))).length)
            continue;
        let valid = true, available = true;
        for (const r of t.suggestedRoles) {
            const refs = r.productIds ?? (r.defaultProductId ? [r.defaultProductId] : t.allowedProductIds);
            const maps = r.placements || [];
            if (maps.some(m => !refs.includes(m.productId) || !options.get(m.productId)?.variants.some(v => v.placements.includes(m.face + '/' + m.placementId))))
                valid = false;
            const choices = refs.flatMap(id => options.get(id)?.variants.filter(v => !maps.length || maps.some(m => m.productId === id && v.placements.includes(m.face + '/' + m.placementId))) || []);
            if (!choices.length || maps.length && refs.some(id => !maps.some(m => m.productId === id)))
                valid = false;
            if (r.required !== false && !choices.some(v => v.stock > 0))
                available = false;
        }
        if (valid)
            sets.push({ ...t, products, available });
    }
    return { templates: sets.sort((a, b) => a.sortOrder - b.sortOrder), nextCursor: page.size === 12 ? page.docs[11].id : null };
}
