"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Minus, Plus, Sparkles, Trash2, UsersRound } from "lucide-react";
import {
  canChangeBundlePieceQuantity,
  canRemoveBundlePiece,
  type CartItemRecord,
  type CartMatchingGroup,
} from "@/lib/matchingCart";
import type { MatchingCollectionTemplate } from "@/lib/matchingCollections";
import { getPlacementById } from "@/lib/printPlacementConfig";
import BundlePieceThumbnail from "@/components/matching/BundlePieceThumbnail";

export default function MatchingCartGroup({
  group,
  allCartItems,
  template,
  onUpdateQuantity,
  onRemovePiece,
  onRemoveGroup,
}: {
  group: CartMatchingGroup;
  allCartItems: CartItemRecord[];
  template?: MatchingCollectionTemplate | null;
  onUpdateQuantity: (item: CartItemRecord, delta: number) => void;
  onRemovePiece: (item: CartItemRecord) => void;
  onRemoveGroup: (bundleId: string) => void;
}) {
  const t = useTranslations("Cart");
  const locale = useLocale() as "ar" | "tr" | "en";

  const formatPlacement = (pid: string) => {
    const cfg = getPlacementById(pid);
    if (!cfg) return pid;
    return locale === "ar" ? cfg.nameAr : locale === "tr" ? cfg.nameTr : cfg.nameEn;
  };

  return (
    <section
      className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-violet-200/80 space-y-5"
      aria-label={group.title || t("matchingGroupFallback")}
    >
      {/* Group Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-violet-50 text-violet-700 border border-violet-100 flex items-center justify-center shrink-0">
            <UsersRound className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-base sm:text-lg text-[var(--color-text)] truncate">
              {group.title || t("matchingGroupFallback")}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium mt-0.5">
              <span>{t("memberCount", { count: group.memberCount })}</span>
              <span>·</span>
              <span>{t("pieceCount", { count: group.pieceCount })}</span>
              <span>·</span>
              <span className="font-bold text-violet-700">
                {t("groupSubtotal")}: {group.subtotal.toFixed(2)} ₺
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (window.confirm(t("removeGroupConfirm"))) {
              onRemoveGroup(group.bundleId);
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-xl border border-red-200/70 transition-colors cursor-pointer min-h-[40px]"
        >
          <Trash2 className="w-4 h-4" />
          <span>{t("removeGroup")}</span>
        </button>
      </header>

      {/* Members Sections */}
      <div className="space-y-4">
        {group.members.map((member) => (
          <div
            key={member.memberKey}
            className="rounded-2xl bg-slate-50/70 border border-slate-200/70 p-3 sm:p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm sm:text-base text-[var(--color-text)]">
                {member.label || t("matchingGroupFallback")}
              </h3>
              <span className="text-xs font-semibold text-violet-700 bg-violet-100/80 px-2.5 py-0.5 rounded-full">
                {t("pieceCount", { count: member.pieces.length })}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {member.pieces.map((item) => {
                const isPhoneCase =
                  item.product_family === "phone_case" ||
                  Boolean(item.brand_id && item.model_id);
                const [fallbackColor, fallbackSize] = item.variant_id
                  ? item.variant_id.split("_")
                  : ["", ""];
                const color = item.color || fallbackColor;
                const size = item.size || fallbackSize;
                const isStandardSize = /^standard$/i.test(String(size || "").trim());
                const displayBrandName =
                  item[`brand_name_${locale}`] || item.brand_name || item.brand_id || "";
                const displayModelName =
                  item[`model_name_${locale}`] || item.model_name || item.model_id || "";
                const displayColorName =
                  item[`color_name_${locale}`] ||
                  item.color_name ||
                  item.colorName ||
                  color;
                const productHref = isPhoneCase
                  ? `/products/${item.product_id}?brandId=${encodeURIComponent(item.brand_id || "")}&modelId=${encodeURIComponent(item.model_id || "")}${item.variant_doc_id ? `&variantId=${encodeURIComponent(item.variant_doc_id)}` : ""}`
                  : `/products/${item.product_id}`;

                const removeCheck = canRemoveBundlePiece(group.items, item, template);
                const decCheck = canChangeBundlePieceQuantity(
                  group.items,
                  item,
                  -1,
                  item.maxStock ?? 0,
                  allCartItems,
                  template,
                );
                const incCheck = canChangeBundlePieceQuantity(
                  group.items,
                  item,
                  1,
                  item.maxStock ?? 0,
                  allCartItems,
                  template,
                );

                const modeLabel =
                  item.bundle_personalization_mode === "independent"
                    ? t("modeIndependent")
                    : item.bundle_personalization_mode === "text"
                      ? t("modePersonalText")
                      : t("modeShared");

                return (
                  <div
                    key={item.id}
                    id={item.id}
                    className="bg-white rounded-2xl p-3 border border-slate-200/80 flex gap-3 relative"
                  >
                    <div className="shrink-0 self-start">
                      <BundlePieceThumbnail item={item} showFaceSwitcher enableLightbox />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={productHref}
                            className="font-bold text-sm text-[var(--color-text)] hover:text-[var(--color-primary)] line-clamp-2"
                          >
                            {item.title || item.product_name}
                          </Link>
                          <button
                            type="button"
                            disabled={!removeCheck.allowed}
                            onClick={() => onRemovePiece(item)}
                            title={
                              removeCheck.allowed
                                ? t("remove")
                                : t("rolePolicyBlocked")
                            }
                            aria-label={t("remove")}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-slate-600 font-medium">
                          {isPhoneCase && displayBrandName && (
                            <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md border border-slate-200 font-semibold">
                              {displayBrandName}
                            </span>
                          )}
                          {isPhoneCase && displayModelName && (
                            <span className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded-md border border-blue-200 font-semibold">
                              {displayModelName}
                            </span>
                          )}
                          {color && (
                            <span className="inline-flex items-center gap-1 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                              <span
                                className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                                style={{
                                  backgroundColor:
                                    color === "navy" ? "#000080" : color,
                                }}
                              />
                              <span>{displayColorName}</span>
                            </span>
                          )}
                          {size && !isPhoneCase && (
                            <span className="bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                              {t("size")}:{" "}
                              <strong>
                                {isStandardSize ? t("oneSize") : size}
                              </strong>
                            </span>
                          )}
                          {(item.selected_placement_ids || []).map((pid) => (
                            <span
                              key={pid}
                              className="bg-amber-50 text-amber-900 px-2 py-0.5 rounded-md border border-amber-200"
                            >
                              {formatPlacement(pid)}
                            </span>
                          ))}
                          <span className="inline-flex items-center gap-1 bg-violet-50 text-violet-800 px-2 py-0.5 rounded-md border border-violet-200 font-semibold">
                            <Sparkles className="w-3 h-3" />
                            <span>{modeLabel}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="font-black text-sm sm:text-base text-[var(--color-primary)]">
                          {(item.unit_price * item.quantity).toFixed(2)} ₺
                        </span>
                        <div className="flex items-center h-8 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item, -1)}
                            disabled={!decCheck.allowed}
                            title={
                              decCheck.allowed
                                ? undefined
                                : decCheck.reason === "minQuantity"
                                  ? t("rolePolicyBlocked")
                                  : undefined
                            }
                            aria-label="Decrease quantity"
                            className="w-8 h-full flex items-center justify-center text-slate-600 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="w-8 text-center font-bold text-xs text-slate-800">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item, 1)}
                            disabled={!incCheck.allowed}
                            title={
                              incCheck.allowed
                                ? undefined
                                : incCheck.reason === "maxStock"
                                  ? t("maxStockWarning")
                                  : t("rolePolicyBlocked")
                            }
                            aria-label="Increase quantity"
                            className="w-8 h-full flex items-center justify-center text-slate-600 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
