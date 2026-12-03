import { getTranslations } from 'next-intl/server';
import CategoryClient from '@/components/ui/CategoryClient';
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { getExpandedProducts } from '@/lib/products';
import { fetchPublishedPhoneCaseCatalogData } from '@/lib/server/phoneCaseCatalog';
import {
  isPhoneCaseCategoryValue,
  projectPhoneCaseCatalogCards,
} from '@/lib/phoneCaseCatalogProjection';

export const dynamic = 'force-dynamic';

async function getAllProducts() {
  if (!db) return [];
  try {
    const [snapshot, phoneCatalogData] = await Promise.all([
      getDocs(collection(db, 'products')),
      fetchPublishedPhoneCaseCatalogData().catch(() => ({ products: [], brands: [], models: [] })),
    ]);

    const generalDocs = snapshot.docs.filter((d) => {
      const data = d.data();
      return !isPhoneCaseCategoryValue(data?.category_id) && !isPhoneCaseCategoryValue(data?.category);
    });
    const generalProducts = await getExpandedProducts(generalDocs);

    const projectedCaseCards = projectPhoneCaseCatalogCards({
      products: phoneCatalogData.products,
      brands: phoneCatalogData.brands,
      models: phoneCatalogData.models,
      mode: 'all',
    }).map((card) => {
      const defColor =
        card.colors.find((c) => c.variantId === card.defaultVariantId) || card.colors[0];
      const qs = new URLSearchParams({
        brandId: card.brandId,
        modelId: card.modelId,
        variantId: defColor.variantId,
        color: defColor.hex,
        type: defColor.hasReady ? 'ready' : 'blank',
      });
      return {
        id: `${card.productId}?${qs.toString()}`,
        original_id: card.productId,
        name_ar: `${card.brandName_ar} ${card.modelName_ar}`,
        name_tr: `${card.brandName_tr} ${card.modelName_tr}`,
        name_en: `${card.brandName_en} ${card.modelName_en}`,
        base_price: defColor.price,
        badge: card.hasAnyBlank ? 'CUSTOMIZABLE_BADGE' : card.badge || 'READY_BADGE',
        colors: card.colors.map((c) => c.hex),
        sales_count: card.sales_count,
        created_at: card.created_at,
        media: { front: defColor.imageUrlForMode || '' },
      };
    });

    const products = [...generalProducts, ...projectedCaseCards];

    // Sort by newest first
    products.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return products;
  } catch (error) {
    console.error("Error fetching all products:", error);
    return [];
  }
}

export default async function AllProductsPage({ params: { locale }, searchParams }: { searchParams:{search?:string}; params: { locale: string } }) {
  const t = await getTranslations('Header');
  const products = await getAllProducts();

  return (
    <CategoryClient search={searchParams.search==="1"} 
      initialProducts={products}
      categoryTitle={t('products', { fallback: 'جميع المنتجات' })}
    />
  );
}
