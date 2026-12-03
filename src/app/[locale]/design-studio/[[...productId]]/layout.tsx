import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { serverDb } from '@/lib/server/cloudinaryServer';

async function resolveLocalizedProductTitle(productId: string, locale: string): Promise<string | null> {
  if (!productId) return null;
  try {
    const snap = await serverDb().collection('products').doc(productId).get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, any> | undefined;
    if (!data) return null;
    const candidate =
      data[`name_${locale}`] ||
      data[`title_${locale}`] ||
      data.name_tr ||
      data.name_en ||
      data.name_ar ||
      data.name ||
      data.title;
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: { locale: string; productId?: string[] };
}): Promise<Metadata> {
  const safeLocale = routing.locales.includes(params.locale as any)
    ? params.locale
    : routing.defaultLocale;
  const tMeta = await getTranslations({ locale: safeLocale, namespace: 'Metadata' });

  const studioTitle = tMeta('studioTitle');
  const rawProductId = Array.isArray(params.productId) ? params.productId[0] : params.productId;
  const productName = rawProductId
    ? await resolveLocalizedProductTitle(rawProductId, safeLocale)
    : null;

  if (productName) {
    return {
      title: `${productName} - ${studioTitle}`,
      description: tMeta('studioProductDescription', { product: productName }),
    };
  }

  return {
    title: studioTitle,
    description: tMeta('studioDescription'),
  };
}

export default function DesignStudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
