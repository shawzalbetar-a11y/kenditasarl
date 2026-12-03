import type { MatchingCollectionTemplate } from './matchingCollections';
export type DiscoveryProduct = {
    id: string;
    category: string;
    name: Record<string, string>;
    image: string;
    price: number | null;
    variants: {
        id: string;
        color: string;
        stock: number;
        placements: string[];
    }[];
};
export type DiscoverySet = MatchingCollectionTemplate & {
    products: DiscoveryProduct[];
    available: boolean;
};
export function associations(sets: DiscoverySet[], id: string, variant?: string | null, color?: string | null) {
    return sets.filter(s => s.suggestedRoles.some(r => (r.productIds ?? (r.defaultProductId ? [r.defaultProductId] : s.allowedProductIds)).includes(id) && s.products.find(p => p.id === id)?.variants.some(v => (!variant || variant === v.id) && (!color || color.toLowerCase() === v.color.toLowerCase()) && (!r.placements?.length || r.placements.some(m => m.productId === id && v.placements.includes(m.face + '/' + m.placementId))))));
}
export const physicalCategories = ['tshirts', 'hats', 'mugs', 'phone_cases'] as const;
export const categoryPath = (category: string) => '/' + category.replace(/_/g, '-');
