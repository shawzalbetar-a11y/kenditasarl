"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Search,
  Flame,
  Star,
  Heart,
  LayoutGrid,
  Image as ImageIcon,
  Check,
  Box,
  Palette,
  Sparkles,
  Smile,
  Coffee,
  PawPrint,
  Compass,
  Trophy,
  Activity,
  ChevronRight
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCategoryLocalizedName } from '@/lib/categoryTranslations';
import AssetPreviewImage from './AssetPreviewImage';

export interface MobileMugGraphicsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  categories: { id: string; name: string }[];
  selectedCategory: string;
  onSelectCategory: (catName: string) => void;
  stickers: any[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectSticker: (sticker: any) => void;
  onOpenFullGallery?: () => void;
  locale?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export const MobileMugGraphicsDrawer = React.memo(function MobileMugGraphicsDrawer({
  isOpen,
  onClose,
  categories,
  selectedCategory,
  onSelectCategory,
  stickers,
  searchQuery,
  onSearchChange,
  onSelectSticker,
  onOpenFullGallery,
  locale = 'tr',
  triggerRef
}: MobileMugGraphicsDrawerProps) {
  const isRtl = locale === 'ar';
  const [activeFilterTab, setActiveFilterTab] = useState<'all' | 'trending' | 'new' | 'favorites'>('all');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('kenditasarla_sticker_favs');
      if (saved) setFavorites(JSON.parse(saved));
    } catch {}
  }, []);

  // Toggle favorite helper
  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
      try {
        localStorage.setItem('kenditasarla_sticker_favs', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef?.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, triggerRef]);

  // Return focus on close
  const handleClose = () => {
    onClose();
    triggerRef?.current?.focus();
  };

  // Filter stickers based on active preset filter tab
  const displayedStickers = useMemo(() => {
    let list = stickers;
    if (activeFilterTab === 'favorites') {
      list = list.filter(s => favorites.includes(s.id));
    } else if (activeFilterTab === 'trending') {
      // Mock trending: stickers with price or specific badges
      list = list.slice(0, 15);
    } else if (activeFilterTab === 'new') {
      list = list.slice(-15).reverse();
    }
    return list;
  }, [stickers, activeFilterTab, favorites]);

  // Progressive rendering to prevent massive DOM insertion & decode blocking
  const [displayLimit, setDisplayLimit] = useState<number>(24);

  useEffect(() => {
    setDisplayLimit(24);
  }, [searchQuery, selectedCategory, activeFilterTab]);

  const visibleStickers = useMemo(() => {
    return displayedStickers.slice(0, displayLimit);
  }, [displayedStickers, displayLimit]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
      if (displayLimit < displayedStickers.length) {
        setDisplayLimit(prev => Math.min(prev + 24, displayedStickers.length));
      }
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop Overlay */}
      <div
        onClick={handleClose}
        data-testid="mobile-graphics-backdrop"
        className="lg:hidden fixed inset-0 z-[105] bg-black/50 transition-opacity duration-200"
      />

      {/* Modern Bottom Sheet Drawer (Scene 03) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={locale === 'tr' ? 'Grafik ve Çıkartma Galerisi' : locale === 'en' ? 'Graphics & Sticker Library' : 'مكتبة الرسومات والملصقات'}
        data-testid="mobile-mug-graphics-drawer"
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))]",
          "h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "max-h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "rounded-t-3xl shadow-lg border-t border-slate-200 flex flex-col overflow-hidden z-[110] bg-white animate-in slide-in-from-bottom duration-150"
        )}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Top Grab Handle Pill */}
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-2 shrink-0 cursor-grab" />

        {/* Drawer Header (Icon + Title + Badge + Close Button) */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2 border-b border-slate-100 bg-white shrink-0 select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <ImageIcon size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 font-heading">
                  {locale === 'tr' ? 'Grafikler' : locale === 'en' ? 'Graphics' : 'الرسومات'}
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                  {displayedStickers.length}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onOpenFullGallery && (
              <button
                type="button"
                onClick={onOpenFullGallery}
                className="text-[11px] font-bold text-purple-700 hover:text-purple-900 px-2.5 py-1 rounded-lg hover:bg-purple-50 transition cursor-pointer flex items-center gap-1"
              >
                <Box size={13} />
                <span>{locale === 'tr' ? 'Tümü' : locale === 'en' ? 'All' : 'الكل'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="mobile-graphics-drawer-close"
              onClick={handleClose}
              aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Search Input Bar */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              data-testid="mobile-graphics-search-input"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                locale === 'tr'
                  ? 'Grafik veya çıkartma ara...'
                  : locale === 'en'
                  ? 'Search graphics...'
                  : 'ابحث عن رسومات...'
              }
              className="w-full text-xs ps-8 pe-7 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Filter Row 1: Presets (Tümü, Popüler, Yeni, Favoriler) */}
        <div className="px-4 pt-2 pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 border-b border-slate-100 bg-white">
          <button
            type="button"
            data-testid="mobile-graphics-filter-all"
            onClick={() => setActiveFilterTab('all')}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer shrink-0",
              activeFilterTab === 'all'
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            <LayoutGrid size={12} />
            <span>{locale === 'tr' ? 'Tümü' : locale === 'en' ? 'All' : 'الكل'}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-graphics-filter-trending"
            onClick={() => setActiveFilterTab('trending')}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer shrink-0",
              activeFilterTab === 'trending'
                ? "bg-amber-500 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            <Flame size={12} className={activeFilterTab === 'trending' ? 'text-white' : 'text-amber-500'} />
            <span>{locale === 'tr' ? 'Popüler' : locale === 'en' ? 'Trending' : 'الشائع'}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-graphics-filter-new"
            onClick={() => setActiveFilterTab('new')}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer shrink-0",
              activeFilterTab === 'new'
                ? "bg-purple-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            <Star size={12} className={activeFilterTab === 'new' ? 'text-white' : 'text-purple-500'} />
            <span>{locale === 'tr' ? 'Yeni' : locale === 'en' ? 'New' : 'جديد'}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-graphics-filter-favorites"
            onClick={() => setActiveFilterTab('favorites')}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer shrink-0",
              activeFilterTab === 'favorites'
                ? "bg-rose-500 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            <Heart size={12} className={activeFilterTab === 'favorites' ? 'text-white fill-white' : 'text-rose-500'} />
            <span>
              {locale === 'tr' ? 'Favoriler' : locale === 'en' ? 'Favorites' : 'المفضلة'}
              {favorites.length > 0 && ` (${favorites.length})`}
            </span>
          </button>
        </div>

        {/* Filter Row 2: Category Pills (Icons + Names from Project) */}
        {categories.length > 1 && (
          <div className="px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-slate-50 border-b border-slate-100">
            {categories.map((cat) => {
              const isSelected = (cat.id === 'all' && selectedCategory === 'all') || selectedCategory === cat.name;
              const catName = getCategoryLocalizedName(cat, locale);
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`mobile-graphics-category-${cat.id}`}
                  onClick={() => onSelectCategory(cat.id === 'all' ? 'all' : cat.name)}
                  className={cn(
                    "px-2.5 py-1 rounded-xl text-[11px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1 border",
                    isSelected
                      ? "bg-purple-100 border-purple-400 text-purple-900 shadow-xs"
                      : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                  )}
                >
                  <span>{catName}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Sticker Cards Grid (Scene 03 Grid) */}
        <div
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 custom-scrollbar"
        >
          {displayedStickers.length === 0 ? (
            <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <ImageIcon size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-500">
                {locale === 'tr'
                  ? 'Eşleşen grafik bulunamadı'
                  : locale === 'en'
                  ? 'No matching graphics found'
                  : 'لم يتم العثور على رسومات مطابقة'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5" id="mobileMugStickerGrid">
              {visibleStickers.map((sticker, idx) => {
                const isFav = favorites.includes(sticker.id);
                const isSelected = selectedStickerId === sticker.id;
                const isPaid = typeof sticker.price === 'number' && sticker.price > 0;

                return (
                  <div
                    key={sticker.id}
                    role="button"
                    tabIndex={0}
                    data-testid="mobile-sticker-card"
                    data-asset-id={sticker.id}
                    title={sticker.name}
                    onClick={() => {
                      setSelectedStickerId(sticker.id);
                      onSelectSticker(sticker);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStickerId(sticker.id);
                        onSelectSticker(sticker);
                      }
                    }}
                    className={cn(
                      "relative group bg-slate-50 hover:bg-white border rounded-2xl p-2 cursor-pointer aspect-square min-h-[44px] flex flex-col items-center justify-between transition-all active:scale-95 overflow-hidden shadow-xs hover:shadow-md",
                      isSelected
                        ? "border-purple-600 ring-2 ring-purple-500/30 bg-purple-50/20"
                        : "border-slate-200 hover:border-purple-400"
                    )}
                  >
                    {/* Top Favorite Heart Toggle */}
                    <button
                      type="button"
                      aria-label="Favorite"
                      onClick={(e) => toggleFavorite(sticker.id, e)}
                      className="absolute top-1.5 end-1.5 z-10 w-6 h-6 rounded-full bg-white/80 hover:bg-white flex items-center justify-center text-slate-400 hover:text-rose-500 shadow-xs transition cursor-pointer"
                    >
                      <Heart
                        size={12}
                        className={isFav ? "fill-rose-500 text-rose-500" : "text-slate-400"}
                      />
                    </button>

                    {/* Selected Checkmark Badge */}
                    {isSelected && (
                      <div className="absolute top-1.5 start-1.5 z-10 w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-xs">
                        <Check size={11} strokeWidth={3} />
                      </div>
                    )}

                    {/* Artwork Preview (Uses Protected AssetPreviewImage) */}
                    <div className="flex-1 w-full flex items-center justify-center py-1">
                      <AssetPreviewImage
                        asset={sticker}
                        alt={sticker.name}
                        eager={false}
                        className="w-14 h-14 object-contain drop-shadow-xs group-hover:scale-105 transition duration-200 pointer-events-none"
                      />
                    </div>

                    {/* Bottom Pricing Badge */}
                    <div className="w-full flex justify-center pt-1">
                      {isPaid ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-200">
                          ₺ {sticker.price}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {locale === 'tr' ? 'Ücretsiz' : locale === 'en' ? 'Free' : 'مجاني'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
});
