"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { fabric } from 'fabric';
import {
  X,
  Type,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Plus,
  Minus,
  Check,
  Palette,
  Sparkles,
  Copy,
  Trash2,
  Maximize2,
  Minimize2,
  Sliders,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Move,
  RotateCw
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MobileMugTextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  canvas: fabric.Canvas | null;
  activeObject: fabric.Object | null;
  onSaveHistory: () => void;
  locale?: string;
  onAddNewText?: () => void;
  onCenter?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  isOutOfBounds?: boolean;
  onAutoFit?: () => void;
}

export interface FontItem {
  name: string;
  category: 'arabic' | 'latin' | 'display';
  previewText?: string;
}

const FONTS: FontItem[] = [
  // 1. Arabic & Multilingual Fonts
  { name: 'Cairo', category: 'arabic' },
  { name: 'Alexandria', category: 'arabic' },
  { name: 'Tajawal', category: 'arabic' },
  { name: 'Almarai', category: 'arabic' },
  { name: 'Changa', category: 'arabic' },
  { name: 'Lalezar', category: 'arabic' },
  { name: 'Amiri', category: 'arabic' },
  { name: 'Aref Ruqaa', category: 'arabic' },
  { name: 'Marhey', category: 'arabic' },
  { name: 'Readex Pro', category: 'arabic' },
  { name: 'Reem Kufi', category: 'arabic' },
  { name: 'El Messiri', category: 'arabic' },
  { name: 'Rubik', category: 'arabic' },

  // 2. Streetwear, Display & Creative Fonts
  { name: 'Bebas Neue', category: 'display' },
  { name: 'Anton', category: 'display' },
  { name: 'Oswald', category: 'display' },
  { name: 'Permanent Marker', category: 'display' },
  { name: 'Righteous', category: 'display' },
  { name: 'Pacifico', category: 'display' },

  // 3. Modern Latin & Turkish Clean Fonts
  { name: 'Montserrat', category: 'latin' },
  { name: 'Playfair Display', category: 'latin' },
  { name: 'Inter', category: 'latin' },
  { name: 'Roboto', category: 'latin' },
  { name: 'Ubuntu', category: 'latin' },
  { name: 'Open Sans', category: 'latin' },
  { name: 'Arial', category: 'latin' },
];

const QUICK_COLORS: Array<{ hex: string; border?: boolean }> = [
  { hex: '#000000' },
  { hex: '#FFFFFF', border: true },
  { hex: '#FF5A36' },
  { hex: '#EF4444' },
  { hex: '#3B82F6' },
  { hex: '#10B981' },
  { hex: '#F59E0B' },
  { hex: '#8B5CF6' },
  { hex: '#EC4899' },
  { hex: '#1E293B' },
  { hex: '#6B7280' },
];

export function MobileMugTextDrawer({
  isOpen,
  onClose,
  canvas,
  activeObject,
  onSaveHistory,
  locale = 'tr',
  onAddNewText,
  onCenter,
  onDuplicate,
  onDelete,
  triggerRef,
  isOutOfBounds: parentOutOfBounds = false,
  onAutoFit
}: MobileMugTextDrawerProps) {
  const isRtl = locale === 'ar';
  const textInputRef = useRef<HTMLInputElement>(null);

  // Drawer Mode: 'compact' (preserves max canvas visibility) vs 'expanded'
  const [drawerMode, setDrawerMode] = useState<'compact' | 'expanded'>('compact');

  // Internal Active Tab in Compact Mode
  const [activeTab, setActiveTab] = useState<'text' | 'fonts' | 'format' | 'color' | 'effects'>('text');

  // Active object text detection
  const isTextObj = Boolean(
    activeObject &&
    (activeObject.type === 'i-text' || activeObject.type === 'textbox' || activeObject.type === 'text')
  );

  const activeText = isTextObj ? (activeObject as fabric.IText) : null;

  // Local synced state
  const [textContent, setTextContent] = useState('');
  const [fontFamily, setFontFamily] = useState('Montserrat');
  const [fontSize, setFontSize] = useState(36);
  const [fillColor, setFillColor] = useState('#000000');
  const [fontWeight, setFontWeight] = useState('normal');
  const [fontStyle, setFontStyle] = useState('normal');
  const [underline, setUnderline] = useState(false);
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('center');
  const [hasShadow, setHasShadow] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [charSpacing, setCharSpacing] = useState(0);
  const [selectedFontCategory, setSelectedFontCategory] = useState<'all' | 'arabic' | 'latin' | 'display'>('all');
  const [localOutOfBounds, setLocalOutOfBounds] = useState(false);

  // Reset local out-of-bounds flag whenever parent indicates safe bounds
  useEffect(() => {
    if (!parentOutOfBounds) {
      setLocalOutOfBounds(false);
    }
  }, [parentOutOfBounds]);

  // Synchronize when active object changes
  useEffect(() => {
    if (activeText) {
      setTextContent(activeText.text || '');
      setFontFamily(activeText.fontFamily || (locale === 'ar' ? 'Cairo' : 'Montserrat'));
      setFontSize(Math.round(activeText.fontSize || 36));
      setFillColor((activeText.fill as string) || '#000000');
      setFontWeight((activeText.fontWeight as string) || 'normal');
      setFontStyle((activeText.fontStyle as string) || 'normal');
      setUnderline(Boolean(activeText.underline));
      setTextAlign((activeText.textAlign as any) || 'center');
      setHasShadow(Boolean(activeText.shadow));
      setHasStroke(Boolean(activeText.stroke && (activeText.strokeWidth || 0) > 0));
      setStrokeWidth(activeText.strokeWidth || 2);
      setCharSpacing(activeText.charSpacing || 0);
    }
  }, [activeText, locale]);

  // Sync when canvas emits text:changed
  useEffect(() => {
    if (!canvas) return;
    const handleTextChange = () => {
      if (activeText) {
        setTextContent(activeText.text || '');
      }
    };
    canvas.on('text:changed', handleTextChange);
    return () => {
      canvas.off('text:changed', handleTextChange);
    };
  }, [canvas, activeText]);

  // Handle Close & restore focus
  const handleClose = () => {
    flushTextModification();
    onClose();
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        triggerRef?.current?.focus({ preventScroll: true });
      });
    }
  };

  // Toggle Compact / Expanded mode
  const toggleDrawerMode = () => {
    setDrawerMode(prev => prev === 'compact' ? 'expanded' : 'compact');
  };

  const textDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const flushTextModification = useCallback(() => {
    if (textDebounceTimerRef.current) {
      clearTimeout(textDebounceTimerRef.current);
      textDebounceTimerRef.current = null;
    }
    if (canvas && activeText) {
      canvas.fire('object:modified', { target: activeText });
      onSaveHistory();
      const cWidth = canvas.getWidth();
      const cHeight = canvas.getHeight();
      const br = activeText.getBoundingRect(true, true);
      const isExceeding = br.left < 10 || br.top < 10 || (br.left + br.width > cWidth - 10) || (br.top + br.height > cHeight - 10);
      setLocalOutOfBounds(isExceeding);
    }
  }, [canvas, activeText, onSaveHistory]);

  useEffect(() => {
    return () => {
      if (textDebounceTimerRef.current) {
        clearTimeout(textDebounceTimerRef.current);
      }
    };
  }, []);

  // Update properties on active Fabric text
  const applyProperty = (key: string, value: any) => {
    if (!canvas) return;

    if (!activeText && onAddNewText) {
      onAddNewText();
      return;
    }

    if (!activeText) return;

    if (key === 'text') {
      activeText.set('text', value);
      const isArabicText = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/.test(value);
      if (isArabicText && activeText.direction !== 'rtl') {
        activeText.set('direction', 'rtl');
        activeText.set('textAlign', 'right');
        setTextAlign('right');
      } else if (!isArabicText && activeText.direction === 'rtl') {
        activeText.set('direction', 'ltr');
        activeText.set('textAlign', 'center');
        setTextAlign('center');
      }
      setTextContent(value);
    } else {
      activeText.set(key as any, value);
    }

    activeText.setCoords();
    canvas.requestRenderAll();

    if (key === 'text') {
      if (textDebounceTimerRef.current) {
        clearTimeout(textDebounceTimerRef.current);
      }
      textDebounceTimerRef.current = setTimeout(() => {
        textDebounceTimerRef.current = null;
        if (canvas && activeText) {
          canvas.fire('object:modified', { target: activeText });
          onSaveHistory();
          const cWidth = canvas.getWidth();
          const cHeight = canvas.getHeight();
          const br = activeText.getBoundingRect(true, true);
          const isExceeding = br.left < 10 || br.top < 10 || (br.left + br.width > cWidth - 10) || (br.top + br.height > cHeight - 10);
          setLocalOutOfBounds(isExceeding);
        }
      }, 200);
    } else {
      canvas.fire('object:modified', { target: activeText });
      onSaveHistory();
      const cWidth = canvas.getWidth();
      const cHeight = canvas.getHeight();
      const br = activeText.getBoundingRect(true, true);
      const isExceeding = br.left < 10 || br.top < 10 || (br.left + br.width > cWidth - 10) || (br.top + br.height > cHeight - 10);
      setLocalOutOfBounds(isExceeding);
    }
  };

  // Font Family selector with web font loading
  const handleSelectFont = (font: string) => {
    setFontFamily(font);
    if (typeof document !== 'undefined' && (document as any).fonts) {
      (document as any).fonts.load(`16px "${font}"`).then(() => {
        if (activeText) activeText.setCoords();
        canvas?.requestRenderAll();
        canvas?.renderAll();
      }).catch(() => { });
    }
    applyProperty('fontFamily', font);
  };

  // Font Size change
  const handleFontSizeChange = (val: number) => {
    const clamped = Math.max(12, Math.min(120, val));
    setFontSize(clamped);
    applyProperty('fontSize', clamped);
  };

  // Text Color change
  const handleColorChange = (hex: string) => {
    setFillColor(hex);
    applyProperty('fill', hex);
  };

  // Formatting toggles
  const toggleBold = () => {
    const next = fontWeight === 'bold' ? 'normal' : 'bold';
    setFontWeight(next);
    applyProperty('fontWeight', next);
  };

  const toggleItalic = () => {
    const next = fontStyle === 'italic' ? 'normal' : 'italic';
    setFontStyle(next);
    applyProperty('fontStyle', next);
  };

  const toggleUnderline = () => {
    const next = !underline;
    setUnderline(next);
    applyProperty('underline', next);
  };

  const handleAlign = (align: 'left' | 'center' | 'right') => {
    setTextAlign(align);
    applyProperty('textAlign', align);
  };

  // Shadow toggle
  const toggleShadow = () => {
    if (!activeText || !canvas) return;
    if (hasShadow) {
      activeText.set('shadow', null as any);
      setHasShadow(false);
    } else {
      activeText.set('shadow', new fabric.Shadow({
        color: 'rgba(0, 0, 0, 0.45)',
        blur: 6,
        offsetX: 3,
        offsetY: 3
      }));
      setHasShadow(true);
    }
    activeText.setCoords();
    canvas.requestRenderAll();
    onSaveHistory();
  };

  // Stroke / Outline toggle
  const toggleStroke = () => {
    if (!activeText || !canvas) return;
    if (hasStroke) {
      activeText.set({ stroke: '', strokeWidth: 0 });
      setHasStroke(false);
    } else {
      const strokeColor = fillColor.toLowerCase() === '#ffffff' ? '#000000' : '#FFFFFF';
      activeText.set({
        stroke: strokeColor,
        strokeWidth: strokeWidth,
        paintFirst: 'stroke'
      });
      setHasStroke(true);
    }
    activeText.setCoords();
    canvas.requestRenderAll();
    onSaveHistory();
  };

  // Filter fonts
  const filteredFonts = useMemo(() => {
    if (selectedFontCategory === 'all') return FONTS;
    return FONTS.filter(f => f.category === selectedFontCategory);
  }, [selectedFontCategory]);

  const hasBoundaryWarning = parentOutOfBounds || localOutOfBounds;

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop Overlay - Only active in expanded mode to keep canvas fully interactive in compact mode */}
      {drawerMode === 'expanded' && (
        <div
          onClick={handleClose}
          data-testid="mobile-text-backdrop"
          className="lg:hidden fixed inset-0 z-[105] bg-black/45 transition-opacity duration-200"
        />
      )}

      {/* Modern Text Editor Bottom Sheet (Scene 05) */}
      <aside
        role="dialog"
        aria-modal={drawerMode === 'expanded'}
        aria-label={
          locale === 'tr'
            ? 'Metin Düzenleme Paneli'
            : locale === 'en'
            ? 'Text Editor Panel'
            : 'لوحة تحرير النصوص'
        }
        data-testid="mobile-mug-text-drawer"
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
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Type size={14} />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-slate-900 font-heading">
                {isTextObj
                  ? (locale === 'tr' ? 'Metni Düzenle' : locale === 'en' ? 'Edit Text' : 'تعديل النص')
                  : (locale === 'tr' ? 'Metin Ekle' : locale === 'en' ? 'Add Text' : 'إضافة نص')}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Compact / Expanded Toggle Button */}
            <button
              type="button"
              data-testid="mobile-text-mode-toggle"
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

            {/* Done Action Button */}
            <button
              type="button"
              data-testid="mobile-text-done-btn"
              onClick={handleClose}
              className="text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 shadow-xs"
            >
              <Check size={13} />
              <span>{locale === 'tr' ? 'Tamam' : locale === 'en' ? 'Done' : 'تم'}</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              data-testid="mobile-text-drawer-close"
              onClick={handleClose}
              aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* COMPACT MODE INTERNAL TABS BAR */}
        {drawerMode === 'compact' && (
          <div className="flex items-center justify-between px-3 pt-1.5 pb-1 border-b border-slate-100 bg-slate-50/70 shrink-0 gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'text', label: { tr: 'Metin', en: 'Text', ar: 'النص' } },
                { id: 'fonts', label: { tr: 'Yazı Tipi', en: 'Fonts', ar: 'الخطوط' } },
                { id: 'format', label: { tr: 'Boyut & Biçim', en: 'Format', ar: 'التنسيق' } },
                { id: 'color', label: { tr: 'Renk', en: 'Color', ar: 'اللون' } },
                { id: 'effects', label: { tr: 'Efektler', en: 'Effects', ar: 'تأثيرات' } },
              ] as const
            ).map((t) => {
              const isActive = activeTab === t.id;
              const title = locale === 'tr' ? t.label.tr : locale === 'en' ? t.label.en : t.label.ar;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`mobile-text-tab-${t.id}`}
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold transition shrink-0 cursor-pointer",
                    isActive
                      ? "bg-purple-600 text-white shadow-xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {title}
                </button>
              );
            })}
          </div>
        )}

        {/* Creative Freedom (MATCHING-03A5D): No out-of-bounds warning alert; clipping is non-destructive. */}

        {/* Scrollable / Tab Content Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-2.5 space-y-3 custom-scrollbar">

          {/* TAB 1: TEXT CONTENT & QUICK ACTIONS */}
          {(drawerMode === 'expanded' || activeTab === 'text') && (
            <div className="space-y-2">
              <div className="relative">
                <input
                  ref={textInputRef}
                  type="text"
                  data-testid="mobile-text-input"
                  inputMode="text"
                  value={textContent}
                  onChange={(e) => applyProperty('text', e.target.value)}
                  onBlur={flushTextModification}
                  placeholder={
                    locale === 'tr'
                      ? 'Metninizi buraya yazın...'
                      : locale === 'en'
                      ? 'Type your text here...'
                      : 'اكتب نصك هنا...'
                  }
                  className="w-full text-xs ps-3 pe-7 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition outline-none font-medium"
                />
                {textContent && (
                  <button
                    type="button"
                    onClick={() => applyProperty('text', '')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Quick action buttons row */}
              <div className="flex items-center gap-2">
                {onCenter && (
                  <button
                    type="button"
                    data-testid="mobile-text-center-btn"
                    onClick={onCenter}
                    className="flex-1 py-1.5 px-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Move size={12} />
                    <span>{locale === 'tr' ? 'Ortala' : locale === 'en' ? 'Center' : 'توسيط'}</span>
                  </button>
                )}
                {onDuplicate && (
                  <button
                    type="button"
                    data-testid="mobile-text-duplicate-btn"
                    onClick={onDuplicate}
                    className="flex-1 py-1.5 px-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>{locale === 'tr' ? 'Çoğalt' : locale === 'en' ? 'Duplicate' : 'تكرار'}</span>
                  </button>
                )}
                {onDelete && isTextObj && (
                  <button
                    type="button"
                    data-testid="mobile-text-delete-btn"
                    onClick={() => {
                      onDelete();
                      handleClose();
                    }}
                    className="py-1.5 px-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>{locale === 'tr' ? 'Sil' : locale === 'en' ? 'Delete' : 'حذف'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: FONTS SELECTION */}
          {(drawerMode === 'expanded' || activeTab === 'fonts') && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(['all', 'arabic', 'latin', 'display'] as const).map((cat) => {
                  const label =
                    cat === 'all'
                      ? (locale === 'tr' ? 'Tümü' : locale === 'en' ? 'All' : 'الكل')
                      : cat === 'arabic'
                      ? (locale === 'tr' ? 'Arapça' : locale === 'en' ? 'Arabic' : 'عربي')
                      : cat === 'latin'
                      ? (locale === 'tr' ? 'Modern' : locale === 'en' ? 'Latin' : 'حديث')
                      : (locale === 'tr' ? 'Başlık' : locale === 'en' ? 'Display' : 'عناوين');
                  const isSelected = selectedFontCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedFontCategory(cat)}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[10px] font-bold transition shrink-0 cursor-pointer",
                        isSelected
                          ? "bg-purple-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Horizontal Scrollable Font Family Cards */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {filteredFonts.map((f) => {
                  const isSelected = fontFamily.toLowerCase() === f.name.toLowerCase();
                  const testIdKey = f.name.toLowerCase().replace(/\s+/g, '-');
                  return (
                    <button
                      key={f.name}
                      type="button"
                      data-testid={`mobile-font-family-card-${testIdKey}`}
                      onClick={() => handleSelectFont(f.name)}
                      style={{ fontFamily: f.name }}
                      className={cn(
                        "relative min-w-[70px] h-14 p-1 rounded-xl border flex flex-col items-center justify-center transition shrink-0 cursor-pointer text-center",
                        isSelected
                          ? "border-purple-600 bg-purple-50/60 shadow-xs ring-1 ring-purple-600/30"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      )}
                    >
                      {isSelected && (
                        <span className="absolute top-1 end-1 w-3 h-3 rounded-full bg-purple-600 text-white flex items-center justify-center text-[7px] font-bold">
                          ✓
                        </span>
                      )}
                      <span className="text-base leading-tight font-bold text-slate-800">
                        {f.category === 'arabic' ? 'أب' : 'Aa'}
                      </span>
                      <span className="text-[9.5px] text-slate-500 font-sans truncate max-w-[60px] mt-0.5">
                        {f.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: FORMAT & SIZE */}
          {(drawerMode === 'expanded' || activeTab === 'format') && (
            <div className="space-y-2">
              {/* Stepper & Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>{locale === 'tr' ? 'Yazı Boyutu' : locale === 'en' ? 'Font Size' : 'حجم الخط'}</span>
                  <span className="font-mono text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 text-[10px]">
                    {fontSize} px
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="mobile-font-size-decrease"
                    onClick={() => handleFontSizeChange(fontSize - 4)}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition shrink-0 cursor-pointer"
                    aria-label="Decrease Font Size"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="range"
                    min="12"
                    max="120"
                    step="2"
                    data-testid="mobile-font-size-slider"
                    value={fontSize}
                    onChange={(e) => handleFontSizeChange(parseInt(e.target.value, 10))}
                    className="flex-1 accent-purple-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <button
                    type="button"
                    data-testid="mobile-font-size-increase"
                    onClick={() => handleFontSizeChange(fontSize + 4)}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition shrink-0 cursor-pointer"
                    aria-label="Increase Font Size"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {/* Bold, Italic, Underline & Alignments */}
              <div className="flex items-center justify-between gap-1.5 p-1.5 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="mobile-text-bold"
                    onClick={toggleBold}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer font-bold",
                      fontWeight === 'bold'
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Bold"
                  >
                    <Bold size={13} />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-text-italic"
                    onClick={toggleItalic}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer font-italic",
                      fontStyle === 'italic'
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Italic"
                  >
                    <Italic size={13} />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-text-underline"
                    onClick={toggleUnderline}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                      underline
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Underline"
                  >
                    <Underline size={13} />
                  </button>
                </div>

                <div className="h-5 w-px bg-slate-200" />

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="mobile-text-align-left"
                    onClick={() => handleAlign('left')}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                      textAlign === 'left'
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Align Left"
                  >
                    <AlignLeft size={13} />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-text-align-center"
                    onClick={() => handleAlign('center')}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                      textAlign === 'center'
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Align Center"
                  >
                    <AlignCenter size={13} />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-text-align-right"
                    onClick={() => handleAlign('right')}
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer",
                      textAlign === 'right'
                        ? "bg-purple-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                    )}
                    aria-label="Align Right"
                  >
                    <AlignRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: COLOR SELECTION */}
          {(drawerMode === 'expanded' || activeTab === 'color') && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                <span>{locale === 'tr' ? 'Metin Rengi' : locale === 'en' ? 'Text Color' : 'لون النص'}</span>
                <span className="font-mono text-[10px] text-slate-500 uppercase">{fillColor}</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <label className="relative w-7 h-7 rounded-full border border-slate-300 flex items-center justify-center cursor-pointer shrink-0 overflow-hidden bg-gradient-to-tr from-rose-500 via-amber-400 to-indigo-500 shadow-xs">
                  <Palette size={12} className="text-white drop-shadow-xs" />
                  <input
                    type="color"
                    data-testid="mobile-text-custom-color"
                    value={fillColor.startsWith('#') ? fillColor : '#000000'}
                    onChange={(e) => handleColorChange(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                </label>

                {QUICK_COLORS.map(({ hex, border }) => {
                  const isSelected = fillColor.toLowerCase() === hex.toLowerCase();
                  const hexClean = hex.replace('#', '').toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      data-testid={`mobile-text-color-swatch-${hexClean}`}
                      onClick={() => handleColorChange(hex)}
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center transition shrink-0 cursor-pointer relative shadow-xs",
                        border ? "border border-slate-300" : "",
                        isSelected ? "ring-2 ring-purple-600 ring-offset-2 scale-110" : "hover:scale-105"
                      )}
                      aria-label={`Color ${hex}`}
                    >
                      {isSelected && (
                        <Check
                          size={12}
                          className={hex === '#FFFFFF' || hex === '#F59E0B' ? 'text-black' : 'text-white'}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: EFFECTS & EXTRA TOOLS */}
          {(drawerMode === 'expanded' || activeTab === 'effects') && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mobile-text-stroke-toggle"
                  onClick={toggleStroke}
                  className={cn(
                    "p-2 rounded-xl border flex items-center justify-center gap-1.5 transition cursor-pointer text-center",
                    hasStroke
                      ? "border-purple-600 bg-purple-50 text-purple-700 font-bold"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <Sparkles size={13} />
                  <span className="text-xs font-bold">
                    {locale === 'tr' ? 'Kenarlık' : locale === 'en' ? 'Outline' : 'حد خارجي'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="mobile-text-shadow-toggle"
                  onClick={toggleShadow}
                  className={cn(
                    "p-2 rounded-xl border flex items-center justify-center gap-1.5 transition cursor-pointer text-center",
                    hasShadow
                      ? "border-purple-600 bg-purple-50 text-purple-700 font-bold"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <Sliders size={13} />
                  <span className="text-xs font-bold">
                    {locale === 'tr' ? 'Gölge' : locale === 'en' ? 'Shadow' : 'ظل'}
                  </span>
                </button>
              </div>

              {/* Letter Spacing */}
              <div className="p-2 rounded-xl border border-slate-100 bg-slate-50 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>{locale === 'tr' ? 'Harf Aralığı' : locale === 'en' ? 'Letter Spacing' : 'تباعد الحروف'}</span>
                  <span className="font-mono text-[10px] text-purple-700">{charSpacing}</span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="300"
                  step="10"
                  value={charSpacing}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setCharSpacing(val);
                    applyProperty('charSpacing', val);
                  }}
                  className="w-full accent-purple-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          )}

        </div>
      </aside>
    </>
  );
}
