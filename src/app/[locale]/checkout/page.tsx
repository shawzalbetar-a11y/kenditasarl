"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations, useLocale } from "next-intl";
import { useCheckoutStore } from "@/store/useCheckoutStore";
import { checkoutCall, CheckoutProblem } from "@/lib/checkoutClient";
import { auth } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  AlertTriangle,
  Loader2,
  MapPin,
  Sparkles,
  Truck,
  UsersRound,
  Zap,
} from "lucide-react";
import { groupCartItems, type CartItemRecord } from "@/lib/matchingCart";
import { getLocalizedColorName } from "@/lib/colorTranslations";
import { getPlacementById } from "@/lib/printPlacementConfig";
import BundlePieceThumbnail from "@/components/matching/BundlePieceThumbnail";

type CheckoutErrorDetail = {
  code: string;
  line?: string;
  checkName?: string;
  memberLabel?: string;
  productTitle?: string;
};

export default function CheckoutSummaryPage() {
  const t = useTranslations("Checkout");
  const locale = useLocale() as "ar" | "tr" | "en";
  const router = useRouter();

  const { selectedAddress, deliveryMethod } = useCheckoutStore();
  const [quote, setQuote] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [designApproved, setDesignApproved] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState<CheckoutErrorDetail | null>(null);
  const [review, setReview] = useState("");
  const [refresh, setRefresh] = useState(0);
  const attempt = useRef("");
  const submitting = useRef(false);

  const applyCheckoutError = (e: unknown, fallbackKey: "reviewQuote" | "retryOrder") => {
    if (e instanceof CheckoutProblem) {
      const msgKey =
        e.message === "NO_STOCK"
          ? "stockChanged"
          : e.message === "DESIGN_APPROVAL_REQUIRED"
            ? "designApprovalRequiredError"
            : e.message === "DESIGN_APPROVAL_STALE"
              ? "designApprovalStaleError"
              : e.message === "MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY"
                ? "multiProductCheckoutPending"
                : fallbackKey;
      setError(t(msgKey));
      setReview(e.line ?? "");
      setErrorDetail({
        code: e.message,
        line: e.line,
        checkName: e.checkName,
        memberLabel: e.memberLabel,
        productTitle: e.productTitle,
      });
      return;
    }
    setError(t(fallbackKey));
    setErrorDetail(null);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setQuote(null);
    setAccepted(false);
    setDesignApproved(false);
    setError("");
    setErrorDetail(null);
    setReview("");

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const storageKey = "checkout-attempt-" + user?.uid;
      const saved = sessionStorage.getItem(storageKey);
      if (user && saved) {
        try {
          const {
            key,
            quote_id,
            design_approved,
            design_approval_fingerprint,
            design_approval_version,
          } = JSON.parse(saved);
          const result = await checkoutCall("checkout/confirm", {
            key,
            quote_id,
            accepted: true,
            ...(design_approved
              ? {
                  design_approved: true,
                  design_approval_fingerprint,
                  design_approval_version,
                }
              : {}),
          });
          sessionStorage.removeItem(storageKey);
          useCheckoutStore.persist.clearStorage();
          if (active) router.replace(`/order-confirmation/${result.order_id}`);
          return;
        } catch (e) {
          if (!(e instanceof CheckoutProblem) || e.message === "UNAVAILABLE") {
            if (active) {
              setLoading(false);
              setError(t("retryOrder"));
              setErrorDetail(null);
            }
            return;
          }
          sessionStorage.removeItem(storageKey);
        }
      }
      if (!user || !selectedAddress?.id || selectedAddress.user_id !== user.uid || !deliveryMethod) {
        router.replace("/cart");
        return;
      }
      try {
        const result = await checkoutCall("checkout/quote", {
          address_id: selectedAddress.id,
          method: deliveryMethod,
          locale,
        });
        if (active) {
          attempt.current = crypto.randomUUID();
          setQuote(result);
        }
      } catch (e) {
        if (active) {
          applyCheckoutError(e, "reviewQuote");
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [selectedAddress?.id, selectedAddress?.user_id, deliveryMethod, locale, router, refresh, t]);

  const items = quote?.lines ?? [];
  const deliveryFee = (quote?.shipping ?? 0) / 100;
  const subtotal = (quote?.subtotal ?? 0) / 100;
  const total = (quote?.total ?? 0) / 100;
  const requiresDesignApproval = Boolean(quote?.requires_design_approval);
  const approvalFingerprint = quote?.design_approval_fingerprint ?? null;

  useEffect(() => {
    setDesignApproved(false);
  }, [approvalFingerprint]);

  const { groups, standalone } = useMemo(() => {
    const records: CartItemRecord[] = items.map((line: any) => ({
      ...line,
      id: String(line.id || ""),
      product_id: String(line.product_id || ""),
      title: line.name,
      product_name: line.name,
      unit_price: (Number(line.minor) || 0) / 100,
      unit_minor: Number(line.minor) || 0,
      quantity: Number(line.quantity) || 1,
      colorName:
        line[`color_name_${locale}`] ||
        line.color_name ||
        getLocalizedColorName(line.color || "", locale),
      imageUrl: line.preview_image_url || line.blank_image_url || "",
    }));
    return groupCartItems(records);
  }, [items, locale]);

  const handleConfirmOrder = async () => {
    if (
      !quote ||
      !accepted ||
      (requiresDesignApproval && !designApproved) ||
      submitting.current
    )
      return;
    submitting.current = true;
    setIsProcessing(true);
    setError("");
    setErrorDetail(null);
    try {
      const storageKey = "checkout-attempt-" + auth.currentUser?.uid;
      const approvalPayload = requiresDesignApproval
        ? {
            design_approved: true,
            design_approval_fingerprint: quote.design_approval_fingerprint,
            design_approval_version: quote.design_approval_version,
          }
        : {};
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          quote_id: quote.quote_id,
          key: attempt.current,
          ...approvalPayload,
        }),
      );
      const result = await checkoutCall("checkout/confirm", {
        quote_id: quote.quote_id,
        key: attempt.current,
        accepted: true,
        ...approvalPayload,
      });
      sessionStorage.removeItem(storageKey);
      useCheckoutStore.persist.clearStorage();
      router.replace(`/order-confirmation/${result.order_id}`);
    } catch (e) {
      if (
        e instanceof CheckoutProblem &&
        [
          "REFRESH",
          "NEEDS_REVIEW",
          "NO_STOCK",
          "CART_SIZE",
          "DESIGN_APPROVAL_STALE",
        ].includes(e.message)
      ) {
        sessionStorage.removeItem("checkout-attempt-" + auth.currentUser?.uid);
        setAccepted(false);
        setDesignApproved(false);
        setQuote(null);
        applyCheckoutError(e, "reviewQuote");
      } else {
        applyCheckoutError(e, "retryOrder");
      }
      submitting.current = false;
      setIsProcessing(false);
    }
  };

  const formatPlacement = (pid: string) => {
    const cfg = getPlacementById(pid);
    if (!cfg) return pid;
    return locale === "tr" ? cfg.nameTr : locale === "en" ? cfg.nameEn : cfg.nameAr;
  };

  const renderPiecePricing = (item: any) => {
    const breakdown: any[] = Array.isArray(item.breakdown) ? item.breakdown : [];
    const baseMinor =
      breakdown.find((p) => p?.type === "base")?.minor ??
      (Number(item.unit_minor) || Number(item.minor) || 0);
    const customExtraMinor = breakdown
      .filter((p) => p?.type && p.type !== "base")
      .reduce((sum, p) => sum + (Number(p.minor) || 0), 0);
    const unitMinor = Number(item.minor ?? item.unit_minor) || 0;
    const qty = Number(item.quantity) || 1;
    return { baseMinor, customExtraMinor, unitMinor, qty, breakdown };
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-32 flex justify-center text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--color-primary)]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-background)] pt-24 sm:pt-28 pb-16 px-3 sm:px-4 md:px-8">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-6 sm:mb-8 text-[var(--color-text)]">
          {t("orderSummary")}
        </h1>

        <div className="flex flex-col lg:flex-row gap-6 sm:gap-8">
          <div className="flex-1 space-y-6 min-w-0">
            {/* Delivery Info */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-border/50">
              <h2 className="text-lg sm:text-xl font-bold mb-4">
                {t("deliveryDetails")}
              </h2>

              <div className="flex items-start gap-3 mb-4 p-4 bg-gray-50 rounded-xl">
                <MapPin
                  className="text-[var(--color-primary)] mt-0.5 shrink-0"
                  size={20}
                />
                <div className="min-w-0">
                  <p className="font-bold">{quote?.delivery_address?.label ?? selectedAddress?.label}</p>
                  <p className="text-sm text-gray-600 break-words">
                    {quote?.delivery_address?.full_address ?? selectedAddress?.full_address}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                {deliveryMethod === "express" ? (
                  <Zap className="text-orange-500 mt-0.5 shrink-0" size={20} />
                ) : (
                  <Truck className="text-blue-500 mt-0.5 shrink-0" size={20} />
                )}
                <div>
                  <p className="font-bold">
                    {deliveryMethod === "express"
                      ? t("expressDelivery")
                      : t("standardShipping")}
                  </p>
                  <p className="text-sm text-gray-600">
                    {deliveryMethod === "express"
                      ? t("expressTime")
                      : t("standardTime")}
                  </p>
                </div>
              </div>
            </div>

            {/* Matching Bundle Groups */}
            {groups.map((group) => (
              <section
                key={group.bundleId}
                className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-violet-200/80 space-y-5"
                aria-label={group.title || t("matchingGroupFallback")}
              >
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
                        <span>
                          {t("totalQuantityCount", { count: group.totalQuantity })}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-end">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {t("groupSubtotal")}
                    </span>
                    <span className="font-black text-base sm:text-lg text-violet-700">
                      {group.subtotal.toFixed(2)} ₺
                    </span>
                  </div>
                </header>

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

                      <div className="space-y-3">
                        {member.pieces.map((item) => {
                          const isPhoneCase =
                            item.product_family === "phone_case" ||
                            Boolean(item.brand_id && item.model_id);
                          const color = item.color || "";
                          const size = item.size || "";
                          const isStandardSize = /^standard$/i.test(
                            String(size).trim(),
                          );
                          const displayBrandName =
                            item[`brand_name_${locale}`] ||
                            item.brand_name ||
                            item.brand_id ||
                            "";
                          const displayModelName =
                            item[`model_name_${locale}`] ||
                            item.model_name ||
                            item.model_id ||
                            "";
                          const displayColorName =
                            item[`color_name_${locale}`] ||
                            item.color_name ||
                            item.colorName ||
                            getLocalizedColorName(color, locale);
                          const modeLabel =
                            item.bundle_personalization_mode === "independent"
                              ? t("modeIndependent")
                              : item.bundle_personalization_mode === "text"
                                ? t("modePersonalText")
                                : t("modeShared");
                          const { baseMinor, customExtraMinor, unitMinor, qty } =
                            renderPiecePricing(item);

                          return (
                            <div
                              key={item.id}
                              className="bg-white rounded-2xl p-3 border border-slate-200/80 flex gap-3 items-start"
                            >
                              <BundlePieceThumbnail
                                item={item}
                                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                                showFaceSwitcher
                                enableLightbox
                              />

                              <div className="flex-1 min-w-0 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-bold text-sm text-[var(--color-text)] line-clamp-2">
                                    {item.title || item.name}
                                  </p>
                                  <span className="font-black text-sm text-[var(--color-primary)] whitespace-nowrap shrink-0">
                                    {((unitMinor * qty) / 100).toFixed(2)} ₺
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 font-medium">
                                  {isPhoneCase && displayBrandName && (
                                    <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md border border-slate-200 font-semibold">
                                      {t("brand")}: {displayBrandName}
                                    </span>
                                  )}
                                  {isPhoneCase && displayModelName && (
                                    <span className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded-md border border-blue-200 font-semibold">
                                      {t("phoneModel")}: {displayModelName}
                                    </span>
                                  )}
                                  {isPhoneCase && item.case_type && (
                                    <span className="bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                                      {t("caseType")}: {item.case_type}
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
                                  {item.print_method && (
                                    <span className="bg-purple-50 text-purple-900 px-2 py-0.5 rounded-md border border-purple-200">
                                      {t("printMethod")}: {item.print_method}
                                    </span>
                                  )}
                                  {item.placement_mode === "free" ? (
                                    <span className="bg-amber-50 text-amber-900 px-2 py-0.5 rounded-md border border-amber-200 font-semibold">
                                      {t("freePlacementMode")}
                                    </span>
                                  ) : (
                                    (item.selected_placement_ids || []).map(
                                      (pid: string) => (
                                        <span
                                          key={pid}
                                          className="bg-amber-50 text-amber-900 px-2 py-0.5 rounded-md border border-amber-200"
                                        >
                                          {formatPlacement(pid)}
                                        </span>
                                      ),
                                    )
                                  )}
                                  <span className="inline-flex items-center gap-1 bg-violet-50 text-violet-800 px-2 py-0.5 rounded-md border border-violet-200 font-semibold">
                                    <Sparkles className="w-3 h-3" />
                                    <span>{modeLabel}</span>
                                  </span>
                                  <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md border border-slate-200 font-bold">
                                    {t("quantity")}: {qty}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                                  <span>
                                    {t("basePrice")}:{" "}
                                    <strong className="text-slate-700">
                                      {(baseMinor / 100).toFixed(2)} ₺
                                    </strong>
                                  </span>
                                  {customExtraMinor > 0 && (
                                    <span>
                                      {t("customizationExtra")}:{" "}
                                      <strong className="text-slate-700">
                                        +{(customExtraMinor / 100).toFixed(2)} ₺
                                      </strong>
                                    </span>
                                  )}
                                  {item.old_minor !== item.minor && (
                                    <span className="text-amber-700">
                                      {t("oldPrice")}{" "}
                                      <del>{(item.old_minor / 100).toFixed(2)} ₺</del> ·{" "}
                                      {t("newPrice")} {(unitMinor / 100).toFixed(2)} ₺
                                    </span>
                                  )}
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
            ))}

            {/* Standalone Items */}
            {standalone.length > 0 && (
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-border/50">
                <h2 className="text-lg font-bold mb-4">
                  {groups.length > 0
                    ? t("standaloneItemsTitle")
                    : t("itemsCount", { count: standalone.length })}
                </h2>
                <div className="space-y-4">
                  {standalone.map((item: any) => {
                    const isPhoneCase =
                      item.product_family === "phone_case" ||
                      Boolean(item.brand_name && item.model_name);
                    const displayColor =
                      item[`color_name_${locale}`] ||
                      item.color_name ||
                      item.colorName ||
                      getLocalizedColorName(item.color || "", locale);
                    const isStandardSize = /^standard$/i.test(
                      String(item.size || "").trim(),
                    );
                    const { unitMinor, qty, breakdown } = renderPiecePricing(item);
                    return (
                      <div key={item.id} className="flex gap-3 sm:gap-4 items-start">
                        <BundlePieceThumbnail
                          item={item}
                          sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                          showFaceSwitcher
                          enableLightbox
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm">{item.title || item.name}</p>
                          {isPhoneCase ? (
                            <div className="text-xs text-gray-600 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                              <span>
                                <strong>{t("brand")}:</strong> {item.brand_name}
                              </span>
                              <span>·</span>
                              <span>
                                <strong>{t("phoneModel")}:</strong> {item.model_name}
                              </span>
                              {item.case_type && (
                                <>
                                  <span>·</span>
                                  <span>
                                    <strong>{t("caseType")}:</strong> {item.case_type}
                                  </span>
                                </>
                              )}
                              <span>·</span>
                              <span>
                                {t("quantity")}: {qty} · {displayColor}
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs text-gray-500 mt-0.5">
                              {t("quantity")}: {qty} · {displayColor}
                              {item.size
                                ? ` · ${isStandardSize ? t("oneSize") : item.size}`
                                : ""}
                            </p>
                          )}
                          {breakdown.map((part: any, index: number) => (
                            <p className="text-xs text-gray-500" key={index}>
                              {part.label || t("part_" + part.type)} ·{" "}
                              {part.minor / 100} ₺
                            </p>
                          ))}
                          {item.old_minor !== item.minor && (
                            <p className="text-xs text-amber-700">
                              {t("oldPrice")} <del>{item.old_minor / 100} ₺</del> ·{" "}
                              {t("newPrice")} {item.minor / 100} ₺
                            </p>
                          )}
                        </div>
                        <div className="font-bold text-sm whitespace-nowrap">
                          {((unitMinor * qty) / 100).toFixed(2)} ₺
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="w-full lg:w-96 flex-shrink-0">
            <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-border/50 sticky top-28">
              <h2 className="text-xl font-bold mb-6 text-[var(--color-text)]">
                {t("paymentSummary")}
              </h2>

              <div className="space-y-3 text-sm mb-6">
                <div className="flex justify-between items-center text-gray-600">
                  <span>{t("subtotal")}</span>
                  <span className="font-semibold">{subtotal} ₺</span>
                </div>
                <div className="flex justify-between items-center text-gray-600">
                  <span>{t("deliveryFee")}</span>
                  <span className="font-semibold">
                    {deliveryFee === 0 ? (
                      <span className="text-emerald-600 font-bold">
                        0 ₺ ({t("freeLabel")})
                      </span>
                    ) : (
                      `${deliveryFee} ₺`
                    )}
                  </span>
                </div>
              </div>

              <div className="h-px w-full bg-border/60 my-4"></div>

              <div className="flex justify-between items-center mb-6">
                <span className="text-lg font-bold">{t("total")}</span>
                <span className="text-2xl font-black text-[var(--color-primary)]">
                  {total} ₺
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm mb-4 space-y-1.5"
                >
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                  {(errorDetail?.memberLabel || errorDetail?.productTitle) && (
                    <p className="text-xs font-bold text-red-800">
                      {t("errorAffectedPiece", {
                        member: errorDetail.memberLabel || t("matchingGroupFallback"),
                        product: errorDetail.productTitle || errorDetail.line || "",
                      })}
                    </p>
                  )}
                  {errorDetail?.code === "NEEDS_REVIEW" && (
                    <p className="text-xs text-red-700/90">
                      {t("errorNeedsReview")}
                    </p>
                  )}
                  {errorDetail?.code === "NO_STOCK" && (
                    <p className="text-xs text-red-700/90">
                      {t("errorOutOfStockDetail")}
                    </p>
                  )}
                </div>
              )}

              {quote && requiresDesignApproval && (
                <div
                  data-testid="final-design-approval-box"
                  className="mb-4 rounded-2xl border-2 border-violet-200 bg-violet-50/70 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-5 h-5 text-violet-700 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 leading-snug">
                        {t("designApprovalTitle")}
                      </h3>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {t("designApprovalBody")}
                      </p>
                    </div>
                  </div>
                  <label className="flex min-h-11 items-start gap-2.5 pt-2 border-t border-violet-200/80 text-xs sm:text-sm font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="final-design-approval-checkbox"
                      checked={designApproved}
                      onChange={(e) => setDesignApproved(e.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-violet-400 text-violet-700 focus:ring-violet-500 cursor-pointer"
                    />
                    <span className="leading-relaxed">
                      {t("designApprovalCheckbox")}
                    </span>
                  </label>
                </div>
              )}

              {quote && (
                <label className="flex min-h-11 items-center gap-2 mb-3 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                  />
                  <span>{t("acceptQuote")}</span>
                </label>
              )}

              {error && (
                <div className="flex flex-wrap gap-3 mb-4">
                  <button
                    type="button"
                    className="flex-1 min-h-11 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
                    onClick={() => setRefresh((n) => n + 1)}
                  >
                    {t("refreshQuote")}
                  </button>
                  <button
                    type="button"
                    className="flex-1 min-h-11 px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-xs font-bold text-violet-800 cursor-pointer"
                    onClick={() =>
                      router.push(
                        "/cart" + (review ? "#" + encodeURIComponent(review) : ""),
                      )
                    }
                  >
                    {t("editCart")}
                  </button>
                </div>
              )}

              <button
                onClick={handleConfirmOrder}
                disabled={
                  isProcessing ||
                  !accepted ||
                  !quote ||
                  (requiresDesignApproval && !designApproved)
                }
                className="w-full py-4 rounded-xl font-bold text-lg bg-[var(--color-action)] text-white hover:bg-opacity-90 disabled:opacity-50 transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    {t("confirmingOrder")}
                  </>
                ) : (
                  t("confirmCod")
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
