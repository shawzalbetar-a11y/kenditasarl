"use client";
import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { ArrowRight, UsersRound, Search, ChevronRight } from 'lucide-react';
import { useDiscovery } from './DiscoveryProvider';
import { associations, physicalCategories, type DiscoverySet } from '@/lib/matchingDiscovery';
import styles from './discovery.module.css';
const path = (s: DiscoverySet) => '/matching-collections/' + encodeURIComponent(s.slug);
function useCopy() { return { t: useTranslations('Discovery'), h: useTranslations('Header'), l: useLocale() as 'ar' | 'tr' | 'en' }; }
function Cover({ s }: {
    s: DiscoverySet;
}) { const { l } = useCopy(); const src = s.coverImageUrl.replace(/(res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/)/, '$1f_auto,q_auto,w_1100/$2'); return <img className={styles.cover} loading="lazy" src={src} alt={s.title[l]}/>; }
function SetCard({ s, feature = false }: {
    s: DiscoverySet;
    feature?: boolean;
}) { const { t, l, h } = useCopy(); return <Link href={path(s)} className={feature ? styles.feature : styles.card}><div className={styles.frame}><Cover s={s}/></div><div className={styles.copy}><small><UsersRound size={17}/>{t(s.collectionType || 'custom')} · {Array.from(new Set(s.products.map(p => p.category))).map(c => physicalCategories.some(k => k === c) ? h(c) : c).join(' / ')}</small><h3>{s.title[l]}</h3><p>{s.description[l]}</p>{!feature && <small>{t(s.available ? 'available' : 'sold')}</small>}<span className={styles.action}>{t('cta')} <ArrowRight size={17} className="rtl:rotate-180"/></span></div></Link>; }
export function SetIndicator({ id, variant, color }: {
    id: string;
    variant?: string | null;
    color?: string | null;
}) { const { sets } = useDiscovery(), { t } = useCopy(); const rows = associations(sets, id, variant, color); if (!rows.length)
    return null; const query = new URLSearchParams({ product: id, ...(variant ? { variant } : {}), ...(color ? { color } : {}) }); return <Link href={rows.length === 1 ? path(rows[0]) : '/matching-collections?' + query} className={styles.indicator} aria-label={t('inSet')} title={t('inSet')}><UsersRound size={20}/></Link>; }
export function CollectionShelf({ category, product, variant, color, query }: {
    category?: string;
    product?: string;
    variant?: string;
    color?: string;
    query?: string;
}) {
    const { sets, loading } = useDiscovery(), { t, l } = useCopy();
    if (loading && !category && !product && !query)
        return <section aria-busy="true" aria-label={t('loading')} className={styles.shelfPlaceholder}/>;
    let rows = product ? associations(sets, product, variant, color) : sets;
    if (category)
        rows = rows.filter(s => s.products.some(p => p.category === category));
    if (query)
        rows = rows.filter(s => s.title[l].toLowerCase().includes(query.toLowerCase()));
    if (!rows.length)
        return null;
    const compact = !!(category || product || query);
    return <section className={compact ? styles.compact : styles.section}><header className={styles.header}><div><h2>{t(product ? 'related' : compact ? 'nav' : 'headline')}</h2>{!compact && <p>{t('subtitle')}</p>}</div><Link href="/matching-collections">{t('all')} <ChevronRight size={17} className="rtl:rotate-180"/></Link></header>{compact ? <div className={styles.strips}>{rows.slice(0, 4).map(s => <Link href={path(s)} key={s.id}><Cover s={s}/><div><small>{t(s.collectionType || 'custom')}</small><strong>{s.title[l]}</strong><p>{s.description[l]}</p></div><span>{t('cta')}</span></Link>)}</div> : <div className={rows.length === 1 ? '' : styles.grid}>{rows.slice(0, 3).map(s => <SetCard s={s} feature={rows.length === 1} key={s.id}/>)}</div>}</section>;
}
export function CollectionPage({ slug, product, variant, color, type, category }: {
    category?: string;
    slug?: string;
    product?: string;
    variant?: string;
    color?: string;
    type?: string;
}) {
    const { sets, error, loading, retry } = useDiscovery(), { t, l } = useCopy(), [filter, setFilter] = useState(type || ''), [q, setQ] = useState(''), [page, setPage] = useState(0);
    if (loading)
        return <section className={styles.skeleton} role="status">{t('loading')}</section>;
    if (error)
        return <section className={styles.section} role="alert">{t('error')} <button onClick={retry}>{t('retry')}</button></section>;
    if (slug) {
        const s = sets.find(s => s.slug === slug);
        if (!s)
            return <div className={styles.section}>{t('empty')} <Link href="/matching-collections">{t('all')}</Link></div>;
        return <article className={styles.section}><Link className={styles.back} href="/matching-collections">{t('nav')}</Link><div className={styles.feature}><div className={styles.frame}><Cover s={s}/></div><div className={styles.copy}><small><UsersRound size={18}/>{t(s.collectionType || 'custom')}</small><h1>{s.title[l]}</h1><p>{s.description[l]}</p><Link className={styles.action} href={'/matching-collections/design-studio?collection=' + encodeURIComponent(s.slug)}>{t('cta')} <ArrowRight size={18} className="rtl:rotate-180"/></Link></div></div><header className={styles.header}><div><h2>{t('roles')}</h2><p>{t('pricing')}</p></div></header><div className={styles.grid}>{s.suggestedRoles.map(r => <section key={r.id} className={styles.role}><small>{t(r.required === false ? 'optional' : 'required')}</small><h3>{r.label[l]}</h3><p>{t('quantity')} · {r.minQuantity ?? 1}–{r.maxQuantity ?? 1}</p>{s.products.filter(p => (r.productIds ?? (r.defaultProductId ? [r.defaultProductId] : s.allowedProductIds)).includes(p.id)).map(p => <div key={p.id}>{p.image && <img src={p.image} alt="" loading="lazy"/>}<strong>{p.name[l]}</strong>{p.price !== null && <span>{new Intl.NumberFormat(l, { style: 'currency', currency: 'TRY' }).format(p.price)}</span>}</div>)}</section>)}</div></article>;
    }
    const source = product ? associations(sets, product, variant, color) : category ? sets.filter(s => s.products.some(p => p.category === category)) : sets, rows = source.filter(s => (!filter || s.collectionType === filter) && s.title[l].toLowerCase().includes(q.trim().toLowerCase()));
    const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 9) - 1));
    return <section className={styles.section}><header className={styles.header}><div><h1>{t('nav')}</h1><p>{t('subtitle')}</p></div><Link href="/matching-collections/design-studio?custom=1">{t('free')}</Link></header><div className={styles.filters}><label><Search size={18}/><input value={q} aria-label={t('findSet')} placeholder={t('findSet')} onChange={e => { setQ(e.target.value); setPage(0); }}/></label>{['', ...Array.from(new Set(source.map(s => s.collectionType || 'custom')))].map(k => <button key={k} aria-pressed={filter === k} onClick={() => { setFilter(k); setPage(0); }}>{t(k || 'all')}</button>)}</div>{!rows.length ? <p>{t('empty')}</p> : <div className={rows.length === 1 ? '' : styles.grid}>{rows.slice(current * 9, current * 9 + 9).map(s => <SetCard key={s.id} s={s} feature={rows.length === 1}/>)}</div>}{rows.length > 9 && <div className={styles.filters}><button disabled={!current} onClick={() => setPage(current - 1)}>{t('previous')}</button><button disabled={(current + 1) * 9 >= rows.length} onClick={() => setPage(current + 1)}>{t('next')}</button></div>}</section>;
}
