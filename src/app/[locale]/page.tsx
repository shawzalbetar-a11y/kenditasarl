import {CollectionShelf} from '@/components/discovery/Collections';
import {physicalCategories,categoryPath} from '@/lib/matchingDiscovery';
import styles from '@/components/discovery/discovery.module.css';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import ProductGrid from '@/components/ui/ProductGrid';
import PhoneCaseModelCard from '@/components/product/PhoneCaseModelCard';
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { ArrowRight, Smartphone } from 'lucide-react';

import { getExpandedProducts } from '@/lib/products';
import { fetchPublishedPhoneCaseCatalogData } from '@/lib/server/phoneCaseCatalog';
import {
  isPhoneCaseCategoryValue,
  selectFeaturedPhoneCaseCards,
} from '@/lib/phoneCaseCatalogProjection';

export const dynamic = 'force-dynamic';

async function getFeaturedProducts() {
  if (!db) return [];
  try {
    // 1. Fetch non-phone-case products so general catalog stays balanced
    const snapshot = await getDocs(collection(db, 'products'));
    const generalDocs = snapshot.docs.filter((d) => {
      const data = d.data();
      return !isPhoneCaseCategoryValue(data?.category_id) && !isPhoneCaseCategoryValue(data?.category);
    });

    // 2. Expand general products with variants
    const products = await getExpandedProducts(generalDocs);

    // 3. Sort by newest creation date descending
    products.sort((a, b) => {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      return timeB - timeA;
    });

    // Limit to 12 featured items
    const categoryById = new Map(generalDocs.map(doc=>[doc.id,doc.get('category_id')||doc.get('category')]));
    return products.slice(0,12).map(product=>({...product, category_id:categoryById.get(product.original_id)}));
  } catch (error) {
    console.error("Error fetching featured products:", error);
    return [];
  }
}

export default async function HomePage({ params: { locale } }: { params: { locale: string } }) {
  const t = await getTranslations('Home'),d=await getTranslations('Discovery'),h=await getTranslations('Header');
  const [featuredProducts, phoneCatalogData] = await Promise.all([
    getFeaturedProducts(),
    fetchPublishedPhoneCaseCatalogData().catch(() => ({ products: [], brands: [], models: [] })),
  ]);

  const featuredPhoneCases = selectFeaturedPhoneCaseCards(
    phoneCatalogData.products,
    phoneCatalogData.brands,
    phoneCatalogData.models,
    { limit: 4, fallbackLimit: 3 },
  );

  return (
    <div className="flex flex-col min-h-screen">
      <section className={styles.hero}><div><h1>{h('designYourself')}</h1><p>{d('heroText')}</p><Link href="/design-studio" className={styles.action}>{d('start')} <ArrowRight size={18} className="rtl:rotate-180"/></Link></div>{featuredProducts.find(p=>p.productType==='ready')?.media.front&&<img src={featuredProducts.find(p=>p.productType==='ready')!.media.front} alt="" fetchPriority="high"/>}</section><section className={styles.tiles}><header className={styles.header}><h2>{d('categories')}</h2><Link href="/products">{h('products')}</Link></header><div className={styles.tileGrid}>{physicalCategories.map(c=>{const image=c==='phone_cases'?featuredPhoneCases[0]?.colors[0]?.imageUrlForMode:featuredProducts.find((p:any)=>p.category_id===c||p.category===c)?.media?.front;return <Link key={c} href={categoryPath(c)}>{h(c)}{image&&<img alt="" src={image}/>}</Link>})}</div></section><CollectionShelf/>
      <section className="pt-8 pb-12 px-4 sm:px-6 lg:px-8 max-w-[1720px] mx-auto w-full">
        <ProductGrid
          title={t('featuredProducts')}
          products={featuredProducts.map((p: any) => ({
            id: p.id,
            title: p[`name_${locale}`] || p.name_en,
            price: p.base_price,
            imageUrl: p.media?.front || 'https://via.placeholder.com/400x500?text=No+Image',
            adminBanner: p.badge
          }))}
          emptyMessage={t('noFeaturedProducts')}
        />
      </section>

      {/* Featured Phone Cases Section */}
      {featuredPhoneCases.length > 0 && (
        <section className="pt-4 pb-16 px-4 sm:px-6 lg:px-8 max-w-[1720px] mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-100 pb-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--color-primary)] bg-orange-50 border border-orange-200/70 px-3 py-1 rounded-full mb-2">
                <Smartphone size={14} />
                <span>{t('featuredPhoneCasesTitle')}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
                {t('featuredPhoneCasesTitle')}
              </h2>
              <p className="text-sm sm:text-base text-gray-600 mt-1 font-medium">
                {t('featuredPhoneCasesDesc')}
              </p>
            </div>
            <Link
              href="/phone-cases"
              className="inline-flex items-center gap-2 bg-gray-900 hover:bg-[var(--color-primary)] text-white px-5 py-2.5 rounded-full text-sm font-black transition-colors shadow-xs shrink-0 self-start sm:self-end"
            >
              <span>{t('viewAllPhoneCases')}</span>
              <ArrowRight size={16} className="rtl:rotate-180" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {featuredPhoneCases.map((card) => (
              <PhoneCaseModelCard key={card.cardKey} card={card} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
