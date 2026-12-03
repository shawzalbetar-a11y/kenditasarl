"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { pinnedMatchingLayers } from "@/lib/matchingPrintFonts";
import { fabric } from "fabric";
import { useTranslations, useLocale } from "next-intl";
import {
  Type,
  Upload,
  Shapes,
  Layers3,
  Pencil,
  Minus,
  Plus,
  SlidersHorizontal,
  Scan,
  Magnet,
  Maximize2, Minimize2,
  Trash2,
} from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadCustomerImage } from "@/lib/uploadCustomerImage";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import AssetPreviewImage from "@/components/editor/AssetPreviewImage";
import { SERIALIZE_PROPERTIES } from "@/lib/faceCoordinates";
import {
  applySmartSnappingToCanvas,
  clearSmartGuidelinesFromCanvas,
} from "@/lib/fabricSmartGuides";
import {
  setupModernFabricControls,
  applyModernStyleToObject,
} from "@/lib/fabricCustomControls";
import { createStudioCanvas } from "@/components/editor/studioCanvas";
import TextTools from "@/components/editor/tools/TextTools";
import PrecisionControls from "@/components/editor/tools/PrecisionControls";
import LayerPanel from "@/components/editor/tools/LayerPanel";
import AssetGalleryModal, {
  type GalleryAsset,
  type GalleryCategory,
} from "@/components/editor/AssetGalleryModal";
import {
  checkArtworkSources,
  checkSvgSource,
  intactArtwork,
  prepareFabricArtwork,
} from "@/lib/fabricImageRendering";
import { ProductSurface, ArtPreview, artworkViewport } from "./ProductPreview";
import { artSchema, fitArtwork, projectedFrame, type Target, type Layer, type ArtworkTransform } from "@/lib/matchingStudio";
import styles from "./studio.module.css";

type Props = {
  focusLayer?: { id: string; request: number };
  transform: ArtworkTransform;
  fitLayers: Layer[];
  sharedScope: boolean;
  onMemberFit?: (fit: ArtworkTransform) => void;
  backdrop?: Layer[];
  personalOnly?: boolean;
  memberName?:string;
  target: Target;
  layers: Layer[];
  scope: string;
  editable: boolean;
  onChange: (layers: Layer[]) => void;
  onError: (kind?: "assetFailed" | "coverNeedsMask") => void;
  heading: string;
  subheading: string;
  darkProduct: boolean;
  productNavigator?: ReactNode;
  resetControls?: ReactNode;
};
export default function DesignWorkbench(props: Props) {
  const { target, layers, scope, editable } = props,
    t = useTranslations("MatchingStudio"),
    locale = useLocale();
  const el = useRef<HTMLCanvasElement>(null),
    holder = useRef<HTMLDivElement>(null),
    api = useRef<fabric.Canvas | null>(null),
    file = useRef<HTMLInputElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [active, setActive] = useState<fabric.Object | null>(null),
    [ready, setReady] = useState(false),
    [tab, setTab] = useState<"type" | "layers" | "draw">("layers");
  const [manual, setManual] = useState(false);
  const frame = projectedFrame(target.rect);
  const [boundary, setBoundary] = useState(true),
    [guides, setGuides] = useState(true);
  const snapping = useRef(true);
  snapping.current = guides;
  const [zoom, setZoom] = useState(1),
    [gallery, setGallery] = useState(false),
    [assets, setAssets] = useState<GalleryAsset[]>([]),
    [cats, setCats] = useState<GalleryCategory[]>([]),
    [ink, setInk] = useState("#7c3aed");
  const [uploading, setUploading] = useState(false),
    [expanded, setExpanded] = useState(false),
    [restore, setRestore] = useState(0);
  const last = useRef(""),
    context = useRef(""),
    loading = useRef(false);
  const key = JSON.stringify(layers);
  function commit() {
    const c = api.current;
    if (
      !c ||
      loading.current ||
      !latest.current.editable ||
      context.current !== latest.current.scope
    )
      return;
    const art = c.toJSON(SERIALIZE_PROPERTIES).objects;
    const validated = artSchema.safeParse(art);
    if (!validated.success) {
      latest.current.onError();
      last.current = "";
      setRestore((n) => n + 1);
      return;
    }
    const json = JSON.stringify(art);
    if (json === last.current) return;
    last.current = json;
    latest.current.onChange(art);
  }
  useLayoutEffect(() => {
    if (!el.current || !holder.current) return;
    setupModernFabricControls(fabric);
    const c = createStudioCanvas(
      el.current,
      1000,
      1000,
      () => !!(c as any)._currentTransform,
    );
    Object.assign(c, { cloneProperties: SERIALIZE_PROPERTIES });
    api.current = c;
    // Every fresh Fabric instance needs to hydrate, including React's development remount.
    context.current = "";
    last.current = "";
    loading.current = false;
    setReady(true);
    const select = () => setActive(c.getActiveObject() || null);
    c.on("selection:created", select);
    c.on("selection:updated", select);
    c.on("selection:cleared", select);
    c.on("object:moving", (e) => {
      const f = projectedFrame(latest.current.target.rect), transform = latest.current.transform;
      if (snapping.current && e.target)
        applySmartSnappingToCanvas(c, e.target, {
          printZone: { left: (500 - f.logicalWidth / 2 - transform.x) / transform.scale, top: (500 - f.logicalHeight / 2 - transform.y) / transform.scale, width: f.logicalWidth / transform.scale, height: f.logicalHeight / transform.scale },
        });
    });
    c.on("mouse:up", () => clearSmartGuidelinesFromCanvas(c));
    c.on("object:modified", commit);
    c.on("text:changed", commit);
    c.on("object:added", ({ target: o }) => {
      if (!o || o.excludeFromExport) return;
      prepareFabricArtwork(o);
      if (loading.current) return;
      if (
        !(o as any).id ||
        c
          .getObjects()
          .some((other) => other !== o && (other as any).id === (o as any).id)
      )
        Object.assign(o, { id: crypto.randomUUID() });
      commit();
    });
    c.on("object:removed", ({ target: o }) => {
      if (o && !o.excludeFromExport) commit();
    });
    c.on("path:created", (e) => {
      const path = (e as any).path;
      if (path) {
        if (!path.id) path.set("id", crypto.randomUUID());
        commit();
      }
    });
    return () => {
      api.current = null;
      c.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    const c = api.current, host = holder.current;
    if (!c || !host) return;
    const view = artworkViewport(target.rect, 1200, props.transform);
    c.setDimensions({ width: view.width, height: view.height });
    c.setViewportTransform(view.matrix);
    const resize = () => {
      c.setDimensions({ width: host.clientWidth + "px", height: host.clientHeight + "px" }, { cssOnly: true });
      c.calcOffset();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    return () => observer.disconnect();
  }, [target.rect.width, target.rect.height, props.transform.x, props.transform.y, props.transform.scale]);
  useLayoutEffect(() => {
    const c = api.current;
    if (!c) return;
    if (last.current === key && context.current === scope) return;
    let live = true;
    context.current = scope;
    last.current = key;
    loading.current = true;
    c.discardActiveObject();
    c.clear();
    setActive(null);
    setReady(false);
    const hydrate = (objects: fabric.Object[]) => {
      if (!live || c !== api.current) return;
      if (!intactArtwork(layers, objects)) {
        latest.current.onError("assetFailed");
        return;
      }
      for (const o of objects) {
        applyModernStyleToObject(o, c);
        c.add(o);
      }
      c.requestRenderAll();
      loading.current = false;
      setReady(true);
    };
    if (layers.length)
      checkArtworkSources(layers)
        .then(() => (editable ? layers : pinnedMatchingLayers(layers)))
        .then((prepared) => {
          if (live) (fabric.util.enlivenObjects as any)(prepared, hydrate);
        })
        .catch(() => {
          if (live) latest.current.onError("assetFailed");
        });
    else hydrate([]);
    return () => {
      live = false;
    };
  }, [scope, key, restore]);
  useEffect(() => {
    const c = api.current;
    if (!c) return;
    c.isDrawingMode = editable && !props.personalOnly && tab === "draw";
    c.selection = editable;
    c.skipTargetFind = !editable;
    if (c.freeDrawingBrush) {
      c.freeDrawingBrush.color = ink;
      c.freeDrawingBrush.width = 12;
    }
    if (!editable) c.discardActiveObject();
    c.requestRenderAll();
  }, [editable, tab, ink, ready, props.personalOnly]);
  useEffect(() => {
    let alive = true;
    Promise.all([
      getDocs(collection(db, "design_assets")),
      getDocs(collection(db, "asset_categories")),
    ])
      .then(([a, c]) => {
        if (!alive) return;
        setAssets(
          a.docs
            .map((d) => ({ ...d.data(), id: d.id }) as GalleryAsset)
            .filter(
              (v) =>
                v.url && (!v.type || ["sticker", "print"].includes(v.type)),
            ),
        );
        setCats(
          c.docs.map(
            (d) =>
              ({
                ...d.data(),
                id: d.id,
                name:
                  d.get("name_ar") || d.get("name") || d.get("name_" + locale),
              }) as GalleryCategory,
          ),
        );
      })
      .catch(() => {
        if (alive && gallery) latest.current.onError();
      });
    return () => {
      alive = false;
    };
  }, [locale]);
  useEffect(() => {
    const c = api.current;
    if (!ready || !c || !props.focusLayer) return;
    const o = c
      .getObjects()
      .find((o) => (o as any).id === props.focusLayer?.id);
    if (o) {
      c.setActiveObject(o);
      c.requestRenderAll();
      setExpanded(true);
      setTab(o.type==="textbox"?"type":"layers");
    }
  }, [ready, props.focusLayer]);
  function fitSelected(mode: "contain" | "cover") {
    const c = api.current;
    if (!c || !editable) return;
    if (props.onMemberFit) {
      const fit = fitArtwork(props.fitLayers, target.rect, mode);
      if (fit) props.onMemberFit(fit);
      return;
    }
    const objects = c.getActiveObjects().length
      ? c.getActiveObjects()
      : c.getObjects();
    if (
      !objects.length ||
      objects.some(
        (o) =>
          o.lockMovementX ||
          o.lockMovementY ||
          o.lockScalingX ||
          o.lockScalingY,
      )
    )
      return;
    c.discardActiveObject();
    const boxes = objects.map((o) => o.getBoundingRect(true, true));
    const left = Math.min(...boxes.map((b) => b.left)),
      top = Math.min(...boxes.map((b) => b.top));
    const width = Math.max(...boxes.map((b) => b.left + b.width)) - left;
    const height = Math.max(...boxes.map((b) => b.top + b.height)) - top;
    const factor = (mode === "cover" ? Math.max : Math.min)(frame.logicalWidth / width, frame.logicalHeight / height);
    if (!Number.isFinite(factor) || factor <= 0) return;
    for (const o of objects) {
      const center = o.getCenterPoint();
      o.set({
        scaleX: (o.scaleX ?? 1) * factor,
        scaleY: (o.scaleY ?? 1) * factor,
      });
      o.setPositionByOrigin(
        new fabric.Point(
          500 + (center.x - left - width / 2) * factor,
          500 + (center.y - top - height / 2) * factor,
        ),
        "center",
        "center",
      );
      o.setCoords();
    }
    if (objects.length === 1) c.setActiveObject(objects[0]);
    c.requestRenderAll();
    commit();
  }
  function clearArt() {
    const c = api.current;
    if (!c || !editable || !window.confirm(t("confirmClear"))) return;
    loading.current = true;
    c.discardActiveObject();
    c.remove(...c.getObjects());
    loading.current = false;
    c.requestRenderAll();
    commit();
  }
  function addObject(o: fabric.Object) {
    const c = api.current;
    if (!c || !ready || !editable) return;
    Object.assign(o, { id: crypto.randomUUID() });
    o.set({ left: 500, top: 500, originX: "center", originY: "center" });
    applyModernStyleToObject(o, c);
    c.add(o);
    c.setActiveObject(o);
    c.requestRenderAll();
    commit();
    setExpanded(true);
  }
  function addText() {
    const o = new fabric.Textbox(t("sample"), {
      width: 760,
      fontSize: props.personalOnly ? 40 : 116,
      fontFamily: "Cairo",
      fontWeight: "bold",
      fill: props.darkProduct ? "#ffffff" : "#1B1F3B",
      textAlign: "center",
      direction: locale === "ar" ? "rtl" : "ltr",
    });
    addObject(o);
    setTab("type");
  }
  async function addImage(
    url: string,
    meta: Record<string, unknown>,
    initialScope = scope,
  ) {
    await checkSvgSource(url);
    const image = await new Promise<fabric.Image>((resolve, reject) =>
      fabric.Image.fromURL(
        url,
        (i) => (!i?.width ? reject(Error("image")) : resolve(i)),
        { crossOrigin: "anonymous" },
      ),
    );
    if (!api.current || latest.current.scope !== initialScope) return;
    await (image.getElement() as HTMLImageElement).decode();
    if (
      !api.current ||
      latest.current.scope !== initialScope ||
      !latest.current.editable
    )
      return;
    image.scale(700 / Math.max(image.width!, image.height!));
    Object.assign(image, meta);
    addObject(image);
    setTab("layers");
  }
  async function upload(f: File) {
    const initial = scope;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", await optimizeImageForUpload(f));
      const result = await (await uploadCustomerImage(form)).json();
      await addImage(
        result.url,
        {
          isCustomUpload: true,
          assetName: f.name,
          originalAssetUrl: result.url,
        },
        initial,
      );
    } catch {
      props.onError();
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <>
      <section className={styles.canvasColumn} aria-label={props.heading}>
        <div className={styles.stageHeader}>
          <span className={styles.modeDot} />
          <strong>{props.heading}</strong>
          <span>{props.subheading}</span>
        </div>
        <div className={styles.stageArea}>
          {props.productNavigator}
          <div className={styles.stage}>
            <div
              className={styles.zoomSurface}
              style={{ transform: "scale(" + zoom + ")" }}
            >
              <ProductSurface
                target={target}
                guide={boundary}
              >
                {!!props.backdrop?.length && <ArtPreview layers={props.backdrop} rect={target.rect} />}
                <div ref={holder} className={styles.fabricHost}>
                  <canvas ref={el} />
                </div>
              </ProductSurface>
            </div>
            <div className={styles.zoom}>
              <button
                aria-label={t("zoomout")}
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
              >
                <Minus />
              </button>
              <button
                title={t("fitView")}
                aria-label={t("fitView")}
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                aria-label={t("zoomin")}
                disabled={zoom >= 2}
                onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
              >
                <Plus />
              </button>
            </div>
          </div>
        </div>
        <div className={styles.fitScope}>{t(props.onMemberFit ? "memberFitting" : props.sharedScope ? "sharedFitting" : "manualLayer")}</div>
        <div className={styles.canvasBar}>
          {[
            {
              key: "boundaries",
              Icon: Scan,
              pressed: boundary,
              act: () => setBoundary(!boundary),
            },
            {
              key: "guides",
              Icon: Magnet,
              pressed: guides,
              act: () => setGuides(!guides),
            },
            {
              key: "containArt", Icon: Minimize2,
              disabled: !layers.length || !editable,
              act: () => fitSelected("contain"),
            },
            {
              key: "coverArt", Icon: Maximize2,
              disabled: !layers.length || !editable,
              act: () => fitSelected("cover"),
            },
            {
              key: "manualArt", Icon: SlidersHorizontal, pressed: manual,
              disabled: !editable,
              act: () => { setManual(!manual); setTab("layers"); },
            },
            {
              key: "clearArt",
              Icon: Trash2,
              disabled: !layers.length || !editable,
              act: clearArt,
            },
          ].map(({ key, Icon, pressed, disabled, act }) => (
            <button
              key={key}
              data-fitting={["containArt","coverArt","manualArt"].includes(key) || undefined}
              title={t(key) + (key === "containArt" || key === "coverArt" ? " · " + t(props.onMemberFit ? "memberScope" : props.sharedScope ? "shared" : "personalize") : "")}
              aria-label={t(key)}
              aria-pressed={pressed}
              disabled={disabled}
              onClick={act}
            >
              <Icon />
              <span>{t(key)}</span>
            </button>
          ))}
        </div>
        {props.resetControls}
        {manual && <div className={styles.fitControls}>

          {props.onMemberFit && (["scale","x","y"] as const).map(axis => {
            const {scale,x,y} = props.transform;
            const span = axis === "x" ? frame.logicalWidth : frame.logicalHeight;
            const value = axis === "scale" ? scale : (props.transform[axis] + 500 * (scale - 1)) / span;
            return <label key={axis}>{t(axis === "scale" ? "scale" : axis === "x" ? "shiftX" : "shiftY")}
              <input type="range" min={axis === "scale" ? Math.min(value,.05) : Math.min(value,-1)} max={axis === "scale" ? Math.max(value,4) : Math.max(value,1)} step="0.01" value={value}
                onChange={e => {
                  const n = Number(e.target.value);
                  props.onMemberFit!(axis === "scale" ? {scale:n,x:500+(x-500)*n/scale,y:500+(y-500)*n/scale} :
                    {...props.transform,[axis]: n*span - 500*(scale-1)});
                }} /></label>;
          })}
        </div>}
      </section>
      <aside className={styles.tools}>
        <div className={styles.panelTitle}>
          <SlidersHorizontal />
          <h2>{t("tools")}</h2>
        </div>
        <div className={styles.toolGrid}>
          {[
            { name: "text", icon: Type, act: addText },
            { name: "graphics", icon: Shapes, act: () => setGallery(true) },
            { name: "upload", icon: Upload, act: () => file.current?.click() },
            {
              name: "draw",
              icon: Pencil,
              act: () => {
                setTab(tab === "draw" ? "layers" : "draw");
                setExpanded(true);
              },
            },
            {
              name: "layers",
              icon: Layers3,
              act: () => {
                setTab("layers");
                setExpanded((v) => !v);
              },
            },
          ].filter(tool=>!props.personalOnly || ["text","layers"].includes(tool.name)).map(({ name, icon: Icon, act }) => (
            <button
              key={name}
              aria-pressed={name === tab}
              disabled={!editable || !ready || uploading}
              onClick={act}
            >
              <Icon />
              <span>{t(name)}</span>
            </button>
          ))}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void upload(e.target.files[0]);
          }}
        />
        {editable && (
          <div className={styles.toolContent} data-expanded={expanded}>
            {active?.type==="textbox" && (props.personalOnly || String((active as any).id).startsWith("personal-")) && <button disabled={!props.memberName?.trim()} onClick={()=>{
              (active as fabric.Textbox).set({text:props.memberName!,direction:/[\u0600-\u06ff]/.test(props.memberName!)?"rtl":"ltr"});
              active.setCoords();api.current?.requestRenderAll();commit();
            }}>{t("insertName")}</button>}
            {active &&
              ["textbox", "text", "i-text"].includes(active.type || "") &&
              tab !== "draw" && (
                <TextTools
                  personalPrintText={props.personalOnly || String((active as any).id).startsWith("personal-")}
                  canvas={api.current}
                  activeObject={active}
                  onSaveHistory={commit}
                />
              )}
            {active && tab !== "draw" && (
              <details className={styles.precision}>
                <summary>{t("precision")}</summary>
                <PrecisionControls
                  canvas={api.current}
                  activeObject={active}
                  onSaveHistory={commit}
                  getPrintZone={() => ({
                    left: (500 - frame.logicalWidth / 2 - props.transform.x) / props.transform.scale,
                    top: (500 - frame.logicalHeight / 2 - props.transform.y) / props.transform.scale,
                    width: frame.logicalWidth / props.transform.scale,
                    height: frame.logicalHeight / props.transform.scale,
                  })}
                />
              </details>
            )}
            {tab === "draw" ? (
              <label>
                {t("ink")}
                <input
                  type="color"
                  value={ink}
                  onChange={(e) => setInk(e.target.value)}
                />
              </label>
            ) : (
              <LayerPanel
                canvas={api.current}
                activeObject={active}
                onSaveHistory={commit}
                locale={locale}
              />
            )}
          </div>
        )}
        {!props.personalOnly && !active && editable && assets.length > 0 && (
          <div className={styles.assetShelf}>
            <header>
              <h3>{t("graphics")}</h3>
              <button onClick={() => setGallery(true)}>{t("browse")}</button>
            </header>
            <div>
              {assets.slice(0, 6).map((a) => (
                <button
                  key={a.id}
                  disabled={!ready}
                  title={a.name}
                  aria-label={a.name || t("graphics")}
                  onClick={() =>
                    void addImage(a.url, {
                      originalAssetId: a.id,
                      originalAssetUrl: a.url,
                      assetName: a.name,
                      assetVersion: a.version ?? 1,
                      assetCategory: a.category,
                      assetPrice: a.price || 0,
                      assetType: a.type || "sticker",
                    }).catch(() => props.onError("assetFailed"))
                  }
                >
                  <AssetPreviewImage
                    asset={a}
                    alt=""
                    protectedLabel={t("graphics")}
                    errorLabel={t("unavailable")}
                  />
                  {!!a.price && <small>+{a.price} ₺</small>}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
      <AssetGalleryModal
        isOpen={gallery}
        onClose={() => setGallery(false)}
        categories={cats}
        assets={assets}
        onSelectAsset={(a) => {
          setGallery(false);
          void addImage(a.url, {
            originalAssetId: a.id,
            originalAssetUrl: a.url,
            assetName: a.name,
            assetVersion: a.version ?? 1,
            assetCategory: a.category,
            assetPrice: a.price || 0,
            assetType: a.type || "sticker",
          }).catch(() => props.onError("assetFailed"));
        }}
      />
    </>
  );
}
