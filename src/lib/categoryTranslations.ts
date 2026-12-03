export const CATEGORY_TRANSLATIONS: Record<string, { ar: string; tr: string; en: string }> = {
  'all': { ar: 'الكل', tr: 'Tümü', en: 'All' },
  'الكل': { ar: 'الكل', tr: 'Tümü', en: 'All' },
  'جميع الأقسام': { ar: 'جميع الأقسام', tr: 'Tüm Kategoriler', en: 'All Categories' },
  'تصاميم عربية': { ar: 'تصاميم عربية', tr: 'Arapça Tasarımlar', en: 'Arabic Designs' },
  'خطوط وعبارات': { ar: 'خطوط وعبارات', tr: 'Kaligrafi ve Yazılar', en: 'Typography & Quotes' },
  'عبارات وخطوط': { ar: 'عبارات وخطوط', tr: 'Tipografi ve Yazılar', en: 'Typography' },
  'typography': { ar: 'عبارات وخطوط', tr: 'Tipografi ve Yazılar', en: 'Typography' },
  'tipografi': { ar: 'عبارات وخطوط', tr: 'Tipografi ve Yazılar', en: 'Typography' },
  'خطوط عربية': { ar: 'خطوط عربية', tr: 'Arapça Kaligrafi', en: 'Arabic Calligraphy' },
  'عبارات': { ar: 'عبارات', tr: 'Yazılar & Sözler', en: 'Quotes & Typography' },
  'شارات': { ar: 'شارات', tr: 'Rozetler', en: 'Badges' },
  'badges': { ar: 'شارات', tr: 'Rozetler', en: 'Badges' },
  'rozetler': { ar: 'شارات', tr: 'Rozetler', en: 'Badges' },
  'ملصقات': { ar: 'ملصقات', tr: 'Çıkartmalar', en: 'Stickers' },
  'stickers': { ar: 'ملصقات', tr: 'Çıkartmalar', en: 'Stickers' },
  'شعارات': { ar: 'شعارات', tr: 'Logolar', en: 'Logos' },
  'logos': { ar: 'شعارات', tr: 'Logolar', en: 'Logos' },
  'أيقونات': { ar: 'أيقونات', tr: 'İkonlar', en: 'Icons' },
  'icons': { ar: 'أيقونات', tr: 'İkonlar', en: 'Icons' },
  'كلاسيكي': { ar: 'كلاسيكي', tr: 'Vintage', en: 'Vintage' },
  'بسيط': { ar: 'بسيط', tr: 'Minimal', en: 'Minimal' },
  'رياضة': { ar: 'رياضة', tr: 'Spor', en: 'Sports' },
  'حيوانات': { ar: 'حيوانات', tr: 'Hayvanlar', en: 'Animals' },
  'مضحك': { ar: 'مضحك', tr: 'Komik', en: 'Funny' },
  'رموز وإيموجي': { ar: 'رموز وإيموجي', tr: 'Emojiler ve Simgeler', en: 'Symbols & Emojis' },
  'إيموجي': { ar: 'إيموجي', tr: 'Emojiler', en: 'Emojis' },
  'أخرى': { ar: 'أخرى', tr: 'Diğer', en: 'Other' },
  'عام': { ar: 'عام', tr: 'Genel', en: 'General' },
  'زخارف': { ar: 'زخارف', tr: 'Motifler', en: 'Ornaments' },
  'زخارف إسلامية': { ar: 'زخارف إسلامية', tr: 'İslami Motifler', en: 'Islamic Ornaments' },
  'طبيعة': { ar: 'طبيعة', tr: 'Doğa', en: 'Nature' },
  'موسيقى': { ar: 'موسيقى', tr: 'Müzik', en: 'Music' },
  'سيارات': { ar: 'سيارات', tr: 'Arabalar', en: 'Cars' },
  'ألعاب': { ar: 'ألعاب', tr: 'Oyun', en: 'Gaming' },
  'أفلام ومسلسلات': { ar: 'أفلام ومسلسلات', tr: 'Film & Dizi', en: 'Movies & Series' },
  'طعام ومشروبات': { ar: 'طعام ومشروبات', tr: 'Yiyecek & İçecek', en: 'Food & Drinks' },
  'حب وعاطفة': { ar: 'حب وعاطفة', tr: 'Aşk & Sevgi', en: 'Love & Romance' },
  'سفر ومعالم': { ar: 'سفر ومعالم', tr: 'Seyahat & Yapılar', en: 'Travel & Landmarks' },
  'أطفال': { ar: 'أطفال', tr: 'Çocuk', en: 'Kids' },
  'فن تجريدي': { ar: 'فن تجريدي', tr: 'Soyut Sanat', en: 'Abstract Art' },
  'phone_cases': { ar: 'كفرات هواتف', tr: 'Telefon Kılıfları', en: 'Phone Cases' },
  'phone_case': { ar: 'كفر هاتف', tr: 'Telefon Kılıfı', en: 'Phone Case' },
  'أغلفة هواتف': { ar: 'كفرات هواتف', tr: 'Telefon Kılıfları', en: 'Phone Cases' },
  'كفرات هواتف': { ar: 'كفرات هواتف', tr: 'Telefon Kılıfları', en: 'Phone Cases' },
  'telefon kılıfları': { ar: 'كفرات هواتف', tr: 'Telefon Kılıfları', en: 'Phone Cases' },
};

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;

export function getCategoryLocalizedName(
  category: { id?: string; name: string; name_ar?: string; name_tr?: string; name_en?: string } | string,
  locale: string = 'ar'
): string {
  if (!category) return '';

  const catObj = typeof category === 'string' ? { name: category } : category;
  const rawName = (catObj.name || '').trim();
  const pick = (entry: { ar: string; tr: string; en: string }) =>
    locale === 'tr' ? entry.tr : locale === 'en' ? entry.en : entry.ar;

  // 1. Explicit non-empty locale field (unless tr field mistakenly holds an English dictionary key)
  if (locale === 'tr' && catObj.name_tr?.trim()) {
    const trNorm = catObj.name_tr.trim().toLowerCase();
    const mapped = CATEGORY_TRANSLATIONS[trNorm];
    return mapped ? mapped.tr : catObj.name_tr.trim();
  }
  if (locale === 'en' && catObj.name_en?.trim()) return catObj.name_en.trim();
  if (locale === 'ar' && catObj.name_ar?.trim()) return catObj.name_ar.trim();

  // 2. Match any available label against the standard translations dictionary
  const candidates = [rawName, catObj.name_tr, catObj.name_en, catObj.name_ar]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  for (const cand of candidates) {
    if (CATEGORY_TRANSLATIONS[cand]) {
      return pick(CATEGORY_TRANSLATIONS[cand]);
    }
    const normalized = cand.toLowerCase();
    if (CATEGORY_TRANSLATIONS[normalized]) {
      return pick(CATEGORY_TRANSLATIONS[normalized]);
    }
    for (const key of Object.keys(CATEGORY_TRANSLATIONS)) {
      const entry = CATEGORY_TRANSLATIONS[key];
      if (
        entry.ar.toLowerCase() === normalized ||
        entry.tr.toLowerCase() === normalized ||
        entry.en.toLowerCase() === normalized ||
        key.toLowerCase() === normalized
      ) {
        return pick(entry);
      }
    }
  }

  // 3. Fallback cleanly without leaking English over Turkish rawName
  if (locale === 'tr') {
    if (rawName && !ARABIC_SCRIPT_RE.test(rawName)) return rawName;
    return catObj.name_en?.trim() || rawName;
  }
  if (locale === 'en') return catObj.name_en?.trim() || rawName || catObj.name_tr?.trim() || '';
  return catObj.name_ar?.trim() || rawName;
}
