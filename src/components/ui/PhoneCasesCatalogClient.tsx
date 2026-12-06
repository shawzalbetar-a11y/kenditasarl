"use client";

import {CollectionShelf} from '@/components/discovery/Collections';
import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  Filter,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import PhoneCaseModelCard from "@/components/product/PhoneCaseModelCard";
import {
  getLocalizedPhoneCaseBodyType,
  type PhoneBrandRecord,
  type PhoneModelRecord,
} from "@/lib/phoneCase";
import {
  extractPhoneCaseFilterOptions,
  filterAndSortPhoneCaseCards,
  projectPhoneCaseCatalogCards,
  type PhoneCaseCatalogMode,
  type PhoneCaseCatalogSortBy,
  type RawPhoneCaseProductInput,
} from "@/lib/phoneCaseCatalogProjection";

interface PhoneCasesCatalogClientProps {
  initialProducts: RawPhoneCaseProductInput[];
  brands: PhoneBrandRecord[];
  models: PhoneModelRecord[];
  initialMode?: PhoneCaseCatalogMode;
  initialSearch?: string;
}

const PAGE_STEP = 24;

export default function PhoneCasesCatalogClient({
  initialProducts,
  brands,
  models,
  initialMode = "all",
  initialSearch = "",
}: PhoneCasesCatalogClientProps) {
  const locale = useLocale();
  const tCat = useTranslations("Categories");
  const t = useTranslations("Categories.phoneCases");

  const [mode, setMode] = useState<PhoneCaseCatalogMode>(initialMode);
  const [search, setSearch] = useState<string>(initialSearch);
  const [selectedBrandId, setSelectedBrandId] = useState<string>("");
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [selectedColorHex, setSelectedColorHex] = useState<string>("");
  const [selectedCaseType, setSelectedCaseType] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<PhoneCaseCatalogSortBy>("newest");
  const [maxPriceOverride, setMaxPriceOverride] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_STEP);

  // Project derived cards cleanly across the active Ready / Blank / All mode
  const projectedCards = useMemo(
    () =>
      projectPhoneCaseCatalogCards({
        products: initialProducts,
        brands,
        models,
        mode,
      }),
    [initialProducts, brands, models, mode],
  );

  // Generate dynamic filter options solely from actual published variants & active catalog
  const filterOptions = useMemo(
    () => extractPhoneCaseFilterOptions(projectedCards, selectedBrandId || undefined),
    [projectedCards, selectedBrandId],
  );

  const sliderMax = Math.max(500, Math.ceil((filterOptions.maxAvailablePrice || 500) / 50) * 50);
  const effectiveMaxPrice = maxPriceOverride !== null ? Math.min(maxPriceOverride, sliderMax) : sliderMax;

  // Apply all filters on the ENTIRE projected dataset before pagination
  const filteredCards = useMemo(
    () =>
      filterAndSortPhoneCaseCards(projectedCards, {
        search,
        brandId: selectedBrandId,
        modelId: selectedModelId,
        colorHex: selectedColorHex,
        caseType: selectedCaseType,
        maxPrice: effectiveMaxPrice < sliderMax ? effectiveMaxPrice : undefined,
        inStockOnly,
        sortBy,
      }),
    [
      projectedCards,
      search,
      selectedBrandId,
      selectedModelId,
      selectedColorHex,
      selectedCaseType,
      effectiveMaxPrice,
      sliderMax,
      inStockOnly,
      sortBy,
    ],
  );

  const visibleCards = useMemo(
    () => filteredCards.slice(0, visibleCount),
    [filteredCards, visibleCount],
  );

  const hasMore = filteredCards.length > visibleCards.length;
  const hasActiveFilters = Boolean(
    search.trim() ||
      selectedBrandId ||
      selectedModelId ||
      selectedColorHex ||
      selectedCaseType ||
      inStockOnly ||
      effectiveMaxPrice < sliderMax,
  );

  const resetFilters = () => {
    setSearch("");
    setSelectedBrandId("");
    setSelectedModelId("");
    setSelectedColorHex("");
    setSelectedCaseType("");
    setInStockOnly(false);
    setMaxPriceOverride(null);
    setVisibleCount(PAGE_STEP);
  };

  const handleModeChange = (nextMode: PhoneCaseCatalogMode) => {
    setMode(nextMode);
    setVisibleCount(PAGE_STEP);
  };

  const getLocalizedName = (item: { name_ar: string; name_tr: string; name_en: string }) =>
    locale === "tr" ? item.name_tr : locale === "en" ? item.name_en : item.name_ar;

  return (
    <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-500 mb-4">
        <Link href="/" className="hover:text-[var(--color-primary)] transition-colors">
          {t("breadcrumbHome")}
        </Link>
        <ChevronRight size={14} className="rtl:rotate-180 text-gray-400" />
        <span className="text-gray-900 font-black">{tCat("phone_cases")}</span>
      </nav>

      {/* Header + Mode Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-6 pb-6 border-b border-gray-200/80">
        <div>
          <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200/80 text-[var(--color-primary)] px-3.5 py-1 rounded-full text-xs font-black tracking-wide mb-2.5 shadow-2xs">
            <Smartphone size={14} />
            <span>{tCat("phone_cases")}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-tight">
            {tCat("phone_casesTitle")}
          </h1>
          <p className="text-base sm:text-lg text-gray-600 mt-2.5 font-medium max-w-2xl leading-relaxed">
            {tCat("phone_casesDesc")}
          </p><CollectionShelf category="phone_cases"/>
        </div>

        {/* Ready / Blank / All Switcher + Sort */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 self-stretch xl:self-end">
          <div className="inline-flex items-center gap-1 p-1.5 bg-gray-100 rounded-2xl border border-gray-200 shadow-inner">
            <button
              type="button"
              onClick={() => handleModeChange("all")}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap",
                mode === "all"
                  ? "bg-white text-gray-900 shadow-sm border border-black/5"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              {t("allCases")}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("ready")}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap",
                mode === "ready"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <ShoppingBag size={14} />
              <span>{t("readyCases")}</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("blank")}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap",
                mode === "blank"
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900",
              )}
            >
              <Sparkles size={14} />
              <span>{t("blankCases")}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 bg-white border border-gray-200/90 shadow-2xs rounded-2xl px-3.5 py-2 shrink-0">
            <ArrowUpDown className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-gray-600 whitespace-nowrap">
              {tCat("sort")}:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PhoneCaseCatalogSortBy)}
              className="bg-transparent text-sm font-extrabold text-gray-900 focus:outline-none cursor-pointer"
            >
              <option value="newest">{tCat("newest")}</option>
              <option value="priceAsc">{tCat("priceAsc")}</option>
              <option value="priceDesc">{tCat("priceDesc")}</option>
              <option value="bestSelling">{tCat("bestSelling")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        {/* Sidebar Filters */}
        <aside className="w-full lg:w-80 shrink-0">
          <div className="bg-white/95 backdrop-blur-xl border border-gray-200/90 rounded-3xl p-5 sm:p-6 shadow-sm lg:sticky lg:top-32 space-y-5">
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Filter className="w-5 h-5 text-[var(--color-primary)] stroke-[2.2]" />
                <h2 className="font-black text-lg text-gray-900">{tCat("filters")}</h2>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{tCat("clearFilters")}</span>
                </button>
              )}
            </div>

            {/* Model Search */}
            <div>
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setVisibleCount(PAGE_STEP);
                  }}
                  placeholder={t("searchPlaceholder")}
                  className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-semibold text-gray-900 focus:outline-none focus:border-[var(--color-primary)] focus:bg-white transition-colors"
                />
              </div>
            </div>

            {/* Brand Filter (Generated Dynamically) */}
            {filterOptions.brands.length > 0 && (
              <div>
                <label className="block font-black text-xs text-gray-800 uppercase tracking-wider mb-2">
                  {t("brandFilter")}
                </label>
                <select
                  value={selectedBrandId}
                  onChange={(e) => {
                    setSelectedBrandId(e.target.value);
                    setSelectedModelId("");
                    setVisibleCount(PAGE_STEP);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-900 focus:outline-none focus:border-[var(--color-primary)]"
                >
                  <option value="">{t("allBrands")}</option>
                  {filterOptions.brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {getLocalizedName(brand)} ({brand.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Model Filter (Generated Dynamically from active published models) */}
            {filterOptions.models.length > 0 && (
              <div>
                <label className="block font-black text-xs text-gray-800 uppercase tracking-wider mb-2">
                  {t("modelFilter")}
                </label>
                <select
                  value={selectedModelId}
                  onChange={(e) => {
                    setSelectedModelId(e.target.value);
                    setVisibleCount(PAGE_STEP);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-900 focus:outline-none focus:border-[var(--color-primary)]"
                >
                  <option value="">{t("allModels")}</option>
                  {filterOptions.models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {getLocalizedName(model)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Case Body Type Filter */}
            {filterOptions.caseTypes.length > 1 && (
              <div>
                <label className="block font-black text-xs text-gray-800 uppercase tracking-wider mb-2">
                  {t("caseTypeFilter")}
                </label>
                <select
                  value={selectedCaseType}
                  onChange={(e) => {
                    setSelectedCaseType(e.target.value);
                    setVisibleCount(PAGE_STEP);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-900 focus:outline-none focus:border-[var(--color-primary)]"
                >
                  <option value="">{t("allCaseTypes")}</option>
                  {filterOptions.caseTypes.map((ct) => (
                    <option key={ct} value={ct}>
                      {getLocalizedPhoneCaseBodyType(ct, locale)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Color Filter */}
            {filterOptions.colors.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-black text-xs text-gray-800 uppercase tracking-wider">
                    {tCat("colorFilter")}
                  </span>
                  {selectedColorHex && (
                    <button
                      type="button"
                      onClick={() => setSelectedColorHex("")}
                      className="text-[11px] font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      {t("allColors")}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {filterOptions.colors.map((c) => {
                    const active = selectedColorHex.toLowerCase() === c.hex.toLowerCase();
                    const isLight =
                      c.hex.toLowerCase() === "#ffffff" ||
                      c.hex.toLowerCase() === "#fff" ||
                      c.hex.toLowerCase() === "white";
                    const label = getLocalizedName(c);
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setSelectedColorHex(active ? "" : c.hex);
                          setVisibleCount(PAGE_STEP);
                        }}
                        title={label}
                        aria-label={label}
                        className={cn(
                          "w-8 h-8 rounded-full border-2 transition-all flex items-center justify-center cursor-pointer",
                          active
                            ? "ring-2 ring-[var(--color-primary)] ring-offset-2 scale-110 border-[var(--color-primary)]"
                            : "border-gray-300 opacity-85 hover:opacity-100 hover:scale-105",
                        )}
                        style={{ backgroundColor: c.hex }}
                      >
                        {active && (
                          <Check size={14} strokeWidth={3} className={isLight ? "text-gray-900" : "text-white"} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price Filter */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="font-black text-xs text-gray-800 uppercase tracking-wider">
                  {tCat("priceFilter")}
                </span>
                <span className="text-sm font-black text-[var(--color-primary)] bg-orange-50 px-2.5 py-0.5 rounded-lg border border-orange-200/70">
                  {effectiveMaxPrice} ₺
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={sliderMax}
                step={25}
                value={effectiveMaxPrice}
                onChange={(e) => {
                  setMaxPriceOverride(Number(e.target.value));
                  setVisibleCount(PAGE_STEP);
                }}
                className="w-full accent-[var(--color-primary)] h-2 bg-gray-100 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-xs font-bold text-gray-400 mt-1.5">
                <span>0 ₺</span>
                <span>{sliderMax} ₺</span>
              </div>
            </div>

            {/* In Stock Only Toggle */}
            <label className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 cursor-pointer select-none">
              <span className="text-sm font-bold text-gray-800">{t("inStockOnly")}</span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setVisibleCount(PAGE_STEP);
                }}
                className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
              />
            </label>
          </div>
        </aside>

        {/* Results Grid */}
        <div className="flex-1 min-w-0 w-full">
          <div className="mb-4 flex items-center justify-between text-sm font-bold text-gray-500">
            <span>{t("modelsFound", { count: filteredCards.length })}</span>
          </div>

          {visibleCards.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                {visibleCards.map((card) => (
                  <PhoneCaseModelCard
                    key={card.cardKey}
                    card={card}
                    preferredColorHex={selectedColorHex || undefined}
                  />
                ))}
              </div>

              {hasMore && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                    className="px-6 py-3 rounded-full bg-white border-2 border-gray-200 hover:border-[var(--color-primary)] text-gray-800 hover:text-[var(--color-primary)] font-black text-sm shadow-xs transition-all cursor-pointer"
                  >
                    {t("loadMore")}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-16 px-6 bg-white border border-dashed border-gray-300 rounded-3xl flex flex-col items-center justify-center text-center shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-[var(--color-primary)] mb-4">
                <Smartphone className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-black text-gray-900 mb-2">{t("noCasesTitle")}</h3>
              <p className="text-sm text-gray-600 max-w-md mb-6 leading-relaxed">{t("noCasesHint")}</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-2 bg-[var(--color-primary)] hover:bg-[#e04826] text-white px-6 py-3 rounded-full font-black text-sm shadow-md transition-all cursor-pointer"
                >
                  <RotateCcw size={16} />
                  <span>{tCat("clearFilters")}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
