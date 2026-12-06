"use client";

import {SetIndicator} from '@/components/discovery/Collections';
import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Paintbrush, ShoppingBag, Smartphone, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildPhoneCaseDetailHref,
  buildPhoneCaseStudioHref,
  type ProjectedPhoneCaseCard,
} from "@/lib/phoneCaseCatalogProjection";
import { getLocalizedPhoneCaseBodyType } from "@/lib/phoneCase";

interface PhoneCaseModelCardProps {
  card: ProjectedPhoneCaseCard;
  preferredColorHex?: string;
}

export default function PhoneCaseModelCard({ card, preferredColorHex }: PhoneCaseModelCardProps) {
  const locale = useLocale();
  const t = useTranslations("Categories.phoneCases");

  // Track by immutable variantId so color/mode updates never drift to a mismatched model/variant
  const [selectedVariantId, setSelectedVariantId] = useState<string>(card.defaultVariantId);

  const preferredColorVariant = preferredColorHex
    ? card.colors.find((c) => c.hex.toLowerCase() === preferredColorHex.toLowerCase())
    : undefined;

  const activeColor =
    card.colors.find((c) => c.variantId === selectedVariantId) ||
    preferredColorVariant ||
    card.colors.find((c) => c.variantId === card.defaultVariantId) ||
    card.colors[0];

  const brandName =
    locale === "tr" ? card.brandName_tr : locale === "en" ? card.brandName_en : card.brandName_ar;
  const modelName =
    locale === "tr" ? card.modelName_tr : locale === "en" ? card.modelName_en : card.modelName_ar;
  const productTitle =
    locale === "tr"
      ? card.productTitle_tr
      : locale === "en"
        ? card.productTitle_en
        : card.productTitle_ar;
  const caseTypeLabel = getLocalizedPhoneCaseBodyType(card.caseType, locale);

  const targetDetailMode: "ready" | "blank" =
    card.catalogMode === "blank"
      ? "blank"
      : card.catalogMode === "ready"
        ? "ready"
        : activeColor.hasReady
          ? "ready"
          : "blank";

  const detailHref = buildPhoneCaseDetailHref({
    productId: card.productId,
    brandId: card.brandId,
    modelId: card.modelId,
    variantId: activeColor.variantId,
    colorHex: activeColor.hex,
    mode: targetDetailMode,
  });

  const studioHref = buildPhoneCaseStudioHref({
    productId: card.productId,
    brandId: card.brandId,
    modelId: card.modelId,
    variantId: activeColor.variantId,
    colorHex: activeColor.hex,
  });

  const colorName =
    locale === "tr"
      ? activeColor.colorName_tr
      : locale === "en"
        ? activeColor.colorName_en
        : activeColor.colorName_ar;

  const isOutOfStock = activeColor.stock <= 0;
  const showStudioCta = card.catalogMode !== "ready" && activeColor.blankStudioSupported;

  return (
    <div
      data-testid={`phone-case-card-${card.modelId}`}
      data-phone-brand-id={card.brandId}
      data-phone-model-id={card.modelId}
      data-phone-variant-id={activeColor.variantId}
      className="group relative w-full rounded-2xl bg-white border border-gray-200/90 overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col"
    >{targetDetailMode==="blank"&&<div className="absolute start-3 top-14 z-10"><SetIndicator id={card.productId} variant={activeColor.variantId}/></div>}
      {/* Top Mode & Featured Badges */}
      <div className="absolute top-3 start-3 z-10 flex flex-col gap-1.5 pointer-events-none">
        {card.catalogMode === "blank" ? (
          <span className="text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-md bg-gradient-to-r from-purple-600 to-indigo-600 inline-flex items-center gap-1 w-fit">
            <Sparkles size={12} />
            <span>{t("blankCases")}</span>
          </span>
        ) : card.catalogMode === "ready" ? (
          <span className="text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-md bg-emerald-600 inline-flex items-center gap-1 w-fit">
            <ShoppingBag size={12} />
            <span>{t("readyCases")}</span>
          </span>
        ) : activeColor.hasBlank ? (
          <span className="text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-md bg-gradient-to-r from-purple-600 to-indigo-600 inline-flex items-center gap-1 w-fit">
            <Sparkles size={12} />
            <span>{t("blankCases")}</span>
          </span>
        ) : null}
      </div>

      {/* Stock / Colors Count Badge */}
      <div className="absolute top-3 end-3 z-10 flex flex-col items-end gap-1 pointer-events-none">
        <span
          className={cn(
            "text-[10.5px] font-bold px-2.5 py-1 rounded-full shadow-xs border backdrop-blur-md",
            isOutOfStock
              ? "bg-red-50/95 text-red-700 border-red-200"
              : "bg-white/95 text-emerald-700 border-emerald-200",
          )}
        >
          {isOutOfStock ? t("outOfStock") : t("inStock")}
        </span>
      </div>

      {/* Model Variant Image */}
      <Link href={detailHref} className="relative aspect-[4/5] w-full overflow-hidden bg-zinc-50 block">
        {activeColor.imageUrlForMode ? (
          <img
            src={activeColor.imageUrlForMode}
            alt={`${modelName} - ${colorName}`}
            className="object-contain w-full h-full p-3 group-hover:scale-105 transition-transform duration-500 ease-out"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-300 gap-2">
            <Smartphone size={36} />
          </div>
        )}
      </Link>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex flex-col grow gap-3 border-t border-gray-100">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold text-[var(--color-primary)] uppercase tracking-wide truncate flex items-center gap-1">
              <Smartphone size={12} className="shrink-0" />
              <span>{brandName}</span>
            </div>
            <Link href={detailHref} className="block">
              <h3 className="font-black text-base sm:text-lg text-gray-900 line-clamp-1 hover:text-[var(--color-primary)] transition-colors mt-0.5">
                {modelName}
              </h3>
            </Link>
            {productTitle && (
              <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                {productTitle}
                {caseTypeLabel ? ` • ${caseTypeLabel}` : ""}
              </p>
            )}
          </div>
          <span className="font-black text-lg text-[var(--color-primary)] shrink-0 whitespace-nowrap">
            {activeColor.price} ₺
          </span>
        </div>

        {/* Scoped Model Colors Row */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {card.colors.map((c) => {
              const active = c.variantId === activeColor.variantId;
              const isLight =
                c.hex.toLowerCase() === "#ffffff" ||
                c.hex.toLowerCase() === "#fff" ||
                c.hex.toLowerCase() === "white";
              const label =
                locale === "tr" ? c.colorName_tr : locale === "en" ? c.colorName_en : c.colorName_ar;
              return (
                <button
                  key={c.variantId}
                  type="button"
                  onClick={() => setSelectedVariantId(c.variantId)}
                  aria-label={label}
                  title={`${label} (${c.price} ₺)`}
                  className={cn(
                    "w-7 h-7 rounded-full border transition-all flex items-center justify-center cursor-pointer relative",
                    active
                      ? "ring-2 ring-[var(--color-primary)] ring-offset-2 scale-110 shadow-sm border-gray-400"
                      : "border-gray-300 hover:scale-105 opacity-90 hover:opacity-100",
                    c.stock <= 0 && "opacity-40",
                  )}
                  style={{ backgroundColor: c.hex }}
                >
                  {active && (
                    <Check size={12} strokeWidth={3} className={isLight ? "text-gray-900" : "text-white"} />
                  )}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-bold text-gray-500 whitespace-nowrap">
            {card.colors.length > 1 ? t("colorsCount", { count: card.colors.length }) : colorName}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="mt-auto pt-2 flex flex-col sm:flex-row gap-2">
          {showStudioCta ? (
            <>
              <Link
                href={studioHref}
                className={cn(
                  "flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 shadow-sm transition-all active:scale-95",
                  isOutOfStock && "opacity-50 pointer-events-none",
                )}
              >
                <Paintbrush size={15} />
                <span>{t("designYourselfCta")}</span>
              </Link>
              <Link
                href={detailHref}
                className="inline-flex items-center justify-center py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
              >
                {t("viewDetailsCta")}
              </Link>
            </>
          ) : (
            <Link
              href={detailHref}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm text-white bg-[var(--color-primary)] hover:bg-[#e04826] shadow-sm transition-all active:scale-95"
            >
              <ShoppingBag size={15} />
              <span>
                {card.catalogMode === "ready" && activeColor.readyPurchaseSupported
                  ? t("buyReadyCta")
                  : t("viewDetailsCta")}
              </span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
