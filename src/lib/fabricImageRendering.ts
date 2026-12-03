import type { fabric } from "fabric";

type DrawableImage = fabric.Image & {
  resizeFilter?: unknown;
  _renderFill(ctx: CanvasRenderingContext2D): void;
};
const prepared = new WeakSet<fabric.Object>();

// Fabric 5 uses the source-crop overload even for a whole image. When an SVG has
// only a viewBox, Chrome resolves that source rectangle against the draw viewport.
// Drawing the complete image gives the browser its original vector viewport.
export function prepareFabricArtwork(object: fabric.Object) {
  if (object.type === "group") {
    (object as fabric.Group).getObjects().forEach(prepareFabricArtwork);
  }
  if (object.type !== "image" || prepared.has(object)) return;
  const image = object as DrawableImage;
  const original = image._renderFill;
  image._renderFill = function (ctx) {
    const el = this.getElement();
    if (
      el instanceof HTMLImageElement &&
      !this.cropX &&
      !this.cropY &&
      !this.filters?.length &&
      !this.resizeFilter &&
      this.width === el.naturalWidth &&
      this.height === el.naturalHeight
    ) {
      ctx.drawImage(
        el,
        -this.width / 2,
        -this.height / 2,
        this.width,
        this.height,
      );
    } else {
      original.call(this, ctx);
    }
  };
  image.dirty = true;
  prepared.add(image);
}

// SVG image documents do not load external resources in browsers. Reject those
// dependencies explicitly so a partially painted sticker cannot enter review.
export function parseArtworkSvg(source: string): XMLDocument {
  const xml = new DOMParser().parseFromString(source, "image/svg+xml");
  if (
    xml.documentElement.localName !== "svg" ||
    xml.querySelector(
      "parsererror, script, foreignObject, animate, animateTransform, animateMotion, set",
    )
  ) {
    throw Error("IMAGE");
  }
  function externalPaint(css: string) {
    return (
      /@import\b/i.test(css) ||
      Array.from(css.matchAll(/url\(\s*['"]?([^)'"]+)/gi)).some(
        ([, ref]) =>
          !ref.trim().startsWith("#") && !/^data:image\//i.test(ref.trim()),
      )
    );
  }
  for (const node of Array.from(xml.getElementsByTagName("*"))) {
    if (node.localName === "style" && externalPaint(node.textContent || ""))
      throw Error("IMAGE");
    for (const attr of Array.from(node.attributes)) {
      if (
        /^on/i.test(attr.localName) ||
        externalPaint(attr.value) ||
        (attr.localName === "href" &&
          !attr.value.startsWith("#") &&
          !/^data:image\//i.test(attr.value))
      )
        throw Error("IMAGE");
    }
  }
  return xml;
}

const svgChecks = new Map<string, Promise<void>>();
export function checkSvgSource(url: string): Promise<void> {
  if (!/\.svg(?:[?#]|$)/i.test(url)) return Promise.resolve();
  const existing = svgChecks.get(url);
  if (existing) return existing;
  const check = fetch(url).then(async (response) => {
    if (!response.ok) throw Error("IMAGE");
    parseArtworkSvg(await response.text());
  });
  svgChecks.set(url, check);
  if (svgChecks.size > 64) svgChecks.delete(svgChecks.keys().next().value!);
  check.catch(() => {
    if (svgChecks.get(url) === check) svgChecks.delete(url);
  });
  return check;
}

export async function checkArtworkSources(
  layers: Array<Record<string, any>>,
): Promise<void> {
  await Promise.all(
    layers.map((o) =>
      o.type === "group"
        ? checkArtworkSources(o.objects)
        : o.type === "image"
          ? checkSvgSource(o.src)
          : undefined,
    ),
  );
}

export function intactArtwork(
  expected: Array<Record<string, any>>,
  actual: fabric.Object[],
): boolean {
  return (
    expected.length === actual.length &&
    expected.every((o, i) => {
      const obj = actual[i];
      if (obj.type !== o.type) return false;
      if (obj.type === "image") {
        const el = (obj as fabric.Image).getElement() as HTMLImageElement;
        return !!el?.complete && el.naturalWidth > 0 && el.naturalHeight > 0;
      }
      return (
        obj.type !== "group" ||
        intactArtwork(o.objects, (obj as fabric.Group).getObjects())
      );
    })
  );
}
