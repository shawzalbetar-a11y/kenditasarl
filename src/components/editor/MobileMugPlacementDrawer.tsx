"use client";

import React from 'react';
import {
  X,
  Target,
  Check,
  Coffee,
  Sparkles,
  Layers,
  ArrowRightLeft,
  Copy,
  Info,
  Shield,
  AlertTriangle,
  Rotate3d,
  Maximize
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MugPrintMode, MugPanoramaZone } from './MugStudioControls';
import type { MugMeta } from '@/lib/productStudioProfile';

export interface MobileMugPlacementDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  allowedPlacements?: string[];
  activeMode: MugPrintMode;
  activeFace: string;
  onSelectMode: (mode: MugPrintMode) => void;
  onSelectFace: (face: string) => void;
  onDuplicateToOpposite?: () => void;
  mugMeta: MugMeta;
  productData?: any;
  locale?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function MobileMugPlacementDrawer({
  isOpen,
  onClose,
  allowedPlacements,
  activeMode,
  activeFace,
  onSelectMode,
  onSelectFace,
  onDuplicateToOpposite,
  mugMeta,
  productData,
  locale = 'tr',
  triggerRef,
}: MobileMugPlacementDrawerProps) {
  const isRtl = locale === 'ar';

  const handleClose = () => {
    onClose();
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        triggerRef?.current?.focus({ preventScroll: true });
      });
    }
  };

  if (!isOpen) return null;

  // Filter modes allowed by product configuration
  const supportsWrap =
    mugMeta.supportsFullWrap &&
    (!allowedPlacements || allowedPlacements.includes('mug_full_wrap'));
  const supportsSingle =
    !allowedPlacements || allowedPlacements.includes('mug_front');
  const supportsTwoSided =
    !allowedPlacements ||
    (allowedPlacements.includes('mug_front') && allowedPlacements.includes('mug_back'));

  const isMagic = mugMeta.mugStyle === 'magic';
  const isInnerColor = mugMeta.mugStyle === 'inner_color';

  return (
    <>
      {/* Backdrop Overlay */}
      <div
        onClick={handleClose}
        data-testid="mobile-placement-backdrop"
        className="lg:hidden fixed inset-0 z-[105] bg-black/45 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Modern Placements Bottom Sheet */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={
          locale === 'tr'
            ? 'Baskı Alanı ve Yerleşim Seçimi'
            : locale === 'en'
            ? 'Print Area & Placement Selection'
            : 'اختيار منطقة الطباعة والتموضع'
        }
        data-testid="mobile-mug-placement-drawer"
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))]",
          "h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))] max-h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col overflow-hidden z-[110] bg-white transition-all duration-200"
        )}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Top Grab Handle Pill */}
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-1.5 shrink-0" />

        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-white shrink-0 select-none">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Target size={14} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 font-heading">
                {locale === 'tr'
                  ? 'Baskı Alanı & Yerleşim'
                  : locale === 'en'
                  ? 'Print Area & Placements'
                  : 'مناطق الطباعة والتموضع'}
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold">
                {locale === 'tr'
                  ? 'Kupanız için onaylı baskı düzenini seçin'
                  : locale === 'en'
                  ? 'Choose certified print layout for your mug'
                  : 'اختر نسق الطباعة المعتمد لكوبك'}
              </p>
            </div>
          </div>

          {/* Close Button */}
          <button
            type="button"
            data-testid="mobile-placement-drawer-close"
            onClick={handleClose}
            aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Content Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 space-y-3 custom-scrollbar">

          {/* MODE SELECTION CARDS */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              {locale === 'tr' ? 'Baskı Düzenleri' : locale === 'en' ? 'Print Layouts' : 'أنماط الطباعة'}
            </span>

            {/* 1. Full Panoramic Wrap (360°) */}
            {supportsWrap && (
              <div
                role="button"
                aria-selected={activeMode === 'mug_full_wrap'}
                data-testid="mobile-placement-mode-full-wrap"
                onClick={() => onSelectMode('mug_full_wrap')}
                className={cn(
                  "p-3 rounded-2xl border transition-all cursor-pointer relative flex flex-col gap-2",
                  activeMode === 'mug_full_wrap'
                    ? "border-amber-500 bg-amber-50/60 shadow-xs ring-1 ring-amber-500/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-8 h-8 rounded-xl flex items-center justify-center font-bold shrink-0",
                      activeMode === 'mug_full_wrap' ? "bg-amber-500 text-white shadow-xs" : "bg-slate-100 text-slate-700"
                    )}>
                      <Maximize size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <span>{locale === 'tr' ? '360° Tam Çevre Baskı' : locale === 'en' ? 'Full Panoramic Wrap (360°)' : 'طباعة بانورامية حول الكوب (360°)'}</span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {locale === 'tr' ? 'Popüler' : locale === 'en' ? 'Popular' : 'شائع'}
                        </span>
                      </h4>
                      <p className="text-[10px] text-slate-500">
                        {locale === 'tr' ? 'Kulbun iki yanına kadar uzanan kesintisiz panoramik baskı' : locale === 'en' ? 'Seamless panoramic wrap across entire outer cylinder' : 'طباعة محيطية مستمرة تغطي كامل الكوب حتى المقبض'}
                      </p>
                    </div>
                  </div>

                  {activeMode === 'mug_full_wrap' && (
                    <div className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Check size={12} strokeWidth={3} />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-100 font-bold">
                  <span className="text-slate-500 font-mono">
                    23.0 × 9.5 cm (1840 × 760 px)
                  </span>
                  <span className="text-amber-700">
                    {locale === 'tr' ? 'Tavsiye Edilen' : locale === 'en' ? 'Recommended' : 'موصى به'}
                  </span>
                </div>
              </div>
            )}

            {/* 2. Single Front Face */}
            {supportsSingle && (
              <div
                role="button"
                aria-selected={activeMode === 'mug_front'}
                data-testid="mobile-placement-mode-front"
                onClick={() => onSelectMode('mug_front')}
                className={cn(
                  "p-3 rounded-2xl border transition-all cursor-pointer relative flex flex-col gap-2",
                  activeMode === 'mug_front'
                    ? "border-slate-900 bg-slate-50 shadow-xs ring-1 ring-slate-900/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-8 h-8 rounded-xl flex items-center justify-center font-bold shrink-0",
                      activeMode === 'mug_front' ? "bg-slate-900 text-white shadow-xs" : "bg-slate-100 text-slate-700"
                    )}>
                      <Coffee size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-900">
                        {locale === 'tr' ? 'Tek Yüz Baskı (Ön)' : locale === 'en' ? 'Single Front Face' : 'طباعة على وجه واحد (أمامي)'}
                      </h4>
                      <p className="text-[10px] text-slate-500">
                        {locale === 'tr' ? 'Kulbun tam karşısında ortalanmış tek logo veya görsel' : locale === 'en' ? 'Centered logo or artwork opposite the handle' : 'شعار أو تصميم ممركز في الواجهة المقابلة للمقبض'}
                      </p>
                    </div>
                  </div>

                  {activeMode === 'mug_front' && (
                    <div className="w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Check size={12} strokeWidth={3} />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-100 font-bold">
                  <span className="text-slate-500 font-mono">
                    8.0 × 9.5 cm
                  </span>
                  <span className="text-slate-700">
                    {locale === 'tr' ? 'Standart' : locale === 'en' ? 'Standard' : 'قياسي'}
                  </span>
                </div>
              </div>
            )}

            {/* 3. Two-Sided Print */}
            {supportsTwoSided && (
              <div
                role="button"
                aria-selected={activeMode === 'mug_two_sided'}
                data-testid="mobile-placement-mode-two-sided"
                onClick={() => onSelectMode('mug_two_sided')}
                className={cn(
                  "p-3 rounded-2xl border transition-all cursor-pointer relative flex flex-col gap-2",
                  activeMode === 'mug_two_sided'
                    ? "border-blue-600 bg-blue-50/60 shadow-xs ring-1 ring-blue-600/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-8 h-8 rounded-xl flex items-center justify-center font-bold shrink-0",
                      activeMode === 'mug_two_sided' ? "bg-blue-600 text-white shadow-xs" : "bg-slate-100 text-slate-700"
                    )}>
                      <Layers size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-900">
                        {locale === 'tr' ? 'Çift Yüz Baskı (Ön & Arka)' : locale === 'en' ? 'Two-Sided Print' : 'طباعة على وجهين (أمامي وخلفي)'}
                      </h4>
                      <p className="text-[10px] text-slate-500">
                        {locale === 'tr' ? 'Kupanın her iki yüzeyine birbirinden bağımsız tasarımlar' : locale === 'en' ? 'Independent artwork on both sides of the mug' : 'تصميمان مستقلان على كلا جانبي الكوب'}
                      </p>
                    </div>
                  </div>

                  {activeMode === 'mug_two_sided' && (
                    <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Check size={12} strokeWidth={3} />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-100 font-bold">
                  <span className="text-slate-500 font-mono">
                    8.0 × 9.5 cm (x2)
                  </span>
                  <span className="text-blue-700">
                    {locale === 'tr' ? 'Çift Yüz' : locale === 'en' ? 'Two Sided' : 'وجهان'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* TWO-SIDED FACE SWITCHER (Shown only when Two-Sided mode is active) */}
          {activeMode === 'mug_two_sided' && (
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <ArrowRightLeft size={14} className="text-blue-700" />
                  <span>{locale === 'tr' ? 'Aktif Tasarım Yüzeyi' : locale === 'en' ? 'Active Design Face' : 'وجه التصميم النشط'}</span>
                </span>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                  {activeFace === 'back'
                    ? (locale === 'tr' ? 'Arka Yüz' : locale === 'en' ? 'Back Face' : 'الوجه الخلفي')
                    : (locale === 'tr' ? 'Ön Yüz' : locale === 'en' ? 'Front Face' : 'الوجه الأمامي')}
                </span>
              </div>

              {/* Front / Back Switcher Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mobile-placement-face-front"
                  onClick={() => onSelectFace('front')}
                  className={cn(
                    "py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs",
                    activeFace !== 'back'
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  )}
                >
                  <Coffee size={14} />
                  <span>{locale === 'tr' ? 'Ön Yüz' : locale === 'en' ? 'Front Face' : 'الوجه الأمامي'}</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-placement-face-back"
                  onClick={() => onSelectFace('back')}
                  className={cn(
                    "py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs",
                    activeFace === 'back'
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                  )}
                >
                  <Coffee size={14} className="scale-x-[-1]" />
                  <span>{locale === 'tr' ? 'Arka Yüz' : locale === 'en' ? 'Back Face' : 'الوجه الخلفي'}</span>
                </button>
              </div>

              {/* Duplicate to Opposite Face Button */}
              {onDuplicateToOpposite && (
                <button
                  type="button"
                  data-testid="mobile-placement-duplicate-face"
                  onClick={onDuplicateToOpposite}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-blue-300 text-blue-700 hover:bg-blue-100/60 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs mt-1"
                >
                  <Copy size={13} />
                  <span>
                    {activeFace === 'back'
                      ? (locale === 'tr' ? 'Arka Yüzü Ön Yüze Kopyala' : locale === 'en' ? 'Duplicate Back to Front' : 'نسخ الخلف إلى الأمام')
                      : (locale === 'tr' ? 'Ön Yüzü Arka Yüze Kopyala' : locale === 'en' ? 'Duplicate Front to Back' : 'نسخ الأمام إلى الخلف')}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* 360° WRAP ZONE & HANDLE GUIDE CARD */}
          {activeMode === 'mug_full_wrap' && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2 animate-in fade-in duration-150 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <Shield size={14} className="text-amber-600 shrink-0" />
                <span>{locale === 'tr' ? '360° Panoramik Yerleşim Bölgeleri' : locale === 'en' ? '360° Panoramic Zones' : 'مناطق التقسيم البانورامي 360°'}</span>
              </div>

              {/* Visual 3-Zone Breakdown Bar */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-white rounded-xl border border-amber-300/60 text-center font-bold text-[10px]">
                <div className="p-1.5 rounded-lg bg-slate-50 text-slate-700">
                  <p>{locale === 'tr' ? 'Sol Yüzey' : locale === 'en' ? 'Left Zone' : 'الجهة اليسرى'}</p>
                  <p className="text-[9px] text-slate-400 font-mono font-normal">X: 322 px</p>
                </div>
                <div className="p-1.5 rounded-lg bg-amber-100/80 text-amber-900 border border-amber-300">
                  <p>{locale === 'tr' ? 'Ön Orta' : locale === 'en' ? 'Front Center' : 'الوسط الأمامي'}</p>
                  <p className="text-[9px] text-amber-700 font-mono font-normal">X: 920 px</p>
                </div>
                <div className="p-1.5 rounded-lg bg-slate-50 text-slate-700">
                  <p>{locale === 'tr' ? 'Sağ Yüzey' : locale === 'en' ? 'Right Zone' : 'الجهة اليمنى'}</p>
                  <p className="text-[9px] text-slate-400 font-mono font-normal">X: 1518 px</p>
                </div>
              </div>

              {/* Handle Safe Clearance notice */}
              <p className="text-[10px] text-amber-800 leading-tight">
                {locale === 'tr'
                  ? '• Kulp kenarlarında 1.0 cm güvenlik boşluğu bırakılır. Baskı, kulbun her iki yanına kadar homojen uzanır.'
                  : locale === 'en'
                  ? '• A 1.0 cm clearance is maintained on both sides of the handle to prevent sublimation heating flaws.'
                  : '• يتم ترك هامش أمان 1.0 سم بجوار المقبض لضمان جودة الطباعة الحرارية دون عيوب.'}
              </p>
            </div>
          )}

          {/* Product Quality & Care Information */}
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-[10.5px] text-slate-600 space-y-1">
            <p className="font-bold text-slate-800 text-[11px] flex items-center gap-1">
              <Info size={13} className="text-slate-500" />
              <span>{locale === 'tr' ? 'Kupa Üretim ve Bakım Rehberi' : locale === 'en' ? 'Mug Production & Care Guide' : 'دليل الإنتاج والعناية'}</span>
            </p>
            <p>• {locale === 'tr' ? 'Baskı Türü: Yüksek Çözünürlüklü Süblimasyon & DTF Transfer' : locale === 'en' ? 'Print Type: High Definition Sublimation & DTF Transfer' : 'نوع الطباعة: تسامي عالي الدقة و DTF Transfer'}</p>
            <p>• {locale === 'tr' ? 'Bulaşık makinesinde 50°C altında yıkanabilir, renkleri solmaz' : locale === 'en' ? 'Dishwasher safe under 50°C, fade resistant colors' : 'آمن في غسالة الأطباق تحت 50 درجة مئوية وألوان تدوم طويلاً'}</p>
          </div>

        </div>
      </aside>
    </>
  );
}
