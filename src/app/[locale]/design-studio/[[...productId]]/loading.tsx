import { getTranslations } from 'next-intl/server';
import { Loader2 } from 'lucide-react';

export default async function Loading() {
  const t = await getTranslations('Editor');
  return <div role="status" className="flex min-h-[60dvh] items-center justify-center gap-3 text-slate-600">
    <Loader2 aria-hidden className="h-6 w-6 animate-spin" />{t('openingStudio')}
  </div>;
}
