"use client";

import React, { useState } from 'react';
import {
  Target,
  ArrowDown,
  ArrowUp,
  Trash2,
  Copy,
  Lock,
  Unlock,
  FlipHorizontal,
  FlipVertical,
  Minus,
  Plus,
  RotateCw,
  Move,
  Wand2,
  ChevronUp,
  ChevronDown,
  AlignCenter,
  ArrowUpDown,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface MobileMugActionDeckProps {
  activeObject: any;
  onCenter: () => void;
  onCenterHorizontal?: () => void;
  onCenterVertical?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleLock: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onFlipX?: () => void;
  onFlipY?: () => void;
  onScale?: (factor: number) => void;
  onRotate?: (deltaDegree: number) => void;
  onNudge?: (dx: number, dy: number) => void;
  onRemoveBackground?: () => void;
  liveDimensions?: {
    widthCm: string;
    heightCm: string;
    effectiveDpi?: number;
    qualityLevel?: 'excellent' | 'acceptable' | 'low' | 'poor' | string;
    isOpaqueJpg?: boolean;
    isScaling?: boolean;
  } | null;
  onOpenControls?: () => void;
  locale: string;
}

export function MobileMugActionDeck({
  activeObject,
  onCenter,
  onCenterHorizontal,
  onCenterVertical,
  onDuplicate,
  onDelete,
  onToggleLock,
  onBringForward,
  onSendBackward,
  onFlipX,
  onFlipY,
  onScale,
  onRotate,
  onNudge,
  onRemoveBackground,
  liveDimensions,
  onOpenControls,
  locale,
}: MobileMugActionDeckProps) {
  const [showMoreTools, setShowMoreTools] = useState(false);
  const isLocked = Boolean(activeObject?.lockMovementX);

  if (!activeObject) return null;

  return (
    <div
      data-testid="mobile-mug-action-deck"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="lg:hidden fixed bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))] left-2 right-2 z-[105] select-none animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      <div className="w-full bg-slate-900/95 backdrop-blur-xl text-white rounded-2xl border border-slate-700/80 shadow-2xl p-1.5 flex flex-col gap-1.5">
        {/* Expanded Secondary Tools Drawer (if toggled) */}
        {showMoreTools && (
          <div className="w-full pt-1 pb-1 px-1 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-1 text-xs">
            {/* Horizontal & Vertical Alignment */}
            <div className="flex items-center gap-0.5 bg-slate-800/90 rounded-xl p-0.5 border border-slate-700/60">
              {onCenterHorizontal && (
                <button
                  type="button"
                  onClick={onCenterHorizontal}
                  className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Yatay Ortala' : locale === 'ar' ? 'توسيط أفقي' : 'Center Horizontal'}
                >
                  <AlignCenter size={16} />
                </button>
              )}
              {onCenterVertical && (
                <button
                  type="button"
                  onClick={onCenterVertical}
                  className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Dikey Ortala' : locale === 'ar' ? 'توسيط عمودي' : 'Center Vertical'}
                >
                  <ArrowUpDown size={16} />
                </button>
              )}
            </div>

            {/* Mirror / Flip */}
            <div className="flex items-center gap-0.5 bg-slate-800/90 rounded-xl p-0.5 border border-slate-700/60">
              {onFlipX && (
                <button
                  type="button"
                  onClick={onFlipX}
                  className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Yatay Çevir' : locale === 'ar' ? 'انعكاس أفقي' : 'Flip Horizontal'}
                >
                  <FlipHorizontal size={16} />
                </button>
              )}
              {onFlipY && (
                <button
                  type="button"
                  onClick={onFlipY}
                  className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Dikey Çevir' : locale === 'ar' ? 'انعكاس رأسي' : 'Flip Vertical'}
                >
                  <FlipVertical size={16} />
                </button>
              )}
            </div>

            {/* Scale Stepper */}
            {onScale && (
              <div className="flex items-center bg-slate-800/90 rounded-xl p-0.5 border border-slate-700/60">
                <button
                  type="button"
                  onClick={() => onScale(0.9)}
                  className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Küçült' : locale === 'ar' ? 'تصغير' : 'Scale Down'}
                >
                  <Minus size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onScale(1.1)}
                  className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-slate-200 hover:text-amber-400 active:scale-90 transition cursor-pointer"
                  title={locale === 'tr' ? 'Büyüt' : locale === 'ar' ? 'تكبير' : 'Scale Up'}
                >
                  <Plus size={15} />
                </button>
              </div>
            )}

            {/* Rotate Stepper */}
            {onRotate && (
              <button
                type="button"
                onClick={() => onRotate(15)}
                className="min-h-[44px] px-2.5 py-1 bg-slate-800/90 hover:bg-slate-700 text-slate-200 rounded-xl flex items-center gap-1 border border-slate-700/60 active:scale-90 transition cursor-pointer"
                title={locale === 'tr' ? '15° Döndür' : locale === 'ar' ? 'تدوير 15°' : 'Rotate 15°'}
              >
                <RotateCw size={15} className="text-amber-400" />
                <span className="text-[10px] font-bold">15°</span>
              </button>
            )}

            {/* Remove Background (if JPG) */}
            {liveDimensions?.isOpaqueJpg && onRemoveBackground && (
              <button
                type="button"
                onClick={onRemoveBackground}
                className="min-h-[44px] px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl flex items-center gap-1 font-bold text-xs active:scale-90 transition cursor-pointer shadow-xs"
              >
                <Wand2 size={14} />
                <span>{locale === 'tr' ? 'Arka Planı Sil' : locale === 'ar' ? 'تفريغ' : 'Remove BG'}</span>
              </button>
            )}

            {/* Physical Dimensions & DPI Pill */}
            {liveDimensions && (
              <div
                className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 text-slate-200 border border-slate-700/60 font-mono text-[10px] shrink-0"
                dir="ltr"
              >
                <Ruler size={13} className="text-amber-400 shrink-0" />
                <span className="font-bold text-amber-300">{liveDimensions.widthCm}×{liveDimensions.heightCm} cm</span>
                {(liveDimensions.effectiveDpi ?? 0) > 0 && (
                  <span className={cn(
                    "text-[9px] font-bold px-1.5 py-0.2 rounded",
                    liveDimensions.qualityLevel === 'excellent' ? "bg-emerald-500/20 text-emerald-300" :
                    liveDimensions.qualityLevel === 'acceptable' ? "bg-amber-500/20 text-amber-300" :
                    "bg-red-500/20 text-red-300"
                  )}>
                    {liveDimensions.effectiveDpi} DPI
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Primary Action Deck Row (Matching Scene 02) */}
        <div className="w-full flex items-center justify-between gap-1 overflow-x-auto no-scrollbar py-0.5">
          {/* 1. Ortala (Center) */}
          <button
            type="button"
            onClick={onCenter}
            data-testid="mobile-action-center"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
          >
            <Target size={17} className="text-amber-400 shrink-0" />
            <span className="text-[9.5px] font-bold mt-0.5 leading-none">
              {locale === 'tr' ? 'Ortala' : locale === 'ar' ? 'توسيط' : 'Center'}
            </span>
          </button>

          {/* 2. Arkaya Gönder (Backward) */}
          <button
            type="button"
            onClick={onSendBackward}
            data-testid="mobile-action-backward"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
          >
            <ArrowDown size={17} className="text-slate-300 shrink-0" />
            <span className="text-[9.5px] font-bold mt-0.5 leading-none">
              {locale === 'tr' ? 'Arkaya' : locale === 'ar' ? 'للخلف' : 'Back'}
            </span>
          </button>

          {/* 3. Öne Getir (Forward) */}
          <button
            type="button"
            onClick={onBringForward}
            data-testid="mobile-action-forward"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
          >
            <ArrowUp size={17} className="text-slate-300 shrink-0" />
            <span className="text-[9.5px] font-bold mt-0.5 leading-none">
              {locale === 'tr' ? 'Öne' : locale === 'ar' ? 'للأمام' : 'Front'}
            </span>
          </button>

          {/* 4. Sil (Delete - Red prominence as in Scene 02) */}
          <button
            type="button"
            onClick={onDelete}
            data-testid="mobile-action-delete"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-red-400 hover:text-red-300 hover:bg-red-950/40 transition active:scale-95 cursor-pointer"
          >
            <Trash2 size={17} className="text-red-500 shrink-0" />
            <span className="text-[9.5px] font-extrabold mt-0.5 leading-none text-red-400">
              {locale === 'tr' ? 'Sil' : locale === 'ar' ? 'حذف' : 'Delete'}
            </span>
          </button>

          {/* 5. Çoğalt (Duplicate) */}
          <button
            type="button"
            onClick={onDuplicate}
            data-testid="mobile-action-duplicate"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
          >
            <Copy size={17} className="text-slate-300 shrink-0" />
            <span className="text-[9.5px] font-bold mt-0.5 leading-none">
              {locale === 'tr' ? 'Çoğalt' : locale === 'ar' ? 'تكرار' : 'Copy'}
            </span>
          </button>

          {/* 6. Kilitle (Lock / Unlock) */}
          <button
            type="button"
            onClick={onToggleLock}
            data-testid="mobile-action-lock"
            className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
          >
            {isLocked ? (
              <Lock size={17} className="text-amber-400 shrink-0" />
            ) : (
              <Unlock size={17} className="text-slate-300 shrink-0" />
            )}
            <span className="text-[9.5px] font-bold mt-0.5 leading-none">
              {isLocked
                ? (locale === 'tr' ? 'Kilitli' : locale === 'ar' ? 'مقفل' : 'Locked')
                : (locale === 'tr' ? 'Kilitle' : locale === 'ar' ? 'قفل' : 'Lock')}
            </span>
          </button>

          {/* 7. Kontrol (Controls Drawer Trigger - Scene 07) */}
          {onOpenControls && (
            <button
              type="button"
              onClick={onOpenControls}
              data-testid="mobile-action-controls"
              className="flex-1 min-w-[50px] min-h-[44px] py-1 px-1 rounded-xl flex flex-col items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
            >
              <SlidersHorizontal size={17} className="text-amber-400 shrink-0" />
              <span className="text-[9.5px] font-bold mt-0.5 leading-none">
                {locale === 'tr' ? 'Kontrol' : locale === 'ar' ? 'تحكم' : 'Controls'}
              </span>
            </button>
          )}

          {/* 8. More Tools Toggle */}
          <button
            type="button"
            onClick={() => setShowMoreTools(v => !v)}
            data-testid="mobile-action-more-toggle"
            className={cn(
              "min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center transition active:scale-95 cursor-pointer",
              showMoreTools ? "bg-slate-800 text-amber-400 font-bold" : "text-slate-400 hover:text-white"
            )}
            title={locale === 'tr' ? 'Diğer Araçlar' : locale === 'ar' ? 'أدوات إضافية' : 'More Tools'}
          >
            {showMoreTools ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
            <span className="text-[8.5px] font-semibold mt-0.5 leading-none">
              {showMoreTools ? '•••' : '•••'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
