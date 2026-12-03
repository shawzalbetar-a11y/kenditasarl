"use client";

import React from 'react';
import { useTranslations } from 'next-intl';
import { Rotate3d, Coffee, Layers, SlidersHorizontal } from 'lucide-react';
import type { MugMeta } from '@/lib/productStudioProfile';
import type { MugPrintMode } from '@/components/editor/MugStudioControls';
import { cn } from '@/lib/utils';

interface MobileMugStudioHeaderProps {
  activeMode: MugPrintMode;
  onSelectMode: (mode: MugPrintMode) => void;
  allowedPlacements?: string[];
  mugMeta: MugMeta;
  productData: any;
  selectedColor?: string;
  selectedSize?: string;
  onOpen3DPreview: () => void;
  onOpenControls?: () => void;
  isControlsOpen?: boolean;
  locale: string;
  thumbnailUrl?: string;
}

export function MobileMugStudioHeader({
  activeMode,
  onSelectMode,
  allowedPlacements,
  mugMeta,
  productData,
  selectedColor = 'white',
  selectedSize = '11oz',
  onOpen3DPreview,
  onOpenControls,
  isControlsOpen = false,
  locale,
  thumbnailUrl,
}: MobileMugStudioHeaderProps) {
  const tMug = useTranslations('MugStudio');

  const productName =
    productData?.[`name_${locale}`] ||
    productData?.name ||
    (locale === 'tr' ? 'Seramik Kupa' : locale === 'ar' ? 'كوب سيراميك' : 'Ceramic Mug');

  const colorLabel =
    selectedColor === 'white' || selectedColor === '#ffffff'
      ? (locale === 'tr' ? 'Beyaz' : locale === 'ar' ? 'أبيض' : 'White')
      : selectedColor;

  return (
    <div
      data-testid="mobile-mug-studio-header"
      className="lg:hidden w-full landscape:w-auto flex flex-col landscape:flex-row items-center gap-1 landscape:gap-1.5 px-1.5 pt-0.5 pb-0.5 select-none shrink-0 z-30"
    >
      {/* 1. Mode Switcher Bar (360° Wrap / Single Front / Two-Sided) */}
      <div
        role="tablist"
        aria-label={locale === 'tr' ? 'Baskı Alanı Modu' : locale === 'ar' ? 'وضع مساحة الطباعة' : 'Print Area Mode'}
        className="w-full landscape:w-auto bg-white/90 backdrop-blur-md p-1 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-1"
      >
        {/* Mode 1: 360° Full Wrap */}
        {mugMeta.supportsFullWrap && (
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'mug_full_wrap'}
            data-testid="mobile-mug-mode-full-wrap"
            hidden={!!allowedPlacements && !['mug_full_wrap'].every(id => allowedPlacements.includes(id))}
            onClick={() => onSelectMode('mug_full_wrap')}
            className={cn(
              "flex-1 min-h-[44px] px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap active:scale-95",
              activeMode === 'mug_full_wrap'
                ? "bg-slate-900 text-white shadow-sm font-black"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            )}
          >
            <Rotate3d
              size={14}
              className={cn("shrink-0", activeMode === 'mug_full_wrap' ? "text-amber-400" : "text-slate-400")}
            />
            <span className="truncate">{tMug('modeFullWrap')}</span>
          </button>
        )}

        {/* Mode 2: Single Front */}
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'mug_front'}
          data-testid="mobile-mug-mode-front"
          hidden={!!allowedPlacements && !['mug_front'].every(id => allowedPlacements.includes(id))}
          onClick={() => onSelectMode('mug_front')}
          className={cn(
            "flex-1 min-h-[44px] px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap active:scale-95",
            activeMode === 'mug_front'
              ? "bg-slate-900 text-white shadow-sm font-black"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          )}
        >
          <Coffee
            size={14}
            className={cn("shrink-0", activeMode === 'mug_front' ? "text-amber-400" : "text-slate-400")}
          />
          <span className="truncate">{tMug('modeSingleFront')}</span>
        </button>

        {/* Mode 3: Two-Sided */}
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'mug_two_sided'}
          data-testid="mobile-mug-mode-two-sided"
          hidden={!!allowedPlacements && !['mug_front', 'mug_back'].every(id => allowedPlacements.includes(id))}
          onClick={() => onSelectMode('mug_two_sided')}
          className={cn(
            "flex-1 min-h-[44px] px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap active:scale-95",
            activeMode === 'mug_two_sided'
              ? "bg-slate-900 text-white shadow-sm font-black"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          )}
        >
          <Layers
            size={14}
            className={cn("shrink-0", activeMode === 'mug_two_sided' ? "text-blue-400" : "text-slate-400")}
          />
          <span className="truncate">{tMug('modeTwoSided')}</span>
        </button>
      </div>

      {/* 2. Product Summary & 3D Preview Card */}
      <div className="w-full landscape:w-auto bg-white/95 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2 overflow-hidden">
        {/* Left Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0 relative z-10">
          {/* 3D Preview CTA Button */}
          <button
            type="button"
            onClick={onOpen3DPreview}
            data-testid="mobile-mug-3d-preview-btn"
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-95 text-white font-black text-xs flex items-center gap-1 shadow-xs cursor-pointer shrink-0 transition-all"
          >
            <Rotate3d size={15} className="shrink-0 animate-pulse" />
            <span>{locale === 'tr' ? '3D' : locale === 'ar' ? '3D' : '3D'}</span>
          </button>

          {/* Scene 07 Controls & Guides Bottom Sheet Trigger */}
          {onOpenControls && (
            <button
              type="button"
              onClick={onOpenControls}
              data-testid="mobile-open-controls-btn"
              className={cn(
                "min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0",
                isControlsOpen
                  ? "bg-amber-500 text-white border-amber-600 shadow-xs"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
              )}
              title={locale === 'tr' ? 'Kontrol & Kılavuzlar' : locale === 'ar' ? 'التحكم والمحاذاة' : 'Controls & Guides'}
            >
              <SlidersHorizontal size={15} className={isControlsOpen ? "text-white" : "text-amber-600"} />
              <span className="text-[11px] font-bold">{locale === 'tr' ? 'Kontrol' : locale === 'ar' ? 'التحكم' : 'Controls'}</span>
            </button>
          )}
        </div>

        <div className="w-px h-6 bg-slate-200 shrink-0" />

        {/* Product Spec Details & Thumbnail */}
        <div className="flex items-center gap-1.5 min-w-0 justify-end flex-1 pointer-events-none select-none overflow-hidden">
          <div className="flex flex-col items-end min-w-0 text-end">
            <span className="font-heading font-black text-xs text-slate-900 truncate max-w-[90px] xs:max-w-[130px] sm:max-w-[200px]">
              {productName}
            </span>
            <span className="text-[10px] text-slate-500 font-bold truncate">
              {selectedSize} • {colorLabel}
            </span>
          </div>

          {thumbnailUrl ? (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-50 border border-slate-200/80 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
              <img src={thumbnailUrl} alt={productName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-400 shrink-0">
              <Coffee size={16} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
