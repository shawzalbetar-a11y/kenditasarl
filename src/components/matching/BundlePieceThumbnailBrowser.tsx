"use client";

import { useEffect, useId, useMemo, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { fabric } from "fabric";
import { AlertTriangle, Loader2, Maximize2, X } from "lucide-react";
import {
  extractPhoneCasePreviewClip,
  parseCanvasJsonFaces,
  type ParsedCanvasFace,
  type PhoneCasePreviewClip,
} from "@/lib/bundlePreview";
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
  clip: PhoneCasePreviewClip | null,
  geometry: PhoneCasePreviewGeometry | null,
  targetSize = 280,
): Promise<string> {
  const cached = pieceRasterCache.get(cacheKey);
  if (cached) return cached;

  const cropRect = clip?.outerPrintableRect ?? null;
  const sourceW = cropRect ? cropRect.width : face.width;
  const sourceH = cropRect ? cropRect.height : face.height;
  const unit = targetSize / Math.max(sourceW, sourceH, 1);
  const canvasW = Math.max(1, Math.round(sourceW * unit));
  const canvasH = Math.max(1, Math.round(sourceH * unit));
  const tx = cropRect ? -cropRect.left * unit : 0;
  const ty = cropRect ? -cropRect.top * unit : 0;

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
              Array.isArray(face.coordinates?.placements) &&
              face.coordinates.placements.length === 1
                ? face.coordinates.placements[0]?.rect
                : null;
            canvas.getObjects().forEach((o) => {
              prepareFabricArtwork(o);
              if (
                !geometry &&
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
            canvas.setViewportTransform([unit, 0, 0, unit, tx, ty]);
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
            resolve(canvas.toDataURL({ format: "png" }));
          } catch (err) {
            reject(err);
          } finally {
            canvas.dispose();
          }
        });
      }),
  );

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
}: {
  item: CartItemRecord;
  sizeClass?: string;
  showFaceSwitcher?: boolean;
  enableLightbox?: boolean;
  targetSize?: number;
}) {
  const t = useTranslations("Cart");
  const clipId = useId().replace(/:/g, "");
  const pieceId = String(item.bundle_item_id || item.id || "");
  const faces = useMemo(
    () => parseCanvasJsonFaces(item.canvas_json),
    [item.canvas_json],
  );
  const [faceIndex, setFaceIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen]);

  useEffect(() => {
    setFaceIndex(0);
  }, [pieceId, faces.length]);

  const activeFace = faces[faceIndex] || faces[0] || null;
  const isPhoneCase =
    item.product_family === "phone_case" ||
    Boolean(item.brand_id && item.model_id);
  // Real mask geometry from the immutable snapshot (same rules as the production PNG).
  const phoneGeometry = useMemo<PhoneCasePreviewGeometry | null>(() => {
    if (!isPhoneCase) return null;
    const res = resolvePhoneCasePreviewGeometry(item.production_snapshot, {
      placementMode: (item as any).placement_mode,
      selectedPlacementIds: (item as any).selected_placement_ids,
    });
    return res.ok ? res.geometry : null;
  }, [isPhoneCase, item]);
  const clip = useMemo(() => {
    if (!isPhoneCase) return null;
    if (phoneGeometry) {
      return { outerPrintableRect: phoneGeometry.printRect } as PhoneCasePreviewClip;
    }
    return extractPhoneCasePreviewClip(
      item.production_snapshot,
      item.phone_case_preview_clip,
    );
  }, [isPhoneCase, phoneGeometry, item.production_snapshot, item.phone_case_preview_clip]);
  // Never present an unverified rectangular preview as accurate.
  const maskUnverified = isPhoneCase && !phoneGeometry;

  const cacheKey = useMemo(() => {
    if (!activeFace) return "";
    return JSON.stringify([
      targetSize,
      pieceId,
      activeFace.faceKey,
      activeFace.width,
      activeFace.height,
      activeFace.objects,
      clip?.outerPrintableRect ?? null,
      phoneGeometry
        ? [phoneGeometry.maskRevision, phoneGeometry.calibrationRevision, phoneGeometry.lowerBadgeRect]
        : null,
    ]);
  }, [targetSize, pieceId, activeFace, clip, phoneGeometry]);

  const [state, setState] = useState<{
    key: string;
    url: string | null;
    status: "idle" | "loading" | "ready" | "error";
  }>({ key: "", url: null, status: "idle" });

  useEffect(() => {
    let alive = true;
    if (!activeFace || !cacheKey) {
      setState({ key: "", url: null, status: "idle" });
      return;
    }

    setState((prev) =>
      prev.key === cacheKey && prev.status === "ready"
        ? prev
        : { key: cacheKey, url: null, status: "loading" },
    );

    rasterizePieceFace(cacheKey, activeFace, clip, phoneGeometry, targetSize)
      .then((url) => {
        if (alive) setState({ key: cacheKey, url, status: "ready" });
      })
      .catch(() => {
        if (alive) setState({ key: cacheKey, url: null, status: "error" });
      });

    return () => {
      alive = false;
    };
  }, [cacheKey, activeFace, clip, phoneGeometry, targetSize]);

  const blankSrc = item.blank_image_url || item.imageUrl || "";
  const staticPreviewSrc = item.preview_image_url || "";
  const rasterFailed = state.key === cacheKey && state.status === "error";
  const baseSrc = activeFace && !rasterFailed
    ? blankSrc || staticPreviewSrc || "/images/logo-192.png"
    : staticPreviewSrc || blankSrc || "/images/logo-192.png";

  const overlayUrl = state.key === cacheKey && state.status === "ready" ? state.url : null;
  const isCustomWithoutStaticPreview =
    item.design_type === "custom" && !staticPreviewSrc;
  const hasFallbackError =
    maskUnverified ||
    rasterFailed ||
    (isCustomWithoutStaticPreview && !activeFace);
  const errorLabel = maskUnverified
    ? t("previewMaskUnverified")
    : t(staticPreviewSrc ? "previewFallbackBadge" : "previewUnavailable");
  const isLoading =
    Boolean(activeFace) &&
    (state.key !== cacheKey || state.status === "loading");

  const frameW = activeFace?.width || 1000;
  const frameH = activeFace?.height || 1000;
  const surfaceStyle: CSSProperties = {
    aspectRatio: `${frameW} / ${frameH}`,
    width: frameW >= frameH ? "100%" : "auto",
    height: frameH > frameW ? "100%" : "auto",
    maxWidth: "100%",
    maxHeight: "100%",
  };

  const rect = clip?.outerPrintableRect;
  const clipStyle: CSSProperties = rect
    ? {
        left: `${(100 * rect.left) / frameW}%`,
        top: `${(100 * rect.top) / frameH}%`,
        width: `${(100 * rect.width) / frameW}%`,
        height: `${(100 * rect.height) / frameH}%`,
        ...(clip?.composedSvgPathNormalized
          ? { clipPath: `url(#${clipId})` }
          : {}),
        ...(clip?.overlayMaskUrl
          ? {
              maskImage: `url(${clip.overlayMaskUrl})`,
              maskSize: "100% 100%",
              maskRepeat: "no-repeat",
            }
          : {}),
      }
    : {};

  return (
    <>
    <div
      className={`${sizeClass} rounded-xl overflow-hidden bg-slate-50 shrink-0 relative border border-slate-200/80 flex items-center justify-center select-none ${enableLightbox ? "cursor-zoom-in group/thumb" : ""}`}
      data-piece-id={pieceId}
      onClick={
        enableLightbox
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              setLightboxOpen(true);
            }
          : undefined
      }
      title={enableLightbox ? t("enlargePreview") : undefined}
    >
      <div className="relative flex items-center justify-center" style={surfaceStyle}>
        <img
          src={baseSrc}
          alt={item.title || item.product_name || ""}
          className="w-full h-full object-contain block"
          draggable={false}
        />

        {overlayUrl && rect ? (
          <>
            {clip?.composedSvgPathNormalized && (
              <svg width="0" height="0" aria-hidden="true" className="absolute w-0 h-0">
                <defs>
                  <clipPath id={clipId} clipPathUnits="objectBoundingBox">
                    <path
                      d={clip.composedSvgPathNormalized}
                      clipRule="evenodd"
                    />
                  </clipPath>
                </defs>
              </svg>
            )}
            <div
              className="absolute pointer-events-none overflow-hidden"
              style={clipStyle}
            >
              <img
                src={overlayUrl}
                alt=""
                className="w-full h-full object-fill block"
                draggable={false}
              />
            </div>
          </>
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
          <span className="truncate">
            {errorLabel}
          </span>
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
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFaceIndex((i) => (i + 1) % faces.length);
          }}
          className="absolute top-1 start-1 rounded-md bg-slate-900/80 text-white px-1.5 py-0.5 text-[10px] font-bold leading-none hover:bg-slate-900 transition-colors"
        >
          {faceIndex + 1}/{faces.length}
        </button>
      )}
    </div>

    {enableLightbox && lightboxOpen && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title || item.product_name || t("enlargePreview")}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setLightboxOpen(false);
        }}
        className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
              {item.title || item.product_name || t("enlargePreview")}
            </h3>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={t("closePreview")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex justify-center">
            <BundlePieceThumbnail
              item={item}
              sizeClass="w-full max-w-[380px] aspect-square"
              showFaceSwitcher
              targetSize={960}
            />
          </div>
        </div>
      </div>
    )}
    </>
  );
}
