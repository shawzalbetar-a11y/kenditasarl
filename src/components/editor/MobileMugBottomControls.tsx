"use client";

import React from 'react';
import { Minus, Plus, Undo2, Redo2 } from 'lucide-react';

interface MobileMugBottomControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoomLevel: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  locale: string;
}

export function MobileMugBottomControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoomLevel,
  onZoomIn,
  onZoomOut,
  locale,
}: MobileMugBottomControlsProps) {
  return (
    <div
      data-testid="mobile-mug-bottom-controls"
      className="lg:hidden w-full flex items-center justify-between px-2 py-1 gap-2 select-none z-20 shrink-0"
    >
      {/* 1. History Dock (Undo / Redo) */}
      <div
        data-testid="mobile-mug-history-dock"
        className="inline-flex items-center bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-2xs rounded-2xl p-1 gap-1"
      >
        {/* Undo */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          data-testid="mobile-mug-undo-btn"
          className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer active:scale-95"
          title={locale === 'tr' ? 'Geri Al' : locale === 'ar' ? 'تراجع' : 'Undo'}
          aria-label={locale === 'tr' ? 'Geri Al' : locale === 'ar' ? 'تراجع' : 'Undo'}
        >
          <Undo2 size={16} />
          <span className="text-[9px] font-bold mt-0.5 leading-none">
            {locale === 'tr' ? 'Geri Al' : locale === 'ar' ? 'تراجع' : 'Undo'}
          </span>
        </button>

        <div className="w-px h-6 bg-slate-200" />

        {/* Redo */}
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          data-testid="mobile-mug-redo-btn"
          className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer active:scale-95"
          title={locale === 'tr' ? 'Yinele' : locale === 'ar' ? 'إعادة' : 'Redo'}
          aria-label={locale === 'tr' ? 'Yinele' : locale === 'ar' ? 'إعادة' : 'Redo'}
        >
          <Redo2 size={16} />
          <span className="text-[9px] font-bold mt-0.5 leading-none">
            {locale === 'tr' ? 'Yinele' : locale === 'ar' ? 'إعادة' : 'Redo'}
          </span>
        </button>
      </div>

      {/* 2. Zoom Controls Dock */}
      <div
        data-testid="canvas-zoom-dock"
        className="inline-flex items-center bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-2xs rounded-2xl p-1 gap-1 text-slate-700"
      >
        <button
          type="button"
          onClick={onZoomOut}
          disabled={zoomLevel <= 0.5}
          data-testid="mobile-mug-zoom-out-btn"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer active:scale-95"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus size={16} />
        </button>

        <span
          data-testid="canvas-zoom-value"
          className="text-xs font-mono font-black px-1.5 min-w-[42px] text-center"
          dir="ltr"
        >
          {Math.round(zoomLevel * 100)}%
        </span>

        <button
          type="button"
          onClick={onZoomIn}
          disabled={zoomLevel >= 3}
          data-testid="mobile-mug-zoom-in-btn"
          className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer active:scale-95"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
