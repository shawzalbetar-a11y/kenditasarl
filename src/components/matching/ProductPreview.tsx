"use client";
import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  checkArtworkSources,
  intactArtwork,
  prepareFabricArtwork,
} from "@/lib/fabricImageRendering";
import { pinnedMatchingLayers } from "@/lib/matchingPrintFonts";
import { fabric } from "fabric";
import { useTranslations } from "next-intl";
import { projectedFrame, type Target, type Layer, type ArtworkTransform } from "@/lib/matchingStudio";
import { Image as ImageIcon } from "lucide-react";
import styles from "./studio.module.css";

// Fabric's saved layer coordinates stay in master space. Only the viewport maps them into the selected rectangle.
export function artworkViewport(rect: Target["rect"], resolution: number, fit?: ArtworkTransform) {
  const { logicalWidth, logicalHeight } = projectedFrame(rect);
  const unit = resolution / Math.max(logicalWidth, logicalHeight);
  const width = Math.max(1, Math.round(logicalWidth * unit));
  const height = Math.max(1, Math.round(logicalHeight * unit));
  const scale = unit * (fit?.scale ?? 1);
  const matrix = [scale, 0, 0, scale, width / 2 + ((fit?.x ?? 0) - 500) * unit, height / 2 + ((fit?.y ?? 0) - 500) * unit];
  return { width, height, matrix };
}
const rasterCache = new Map<string, Promise<string>>();
export function raster(
  layers: Layer[],
  rect: Target["rect"],
  clipSpec?: { clip?: string; width?: number; height?: number },
) {
  const view = artworkViewport(rect, 768);
  const key = JSON.stringify([layers, view, clipSpec?.clip ?? null]);
  let cached = rasterCache.get(key);
  if (cached) return cached;
  const fonts = Array.from(
    new Set(
      layers
        .filter((o) => o.fontFamily && typeof o.text === "string")
        .map((o) => String(o.fontFamily)),
    ),
  );
  cached = Promise.all([
    pinnedMatchingLayers(layers),
    checkArtworkSources(layers),
    ...fonts.map((f) =>
      document.fonts.load("16px " + JSON.stringify(f)).catch(() => []),
    ),
  ]).then(
    ([prepared]) =>
      new Promise<string>((resolve, reject) => {
        const c = new fabric.StaticCanvas(null, {
          width: view.width,
          height: view.height,
          enableRetinaScaling: false,
          renderOnAddRemove: false,
        });
        c.loadFromJSON({ objects: prepared }, () => {
          try {
            if (!intactArtwork(layers, c.getObjects())) throw Error("IMAGE");
            c.getObjects().forEach(prepareFabricArtwork);
            c.setViewportTransform(view.matrix);
            c.renderAll();
            // When a phone case SVG clip exists, apply it before checking visible ink so
            // artwork sitting wholly inside a camera cutout does not count as printable.
            if (clipSpec?.clip && typeof Path2D !== "undefined") {
              const mask = document.createElement("canvas");
              mask.width = c.getWidth();
              mask.height = c.getHeight();
              const mctx = mask.getContext("2d");
              const actx = c.getContext();
              if (mctx && actx) {
                mctx.save();
                mctx.scale(c.getWidth() / Math.max(rect.width, 1), c.getHeight() / Math.max(rect.height, 1));
                mctx.translate(-rect.x, -rect.y);
                mctx.fillStyle = "#ffffff";
                mctx.fill(new Path2D(clipSpec.clip), "evenodd");
                mctx.restore();
                actx.save();
                actx.globalCompositeOperation = "destination-in";
                actx.drawImage(mask, 0, 0);
                actx.restore();
              }
            }
            const pixels = c
              .getContext()
              .getImageData(0, 0, c.getWidth(), c.getHeight()).data;
            let hasInk = false;
            for (let i = 3; i < pixels.length && !hasInk; i += 4)
              hasInk = pixels[i] > 0;
            if (!hasInk) throw Error("EMPTY_PRINTABLE");
            resolve(clipSpec?.clip ? c.getElement().toDataURL("image/png") : c.toDataURL({format: "png"}));
          } catch (e) {
            reject(e);
          } finally {
            c.dispose();
          }
        });
      }),
  );
  rasterCache.set(key, cached);
  if (rasterCache.size > 40)
    rasterCache.delete(rasterCache.keys().next().value!);
  cached.catch(() => {
    if (rasterCache.get(key) === cached) rasterCache.delete(key);
  });
  return cached;
}
export function ArtPreview({
  layers,
  rect,
  clip,
}: {
  layers: Layer[];
  rect: Target["rect"];
  clip?: string;
}) {
  const t = useTranslations("MatchingStudio");
  const [failed, setFailed] = useState<{ key: string; empty: boolean }>({ key: "", empty: false });
  const [src, setSrc] = useState({ key: "", url: "" }),
    key = JSON.stringify([layers, rect, clip ?? null]);
  useEffect(() => {
    let alive = true;
    if (layers.length)
      raster(layers, rect, clip ? { clip } : undefined)
        .then((s) => {
          if (alive) setSrc({ key, url: s });
        })
        .catch((err) => {
          if (alive) {
            const isEmpty = err instanceof Error && err.message === "EMPTY_PRINTABLE";
            setFailed({ key, empty: isEmpty });
          }
        });
    return () => {
      alive = false;
    };
  }, [key]);
  if (failed.key === key && src.key !== key)
    return <span role="status">{t(failed.empty ? "noPrintableContent" : "assetFailed")}</span>;
  return src.key === key && src.url ? (
    <img className={styles.art} alt="" src={src.url} />
  ) : null;
}
export function ProductSurface({
  target,
  layers,
  children,
  guide = false,
}: {
  target?: Target;
  layers?: Layer[];
  children?: ReactNode;
  guide?: boolean;
}) {
  const id = useId().replace(/:/g, ""),
    t = useTranslations("MatchingStudio");
  if (!target)
    return (
      <div className={styles.noImage}>
        <ImageIcon aria-label={t("missing")} />
      </div>
    );
  const { width: w, height: h, rect } = target;
  const box = (
    x: number,
    y: number,
    width: number,
    height: number,
  ): CSSProperties => ({
    left: (100 * x) / w + "%",
    top: (100 * y) / h + "%",
    width: (100 * width) / w + "%",
    height: (100 * height) / h + "%",
  });
  const mask: CSSProperties = target.mask
    ? {
        maskImage: "url(" + target.mask + ")",
        maskSize: "100% 100%",
        maskRepeat: "no-repeat",
      }
    : {};
  return (
    <div
      className={styles.surface}
      style={{ aspectRatio: w + "/" + h, "--aspect": w / h } as CSSProperties}
    >
      <img
        key={target.image}
        className={styles.mockup}
        src={target.image}
        alt=""
        draggable={false}
      />
      {target.clip && (
        <svg width="0" height="0" aria-hidden="true" className={styles.defs}>
          <defs>
            <clipPath id={id} clipPathUnits="objectBoundingBox">
              <path
                d={target.clip}
                transform={"scale(" + 1 / w + " " + 1 / h + ")"}
                clipRule="evenodd"
              />
            </clipPath>
          </defs>
        </svg>
      )}
      <div
        className={styles.overlay}
        style={{
          ...mask,
          clipPath: target.clip ? "url(#" + id + ")" : undefined,
        }}
      >
        <div
          className={styles.artboard}
          style={box(rect.x, rect.y, rect.width, rect.height)}
        >
          {children ?? (layers && <ArtPreview layers={layers} rect={rect} clip={target.clip} />)}
        </div>
      </div>
      {guide && (
        <div
          className={styles.guide}
          style={box(rect.x, rect.y, rect.width, rect.height)}
        />
      )}
    </div>
  );
}
