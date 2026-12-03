"use client";
import { useEffect, useRef } from 'react';
import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { ChevronDown, UsersRound, Sparkles } from 'lucide-react';
import { physicalCategories, categoryPath } from '@/lib/matchingDiscovery';
import { useDiscovery } from './DiscoveryProvider';
import styles from './discovery.module.css';
// Enable future destinations only when a published source and real route exist.
export type MerchandisingDestination = {
    href: string;
    label: string;
    publishedCount: number;
};
export function DiscoveryNav({ destinations = [] }: {
    destinations?: MerchandisingDestination[];
}) {
    const h = useTranslations('Header'), t = useTranslations('Discovery'), { sets } = useDiscovery(), host = useRef<HTMLElement>(null), route = usePathname();
    useEffect(() => {
        function close(e: Event) { if (!host.current?.contains(e.target as Node))
            host.current?.querySelectorAll('details').forEach(d => d.open = false); }
        document.addEventListener('pointerdown', close);
        document.addEventListener('focusin', close);
        return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('focusin', close); };
    }, []);
    useEffect(() => { host.current?.querySelectorAll('details').forEach(d => d.open = false); }, [route]);
    return <nav ref={host} className="hidden xl:flex items-center gap-5 text-sm font-bold" onKeyDown={e => { if (e.key === 'Escape') {
        const d = (e.target as HTMLElement).closest('details');
        if (d) {
            d.open = false;
            d.querySelector('summary')?.focus();
        }
    } }} onClick={e => { if ((e.target as Element).closest('a'))
        host.current?.querySelectorAll('details').forEach(d => d.open = false); }}>
 <details name="discovery" className={styles.menu}><summary>{h('products')}<ChevronDown size={16}/></summary><nav><Link href="/products">{h('products')}</Link>{physicalCategories.map(c => <Link href={categoryPath(c)} key={c}>{h(c)}</Link>)}</nav></details>
 <details name="discovery" className={styles.menu}><summary><UsersRound size={18}/>{t('nav')}<ChevronDown size={16}/></summary><nav><Link href="/matching-collections">{t('all')}</Link>{Array.from(new Set(sets.map(s => s.collectionType || 'custom'))).map(k => <Link key={k} href={'/matching-collections?type=' + k}>{t(k)}</Link>)}</nav></details>
 {destinations.filter(item => item.publishedCount > 0).map(item => <Link key={item.href} href={item.href}>{item.label}</Link>)}
 <Link className="min-h-11 px-4 inline-flex items-center gap-2 rounded-full bg-purple-50 text-purple-900" href="/design-studio"><Sparkles size={17}/>{h('designYourself')}</Link></nav>;
}
