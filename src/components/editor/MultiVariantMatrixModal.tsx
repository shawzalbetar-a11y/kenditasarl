"use client";

import React, { useState } from 'react';
import { X, Plus, Minus, Check, ShoppingBag, Layers, Tag, Trash2, AlertCircle, RotateCcw, Sparkles, Lock } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import { getLocalizedColorName } from '@/lib/colorTranslations';
import StudioDialog from './StudioDialog';

export interface VariantMatrixItem {
  color: string;
  size: string;
  quantity: number;
}

interface MultiVariantMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableSizes: string[];
  availableColors: string[];
  unitPrice: number;
  estimateUnit: (color: string) => number;
  selectedColor: string;
  selectedSize: string;
  currentMatrix?: VariantMatrixItem[] | null;
  totalOrderQuantity?: number;
  getStockForVariant?: (color: string, size: string) => number;
  onApplyMatrix: (breakdown: VariantMatrixItem[], totalQuantity: number) => void;
  onAddToCartDirect?: (breakdown: VariantMatrixItem[], totalQuantity: number) => void;
  syncAllColors?: boolean;
  onToggleSyncAllColors?: (sync: boolean) => void;
  hasApparelSizes?: boolean;
  isDraftPreview?: boolean;
  draftPreviewMessage?: string;
}

const COLOR_MAP: Record<string, string> = {
  white: '#FFFFFF',
  black: '#000000',
  gray: '#9CA3AF',
  navy: '#1E3A8A',
  blue: '#3B82F6',
  red: '#EF4444'
};

const isColorEqual = (c1?: string | null, c2?: string | null): boolean => {
  if (!c1 || !c2) return false;
  const s1 = c1.trim().toLowerCase();
  const s2 = c2.trim().toLowerCase();
  if (s1 === s2) return true;

  const hex1 = COLOR_MAP[s1]?.toLowerCase() || s1;
  const hex2 = COLOR_MAP[s2]?.toLowerCase() || s2;
  if (hex1 === hex2) return true;

  const name1 = Object.keys(COLOR_MAP).find(k => COLOR_MAP[k]?.toLowerCase() === s1) || s1;
  const name2 = Object.keys(COLOR_MAP).find(k => COLOR_MAP[k]?.toLowerCase() === s2) || s2;
  return name1 === name2;
};

const isSizeEqual = (s1?: string | null, s2?: string | null): boolean => {
  if (!s1 || !s2) return false;
  return s1.trim().toLowerCase() === s2.trim().toLowerCase();
};

const getMatrixKey = (color?: string | null, size?: string | null): string => {
  const c = (color || 'white').trim().toLowerCase();
  const s = (size || 'M').trim().toLowerCase();
  const canonicalColor = Object.keys(COLOR_MAP).find(k => COLOR_MAP[k]?.toLowerCase() === c || k === c) || c;
  return `${canonicalColor}_${s}`;
};

export default function MultiVariantMatrixModal({
  isOpen,
  onClose,
  availableSizes,
  availableColors,
  unitPrice, estimateUnit,
  selectedColor,
  selectedSize,
  currentMatrix,
  totalOrderQuantity,
  getStockForVariant,
  onApplyMatrix,
  onAddToCartDirect,
  syncAllColors,
  onToggleSyncAllColors,
  hasApparelSizes = true,
  isDraftPreview = false,
  draftPreviewMessage,
}: MultiVariantMatrixModalProps) {
  const t = useTranslations('Editor');
  const locale = useLocale();

  const resolveColor = (c?: string | null): string => {
    if (!c) return availableColors[0] || 'white';
    const match = availableColors.find(ac => isColorEqual(ac, c));
    return match || c;
  };

  const resolveSize = (s?: string | null): string => {
    if (!s) return availableSizes[0] || 'M';
    const match = availableSizes.find(as => isSizeEqual(as, s));
    return match || s;
  };

  const buildInitialState = () => {
    let colors: string[] = [];
    const map: Record<string, number> = {};

    if (currentMatrix && currentMatrix.length > 0) {
      currentMatrix.forEach(item => {
        if (item.quantity > 0) {
          const matchedC = resolveColor(item.color);
          const matchedS = resolveSize(item.size);
          const key = getMatrixKey(matchedC, matchedS);
          map[key] = (map[key] || 0) + item.quantity;
          if (!colors.some(c => isColorEqual(c, matchedC))) {
            colors.push(matchedC);
          }
        }
      });
    }

    if (colors.length === 0 || Object.keys(map).length === 0) {
      const defaultColor = resolveColor(selectedColor);
      const defaultSize = resolveSize(selectedSize);
      const defaultQty = Math.max(1, totalOrderQuantity || 1);
      colors = [defaultColor];
      map[getMatrixKey(defaultColor, defaultSize)] = defaultQty;
    }

    return { colors, map };
  };

  // Active matrix colors rows
  const [activeColors, setActiveColors] = useState<string[]>(() => buildInitialState().colors);

  // Matrix quantities mapped by canonical key
  const [quantities, setQuantities] = useState<Record<string, number>>(() => buildInitialState().map);

  // Re-synchronize state whenever modal opens or props update
  React.useEffect(() => {
    if (!isOpen) return;
    const { colors, map } = buildInitialState();
    setActiveColors(colors);
    setQuantities(map);
  }, [isOpen, selectedColor, selectedSize, currentMatrix, totalOrderQuantity, availableColors, availableSizes]);

  if (!isOpen) return null;

  const getMaxStock = (color: string, size: string) => {
    if (!getStockForVariant) return 999;
    return getStockForVariant(color, size);
  };

  const handleQtyChange = (color: string, size: string, delta: number) => {
    const key = getMatrixKey(color, size);
    const maxStock = getMaxStock(color, size);
    if (maxStock <= 0) return;

    const current = quantities[key] || 0;
    const next = Math.max(0, Math.min(maxStock, current + delta));
    setQuantities(prev => ({
      ...prev,
      [key]: next
    }));
  };

  const handleSetDirectQty = (color: string, size: string, val: string) => {
    const key = getMatrixKey(color, size);
    const maxStock = getMaxStock(color, size);
    if (maxStock <= 0) return;

    const num = parseInt(val.replace(/\D/g, ''), 10);
    setQuantities(prev => ({
      ...prev,
      [key]: isNaN(num) ? 0 : Math.max(0, Math.min(maxStock, num))
    }));
  };

  const handleAddColorRow = (colorToAdd: string) => {
    if (!activeColors.some(c => isColorEqual(c, colorToAdd))) {
      setActiveColors(prev => [...prev, colorToAdd]);
    }
  };

  const handleRemoveColorRow = (colorToRemove: string) => {
    if (activeColors.length <= 1) return;
    setActiveColors(prev => prev.filter(c => !isColorEqual(c, colorToRemove)));
    // Clear quantities for this color
    setQuantities(prev => {
      const next = { ...prev };
      availableSizes.forEach(s => {
        delete next[getMatrixKey(colorToRemove, s)];
      });
      return next;
    });
  };

  const handleResetMatrix = () => {
    const defaultColor = resolveColor(selectedColor);
    const defaultSize = resolveSize(selectedSize);
    const defaultQty = Math.max(1, totalOrderQuantity || 1);
    setActiveColors([defaultColor]);
    setQuantities({
      [getMatrixKey(defaultColor, defaultSize)]: defaultQty,
    });
    onApplyMatrix([{ color: defaultColor, size: defaultSize, quantity: defaultQty }], defaultQty);
  };

  // Compute total pieces and breakdown
  const breakdown: VariantMatrixItem[] = [];
  let totalPieces = 0;

  activeColors.forEach(color => {
    availableSizes.forEach(size => {
      const key = getMatrixKey(color, size);
      const maxStock = getMaxStock(color, size);
      const qty = quantities[key] || 0;
      const validQty = Math.min(qty, maxStock > 0 ? maxStock : 0);
      if (validQty > 0) {
        breakdown.push({ color, size, quantity: validQty });
        totalPieces += validQty;
      }
    });
  });

  // Total amount based on total pieces
  const effectiveTotalPieces = totalPieces > 0 ? totalPieces : Math.max(1, totalOrderQuantity || 1);
  const totalPrice = breakdown.length ? breakdown.reduce((sum,item)=>sum + estimateUnit(item.color) * item.quantity,0) : effectiveTotalPieces * unitPrice;

  const unusedColors = availableColors.filter((color, index) =>
    availableColors.findIndex(candidate => isColorEqual(candidate, color)) === index &&
    !activeColors.some(active => isColorEqual(active, color))
  );

  const handleConfirm = () => {
    if (breakdown.length === 0) {
      const defaultColor = resolveColor(selectedColor);
      const defaultSize = resolveSize(selectedSize);
      const defaultQty = Math.max(1, totalOrderQuantity || 1);
      const primaryStock = getMaxStock(defaultColor, defaultSize);
      if (primaryStock > 0) {
        onApplyMatrix([{ color: defaultColor, size: defaultSize, quantity: defaultQty }], defaultQty);
      } else {
        alert(t('stockSelectionRequired'));
        return;
      }
    } else {
      onApplyMatrix(breakdown, totalPieces);
    }
    onClose();
  };

  const handleDirectAdd = () => {
    const defaultColor = resolveColor(selectedColor);
    const defaultSize = resolveSize(selectedSize);
    const defaultQty = Math.max(1, totalOrderQuantity || 1);
    const items = breakdown.length > 0
      ? breakdown
      : [{ color: defaultColor, size: defaultSize, quantity: defaultQty }];
    const count = totalPieces > 0 ? totalPieces : defaultQty;
    if (onAddToCartDirect) {
      onAddToCartDirect(items, count);
    } else {
      onApplyMatrix(items, count);
    }
    onClose();
  };

  return (
    <StudioDialog label={t(hasApparelSizes ? 'multiSizeSelectionTitle' : 'quantityDialogTitle')} onClose={onClose} className="flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div data-testid="quantity-dialog" className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-gray-100 w-full max-w-2xl h-[82%] max-h-full sm:h-auto sm:max-h-[88%] flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">

        {/* Header */}
        <div className="p-3 sm:p-5 border-b border-gray-100 flex justify-between items-center gap-2 bg-gray-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center font-bold shrink-0">
              <Layers size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg text-gray-900">
                {!hasApparelSizes
                  ? (t('quantityDialogTitle'))
                  : t('multiSizeSelectionTitle')}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {!hasApparelSizes
                  ? (t('quantityDialogDescription'))
                  : t('multiSizeSelectionDesc')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetMatrix}
              className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:border-red-300 bg-white hover:bg-red-50 text-gray-600 hover:text-red-600 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
              title={t('resetCounter')}
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">{t('resetCounter')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              data-testid="quantity-modal-close"
              className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-900 flex items-center justify-center transition-all cursor-pointer shrink-0"
              aria-label={t('close')}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Matrix Body (Scrollable) */}
        <div className="p-3 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-6">
          {activeColors.map((color) => {
            const colorName = getLocalizedColorName(color, locale);
            const bgColor = color === 'white' ? '#ffffff' : color === 'black' ? '#000000' : color === 'navy' ? '#1E3A8A' : color;

            // Subtotal for this color
            const colorSubtotal = availableSizes.reduce((sum, size) => sum + (quantities[getMatrixKey(color, size)] || 0), 0);

            return (
              <div key={color} className="bg-gray-50/80 border border-gray-200/80 rounded-2xl p-4 sm:p-5 space-y-3.5">
                {/* Color Row Header (Matching Screenshot 1) */}
                <div className="flex justify-between items-center border-b border-gray-200/60 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-5 h-5 rounded-full border border-gray-300 shadow-xs shrink-0 ring-2 ring-slate-200"
                      style={{ backgroundColor: bgColor }}
                    />
                    <span className="font-black text-sm text-gray-900">
                      {colorName}
                    </span>
                    <span className="text-xs font-semibold text-gray-500 bg-white px-2 py-0.5 rounded-md border border-gray-200">
                      ({colorSubtotal} {t('quantityPieces')})
                    </span>
                  </div>

                  {activeColors.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveColorRow(color)}
                      className="text-gray-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                      title={t('removeQuantityColor')}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                {/* Size Quantity Grid (Clean 2-3 column responsive layout, comfortable card width) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  {availableSizes.map((size) => {
                    const key = getMatrixKey(color, size);
                    const maxStock = getMaxStock(color, size);
                    const isOutOfStock = maxStock <= 0;
                    const qty = isOutOfStock ? 0 : (quantities[key] || 0);
                    const hasQty = qty > 0;
                    const stockDisplay = maxStock < 900 ? maxStock : 10;

                    return (
                      <div
                        key={size}
                        data-testid={`quantity-card-${size}`}
                        className={cn(
                          "flex flex-col items-center justify-between p-2.5 sm:p-3 rounded-2xl transition-all relative",
                          isOutOfStock
                            ? "border-dashed border-gray-200 bg-gray-50/60 opacity-60"
                            : hasQty
                              ? "border-2 border-[var(--color-primary)] ring-4 ring-[var(--color-primary)]/10 bg-orange-50/30 shadow-sm"
                              : "border border-gray-200 hover:border-gray-300 bg-white"
                        )}
                      >
                        {/* Size Card Top Row: Stock Badge + Size Name */}
                        <div className="flex items-center justify-between w-full mb-2.5">
                          <span className={cn("font-mono font-black text-sm", isOutOfStock ? "text-gray-400 line-through" : "text-gray-900")}>
                            {size === 'Standard' ? (t('standardSize')) : size}
                          </span>

                          {isOutOfStock ? (
                            <span className="text-[9px] text-red-600 font-bold bg-red-50 px-1.5 py-0.5 rounded-full border border-red-100">
                              {t('quantityOutOfStock')}
                            </span>
                          ) : (
                            <span className="text-[9.5px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 font-mono">
                              {stockDisplay} {t('availableStock')}
                            </span>
                          )}
                        </div>

                        {/* Stepper (High contrast, spacious, non-overlapping controls) */}
                        <div
                          dir="ltr"
                          className={cn("flex items-center gap-2 w-full justify-between rounded-xl p-1", isOutOfStock ? "bg-gray-100 opacity-50" : "bg-gray-100/90 border border-gray-200/60")}
                        >
                          <button
                            type="button"
                            onClick={() => handleQtyChange(color, size, -1)}
                            data-testid="quantity-decrease-btn"
                            data-size={size}
                            aria-label={t('quantityDecrease')}
                            disabled={isOutOfStock || qty <= 0}
                            className="w-10 h-10 sm:w-10 sm:h-10 shrink-0 rounded-lg bg-white shadow-xs flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-90 font-bold text-sm disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-transform"
                          >
                            <Minus size={14} />
                          </button>

                          <input
                            type="text"
                            inputMode="numeric"
                            data-testid="quantity-input"
                            data-size={size}
                            aria-label={`${t('quantityField')} ${colorName} ${size}`}
                            lang="en-US"
                            dir="ltr"
                            disabled={isOutOfStock}
                            value={qty}
                            onChange={(e) => handleSetDirectQty(color, size, e.target.value)}
                            className={cn("min-w-[48px] w-auto flex-1 h-10 text-center font-mono font-black text-base bg-transparent outline-none px-1", isOutOfStock ? "text-gray-400 cursor-not-allowed" : "text-gray-900")}
                          />

                          <button
                            type="button"
                            onClick={() => handleQtyChange(color, size, 1)}
                            data-testid="quantity-increase-btn"
                            data-size={size}
                            aria-label={t('quantityIncrease')}
                            disabled={isOutOfStock || qty >= maxStock}
                            className="w-10 h-10 sm:w-10 sm:h-10 shrink-0 rounded-lg bg-white shadow-xs flex items-center justify-center text-gray-700 hover:bg-gray-50 active:scale-90 font-bold text-sm disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-transform"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Add Another Color Option */}
          {unusedColors.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-bold text-gray-500">
                {t('addQuantityColor')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {unusedColors.map(c => {
                  const cName = getLocalizedColorName(c, locale);
                  const cBg = c === 'white' ? '#ffffff' : c === 'black' ? '#000000' : c === 'navy' ? '#1E3A8A' : c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleAddColorRow(c)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[var(--color-primary)] hover:bg-orange-50 text-xs font-semibold text-gray-700 transition-all cursor-pointer shadow-2xs"
                    >
                      <div className="w-3.5 h-3.5 rounded-full border border-gray-300" style={{ backgroundColor: cBg }} />
                      <span>{cName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sync All Colors Toggle if 2+ colors are selected */}
          {activeColors.length > 1 && onToggleSyncAllColors && (
            <div className="flex items-center justify-between p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-2xl animate-in fade-in duration-200 mt-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0">
                  <Sparkles size={18} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-black text-amber-950">
                    {t('syncAllColors')} ({activeColors.length} {t('quantityColors')})
                  </span>
                  <span className="text-[11px] text-amber-800">
                    {t('syncAllColorsDesc')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleSyncAllColors(!syncAllColors)}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                  syncAllColors ? "bg-amber-500" : "bg-gray-200 hover:bg-gray-300"
                )}
                role="switch"
                aria-checked={syncAllColors}
              >
                <span
                  className={cn(
                    "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out",
                    syncAllColors ? (locale === 'ar' ? "-translate-x-5" : "translate-x-5") : "translate-x-0"
                  )}
                />
              </button>
            </div>
          )}
        </div>

        {/* Footer with Live Summary & CTA (Matching Screenshot 1) */}
        <div data-testid="quantity-footer" className="p-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 shrink-0 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex flex-col">
              <span className="text-[11px] text-gray-500 font-medium">
                {t('quantityTotal')}
              </span>
              <span className="text-sm font-black text-gray-900 font-mono">
                {effectiveTotalPieces} {t('quantityPiecesShort')}
              </span>
            </div>

            <div className="h-8 w-px bg-gray-200" />

            <div className="flex flex-col">
              <span className="text-[11px] text-gray-500 font-medium">
                {t('quantityAmount')}
              </span>
              <span className="text-base sm:text-lg font-black text-[var(--color-primary)] font-mono">
                {totalPrice} ₺
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleConfirm}
              data-testid="quantity-confirm"
              className="min-h-11 flex-1 sm:flex-none px-3 sm:px-4 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 font-bold text-xs transition-all cursor-pointer active:scale-95"
            >
              {t('quantityApply')}
            </button>

            <button
              type="button"
              onClick={handleDirectAdd}
              disabled={isDraftPreview}
              title={isDraftPreview ? draftPreviewMessage : undefined}
              className={cn(
                "min-h-11 flex-1 sm:flex-none px-3 sm:px-5 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md flex items-center justify-center gap-1.5",
                isDraftPreview
                  ? "bg-amber-100 text-amber-800 border border-amber-300 opacity-70 cursor-not-allowed shadow-none"
                  : "bg-gradient-to-r from-[var(--color-primary)] to-orange-500 hover:opacity-95 text-white cursor-pointer active:scale-95"
              )}
            >
              {isDraftPreview ? <Lock size={14} /> : <ShoppingBag size={15} />}
              <span>{isDraftPreview ? (draftPreviewMessage || t('quantityAddAll')) : t('quantityAddAll')}</span>
            </button>
          </div>
        </div>

      </div>
    </StudioDialog>
  );
}
