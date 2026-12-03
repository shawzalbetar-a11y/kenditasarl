"use client";

import { MugPrintMode } from './MugStudioControls';
import React, { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  X,
  Rotate3d,
  Flame,
  Snowflake,
  Pause,
  Play,
  ShoppingBag,
  ArrowLeft,
  Coffee,
  Sparkles,
} from 'lucide-react';
import type { MugMeta } from '@/lib/productStudioProfile';
import {
  Mug3DCanvas,
  normalizeMugRad,
  MUG_CAMERA_ANGLES,
} from './Mug3DStage';
import { isFaceMatching } from '@/lib/printPlacementConfig';

export interface Mug3DPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  previewIntent: 'cart_confirm' | 'inspect' | null;
  frontDesignUrl?: string | null;
  backDesignUrl?: string | null;
  isFullWrapMode: boolean;
  activeMode?: MugPrintMode;
  singleFaceName?: string;
  mugMeta: MugMeta;
  selectedColorHex?: string;
  selectedColorLabel?: string;
  selectedCapacity?: string;
  totalPrice?: number;
  priceCurrency?: string;
  onConfirmAddToCart?: () => void;
}

export default function Mug3DPreviewModal({
  isOpen,
  onClose,
  previewIntent,
  frontDesignUrl,
  backDesignUrl,
  isFullWrapMode,
  activeMode,
  singleFaceName,
  mugMeta,
  selectedColorHex = '#ffffff',
  selectedColorLabel,
  selectedCapacity = '11oz',
  totalPrice,
  priceCurrency = '₺',
  onConfirmAddToCart,
}: Mug3DPreviewModalProps) {
  const t = useTranslations('MugStudio');
  const tPreview = useTranslations('Preview');
  const locale = useLocale();
  const isRtl = locale === 'ar';

  const [yawRad, setYawRad] = useState<number>(() =>
    isFullWrapMode ? MUG_CAMERA_ANGLES.thumbnailHero : MUG_CAMERA_ANGLES.front
  );
  const [tiltRad, setTiltRad] = useState<number>(0.26);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);

  const [heatRevealPct, setHeatRevealPct] = useState<number>(() =>
    mugMeta.mugStyle === 'magic' ? 25 : 100
  );
  const [isPouringAnim, setIsPouringAnim] = useState<boolean>(false);

  // Reset initial yaw cleanly whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    let initialYaw: number = MUG_CAMERA_ANGLES.front;
    if (isFullWrapMode) {
      initialYaw = MUG_CAMERA_ANGLES.thumbnailHero;
    } else if (activeMode === 'mug_two_sided') {
      initialYaw = isFaceMatching('back', singleFaceName) ? MUG_CAMERA_ANGLES.opposite : MUG_CAMERA_ANGLES.front;
    } else if (isFaceMatching('back', singleFaceName)) {
      initialYaw = MUG_CAMERA_ANGLES.opposite;
    } else {
      initialYaw = MUG_CAMERA_ANGLES.front;
    }
    setYawRad(initialYaw);
    setHeatRevealPct(mugMeta.mugStyle === 'magic' ? 15 : 100);
    setIsPouringAnim(false);
    setAutoSpin(false);
  }, [isOpen, isFullWrapMode, activeMode, singleFaceName, mugMeta.mugStyle]);

  // Auto-spin loop
  useEffect(() => {
    if (!isOpen || !autoSpin) return;
    let frameId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setYawRad((prev) => normalizeMugRad(prev + dt * 0.85));
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, autoSpin]);

  // Hot Drink Pour animation loop for Magic Mugs
  useEffect(() => {
    if (!isOpen || !isPouringAnim || mugMeta.mugStyle !== 'magic') return;
    let frameId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setHeatRevealPct((prev) => {
        const next = prev + dt * 36;
        if (next >= 100) {
          setIsPouringAnim(false);
          return 100;
        }
        return next;
      });
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, isPouringAnim, mugMeta.mugStyle]);

  if (!isOpen) return null;

  const isMagic = mugMeta.mugStyle === 'magic';

  return (
    <div
      data-testid="mug-3d-preview-modal"
      className="fixed inset-0 z-[1200] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl landscape:max-w-4xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col landscape:flex-row max-h-[96dvh] landscape:h-[94dvh] landscape:max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ===================== PORTRAIT-ONLY HEADER ===================== */}
        <div className="landscape:hidden px-4 sm:px-6 py-3 border-b border-slate-100 flex items-center justify-between gap-2.5 bg-gradient-to-r from-amber-50/70 via-white to-slate-50 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${isMagic
                  ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white'
                  : 'bg-gradient-to-br from-amber-500 to-orange-500 text-white'
                }`}
            >
              {isMagic ? <Sparkles className="w-4 h-4" /> : <Coffee className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-slate-900 text-xs sm:text-sm leading-snug">
                {previewIntent === 'cart_confirm' ? tPreview('confirmTitle') : t('modalTitle')}
              </h3>
              <p className="text-[10px] sm:text-xs text-slate-500 truncate mt-0.5">
                {isMagic ? t('modalMagicSubtitle') : t('modalStandardSubtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="mug-3d-modal-close"
            onClick={onClose}
            aria-label={tPreview('close')}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ===================== 3D STAGE VIEWPORT ===================== */}
        <div className="relative bg-slate-100 flex-1 min-h-[250px] sm:min-h-[340px] landscape:min-h-0 landscape:w-[56%] landscape:h-full flex flex-col items-center justify-center overflow-hidden">
          <Mug3DCanvas
            active={isOpen}
            yawRad={yawRad}
            tiltRad={tiltRad}
            onYawChange={setYawRad}
            onTiltChange={setTiltRad}
            onStopAutoSpin={() => setAutoSpin(false)}
            mugMeta={mugMeta}
            selectedColorHex={selectedColorHex}
            selectedCapacity={selectedCapacity}
            isFullWrapMode={isFullWrapMode}
            heatRevealPct={heatRevealPct}
            frontDesignUrl={frontDesignUrl}
            backDesignUrl={backDesignUrl}
            dataTestId="mug-3d-modal-canvas"
            className="w-full h-[280px] sm:h-[360px] landscape:h-full cursor-grab active:cursor-grabbing touch-none block"
          />

          {/* Top-left Metadata Badges */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none gap-2">
            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <span
                data-testid="mug-3d-capacity-badge"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur border border-slate-200 text-[11px] font-bold text-slate-800 shadow-xs"
              >
                <span>{t('capacityLabel')}</span>
                <span className="font-mono text-amber-700" dir="ltr">
                  {selectedCapacity}
                </span>
              </span>
              {selectedColorLabel && (
                <span
                  data-testid="mug-3d-color-badge"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur border border-slate-200 text-[11px] font-bold text-slate-800 shadow-xs"
                >
                  <span
                    className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: selectedColorHex }}
                  />
                  <span>{selectedColorLabel}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid="mug-3d-auto-spin-btn"
              onClick={() => setAutoSpin((s) => !s)}
              className={`pointer-events-auto min-h-[34px] px-3 py-1 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer ${autoSpin
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-white/95 text-slate-700 border-slate-200 hover:bg-white'
                }`}
            >
              {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{t('autoSpin')}</span>
            </button>
          </div>

          {/* Drag Hint Pill */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 pointer-events-none bg-slate-900/75 text-white text-[10px] sm:text-[11px] font-bold px-3 py-1 rounded-full backdrop-blur-sm whitespace-nowrap flex items-center gap-1.5">
            <Rotate3d className="w-3.5 h-3.5 text-amber-300" />
            <span>{t('dragHint')}</span>
          </div>
        </div>

        {/* ===================== PORTRAIT-ONLY CONTROLS & FOOTER ===================== */}
        {/* Magic Mug Hot Pour Simulator + Camera Angle Presets */}
        <div className="landscape:hidden px-4 sm:px-6 py-2.5 bg-slate-50 border-t border-slate-200 space-y-2.5 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {isFullWrapMode ? (
              <>
                <button
                  type="button"
                  data-testid="mug-3d-angle-left"
                  onClick={() => {
                    setAutoSpin(false);
                    setYawRad(MUG_CAMERA_ANGLES.left);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  {t('zoneLeft')}
                </button>
                <button
                  type="button"
                  data-testid="mug-3d-angle-panorama"
                  onClick={() => {
                    setAutoSpin(false);
                    setYawRad(MUG_CAMERA_ANGLES.panorama);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  {t('anglePanorama')}
                </button>
                <button
                  type="button"
                  data-testid="mug-3d-angle-right"
                  onClick={() => {
                    setAutoSpin(false);
                    setYawRad(MUG_CAMERA_ANGLES.right);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  {t('zoneRight')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="mug-3d-angle-front"
                  onClick={() => {
                    setAutoSpin(false);
                    setYawRad(MUG_CAMERA_ANGLES.front);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  {t('angleFront')}
                </button>
                <button
                  type="button"
                  data-testid="mug-3d-angle-opposite"
                  onClick={() => {
                    setAutoSpin(false);
                    setYawRad(MUG_CAMERA_ANGLES.opposite);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  {t('angleOpposite')}
                </button>
              </>
            )}
            <button
              type="button"
              data-testid="mug-3d-angle-handle"
              onClick={() => {
                setAutoSpin(false);
                setYawRad(MUG_CAMERA_ANGLES.handle);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:border-amber-400 text-slate-800 whitespace-nowrap shadow-2xs cursor-pointer"
            >
              {t('angleHandle')}
            </button>
          </div>

          {isMagic && (
            <div className="p-2.5 rounded-2xl bg-gradient-to-r from-purple-50 to-orange-50 border border-purple-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-purple-950">
                  <Flame className="w-4 h-4 text-orange-500" />
                  <span>{t('hotPourTitle')}</span>
                  <span
                    className="font-mono text-[11px] bg-white px-2 py-0.5 rounded-md border border-purple-200 text-purple-700"
                    dir="ltr"
                  >
                    {Math.round(heatRevealPct)}%
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="mug-3d-heat-cold-btn"
                    onClick={() => {
                      setIsPouringAnim(false);
                      setHeatRevealPct(0);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Snowflake className="w-3.5 h-3.5 text-sky-300" />
                    <span>{t('coolDown')}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mug-3d-heat-pour-btn"
                    onClick={() => {
                      if (heatRevealPct >= 95) setHeatRevealPct(5);
                      setIsPouringAnim(true);
                    }}
                    className="min-h-[32px] px-3 py-1 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>{t('pourHotDrink')}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5" dir="ltr">
                <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">{t('coldState')}</span>
                <input
                  type="range"
                  data-testid="mug-3d-heat-slider"
                  min={0}
                  max={100}
                  value={Math.round(heatRevealPct)}
                  onChange={(e) => {
                    setIsPouringAnim(false);
                    setHeatRevealPct(Number(e.target.value));
                  }}
                  className="flex-1 accent-orange-500 cursor-pointer h-2 rounded-lg"
                />
                <span className="text-[10px] font-bold text-orange-700 whitespace-nowrap">{t('hotState')}</span>
              </div>
            </div>
          )}
        </div>

        {/* Portrait Footer Actions */}
        <div className="landscape:hidden px-4 sm:px-6 py-3 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {typeof totalPrice === 'number' && (
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs font-bold text-slate-500">{tPreview('totalPrice')}:</span>
              <span className="text-base font-black text-slate-900 font-mono" dir="ltr">
                {totalPrice} {priceCurrency}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 ms-auto w-full sm:w-auto justify-end">
            <button
              type="button"
              data-testid="mug-3d-back-to-editor-btn"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer flex-1 sm:flex-initial"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tPreview('backToEditor')}</span>
            </button>

            {previewIntent === 'cart_confirm' && onConfirmAddToCart && (
              <button
                type="button"
                data-testid="mug-3d-confirm-cart-btn"
                onClick={onConfirmAddToCart}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-orange-500/20 cursor-pointer flex-1 sm:flex-initial"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{tPreview('confirmDesignAndAddToCart')}</span>
              </button>
            )}
          </div>
        </div>

        {/* ===================== LANDSCAPE DEDICATED SIDEBAR ===================== */}
        <div className="hidden landscape:flex landscape:flex-col landscape:w-[44%] landscape:h-full landscape:border-s landscape:border-slate-200 landscape:bg-white landscape:overflow-y-auto landscape:justify-between p-3.5 space-y-3">
          {/* Header inside Landscape panel */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${isMagic
                    ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white'
                    : 'bg-gradient-to-br from-amber-500 to-orange-500 text-white'
                  }`}
              >
                {isMagic ? <Sparkles className="w-4 h-4" /> : <Coffee className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-slate-900 text-[11px] sm:text-xs leading-snug">
                  {previewIntent === 'cart_confirm' ? tPreview('confirmTitle') : t('modalTitle')}
                </h3>
                <p className="text-[10px] text-slate-500 truncate">
                  {isMagic ? t('modalMagicSubtitle') : t('modalStandardSubtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="mug-3d-modal-close"
              onClick={onClose}
              aria-label={tPreview('close')}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Angle Presets Grid in Landscape */}
          <div className="space-y-1.5 shrink-0">
            <div className="text-[11px] font-bold text-slate-500">
              {locale === 'tr' ? 'Baskı Alanı / Görüş Açısı' : locale === 'en' ? 'Camera Angle Presets' : 'زاوية الرؤية وموضع الطباعة'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {isFullWrapMode ? (
                <>
                  <button
                    type="button"
                    data-testid="mug-3d-angle-left"
                    onClick={() => {
                      setAutoSpin(false);
                      setYawRad(MUG_CAMERA_ANGLES.left);
                    }}
                    className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
                  >
                    {t('zoneLeft')}
                  </button>
                  <button
                    type="button"
                    data-testid="mug-3d-angle-panorama"
                    onClick={() => {
                      setAutoSpin(false);
                      setYawRad(MUG_CAMERA_ANGLES.panorama);
                    }}
                    className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
                  >
                    {t('anglePanorama')}
                  </button>
                  <button
                    type="button"
                    data-testid="mug-3d-angle-right"
                    onClick={() => {
                      setAutoSpin(false);
                      setYawRad(MUG_CAMERA_ANGLES.right);
                    }}
                    className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
                  >
                    {t('zoneRight')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="mug-3d-angle-front"
                    onClick={() => {
                      setAutoSpin(false);
                      setYawRad(MUG_CAMERA_ANGLES.front);
                    }}
                    className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
                  >
                    {t('angleFront')}
                  </button>
                  <button
                    type="button"
                    data-testid="mug-3d-angle-opposite"
                    onClick={() => {
                      setAutoSpin(false);
                      setYawRad(MUG_CAMERA_ANGLES.opposite);
                    }}
                    className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
                  >
                    {t('angleOpposite')}
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="mug-3d-angle-handle"
                onClick={() => {
                  setAutoSpin(false);
                  setYawRad(MUG_CAMERA_ANGLES.handle);
                }}
                className="min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 text-slate-800 transition cursor-pointer flex items-center justify-center text-center"
              >
                {t('angleHandle')}
              </button>
            </div>
          </div>

          {/* Magic controls in Landscape if magic */}
          {isMagic && (
            <div className="p-2.5 rounded-xl bg-purple-50/80 border border-purple-200 space-y-2 shrink-0">
              <div className="flex items-center justify-between text-xs font-black text-purple-950">
                <div className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-500" />
                  <span>{t('hotPourTitle')}</span>
                </div>
                <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-purple-200 text-purple-700" dir="ltr">
                  {Math.round(heatRevealPct)}%
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="mug-3d-heat-cold-btn"
                  onClick={() => {
                    setIsPouringAnim(false);
                    setHeatRevealPct(0);
                  }}
                  className="min-h-[36px] flex-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Snowflake className="w-3.5 h-3.5 text-sky-300" />
                  <span>{t('coolDown')}</span>
                </button>
                <button
                  type="button"
                  data-testid="mug-3d-heat-pour-btn"
                  onClick={() => {
                    if (heatRevealPct >= 95) setHeatRevealPct(5);
                    setIsPouringAnim(true);
                  }}
                  className="min-h-[36px] flex-1 px-2 py-1 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[11px] font-black inline-flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{t('pourHotDrink')}</span>
                </button>
              </div>
              <input
                type="range"
                data-testid="mug-3d-heat-slider"
                min={0}
                max={100}
                value={Math.round(heatRevealPct)}
                onChange={(e) => {
                  setIsPouringAnim(false);
                  setHeatRevealPct(Number(e.target.value));
                }}
                className="w-full accent-orange-500 cursor-pointer h-2 rounded-lg"
              />
            </div>
          )}

          {/* Footer inside Landscape panel */}
          <div className="pt-2.5 border-t border-slate-100 space-y-2.5 shrink-0">
            {typeof totalPrice === 'number' && (
              <div className="flex items-baseline justify-between px-1">
                <span className="text-xs font-bold text-slate-500">{tPreview('totalPrice')}:</span>
                <span className="text-base font-black text-slate-900 font-mono" dir="ltr">
                  {totalPrice} {priceCurrency}
                </span>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="mug-3d-back-to-editor-btn"
                onClick={onClose}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{tPreview('backToEditor')}</span>
              </button>
              {previewIntent === 'cart_confirm' && onConfirmAddToCart && (
                <button
                  type="button"
                  data-testid="mug-3d-confirm-cart-btn-landscape"
                  onClick={onConfirmAddToCart}
                  className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-black text-xs inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{tPreview('confirmDesignAndAddToCart')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
