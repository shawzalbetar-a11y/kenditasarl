import { getTranslations } from 'next-intl/server';
import CategoryClient from '@/components/ui/CategoryClient';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

import { getExpandedProducts } from '@/lib/products';

async function getHats() {
  if (!db) return [];
  try {
    const q1 = query(collection(db, 'products'), where('category_id', '==', 'hats'));
    const q2 = query(collection(db, 'products'), where('category', '==', 'hats'));
    
    const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    const docMap = new Map();
    snap1.docs.forEach(doc => docMap.set(doc.id, doc));
    snap2.docs.forEach(doc => docMap.set(doc.id, doc));
    
    const products = await getExpandedProducts(Array.from(docMap.values()));
    
    // Sort by newest first
    products.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    
    return products;
  } catch (error) {
    console.error("Error fetching hats:", error);
    return [];
  }
}

export default async function HatsPage({ params: { locale } }: { params: { locale: string } }) {
  const t = await getTranslations('Categories');
  const products = await getHats();

  return (
    <CategoryClient category="hats" 
      initialProducts={products} 
      categoryTitle={t('hatsTitle')}
      categoryDesc={t('hatsDesc')}
    />
  );
}
