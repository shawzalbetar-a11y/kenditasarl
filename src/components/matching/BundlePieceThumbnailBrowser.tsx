"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fabric } from "fabric";
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Maximize2, X } from "lucide-react";
import {
  extractMugMetaFromItem,
  isMugPanoramaFace,
  parseCanvasJsonFaces,
  resolveItemFaceBlankUrl,
  resolveItemFacePreviewUrl,
  resolveItemProductFamily,
  type ParsedCanvasFace,
} from "@/lib/bundlePreview";
import { getLocalizedFaceLabel } from "@/lib/printPlacementConfig";
import { renderMugWrapThumbnailDataUrl } from "@/components/editor/Mug3DStage";
import type { MugMeta } from "@/lib/mugMeta";
import {
  checkArtworkSources,
  intactArtwork,
  prepareFabricArtwork,
} from "@/lib/fabricImageRendering";
import { pinnedMatchingLayers } from "@/lib/matchingPrintFonts";
import {
  applyPhoneCasePreviewMask,
  resolvePhoneCasePreviewGeometry,
  type PhoneCasePreviewGeometry,
} from "@/lib/phoneCasePreviewGeometry";
import type { CartItemRecord } from "@/lib/matchingCart";

const pieceRasterCache = new Map<string, Promise<string>>();

function rasterizePieceFace(
  cacheKey: string,
  face: ParsedCanvasFace,
  geometry: PhoneCasePreviewGeometry | null,
  targetSize = 280,
  mugPanoramaOptions?: {
    mugMeta: MugMeta;
    colorHex: string;
    capacity: string;
  } | null,
): Promise<string> {
  const cached = pieceRasterCache.get(cacheKey);
  if (cached) return cached;

  const isPanorama = isMugPanoramaFace(face);
  const cropRect = geometry?.printRect;
  const sourceW = cropRect ? cropRect.width : face.width;
  const sourceH = cropRect ? cropRect.height : face.height;
  // For panoramic mug wraps, rasterize at decent resolution so the 3D cylinder wrap stays sharp.
  const effectiveTarget = isPanorama ? Math.max(targetSize, 640) : targetSize;
  const unit = effectiveTarget / Math.max(sourceW, sourceH, 1);
  const canvasW = Math.max(1, Math.round(sourceW * unit));
  const canvasH = Math.max(1, Math.round(sourceH * unit));
  const sx = cropRect ? canvasW / sourceW : unit;
  const sy = cropRect ? canvasH / sourceH : unit;
  const tx = cropRect ? -cropRect.left * sx : 0;
  const ty = cropRect ? -cropRect.top * sy : 0;

  const fonts = Array.from(
    new Set(
      face.objects
        .filter((o) => o?.fontFamily && typeof o.text === "string")
        .map((o) => String(o.fontFamily)),
    ),
  );

  const fontPromises =
    typeof document !== "undefined" && document.fonts?.load
      ? fonts.map((f) =>
          document.fonts.load(`16px ${JSON.stringify(f)}`).catch(() => []),
        )
      : [];

  const task = Promise.all([
    pinnedMatchingLayers(face.objects),
    checkArtworkSources(face.objects),
    ...fontPromises,
  ]).then(
    ([prepared]) =>
      new Promise<string>((resolve, reject) => {
        const canvas = new fabric.StaticCanvas(null, {
          width: canvasW,
          height: canvasH,
          enableRetinaScaling: false,
          renderOnAddRemove: false,
        });
        canvas.loadFromJSON({ objects: prepared }, () => {
          try {
            if (!intactArtwork(face.objects, canvas.getObjects())) {
              throw new Error("ARTWORK_INCOMPLETE");
            }
            const singleRect =
              !geometry &&
              !isPanorama &&
              Array.isArray(face.coordinates?.placements) &&
              face.coordinates.placements.length === 1
                ? face.coordinates.placements[0]?.rect
                : null;
            canvas.getObjects().forEach((o) => {
              prepareFabricArtwork(o);
              if (
                !geometry &&
                !isPanorama &&
                !o.clipPath &&
                singleRect &&
                typeof singleRect.width === "number" &&
                singleRect.width > 0 &&
                typeof singleRect.height === "number" &&
                singleRect.height > 0
              ) {
                o.clipPath = new fabric.Rect({
                  left: singleRect.left,
                  top: singleRect.top,
                  width: singleRect.width,
                  height: singleRect.height,
                  originX: "left",
                  originY: "top",
                  absolutePositioned: true,
                });
              }
            });
            canvas.setViewportTransform([sx, 0, 0, sy, tx, ty]);
            canvas.renderAll();

            if (geometry) {
              applyPhoneCasePreviewMask(canvas.getElement() as HTMLCanvasElement, geometry);
            }

            const pixels = canvas
              .getContext()
              .getImageData(0, 0, canvas.getWidth(), canvas.getHeight()).data;
            let hasInk = false;
            for (let i = 3; i < pixels.length && !hasInk; i += 4) {
              hasInk = pixels[i] > 0;
            }
            if (!hasInk) {
              throw new Error("ARTWORK_EMPTY");
            }
            // Fabric's exporter repaints the objects and discards pixel-level masking.
            const rawPng = geometry
              ? canvas.getElement().toDataURL("image/png")
              : canvas.toDataURL({ format: "png" });
            resolve(rawPng);
          } catch (err) {
            reject(err);
          } finally {
            canvas.dispose();
          }
        });
      }),
  ).then(async (rawPng) => {
    if (isPanorama && mugPanoramaOptions) {
      const mugSize = Math.min(900, Math.max(360, targetSize));
      const wrapped = await renderMugWrapThumbnailDataUrl(
        rawPng,
        mugPanoramaOptions.mugMeta,
        mugPanoramaOptions.colorHex || "#ffffff",
        mugPanoramaOptions.capacity || "11oz",
        mugSize,
      );
      if (wrapped && wrapped !== rawPng) {
        return wrapped;
      }
    }
    return rawPng;
  });

  pieceRasterCache.set(cacheKey, task);
  if (pieceRasterCache.size > 60) {
    const oldest = pieceRasterCache.keys().next().value;
    if (oldest) pieceRasterCache.delete(oldest);
  }
  task.catch(() => {
    if (pieceRasterCache.get(cacheKey) === task) {
      pieceRasterCache.delete(cacheKey);
    }
  });
  return task;
}

export default function BundlePieceThumbnail({
  item,
  sizeClass = "w-20 h-20 sm:w-24 sm:h-24",
  showFaceSwitcher = false,
  enableLightbox = false,
  targetSize = 280,
  initialFaceIndex = 0,
  controlledFaceIndex,
  onFaceIndexChange,
}: {
  item: CartItemRecord;
  sizeClass?: string;
  showFaceSwitcher?: boolean;
  enableLightbox?: boolean;
  targetSize?: number;
  initialFaceIndex?: number;
  controlledFaceIndex?: number;
  onFaceIndexChange?: (idx: number) => void;
}) {
  const t = useTranslations("Cart");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const pieceId = String(item.bundle_item_id || item.id || "");
  const faces = useMemo(
    () => parseCanvasJsonFaces(item.canvas_json),
    [item.canvas_json],
  );
  const productFamily = useMemo(() => resolveItemProductFamily(item), [item]);
  const mugMeta = useMemo(
    () => (productFamily === "mug" ? extractMugMetaFromItem(item) : null),
    [productFamily, item],
  );
  const [internalFaceIndex, setInternalFaceIndex] = useState(initialFaceIndex);
  const faceIndex =
    typeof controlledFaceIndex === "number" ? controlledFaceIndex : internalFaceIndex;
  const setFaceIndex = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === "function" ? next(faceIndex) : next;
    const bounded = faces.length > 0 ? ((resolved % faces.length) + faces.length) % faces.length : 0;
    if (onFaceIndexChange) onFaceIndexChange(bounded);
    setInternalFaceIndex(bounded);
  };
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxFaceIndex, setLightboxFaceIndex] = useState(initialFaceIndex);

  useEffect(() => {
    setInternalFaceIndex(initialFaceIndex);
  }, [pieceId, faces.length, initialFaceIndex]);

  useEffect(() => {
    if (!lightboxOpen) return;
    setLightboxFaceIndex(faceIndex);
  }, [lightboxOpen, faceIndex]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (faces.length > 1 && e.key === "ArrowRight") {
        setLightboxFaceIndex((i) => (isRtl ? (i - 1 + faces.length) % faces.length : (i + 1) % faces.length));
      } else if (faces.length > 1 && e.key === "ArrowLeft") {
        setLightboxFaceIndex((i) => (isRtl ? (i + 1) % faces.length : (i - 1 + faces.length) % faces.length));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, faces.length, isRtl]);

  const activeFace = faces[faceIndex] || faces[0] || null;
  const activeFaceIsPanorama = isMugPanoramaFace(activeFace);
  const activeFaceLabel = activeFace
    ? getLocalizedFaceLabel(activeFace.normalizedFaceKey, productFamily, locale)
    : "";

  const maskResult = useMemo(
    () =>
      resolvePhoneCasePreviewGeometry(item.production_snapshot, {
        placementMode: item.placement_mode,
        selectedPlacementIds: item.selected_placement_ids,
      }),
    [item.production_snapshot, item.placement_mode, item.selected_placement_ids],
  );
  const phoneGeometry = maskResult.ok ? maskResult.geometry : null;
  const isPhoneCase =
    maskResult.ok ||
    maskResult.reason !== "MISSING_SNAPSHOT" ||
    item.product_family === "phone_case" ||
    Boolean(item.brand_id && item.model_id);
  const maskUnverified = isPhoneCase && !phoneGeometry;

  const mugPanoramaOptions = useMemo(() => {
    if (!activeFaceIsPanorama) return null;
    return {
      mugMeta: mugMeta || extractMugMetaFromItem(item),
      colorHex: String(item.color || "#ffffff"),
      capacity: String(item.size || "11oz"),
    };
  }, [activeFaceIsPanorama, mugMeta, item]);

  const cacheKey = useMemo(() => {
    if (!activeFace) return "";
    return JSON.stringify([
      targetSize,
      pieceId,
      activeFace.faceKey,
      activeFace.width,
      activeFace.height,
      activeFace.mugPanoramaSheet ? 1 : 0,
      mugPanoramaOptions ? [mugPanoramaOptions.colorHex, mugPanoramaOptions.capacity, mugPanoramaOptions.mugMeta] : null,
      activeFace.objects,
      activeFace.coordinates,
      phoneGeometry,
    ]);
  }, [targetSize, pieceId, activeFace, phoneGeometry, mugPanoramaOptions]);

  const [state, setState] = useState<{
    key: string;
    url: string | null;
    status: "idle" | "loading" | "ready" | "error";
  }>({ key: "", url: null, status: "idle" });

  useEffect(() => {
    let alive = true;
    if (!activeFace || !cacheKey || maskUnverified) {
      setState({ key: "", url: null, status: "idle" });
      return;
    }

    setState((prev) =>
      prev.key === cacheKey && prev.status === "ready"
        ? prev
        : { key: cacheKey, url: null, status: "loading" },
    );

    rasterizePieceFace(cacheKey, activeFace, phoneGeometry, targetSize, mugPanoramaOptions)
      .then((url) => {
        if (alive) setState({ key: cacheKey, url, status: "ready" });
      })
      .catch(() => {
        if (alive) setState({ key: cacheKey, url: null, status: "error" });
      });

    return () => {
      alive = false;
    };
  }, [cacheKey, activeFace, maskUnverified, phoneGeometry, targetSize, mugPanoramaOptions]);

  // Strict per-face blank & pre-composited preview resolution (ZERO front-for-back substitution!)
  const blankSrc = phoneGeometry?.blankImageUrl || (activeFace ? resolveItemFaceBlankUrl(item, activeFace.faceKey) : "");
  const exactFacePreviewSrc = activeFace ? resolveItemFacePreviewUrl(item, activeFace.faceKey) : "";
  const staticPreviewSrc = item.preview_image_url || "";
  const rasterFailed = state.key === cacheKey && state.status === "error";
  const rasterReadyUrl =
    !maskUnverified && state.key === cacheKey && state.status === "ready" ? state.url : null;

  // Determine exact rendering mode:
  // 1. Mug panorama -> composited 3D mug data URL (or exact uploaded 3D mug preview while loading/fallback)
  // 2. Phone case -> verified blank + masked overlay
  // 3. Standard multi-face with clean blankSrc -> blankSrc + live artwork overlay
  // 4. Legacy item missing blankSrc but having exact-face pre-composited preview -> exactFacePreviewSrc ALONE (NO overlay!)
  // 5. Missing face blank AND missing exact-face preview -> graceful missing-face state (NEVER front mockup!)
  const useExactPrecompositedOnly =
    !isPhoneCase && !activeFaceIsPanorama && Boolean(activeFace) && !blankSrc && Boolean(exactFacePreviewSrc);
  const missingFaceMockup =
    !isPhoneCase && !activeFaceIsPanorama && Boolean(activeFace) && !blankSrc && !exactFacePreviewSrc;

  let baseSrc = "";
  let overlayUrl: string | null = null;
  if (activeFaceIsPanorama) {
    baseSrc = rasterReadyUrl || exactFacePreviewSrc || "";
    overlayUrl = null;
  } else if (isPhoneCase && activeFace) {
    baseSrc = blankSrc || "/images/logo-192.png";
    overlayUrl = rasterReadyUrl;
  } else if (activeFace) {
    if (blankSrc) {
      baseSrc = blankSrc;
      overlayUrl = rasterReadyUrl;
    } else if (exactFacePreviewSrc) {
      // NEVER overlay artwork onto a pre-composited preview image (avoids double-stacking).
      baseSrc = exactFacePreviewSrc;
      overlayUrl = null;
    } else {
      // Face blank image genuinely missing: show only isolated rasterized artwork (if ready), never wrong face mockup.
      baseSrc = "";
      overlayUrl = rasterReadyUrl;
    }
  } else {
    baseSrc = staticPreviewSrc || item.blank_image_url || item.imageUrl || "/images/logo-192.png";
    overlayUrl = null;
  }

  const isCustomWithoutStaticPreview = item.design_type === "custom" && !staticPreviewSrc && !exactFacePreviewSrc;
  const hasFallbackError =
    maskUnverified ||
    (rasterFailed && !useExactPrecompositedOnly && !(activeFaceIsPanorama && exactFacePreviewSrc)) ||
    missingFaceMockup ||
    (isCustomWithoutStaticPreview && !activeFace);
  const errorLabel = maskUnverified
    ? t("previewMaskUnverified")
    : missingFaceMockup
      ? t("previewFaceImageMissing")
      : t(exactFacePreviewSrc || staticPreviewSrc ? "previewFallbackBadge" : "previewUnavailable");
  const isLoading =
    Boolean(activeFace) &&
    !maskUnverified &&
    !useExactPrecompositedOnly &&
    (state.key !== cacheKey || state.status === "loading");

  const frameW = activeFaceIsPanorama ? 1 : phoneGeometry?.nativeWidth || activeFace?.width || 1000;
  const frameH = activeFaceIsPanorama ? 1 : phoneGeometry?.nativeHeight || activeFace?.height || 1000;
  const surfaceStyle: CSSProperties = {
    aspectRatio: `${frameW} / ${frameH}`,
    width: phoneGeometry ? `min(100cqw, ${(100 * frameW) / frameH}cqh)` : frameW >= frameH ? "100%" : "auto",
    height: phoneGeometry ? `min(100cqh, ${(100 * frameH) / frameW}cqw)` : frameH > frameW ? "100%" : "auto",
    maxWidth: "100%",
    maxHeight: "100%",
  };

  const rect = phoneGeometry?.printRect;
  const clipStyle: CSSProperties = rect
    ? {
        left: `${(100 * rect.left) / frameW}%`,
        top: `${(100 * rect.top) / frameH}%`,
        width: `${(100 * rect.width) / frameW}%`,
        height: `${(100 * rect.height) / frameH}%`,
      }
    : {};

  const lightboxActiveFace = faces[lightboxFaceIndex] || faces[0] || null;
  const lightboxActiveFaceLabel = lightboxActiveFace
    ? getLocalizedFaceLabel(lightboxActiveFace.normalizedFaceKey, productFamily, locale)
    : "";

  return (
    <>
      <div
        className={`${sizeClass} rounded-xl overflow-hidden bg-slate-50 shrink-0 relative border border-slate-200/80 flex items-center justify-center select-none ${enableLightbox ? "cursor-zoom-in group/thumb" : ""}`}
        data-piece-id={pieceId}
        data-face-key={activeFace?.normalizedFaceKey || ""}
        data-face-missing={missingFaceMockup ? "true" : "false"}
        data-mug-panorama={activeFaceIsPanorama ? "true" : "false"}
        style={phoneGeometry ? { containerType: "size" } : undefined}
        onClick={
          enableLightbox
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                setLightboxFaceIndex(faceIndex);
                setLightboxOpen(true);
              }
            : undefined
        }
        title={enableLightbox ? t("enlargePreview") : undefined}
      >
        <div className="relative flex items-center justify-center" style={surfaceStyle}>
          {baseSrc ? (
            <img
              src={baseSrc}
              alt={activeFaceLabel ? `${item.title || item.product_name || ""} — ${activeFaceLabel}` : item.title || item.product_name || ""}
              className="w-full h-full object-contain block"
              draggable={false}
            />
          ) : (
            <div className="w-full h-full bg-slate-100/80 flex items-center justify-center" />
          )}

          {overlayUrl && rect ? (
            <div className="absolute pointer-events-none overflow-hidden" style={clipStyle}>
              <img src={overlayUrl} alt="" className="w-full h-full object-fill block" draggable={false} />
            </div>
          ) : overlayUrl ? (
            <img
              src={overlayUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              draggable={false}
            />
          ) : null}
        </div>

        {isLoading && (
          <span
            role="status"
            aria-label={t("previewLoading")}
            className="absolute top-1 end-1 w-5 h-5 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center shadow-xs"
          >
            <Loader2 className="w-3 h-3 animate-spin text-violet-600" />
          </span>
        )}

        {hasFallbackError && (
          <span
            role="status"
            aria-label={errorLabel}
            title={errorLabel}
            className="absolute bottom-1 inset-x-1 rounded-md bg-amber-50/95 border border-amber-300 text-amber-900 px-1.5 py-0.5 text-[9px] font-bold flex items-center justify-center gap-1 leading-tight text-center shadow-xs"
          >
            <AlertTriangle className="w-2.5 h-2.5 shrink-0 text-amber-700" />
            <span className="truncate">{errorLabel}</span>
          </span>
        )}

        {enableLightbox && !isLoading && (
          <span
            aria-hidden="true"
            className="absolute bottom-1 end-1 w-6 h-6 rounded-lg bg-slate-900/75 text-white flex items-center justify-center opacity-85 group-hover/thumb:opacity-100 transition-opacity pointer-events-none"
          >
            <Maximize2 className="w-3 h-3" />
          </span>
        )}

        {showFaceSwitcher && faces.length > 1 && (
          <button
            type="button"
            data-testid="piece-face-switcher"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setFaceIndex((i) => (i + 1) % faces.length);
            }}
            title={`${activeFaceLabel} — ${faceIndex + 1}/${faces.length}`}
            aria-label={`${t("switchFace")}: ${activeFaceLabel} (${faceIndex + 1}/${faces.length})`}
            className="absolute top-1 start-1 max-w-[calc(100%-8px)] rounded-md bg-slate-900/85 text-white px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold leading-tight hover:bg-slate-900 transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <span className="truncate">{activeFaceLabel}</span>
            <span className="shrink-0 opacity-85 font-mono">
              {faceIndex + 1}/{faces.length}
            </span>
          </button>
        )}
      </div>

      {enableLightbox && lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="piece-preview-lightbox"
          aria-label={item.title || item.product_name || t("enlargePreview")}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setLightboxOpen(false);
          }}
          className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl p-4 sm:p-5 space-y-3 max-h-[92dvh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 shrink-0">
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  {item.title || item.product_name || t("enlargePreview")}
                </h3>
                {lightboxActiveFace && (
                  <p
                    data-testid="lightbox-face-label"
                    className="text-xs font-bold text-violet-700 mt-0.5 flex items-center gap-1.5"
                  >
                    <span>{lightboxActiveFaceLabel}</span>
                    {faces.length > 1 && (
                      <span className="text-slate-500 font-mono">
                        — {lightboxFaceIndex + 1}/{faces.length}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                aria-label={t("closePreview")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex items-center justify-center flex-1 min-h-0">
              {faces.length > 1 && (
                <button
                  type="button"
                  data-testid="lightbox-prev-face"
                  onClick={() =>
                    setLightboxFaceIndex((i) => (i - 1 + faces.length) % faces.length)
                  }
                  aria-label={t("previousFace")}
                  title={t("previousFace")}
                  className="absolute start-1 sm:start-2 z-10 w-11 h-11 rounded-full bg-white/95 hover:bg-white border border-slate-200 text-slate-800 shadow-md flex items-center justify-center cursor-pointer active:scale-95 transition"
                >
                  <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
                </button>
              )}

              <BundlePieceThumbnail
                item={item}
                sizeClass="w-full max-w-[400px] aspect-square"
                controlledFaceIndex={lightboxFaceIndex}
                onFaceIndexChange={setLightboxFaceIndex}
                targetSize={960}
              />

              {faces.length > 1 && (
                <button
                  type="button"
                  data-testid="lightbox-next-face"
                  onClick={() => setLightboxFaceIndex((i) => (i + 1) % faces.length)}
                  aria-label={t("nextFace")}
                  title={t("nextFace")}
                  className="absolute end-1 sm:end-2 z-10 w-11 h-11 rounded-full bg-white/95 hover:bg-white border border-slate-200 text-slate-800 shadow-md flex items-center justify-center cursor-pointer active:scale-95 transition"
                >
                  <ChevronRight className="w-5 h-5 rtl:rotate-180" />
                </button>
              )}
            </div>

            {faces.length > 1 && (
              <div
                className="flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-slate-100 shrink-0"
                data-testid="lightbox-face-tabs"
              >
                {faces.map((f, idx) => {
                  const label = getLocalizedFaceLabel(f.normalizedFaceKey, productFamily, locale);
                  const active = idx === lightboxFaceIndex;
                  return (
                    <button
                      key={f.faceKey}
                      type="button"
                      data-testid={`lightbox-face-tab-${f.normalizedFaceKey}`}
                      onClick={() => setLightboxFaceIndex(idx)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span>{label}</span>
                      <span className={`font-mono text-[10px] ${active ? "text-slate-300" : "text-slate-400"}`}>
                        {idx + 1}/{faces.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
