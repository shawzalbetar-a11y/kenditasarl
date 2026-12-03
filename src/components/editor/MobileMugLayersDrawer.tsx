"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { fabric } from 'fabric';
import {
  X,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  Plus,
  Type,
  Image as ImageIcon,
  GripVertical
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MobileMugLayersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  activeObject: fabric.Object | null;
  onSaveHistory: () => void;
  locale?: string;
  onAddLayer?: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function MobileMugLayersDrawer({
  isOpen,
  onClose,
  canvas,
  activeObject,
  onSaveHistory,
  locale = 'tr',
  onAddLayer,
  triggerRef
}: MobileMugLayersDrawerProps) {
  const isRtl = locale === 'ar';
  const [layers, setLayers] = useState<fabric.Object[]>([]);

  const isObjectLocked = (obj: fabric.Object) =>
    (obj as any).isLocked === true || obj.selectable === false || (obj as any).lockMovementX === true;

  const isUserObject = (o: fabric.Object) => {
    const name = (o.name || '').toLowerCase();
    return (
      name !== 'background' &&
      name !== 'mockup' &&
      name !== 'print_area_guide' &&
      name !== 'grid' &&
      name !== 'selection_overlay' &&
      name !== 'smart_guideline' &&
      name !== 'smart_line' &&
      !(o as any).isGuideline &&
      !(o as any).excludeFromExport
    );
  };

  // Extract displayable layers from canvas (filter background/mockups)
  const getCanvasUserLayers = useCallback(() => {
    if (!canvas) return [];
    return canvas.getObjects().filter(isUserObject).slice().reverse();
  }, [canvas]);

  const refreshLayers = useCallback(() => {
    if (!canvas) {
      setLayers([]);
      return;
    }
    const objs = canvas.getObjects().filter(isUserObject);
    // Top layer on canvas is at the top of the UI list
    setLayers(objs.slice().reverse());
  }, [canvas]);

  // Synchronous derivation prevents 0-layer flicker / race conditions on initial mount
  const canvasLayers = getCanvasUserLayers();
  const displayLayers = (layers.length > 0 || !canvas) ? layers : canvasLayers;

  // Refresh layers when canvas changes or whenever drawer opens
  useEffect(() => {
    if (isOpen) {
      refreshLayers();
    }
  }, [isOpen, refreshLayers]);

  useEffect(() => {
    if (!canvas) return;
    refreshLayers();
    canvas.on('object:added', refreshLayers);
    canvas.on('object:removed', refreshLayers);
    canvas.on('object:modified', refreshLayers);
    canvas.on('text:changed', refreshLayers);
    (canvas as any).on('layers:refresh', refreshLayers);
    return () => {
      canvas.off('object:added', refreshLayers);
      canvas.off('object:removed', refreshLayers);
      canvas.off('object:modified', refreshLayers);
      canvas.off('text:changed', refreshLayers);
      (canvas as any).off('layers:refresh', refreshLayers);
    };
  }, [canvas, refreshLayers]);

  // Handle Close & restore focus
  const handleClose = () => {
    onClose();
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        triggerRef?.current?.focus({ preventScroll: true });
      });
    }
  };

  // Select layer
  const selectLayer = (obj: fabric.Object) => {
    if (!canvas) return;
    if (obj.selectable === false && isObjectLocked(obj)) {
      // Temporarily allow selection if locked to view in inspector
    }
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    refreshLayers();
  };

  // Toggle Visibility
  const toggleVisibility = (obj: fabric.Object, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas) return;
    const nextVis = obj.visible === false;
    obj.set('visible', nextVis);
    canvas.requestRenderAll();
    canvas.renderAll();
    onSaveHistory();
    refreshLayers();
  };

  // Toggle Lock
  const toggleLock = (obj: fabric.Object, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas) return;
    const currentlyLocked = isObjectLocked(obj);
    const nextLocked = !currentlyLocked;

    const lockProps: Record<string, any> = {
      selectable: true,
      evented: true,
      lockMovementX: nextLocked,
      lockMovementY: nextLocked,
      lockRotation: nextLocked,
      lockScalingX: nextLocked,
      lockScalingY: nextLocked,
      hasControls: !nextLocked,
      hasBorders: true,
    };
    if (obj.type === 'i-text' || obj.type === 'textbox') {
      lockProps.editable = !nextLocked;
    }
    obj.set(lockProps);
    (obj as any).isLocked = nextLocked;
    (canvas as any).fire('layers:refresh');
    canvas.requestRenderAll();
    canvas.renderAll();
    onSaveHistory();
    refreshLayers();
  };

  // Move layer Up (Towards Front / Higher visual z-index)
  const moveUp = (obj: fabric.Object | null | undefined, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas || !obj) return;
    const allObjects = canvas.getObjects();
    const userObjs = allObjects.filter(isUserObject);
    const userIdx = userObjs.indexOf(obj);
    if (userIdx >= 0 && userIdx < userObjs.length - 1) {
      const targetObj = userObjs[userIdx + 1];
      const targetCanvasIdx = allObjects.indexOf(targetObj);
      if (targetCanvasIdx >= 0) {
        canvas.moveTo(obj, targetCanvasIdx);
        canvas.requestRenderAll();
        canvas.renderAll();
        onSaveHistory();
        refreshLayers();
        return;
      }
    }
    // Fallback
    obj.bringForward();
    canvas.requestRenderAll();
    canvas.renderAll();
    onSaveHistory();
    refreshLayers();
  };

  // Move layer Down (Towards Back / Lower visual z-index)
  const moveDown = (obj: fabric.Object | null | undefined, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas || !obj) return;
    const allObjects = canvas.getObjects();
    const userObjs = allObjects.filter(isUserObject);
    const userIdx = userObjs.indexOf(obj);
    if (userIdx > 0) {
      const targetObj = userObjs[userIdx - 1];
      const targetCanvasIdx = allObjects.indexOf(targetObj);
      if (targetCanvasIdx >= 0) {
        canvas.moveTo(obj, targetCanvasIdx);
        canvas.requestRenderAll();
        canvas.renderAll();
        onSaveHistory();
        refreshLayers();
        return;
      }
    }
    // Fallback
    obj.sendBackwards();
    canvas.requestRenderAll();
    canvas.renderAll();
    onSaveHistory();
    refreshLayers();
  };

  // Duplicate layer
  const duplicateLayer = (obj: fabric.Object, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas) return;
    obj.clone((cloned: fabric.Object) => {
      cloned.set({
        left: (obj.left || 0) + 20,
        top: (obj.top || 0) + 20,
        evented: true,
        selectable: true,
      });
      (cloned as any).id = `${obj.type}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      (cloned as any).assetName = (obj as any).assetName;
      canvas.add(cloned);
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
      onSaveHistory();
      refreshLayers();
    });
  };

  // Delete layer
  const deleteLayer = (obj: fabric.Object, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canvas) return;
    canvas.remove(obj);
    if (activeObject === obj) {
      canvas.discardActiveObject();
    }
    canvas.requestRenderAll();
    onSaveHistory();
    refreshLayers();
  };

  // Get localized label for layer
  const getLayerLabel = (obj: fabric.Object): string => {
    if (obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text') {
      const txt = ((obj as fabric.IText).text || '').replace(/\s+/g, ' ').trim();
      if (txt) {
        return txt.length > 24 ? `${txt.slice(0, 24)}…` : txt;
      }
      return locale === 'tr' ? 'Metin' : locale === 'en' ? 'Text' : 'نص';
    }

    const assetName = typeof (obj as any).assetName === 'string' ? (obj as any).assetName.trim() : '';
    if (assetName) return assetName;

    const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (rawName && !['sticker', 'textbox', 'i-text', 'text', 'image', 'user_upload'].includes(rawName.toLowerCase())) {
      return rawName;
    }

    return locale === 'tr' ? 'Grafik Öğesi' : locale === 'en' ? 'Graphic Item' : 'عنصر تصميم';
  };

  // Get image source for thumbnail
  const getImageThumbnail = (obj: fabric.Object): string | null => {
    if (obj.type === 'image') {
      const img = obj as fabric.Image;
      const el = img.getElement() as HTMLImageElement | undefined;
      return el?.src || (img as any).src || (img as any)._element?.src || null;
    }
    return null;
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop Overlay */}
      <div
        onClick={handleClose}
        data-testid="mobile-layers-backdrop"
        className="lg:hidden fixed inset-0 z-[105] bg-black/55 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Modern Layers Bottom Sheet (Scene 06) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={
          locale === 'tr'
            ? 'Katman Yönetim Paneli'
            : locale === 'en'
            ? 'Layers Management Panel'
            : 'لوحة إدارة الطبقات'
        }
        data-testid="mobile-mug-layers-drawer"
        id="mobileLayersDrawer"
        data-drawer="layers"
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))]",
          "h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "max-h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col overflow-hidden z-[110] bg-white animate-in slide-in-from-bottom duration-200"
        )}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Top Grab Handle Pill */}
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-2 shrink-0 cursor-grab" />

        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-white shrink-0 select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Layers size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 font-heading">
                  {locale === 'tr' ? 'Katmanlar' : locale === 'en' ? 'Layers' : 'الطبقات'}
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                  {displayLayers.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 hidden sm:block">
                {locale === 'tr'
                  ? 'Tasarım öğelerini yönet ve sırala'
                  : locale === 'en'
                  ? 'Manage & reorder design layers'
                  : 'إدارة عناصر التصميم وترتيبها'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onAddLayer && (
              <button
                type="button"
                data-testid="mobile-layers-add-btn"
                onClick={onAddLayer}
                className="text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 px-2.5 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1 shadow-xs"
              >
                <Plus size={14} />
                <span>{locale === 'tr' ? 'Katman Ekle' : locale === 'en' ? 'Add Layer' : 'إضافة طبقة'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="mobile-layers-drawer-close"
              onClick={handleClose}
              aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Layer List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-2 custom-scrollbar">
          {displayLayers.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-center p-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mb-2">
                <Layers size={24} />
              </div>
              <h4 className="text-sm font-bold text-slate-800">
                {locale === 'tr' ? 'Henüz katman eklenmedi' : locale === 'en' ? 'No layers added yet' : 'لم يتم إضافة أي طبقات بعد'}
              </h4>
              <p className="text-xs text-slate-500 mt-1 max-w-[220px]">
                {locale === 'tr'
                  ? 'Grafik, metin veya görsel ekleyerek tasarıma başlayın'
                  : locale === 'en'
                  ? 'Add a graphic, text, or image to start designing'
                  : 'ابدأ بإضافة نص أو ملصق أو صورة لتظهر طبقاتك هنا'}
              </p>
            </div>
          ) : (
            displayLayers.map((obj, idx) => {
              const isActive = activeObject === obj;
              const isLocked = isObjectLocked(obj);
              const isVisible = obj.visible !== false;
              const label = getLayerLabel(obj);
              const imgSrc = getImageThumbnail(obj);
              const isText = obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text';

              return (
                <div
                  key={(obj as any).id || `layer-${idx}`}
                  data-testid={`mobile-layer-item-${idx}`}
                  onClick={() => selectLayer(obj)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 p-2 rounded-2xl border transition-all cursor-pointer",
                    isActive
                      ? "border-purple-600 bg-purple-50/60 shadow-xs ring-1 ring-purple-600/30"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  )}
                >
                  {/* Grip Icon + Thumbnail + Label */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <GripVertical size={14} className="text-slate-300 shrink-0" />

                    {/* Thumbnail box with checkerboard background */}
                    <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 shrink-0 flex items-center justify-center overflow-hidden relative">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={label}
                          className="w-full h-full object-contain p-0.5"
                          crossOrigin="anonymous"
                        />
                      ) : isText ? (
                        <div className="w-full h-full bg-purple-100/60 flex items-center justify-center text-purple-700 font-bold">
                          <Type size={18} />
                        </div>
                      ) : (
                        <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-500">
                          <ImageIcon size={18} />
                        </div>
                      )}
                    </div>

                    {/* Text Label */}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 truncate" title={label}>
                        {label}
                      </p>
                      <p className="text-[10px] text-slate-400 capitalize">
                        {isText
                          ? (locale === 'tr' ? 'Metin Katmanı' : locale === 'en' ? 'Text Layer' : 'طبقة نص')
                          : (locale === 'tr' ? 'Görsel Katmanı' : locale === 'en' ? 'Graphic Layer' : 'طبقة صورة')}
                      </p>
                    </div>
                  </div>

                  {/* Quick Row Actions: Lock, Visibility, Move Up, Move Down, Delete */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid={`mobile-layer-up-${idx}`}
                      onClick={(e) => moveUp(obj, e)}
                      disabled={idx === 0}
                      className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                        idx === 0
                          ? "text-slate-200 cursor-not-allowed"
                          : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      )}
                      aria-label="Move Up"
                    >
                      <ArrowUp size={13} />
                    </button>

                    <button
                      type="button"
                      data-testid={`mobile-layer-down-${idx}`}
                      onClick={(e) => moveDown(obj, e)}
                      disabled={idx === displayLayers.length - 1}
                      className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                        idx === layers.length - 1
                          ? "text-slate-200 cursor-not-allowed"
                          : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      )}
                      aria-label="Move Down"
                    >
                      <ArrowDown size={13} />
                    </button>

                    <button
                      type="button"
                      data-testid={`mobile-layer-lock-${idx}`}
                      onClick={(e) => toggleLock(obj, e)}
                      className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                        isLocked
                          ? "bg-amber-100 text-amber-700 font-bold"
                          : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      )}
                      aria-label="Toggle Lock"
                    >
                      {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
                    </button>

                    <button
                      type="button"
                      data-testid={`mobile-layer-vis-${idx}`}
                      onClick={(e) => toggleVisibility(obj, e)}
                      className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                        !isVisible
                          ? "bg-slate-200 text-slate-600"
                          : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      )}
                      aria-label="Toggle Visibility"
                    >
                      {isVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>

                    <button
                      type="button"
                      data-testid={`mobile-layer-delete-${idx}`}
                      onClick={(e) => deleteLayer(obj, e)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      aria-label="Delete Layer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Active Layer Action Dock (Matching bottom of Scene 06) */}
        {activeObject && (
          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 shrink-0 select-none">
            <div className="grid grid-cols-6 gap-1.5">
              {/* Hide / Show */}
              <button
                type="button"
                data-testid="mobile-layer-action-vis"
                onClick={() => toggleVisibility(activeObject)}
                className="py-1.5 px-1 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
              >
                {activeObject.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
                <span className="text-[9px] font-bold leading-none">
                  {activeObject.visible !== false
                    ? (locale === 'tr' ? 'Gizle' : locale === 'en' ? 'Hide' : 'إخفاء')
                    : (locale === 'tr' ? 'Göster' : locale === 'en' ? 'Show' : 'إظهار')}
                </span>
              </button>

              {/* Lock / Unlock */}
              <button
                type="button"
                data-testid="mobile-layer-action-lock"
                onClick={() => toggleLock(activeObject)}
                className={cn(
                  "py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center",
                  isObjectLocked(activeObject)
                    ? "bg-amber-100 border-amber-300 text-amber-800"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                )}
              >
                {isObjectLocked(activeObject) ? <Lock size={14} /> : <Unlock size={14} />}
                <span className="text-[9px] font-bold leading-none">
                  {isObjectLocked(activeObject)
                    ? (locale === 'tr' ? 'Aç' : locale === 'en' ? 'Unlock' : 'فتح')
                    : (locale === 'tr' ? 'Kilitle' : locale === 'en' ? 'Lock' : 'قفل')}
                </span>
              </button>

              {/* Move Up */}
              <button
                type="button"
                data-testid="mobile-layer-action-up"
                onClick={() => moveUp(activeObject)}
                className="py-1.5 px-1 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
              >
                <ArrowUp size={14} />
                <span className="text-[9px] font-bold leading-none">
                  {locale === 'tr' ? 'Öne' : locale === 'en' ? 'Forward' : 'للأمام'}
                </span>
              </button>

              {/* Move Down */}
              <button
                type="button"
                data-testid="mobile-layer-action-down"
                onClick={() => moveDown(activeObject)}
                className="py-1.5 px-1 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
              >
                <ArrowDown size={14} />
                <span className="text-[9px] font-bold leading-none">
                  {locale === 'tr' ? 'Arkaya' : locale === 'en' ? 'Backward' : 'للخلف'}
                </span>
              </button>

              {/* Duplicate */}
              <button
                type="button"
                data-testid="mobile-layer-action-duplicate"
                onClick={() => duplicateLayer(activeObject)}
                className="py-1.5 px-1 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
              >
                <Copy size={14} />
                <span className="text-[9px] font-bold leading-none">
                  {locale === 'tr' ? 'Çoğalt' : locale === 'en' ? 'Duplicate' : 'تكرار'}
                </span>
              </button>

              {/* Delete */}
              <button
                type="button"
                data-testid="mobile-layer-action-delete"
                onClick={() => deleteLayer(activeObject)}
                className="py-1.5 px-1 rounded-xl bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 flex flex-col items-center justify-center gap-1 transition cursor-pointer text-center"
              >
                <Trash2 size={14} />
                <span className="text-[9px] font-bold leading-none">
                  {locale === 'tr' ? 'Sil' : locale === 'en' ? 'Delete' : 'حذف'}
                </span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
