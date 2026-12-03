"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { fabric } from 'fabric';
import {
  X,
  Sliders,
  Move,
  AlignCenter,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Crosshair,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Grid,
  Magnet,
  Shield,
  Layers,
  Sparkles,
  Coffee,
  Check,
  AlertTriangle,
  Info,
  Lock,
  Unlock,
  Trash2,
  Copy,
  Maximize,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MugPrintMode, MugPanoramaZone } from './MugStudioControls';

export interface MobileMugControlsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  activeObject: fabric.Object | null;
  onSaveHistory: () => void;
  locale?: string;
  showSafeZone: boolean;
  onToggleSafeZone: () => void;
  smartAlignmentEnabled: boolean;
  onToggleSmartAlignment: () => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  isMugPanoramicWorkspace?: boolean;
  onSnapToZone?: (zone: MugPanoramaZone) => void;
  onFillPanorama?: () => void;
  activeMugMode?: MugPrintMode;
  onAutoFit?: () => void;
  liveDimensions?: {
    widthCm: string;
    heightCm: string;
    effectiveDpi?: number;
    qualityLevel?: 'excellent' | 'acceptable' | 'low' | string;
    isOpaqueJpg?: boolean;
    isCentered?: boolean;
  } | null;
  getPrintZone?: (obj: fabric.Object) => { left: number; top: number; width: number; height: number } | null;
  onAfterTransform?: (obj: fabric.Object) => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onToggleLock?: () => void;
}

export type ControlsTab = 'alignment' | 'transform' | 'guides' | 'quality';

export function MobileMugControlsDrawer({
  isOpen,
  onClose,
  canvas,
  activeObject,
  onSaveHistory,
  locale = 'tr',
  showSafeZone,
  onToggleSafeZone,
  smartAlignmentEnabled,
  onToggleSmartAlignment,
  showGrid = false,
  onToggleGrid,
  isMugPanoramicWorkspace = false,
  onSnapToZone,
  onFillPanorama,
  activeMugMode = 'mug_full_wrap',
  onAutoFit,
  liveDimensions,
  getPrintZone,
  onAfterTransform,
  triggerRef,
  onDuplicate,
  onDelete,
  onToggleLock,
}: MobileMugControlsDrawerProps) {
  const isRtl = locale === 'ar';
  const [activeTab, setActiveTab] = useState<ControlsTab>('alignment');
  const [drawerMode, setDrawerMode] = useState<'compact' | 'expanded'>('compact');
  const [nudgeStep, setNudgeStep] = useState<number>(5); // 1px, 5px, 15px
  const [opacity, setOpacity] = useState<number>(1);
  const [angle, setAngle] = useState<number>(0);

  const hasTargetPanoramaObject = Boolean(
    activeObject ||
    (canvas && canvas.getObjects().some((o: any) => {
      const n = (o?.name || '').toLowerCase();
      return n !== 'background' && n !== 'mockup' && n !== 'print_area_guide' && n !== 'guideline';
    }))
  );

  // Reset tab to alignment on fresh open
  useEffect(() => {
    if (isOpen) {
      setActiveTab('alignment');
    }
  }, [isOpen]);

  // Synchronize state with activeObject
  useEffect(() => {
    if (activeObject) {
      setOpacity(typeof activeObject.opacity === 'number' ? activeObject.opacity : 1);
      setAngle(Math.round(activeObject.angle || 0));
    }
  }, [activeObject]);

  // Synchronize when canvas modifies
  useEffect(() => {
    if (!canvas) return;
    const handleModified = () => {
      const active = canvas.getActiveObject();
      if (active) {
        setOpacity(typeof active.opacity === 'number' ? active.opacity : 1);
        setAngle(Math.round(active.angle || 0));
      }
    };
    canvas.on('object:modified', handleModified);
    return () => {
      canvas.off('object:modified', handleModified);
    };
  }, [canvas]);

  const isLocked = Boolean(
    (activeObject as any)?.isLocked ||
    activeObject?.selectable === false ||
    (activeObject as any)?.lockMovementX
  );

  const resolveZone = () => {
    if (!activeObject) return null;
    const z = getPrintZone?.(activeObject);
    if (z && Number.isFinite(z.left) && Number.isFinite(z.top) && z.width > 0 && z.height > 0) {
      return z;
    }
    return null;
  };

  const commitTransform = () => {
    if (!canvas || !activeObject) return;
    activeObject.setCoords();
    canvas.requestRenderAll();
    canvas.renderAll();
    onAfterTransform?.(activeObject);
    (canvas as any).fire('object:modified', { target: activeObject, skipPlacementSwitch: true });
    onSaveHistory();
  };

  // Nudge movement
  const moveObject = (dx: number, dy: number) => {
    if (!canvas || !activeObject || isLocked) return;
    const prevLeft = activeObject.left || 0;
    const prevTop = activeObject.top || 0;
    let nextLeft = prevLeft + dx;
    let nextTop = prevTop + dy;

    const zone = resolveZone();
    if (zone) {
      const center = activeObject.getCenterPoint();
      const targetCx = Math.max(zone.left, Math.min(zone.left + zone.width, center.x + dx));
      const targetCy = Math.max(zone.top, Math.min(zone.top + zone.height, center.y + dy));
      nextLeft = prevLeft + (targetCx - center.x);
      nextTop = prevTop + (targetCy - center.y);
    }

    activeObject.set({ left: nextLeft, top: nextTop });
    commitTransform();
  };

  // Center Both
  const centerBoth = () => {
    if (!canvas || !activeObject || isLocked) return;
    const zone = resolveZone();
    if (zone) {
      const center = activeObject.getCenterPoint();
      const targetCx = zone.left + zone.width / 2;
      const targetCy = zone.top + zone.height / 2;
      activeObject.set({
        left: (activeObject.left || 0) + (targetCx - center.x),
        top: (activeObject.top || 0) + (targetCy - center.y),
      });
    } else {
      canvas.centerObject(activeObject);
    }
    commitTransform();
  };

  // Center Horizontal
  const centerHorizontal = () => {
    if (!canvas || !activeObject || isLocked) return;
    const zone = resolveZone();
    if (zone) {
      const center = activeObject.getCenterPoint();
      const targetCx = zone.left + zone.width / 2;
      activeObject.set('left', (activeObject.left || 0) + (targetCx - center.x));
    } else {
      (canvas as any).centerObjectH(activeObject);
    }
    commitTransform();
  };

  // Center Vertical
  const centerVertical = () => {
    if (!canvas || !activeObject || isLocked) return;
    const zone = resolveZone();
    if (zone) {
      const center = activeObject.getCenterPoint();
      const targetCy = zone.top + zone.height / 2;
      activeObject.set('top', (activeObject.top || 0) + (targetCy - center.y));
    } else {
      (canvas as any).centerObjectV(activeObject);
    }
    commitTransform();
  };

  // Rotation
  const rotateObject = (delta: number) => {
    if (!canvas || !activeObject || isLocked) return;
    const currentAngle = activeObject.angle || 0;
    const newAngle = Math.round((currentAngle + delta) % 360);
    const normalized = newAngle < 0 ? newAngle + 360 : newAngle;
    activeObject.set('angle', normalized);
    setAngle(normalized);
    commitTransform();
  };

  const resetRotation = () => {
    if (!canvas || !activeObject || isLocked) return;
    activeObject.set('angle', 0);
    setAngle(0);
    commitTransform();
  };

  // Flipping
  const flipHorizontal = () => {
    if (!canvas || !activeObject || isLocked) return;
    activeObject.set('flipX', !activeObject.flipX);
    commitTransform();
  };

  const flipVertical = () => {
    if (!canvas || !activeObject || isLocked) return;
    activeObject.set('flipY', !activeObject.flipY);
    commitTransform();
  };

  // Scaling (+/- 10%)
  const scaleObject = (factor: number) => {
    if (!canvas || !activeObject || isLocked) return;
    const currentScaleX = activeObject.scaleX || 1;
    const currentScaleY = activeObject.scaleY || 1;
    activeObject.set({
      scaleX: Math.max(0.05, currentScaleX * factor),
      scaleY: Math.max(0.05, currentScaleY * factor),
    });
    commitTransform();
  };

  // Opacity change
  const handleOpacityChange = (val: number) => {
    if (!canvas || !activeObject || isLocked) return;
    setOpacity(val);
    activeObject.set('opacity', val);
    commitTransform();
  };

  // Close & restore focus
  const handleClose = () => {
    onClose();
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        triggerRef?.current?.focus({ preventScroll: true });
      });
    }
  };

  const toggleDrawerMode = () => {
    setDrawerMode((prev) => (prev === 'compact' ? 'expanded' : 'compact'));
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop overlay only active in expanded mode to keep mug canvas fully interactive in compact mode */}
      {drawerMode === 'expanded' && (
        <div
          onClick={handleClose}
          data-testid="mobile-controls-backdrop"
          className="lg:hidden fixed inset-0 z-[105] bg-black/45 backdrop-blur-xs transition-opacity duration-200"
        />
      )}

      {/* Modern Controls Drawer (Scene 07) */}
      <aside
        role="dialog"
        aria-modal={drawerMode === 'expanded'}
        aria-label={
          locale === 'tr'
            ? 'Kontrol & Yerleşim Paneli'
            : locale === 'en'
            ? 'Controls & Settings Panel'
            : 'لوحة التحكم والتموضع'
        }
        data-testid="mobile-mug-controls-drawer"
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))]",
          drawerMode === 'compact'
            ? "h-[220px] max-h-[235px]"
            : "h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))] max-h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col overflow-hidden z-[110] bg-white transition-all duration-200"
        )}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Top Grab Handle Pill */}
        <button
          type="button"
          onClick={toggleDrawerMode}
          className="w-12 h-1.5 bg-slate-300 hover:bg-slate-400 rounded-full mx-auto my-1.5 shrink-0 cursor-grab"
          aria-label="Toggle compact/expanded"
        />

        {/* Header Bar */}
        <div className="flex items-center justify-between px-3.5 sm:px-4 py-1.5 border-b border-slate-100 bg-white shrink-0 select-none">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Sliders size={14} />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-slate-900 font-heading">
                {locale === 'tr'
                  ? 'Kontrol & Yerleşim'
                  : locale === 'en'
                  ? 'Controls & Alignment'
                  : 'التحكم والمحاذاة'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Compact / Expanded Toggle Button */}
            <button
              type="button"
              data-testid="mobile-controls-mode-toggle"
              onClick={toggleDrawerMode}
              className="text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg transition cursor-pointer flex items-center gap-1"
              aria-label={drawerMode === 'compact' ? 'Expand' : 'Collapse'}
            >
              {drawerMode === 'compact' ? (
                <>
                  <Maximize2 size={12} />
                  <span>{locale === 'tr' ? 'Genişlet' : locale === 'en' ? 'Expand' : 'توسيع'}</span>
                </>
              ) : (
                <>
                  <Minimize2 size={12} />
                  <span>{locale === 'tr' ? 'Daralt' : locale === 'en' ? 'Collapse' : 'طي'}</span>
                </>
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              data-testid="mobile-controls-drawer-close"
              onClick={handleClose}
              aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* COMPACT MODE INTERNAL TABS BAR */}
        <div className="flex items-center justify-between px-3 pt-1.5 pb-1 border-b border-slate-100 bg-slate-50/70 shrink-0 gap-1 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'alignment', label: { tr: 'Hizalama', en: 'Alignment', ar: 'المحاذاة' } },
              { id: 'transform', label: { tr: 'Döndür & Boyut', en: 'Transform', ar: 'التدوير والتحويل' } },
              { id: 'guides', label: { tr: 'Kılavuzlar', en: 'Guides', ar: 'الأدلة والشبكة' } },
              { id: 'quality', label: { tr: 'Ölçü & DPI', en: 'Quality & DPI', ar: 'القياسات والجودة' } },
            ] as const
          ).map((t) => {
            const isActive = activeTab === t.id;
            const title = locale === 'tr' ? t.label.tr : locale === 'en' ? t.label.en : t.label.ar;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`mobile-controls-tab-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-[11px] font-bold transition shrink-0 cursor-pointer",
                  isActive
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                )}
              >
                {title}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-2 space-y-2.5 custom-scrollbar">

          {/* TAB 1: ALIGNMENT & NUDGE */}
          {(drawerMode === 'expanded' || activeTab === 'alignment') && (
            <div data-testid="mobile-controls-panel-alignment" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  {locale === 'tr' ? 'Hassas Konumlandırma' : locale === 'en' ? 'Precision Position' : 'التموضع الدقيق'}
                </span>
                {/* Step Selector */}
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
                  {[1, 5, 15].map((step) => (
                    <button
                      key={step}
                      type="button"
                      data-testid={`mobile-controls-step-${step}`}
                      onClick={() => setNudgeStep(step)}
                      className={cn(
                        "px-2 py-0.5 rounded-md transition cursor-pointer",
                        nudgeStep === step
                          ? "bg-blue-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      {step}px
                    </button>
                  ))}
                </div>
              </div>

              {/* D-Pad Controller & Center Actions */}
              <div className="flex items-center justify-between gap-3 p-2 rounded-2xl bg-slate-50 border border-slate-200/80">
                {/* D-Pad Nudge Box */}
                <div className="grid grid-cols-3 gap-1 w-28 h-28 p-1 bg-white rounded-xl border border-slate-200 shadow-2xs shrink-0">
                  <div />
                  <button
                    type="button"
                    data-testid="mobile-controls-nudge-up"
                    disabled={!activeObject || isLocked}
                    onClick={() => moveObject(0, -nudgeStep)}
                    className="flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition cursor-pointer disabled:opacity-40"
                    title={locale === 'tr' ? 'Yukarı' : locale === 'en' ? 'Up' : 'أعلى'}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <div />

                  <button
                    type="button"
                    data-testid="mobile-controls-nudge-left"
                    disabled={!activeObject || isLocked}
                    onClick={() => moveObject(-nudgeStep, 0)}
                    className="flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition cursor-pointer disabled:opacity-40"
                    title={locale === 'tr' ? 'Sola' : locale === 'en' ? 'Left' : 'يسار'}
                  >
                    <ArrowLeft size={16} />
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-controls-center-both"
                    disabled={!activeObject || isLocked}
                    onClick={centerBoth}
                    className="flex items-center justify-center bg-blue-50 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white active:scale-95 transition cursor-pointer disabled:opacity-40 font-bold"
                    title={locale === 'tr' ? 'Tam Ortala' : locale === 'en' ? 'Center' : 'توسيط'}
                  >
                    <Crosshair size={16} />
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-controls-nudge-right"
                    disabled={!activeObject || isLocked}
                    onClick={() => moveObject(nudgeStep, 0)}
                    className="flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition cursor-pointer disabled:opacity-40"
                    title={locale === 'tr' ? 'Sağa' : locale === 'en' ? 'Right' : 'يمين'}
                  >
                    <ArrowRight size={16} />
                  </button>

                  <div />
                  <button
                    type="button"
                    data-testid="mobile-controls-nudge-down"
                    disabled={!activeObject || isLocked}
                    onClick={() => moveObject(0, nudgeStep)}
                    className="flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition cursor-pointer disabled:opacity-40"
                    title={locale === 'tr' ? 'Aşağı' : locale === 'en' ? 'Down' : 'أسفل'}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <div />
                </div>

                {/* Quick Alignment Actions & Auto-Fit */}
                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="mobile-controls-center-h"
                      disabled={!activeObject || isLocked}
                      onClick={centerHorizontal}
                      className="py-1.5 px-2 bg-white border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40 shadow-2xs"
                    >
                      <AlignCenter size={13} className="rotate-90 text-blue-600" />
                      <span>{locale === 'tr' ? 'Yatay' : locale === 'en' ? 'Horizontal' : 'أفقي'}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="mobile-controls-center-v"
                      disabled={!activeObject || isLocked}
                      onClick={centerVertical}
                      className="py-1.5 px-2 bg-white border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40 shadow-2xs"
                    >
                      <AlignCenter size={13} className="text-blue-600" />
                      <span>{locale === 'tr' ? 'Dikey' : locale === 'en' ? 'Vertical' : 'عمودي'}</span>
                    </button>
                  </div>

                  {onAutoFit && (
                    <button
                      type="button"
                      data-testid="mobile-controls-fit-btn"
                      disabled={!hasTargetPanoramaObject || isLocked}
                      onClick={onAutoFit}
                      className="w-full py-1.5 px-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40 shadow-2xs"
                    >
                      <Shield size={13} className="text-amber-600" />
                      <span>{locale === 'tr' ? 'Baskı Alanına Sığdır' : locale === 'en' ? 'Fit to Print Area' : 'ملاءمة لمنطقة الطباعة'}</span>
                    </button>
                  )}

                  {/* Panoramic Quick Snap Zones on Mugs */}
                  {isMugPanoramicWorkspace && onSnapToZone && (
                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        data-testid="mobile-controls-snap-left"
                        disabled={isLocked}
                        onClick={() => onSnapToZone('left')}
                        className="flex-1 py-1 px-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                        title={locale === 'tr' ? 'Sol Yüzey' : locale === 'en' ? 'Left Zone' : 'يسار'}
                      >
                        <AlignHorizontalJustifyStart size={12} className="text-slate-500" />
                        <span>{locale === 'tr' ? 'Sol' : locale === 'en' ? 'Left' : 'يسار'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="mobile-controls-snap-center"
                        disabled={isLocked}
                        onClick={() => onSnapToZone('center')}
                        className="flex-1 py-1 px-1 bg-amber-50 border border-amber-300 rounded-lg text-[10px] font-bold text-amber-800 hover:bg-amber-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                        title={locale === 'tr' ? 'Ön Orta' : locale === 'en' ? 'Center Front' : 'وسط'}
                      >
                        <AlignHorizontalJustifyCenter size={12} className="text-amber-600" />
                        <span>{locale === 'tr' ? 'Orta' : locale === 'en' ? 'Center' : 'وسط'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="mobile-controls-snap-right"
                        disabled={isLocked}
                        onClick={() => onSnapToZone('right')}
                        className="flex-1 py-1 px-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                        title={locale === 'tr' ? 'Sağ Yüzey' : locale === 'en' ? 'Right Zone' : 'يمين'}
                      >
                        <AlignHorizontalJustifyEnd size={12} className="text-slate-500" />
                        <span>{locale === 'tr' ? 'Sağ' : locale === 'en' ? 'Right' : 'يمين'}</span>
                      </button>
                    </div>
                  )}

                  {isMugPanoramicWorkspace && onFillPanorama && (
                    <button
                      type="button"
                      data-testid="mobile-controls-fill-panorama"
                      disabled={!hasTargetPanoramaObject || isLocked}
                      onClick={onFillPanorama}
                      className="w-full py-1 px-2 bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-xl text-[10.5px] font-black flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40 shadow-xs"
                    >
                      <Maximize size={12} />
                      <span>{locale === 'tr' ? 'Tam Çevreye Sığdır' : locale === 'en' ? 'Fill Panorama Wrap' : 'ملء الكوب كاملاً'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TRANSFORM, ROTATION & SCALE */}
          {(drawerMode === 'expanded' || activeTab === 'transform') && (
            <div data-testid="mobile-controls-panel-transform" className="space-y-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Döndürme & Yansıtma' : locale === 'en' ? 'Transform & Rotate' : 'التدوير والانعكاس'}
              </span>

              {/* Rotation Quick Buttons */}
              <div className="grid grid-cols-5 gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-2xl">
                <button
                  type="button"
                  data-testid="mobile-controls-rotate-ccw-90"
                  disabled={!activeObject || isLocked}
                  onClick={() => rotateObject(-90)}
                  className="py-1.5 px-1 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw size={14} className="text-blue-600" />
                  <span>-90°</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-rotate-ccw-15"
                  disabled={!activeObject || isLocked}
                  onClick={() => rotateObject(-15)}
                  className="py-1.5 px-1 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw size={14} className="text-slate-600" />
                  <span>-15°</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-rotate-reset"
                  disabled={!activeObject || isLocked}
                  onClick={resetRotation}
                  className="py-1.5 px-1 bg-white border border-slate-200 rounded-xl text-[10px] font-black text-slate-800 hover:bg-slate-100 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                >
                  <span className="text-blue-700 font-mono text-[11px]">{angle}°</span>
                  <span className="text-[9px] text-slate-400 font-semibold">{locale === 'tr' ? 'Sıfırla' : locale === 'en' ? 'Reset' : 'إعادة'}</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-rotate-cw-15"
                  disabled={!activeObject || isLocked}
                  onClick={() => rotateObject(15)}
                  className="py-1.5 px-1 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                >
                  <RotateCw size={14} className="text-slate-600" />
                  <span>+15°</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-rotate-cw-90"
                  disabled={!activeObject || isLocked}
                  onClick={() => rotateObject(90)}
                  className="py-1.5 px-1 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer disabled:opacity-40"
                >
                  <RotateCw size={14} className="text-blue-600" />
                  <span>+90°</span>
                </button>
              </div>

              {/* Flip & Scale Actions */}
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  data-testid="mobile-controls-flip-h"
                  disabled={!activeObject || isLocked}
                  onClick={flipHorizontal}
                  className="py-2 px-1 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                >
                  <FlipHorizontal size={13} className="text-slate-600" />
                  <span>{locale === 'tr' ? 'Yatay' : locale === 'en' ? 'Flip H' : 'أفقي'}</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-flip-v"
                  disabled={!activeObject || isLocked}
                  onClick={flipVertical}
                  className="py-2 px-1 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                >
                  <FlipVertical size={13} className="text-slate-600" />
                  <span>{locale === 'tr' ? 'Dikey' : locale === 'en' ? 'Flip V' : 'رأسي'}</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-scale-up"
                  disabled={!activeObject || isLocked}
                  onClick={() => scaleObject(1.1)}
                  className="py-2 px-1 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                >
                  <ZoomIn size={13} className="text-blue-600" />
                  <span>+ %10</span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-controls-scale-down"
                  disabled={!activeObject || isLocked}
                  onClick={() => scaleObject(0.9)}
                  className="py-2 px-1 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                >
                  <ZoomOut size={13} className="text-blue-600" />
                  <span>- %10</span>
                </button>
              </div>

              {/* Opacity Slider */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">
                    {locale === 'tr' ? 'Şeffaflık (Opaklık)' : locale === 'en' ? 'Opacity' : 'الشفافية'}
                  </span>
                  <span className="font-mono font-bold text-blue-700 text-[11px]">
                    {Math.round(opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="mobile-controls-opacity-slider"
                  disabled={!activeObject || isLocked}
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600 disabled:opacity-40"
                />
              </div>

              {/* Quick Actions Bar */}
              {activeObject && (
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {onDuplicate && (
                    <button
                      type="button"
                      data-testid="mobile-controls-duplicate"
                      onClick={onDuplicate}
                      className="py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Copy size={13} />
                      <span>{locale === 'tr' ? 'Çoğalt' : locale === 'en' ? 'Duplicate' : 'تكرار'}</span>
                    </button>
                  )}

                  {onToggleLock && (
                    <button
                      type="button"
                      data-testid="mobile-controls-lock"
                      onClick={onToggleLock}
                      className={cn(
                        "py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer",
                        isLocked
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      )}
                    >
                      {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
                      <span>{isLocked ? (locale === 'tr' ? 'Aç' : locale === 'en' ? 'Unlock' : 'فتح') : (locale === 'tr' ? 'Kilitle' : locale === 'en' ? 'Lock' : 'قفل')}</span>
                    </button>
                  )}

                  {onDelete && (
                    <button
                      type="button"
                      data-testid="mobile-controls-delete"
                      onClick={onDelete}
                      className="py-1.5 px-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>{locale === 'tr' ? 'Sil' : locale === 'en' ? 'Delete' : 'حذف'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GUIDES, GRID & PRINT BOUNDARIES */}
          {(drawerMode === 'expanded' || activeTab === 'guides') && (
            <div data-testid="mobile-controls-panel-guides" className="space-y-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Kılavuzlar & Güvenlik Sınırları' : locale === 'en' ? 'Guides & Boundaries' : 'الأدلة وحدود الأمان'}
              </span>

              {/* Toggles List */}
              <div className="divide-y divide-slate-100 bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                {/* 1. Safe Zone Print Boundaries */}
                <div className="flex items-center justify-between p-2.5">
                  <div className="flex items-center gap-2">
                    <Shield size={16} className="text-amber-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        {locale === 'tr' ? 'Baskı Alanı Sınırları' : locale === 'en' ? 'Print Boundaries' : 'حدود منطقة الطباعة'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {locale === 'tr' ? 'Kesikli güvenli baskı alanını gösterir' : locale === 'en' ? 'Shows dashed safe print zone' : 'إظهار الخطوط المتقطعة لمنطقة الأمان'}
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="mobile-controls-toggle-safe-zone"
                    checked={showSafeZone}
                    onChange={onToggleSafeZone}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                </div>

                {/* 2. Smart Magnetic Alignment Guides */}
                <div className="flex items-center justify-between p-2.5">
                  <div className="flex items-center gap-2">
                    <Magnet size={16} className="text-blue-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        {locale === 'tr' ? 'Akıllı Manyetik Kılavuzlar' : locale === 'en' ? 'Smart Magnetic Guides' : 'أدلة المحاذاة الذكية'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {locale === 'tr' ? 'Ortalama ve kenar çizgilerini otomatik yakalar' : locale === 'en' ? 'Automatic center and edge snapping' : 'التقاط تلقائي لخطوط المركز والحواف'}
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="mobile-controls-toggle-smart-align"
                    checked={smartAlignmentEnabled}
                    onChange={onToggleSmartAlignment}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                </div>

                {/* 3. Grid Overlay */}
                {onToggleGrid && (
                  <div className="flex items-center justify-between p-2.5">
                    <div className="flex items-center gap-2">
                      <Grid size={16} className="text-purple-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          {locale === 'tr' ? 'Izgara Kılavuzu' : locale === 'en' ? 'Grid Overlay' : 'شبكة التوجيه'}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {locale === 'tr' ? 'Hassas yerleşim için milimetrik kareler' : locale === 'en' ? 'Millimetric grid for exact layout' : 'شبكة مساعدة للقياسات الدقيقة'}
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="mobile-controls-toggle-grid"
                      checked={showGrid}
                      onChange={onToggleGrid}
                      className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Handle Safe Clearance Card */}
              <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-start gap-2 text-amber-900 text-xs">
                <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold text-[11px]">
                    {locale === 'tr' ? 'Kulp Güvenlik Payı: 1.0 cm' : locale === 'en' ? 'Handle Safety Margin: 1.0 cm' : 'هامش أمان المقبض: 1.0 سم'}
                  </p>
                  <p className="text-[10px] text-amber-800/90 leading-tight">
                    {locale === 'tr'
                      ? 'Kupanın kulp birleşim yerlerine 1.0 cm mesafede mürekkep bozulmasını önlemek için baskı uygulanmaz.'
                      : locale === 'en'
                      ? 'To prevent heat distortion near the handle weld, artwork should maintain a 1.0 cm clearance.'
                      : 'لمنع تشوه الألوان بالقرب من لحام مقبض الكوب، يجب إبقاء مسافة 1.0 سم فارغة على الجانبين.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MEASUREMENTS & PRINT DPI QUALITY */}
          {(drawerMode === 'expanded' || activeTab === 'quality') && (
            <div data-testid="mobile-controls-panel-quality" className="space-y-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Fiziksel Ölçüler & Baskı Kalitesi' : locale === 'en' ? 'Physical Dimensions & Quality' : 'القياسات وجودة الطباعة'}
              </span>

              {/* Active Object Metrics Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">
                      {locale === 'tr' ? 'Genişlik (En)' : locale === 'en' ? 'Width' : 'العرض'}
                    </span>
                    <span className="text-sm font-black text-slate-800 font-mono">
                      {liveDimensions?.widthCm || (activeMugMode === 'mug_full_wrap' ? '23.0' : '8.0')} cm
                    </span>
                  </div>

                  <div className="bg-white p-2 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">
                      {locale === 'tr' ? 'Yükseklik (Boy)' : locale === 'en' ? 'Height' : 'الارتفاع'}
                    </span>
                    <span className="text-sm font-black text-slate-800 font-mono">
                      {liveDimensions?.heightCm || '9.5'} cm
                    </span>
                  </div>
                </div>

                {/* Real-Time Computed DPI & Resolution Badge */}
                <div className="p-2.5 rounded-xl border bg-white flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center font-bold text-white text-[11px] shrink-0",
                      (liveDimensions?.effectiveDpi || 300) >= 250
                        ? "bg-emerald-600"
                        : (liveDimensions?.effectiveDpi || 300) >= 150
                        ? "bg-amber-500"
                        : "bg-red-600"
                    )}>
                      {(liveDimensions?.effectiveDpi || 300) >= 250 ? '✓' : '!'}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>{locale === 'tr' ? 'Hesaplanan Çözünürlük:' : locale === 'en' ? 'Computed DPI:' : 'الدقة المحسوبة:'}</span>
                        <span className="font-mono text-blue-700 font-black">
                          {liveDimensions?.effectiveDpi || 300} DPI
                        </span>
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        {(liveDimensions?.effectiveDpi || 300) >= 250
                          ? (locale === 'tr' ? 'Mükemmel Netlik (300 DPI Hedef)' : locale === 'en' ? 'Excellent Clarity (300 DPI Target)' : 'وضوح ممتاز (مستهدف 300 DPI)')
                          : (liveDimensions?.effectiveDpi || 300) >= 150
                          ? (locale === 'tr' ? 'Kabul Edilebilir Kalite' : locale === 'en' ? 'Acceptable Quality' : 'جودة مقبولة')
                          : (locale === 'tr' ? 'Düşük Çözünürlük Uyarısı' : locale === 'en' ? 'Low Resolution Warning' : 'تحذير: دقة منخفضة')}
                      </p>
                    </div>
                  </div>

                  <span
                    data-testid="controls-dpi-badge"
                    className={cn(
                    "text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0",
                    (liveDimensions?.effectiveDpi || 300) >= 250
                      ? "bg-emerald-100 text-emerald-800"
                      : (liveDimensions?.effectiveDpi || 300) >= 150
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-800"
                  )}>
                    {(liveDimensions?.effectiveDpi || 300) >= 250
                      ? (locale === 'tr' ? 'Yüksek' : locale === 'en' ? 'High' : 'عالية')
                      : (liveDimensions?.effectiveDpi || 300) >= 150
                      ? (locale === 'tr' ? 'Orta' : locale === 'en' ? 'Medium' : 'متوسطة')
                      : (locale === 'tr' ? 'Düşük' : locale === 'en' ? 'Low' : 'منخفضة')}
                  </span>
                </div>
              </div>

              {/* Print Technology Specs */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-[10.5px] text-slate-600 space-y-1">
                <p className="font-bold text-slate-800 text-[11px] flex items-center gap-1">
                  <Coffee size={13} className="text-amber-600" />
                  <span>{locale === 'tr' ? 'Süblimasyon & DTF Kupa Standartları' : locale === 'en' ? 'Sublimation & DTF Standards' : 'معايير التسامي و DTF'}</span>
                </p>
                <p>• {locale === 'tr' ? 'Hedef Üretim Çözünürlüğü: 300 DPI (2717 × 1122 px)' : locale === 'en' ? 'Production Target: 300 DPI (2717 × 1122 px)' : 'دقة الإنتاج المستهدفة: 300 DPI (2717 × 1122 px)'}</p>
                <p>• {locale === 'tr' ? 'Bulaşık makinesinde yıkamaya ve mikrodalgaya uygundur' : locale === 'en' ? 'Dishwasher and microwave safe' : 'آمن للاستخدام في غسالة الأطباق والميكروويف'}</p>
              </div>
            </div>
          )}

        </div>
      </aside>
    </>
  );
}
