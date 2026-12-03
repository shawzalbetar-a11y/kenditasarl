import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import {
  matchingProductContext,
  deriveMatchingDesign,
} from "../../src/lib/server/matchingProducts";
import { artwork } from "../../src/lib/server/checkoutArt";

const deps = createRequire(
  new URL("../firestore/package.json", import.meta.url),
);
const directory = "scratch/matching02b2";
const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const catalog = read("scratch/matching01/live-catalog.json"),
  phones = read("scratch/case07e3/live.json");
const assets = read(directory + "/catalog.json");
const dog = assets.find((a: any) => a.id === "3qphvNVUVJo1TH3Jl11G");
const layer = read(directory + "/after-layer.json");
assert.equal(layer.originalAssetId, dog.id);
const documents = new Map<string, any>();
for (const p of catalog.products) {
  documents.set("products/" + p.id, p);
  for (const v of p.variants)
    documents.set("products/" + p.id + "/variants/" + v.id, v);
}
for (const v of phones.variants)
  documents.set(
    "products/" +
      v.calibration.productId +
      "/calibrations/" +
      v.activeCalibrationRevisionId,
    v.calibration,
  );
function doc(path: string): any {
  const data = documents.get(path),
    id = path.split("/").pop();
  return {
    id,
    collection: (s: string) => ({
      doc: (n: string) => doc(path + "/" + s + "/" + n),
    }),
    get: async () => ({
      id,
      exists: !!data,
      data: () => data,
      get: (k: string) => data?.[k],
    }),
  };
}
const db: any = {
  collection: (s: string) => ({ doc: (id: string) => doc(s + "/" + id) }),
};
const bundle = await deps("esbuild").build({
  stdin: {
    contents: `
import {buildPackage} from './kenditasarl-admin/src/lib/production-job';
import {productionPlan} from './kenditasarl-admin/src/lib/production-plan';
import {applyPhoneCaseCanvasMask} from './kenditasarl-admin/src/lib/phoneCaseProduction';
window.checkSticker=async(item,url)=>{
 const plan=productionPlan(item)[0],pkg=await buildPackage('local-sticker-check',item);
 const bitmap=await createImageBitmap(pkg.files[0].blob).catch(()=>{throw Error("Production PNG decode")}),w=bitmap.width,h=bitmap.height;
 const element=()=>Object.assign(document.createElement('canvas'),{width:w,height:h});
 const out=element(), ref=element(),ctx=ref.getContext('2d');
 out.getContext('2d').drawImage(bitmap,0,0);const image=new Image();image.crossOrigin='anonymous';image.src=url;await image.decode().catch(()=>{throw Error("Reference decode "+url)});
 const o=plan.objects[0];ctx.scale(w/plan.width,h/plan.height);ctx.translate(-plan.origin.x,-plan.origin.y);ctx.translate(o.left,o.top);ctx.rotate((o.angle||0)*Math.PI/180);ctx.scale(o.scaleX,o.scaleY);ctx.drawImage(image,-o.width/2,-o.height/2,o.width,o.height);
 ctx.resetTransform();
 if(plan.phoneCasePlan)applyPhoneCaseCanvasMask(ref,plan.phoneCasePlan);
 const expected=ctx.getImageData(0,0,w,h).data,actual=out.getContext('2d').getImageData(0,0,w,h).data;
 let painted=0,union=0,intersection=0,rgbError=0,opaque=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const a=4*(x+y*w),e=4*((plan.mirror?w-1-x:x)+y*w),pa=actual[a+3]>64,pe=expected[e+3]>64;
 if(pa)painted++;if(pa||pe)union++;if(pa&&pe)intersection++;
 if(actual[a+3]>240&&expected[e+3]>240){opaque++;for(let k=0;k<3;k++)rgbError+=Math.abs(actual[a+k]-expected[e+k]);}}
 const png=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(pkg.files[0].blob);});
 return {painted,iou:intersection/union,rgbError:rgbError/(3*opaque),w,h,png};
}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "browser",
  write: false,
  define: { "process.env": JSON.stringify({ NODE_ENV: "test" }) },
  logLevel: "silent",
});
const browser = await deps("playwright-core").chromium.launch({
  channel: "chrome",
});
try {
  const page = await browser.newPage();
  page.on("console", (msg: any) =>
    console.log(msg.type(), msg.text().slice(0, 200)),
  );
  await page.goto("http://localhost:3000/en/matching-collections", {
    waitUntil: "domcontentloaded",
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const results = [];
  for (const category of ["tshirts", "hats", "phone_cases"]) {
    const p = catalog.products.find((p: any) => p.category_id === category),
      v = p.variants[0],
      c = await matchingProductContext(db, p.id, v.id, undefined, true);
    const target =
      c.targets.find(
        (t) =>
          t.placementId === "full_front" || t.placementId === "phone_full_back",
      ) || c.targets[0];
    for (const source of category === "phone_cases"
      ? [
          dog,
          assets.find((a: any) => a.id === "asset-2"),
          assets.find((a: any) => a.url.endsWith(".jpg")),
        ]
      : [dog]) {
      const info = read(directory + "/scan.json").find(
        (s: any) => s.id === source.id,
      );
      const obj = {
        ...layer,
        width: info.width,
        height: info.height,
        scaleX: 700 / Math.max(info.width, info.height),
        scaleY: 700 / Math.max(info.width, info.height),
        src: source.url,
        originalAssetUrl: source.url,
        originalAssetId: source.id,
        assetName: source.name,
        assetPrice: source.price || 0,
      };
      const design = await deriveMatchingDesign(
        c,
        {
          canvasData: {
            referenceBounds: { width: 1000, height: 1000 },
            objects: [obj],
          },
        },
        {
          face: target.face,
          placementId: target.placementId,
          productId: p.id,
          variantDocId: v.id,
          color: v.hex,
          size: Object.keys(v.sizes)[0],
          templateRevisionId: c.revision,
        } as any,
        true,
        true,
      );
      const art = await artwork(
        design,
        c.variant,
        v.hex,
        c.product,
        async (o) => {
          assert.equal(o.originalAssetId, source.id);
          assert.equal(o.src, source.url);
          return {
            id: source.id,
            url: source.url,
            price: source.price || 0,
            upload: false,
          };
        },
      );
      const item = {
        ...design,
        ...art.art,
        id: "test-" + v.id,
        variant_id: v.hex + "_" + design.size,
        variant_doc_id: v.id,
        schema_version: 1,
        art_version: "isolated",
        is_immutable_snapshot: true,
      };
      let result;
      try {
        result = await page.evaluate(
          async ({ item, url }: any) => (window as any).checkSticker(item, url),
          { item, url: source.url },
        );
      } catch (e) {
        const message = String(e);
        if (category !== "tshirts" || target.coordinates.mirror != null || !message.includes("CALIBRATION")) throw e;
        console.log(
          "Production guard",
          category,
          target.placementId,
          target.coordinates.mirror,
          target.coordinates.printMethod,
          JSON.parse(art.art.production_snapshot).printAreas?.[target.face]
            ?.mirrorMode,
        );
        results.push({ category, id: source.id, blocked: "CALIBRATION" });
        continue;
      }
      fs.writeFileSync(
        directory + "/" + category + "-" + source.id + ".png",
        Buffer.from(result.png.split(",")[1], "base64"),
      );
      delete result.png;
      console.log(category, source.id, result);
      assert.ok(
        result.painted > 100 && result.iou > 0.95 && result.rgbError < 8,
      );
      results.push({ category, id: source.id, ...result });
    }
  }
  for (const required of ["hats", "phone_cases"]) {
    assert.ok(results.some((r) => r.category === required && r.id === dog.id && r.painted > 100));
  }
  fs.writeFileSync(
    directory + "/production.json",
    JSON.stringify(results, null, 2),
  );
} finally {
  await browser.close();
}
