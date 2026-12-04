import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { fabric } from "fabric";
import { NextIntlClientProvider } from "next-intl";
import StorePreview from "../../src/components/matching/BundlePieceThumbnailBrowser";
import AdminPreview, { OrderPiecePreviewModal } from "../../kenditasarl-admin/src/components/OrderPiecePreview";
import { raster } from "../../src/components/matching/ProductPreview";
import { buildPackage } from "../../kenditasarl-admin/src/lib/production-job";
import { verifyProductionZip } from "../../kenditasarl-admin/src/lib/production-zip";
import JSZip from "../../kenditasarl-admin/node_modules/jszip";
import en from "../../messages/en.json";
import { resolvePhoneCasePreviewGeometry, applyPhoneCasePreviewMask } from "../../src/lib/phoneCasePreviewGeometry";
import { validatePhoneCaseSnapshotForProduction, applyPhoneCaseCanvasMask } from "../../kenditasarl-admin/src/lib/phoneCaseProduction";

const root = createRoot(document.querySelector("main"));
function mount(item, admin, large, faces = false) {
  flushSync(() => root.render(null));
  root.render(<NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    {admin ? large ? <OrderPiecePreviewModal item={item} onClose={() => {}} /> :
      <AdminPreview item={item} variant={faces ? "faces" : "thumb"} /> :
      <StorePreview item={item} enableLightbox={large} />}
  </NextIntlClientProvider>);
}

async function image(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
function context(width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c.getContext("2d", { willReadFrequently: true });
}

// Independent native-frame reference: the same per-placement SVG used in the
// individual Fabric editor, rendered over the Matching studio artwork viewport.
async function compare(item, areas, previews) {
  const result = await buildPackage("isolated-parity", item);
  await verifyProductionZip(result.zip, result.manifest);
  const archive = await JSZip.loadAsync(await result.zip.arrayBuffer());
  const manifest = JSON.parse(await archive.file("production-info.json").async("string"));
  const file = manifest.files[0];
  const png = await archive.file(file.fileName).async("arraybuffer");
  const printed = await createImageBitmap(new Blob([png], { type: "image/png" }));
  const { printRect: r, mirrorMode } = manifest.phoneCaseGeometry;
  const w = printed.width, h = printed.height;
  const ref = context(w,h);
  const setNative = ctx =>
    ctx.setTransform(w/r.width, 0, 0, h/r.height, -r.left*w/r.width, -r.top*h/r.height);
  setNative(ref);
  for (const {layers, target} of areas) {
    const artwork = await image(await raster(layers, target.rect, {clip:target.clip}));
    ref.save();
    ref.clip(new Path2D(target.clip), "evenodd");
    ref.drawImage(artwork, target.rect.x, target.rect.y, target.rect.width, target.rect.height);
    ref.restore();
  }
  const expected = ref.getImageData(0,0,w,h).data;

  // Classify only interior samples, leaving a two-thumbnail-pixel guard at antialiased edges.
  const regions = context(w,h);
  setNative(regions);
  const guard = 4 * Math.max(r.width,r.height) / 280;
  regions.lineWidth = guard;
  const outer = new Path2D(areas[0].fullTarget.clip);
  regions.fillStyle = "red";
  regions.fillRect(r.left,r.top,r.width,r.height);
  regions.globalCompositeOperation = "destination-out";
  regions.fill(outer,"evenodd");
  regions.stroke(outer);
  const forbidden = regions.getImageData(0,0,w,h).data;
  const cameras = context(w,h);
  setNative(cameras);
  cameras.lineWidth = guard;
  for (const poly of areas[0].cameraPolygons) {
    const path = new Path2D();
    poly.forEach((p,i)=> i ? path.lineTo(p.x,p.y) : path.moveTo(p.x,p.y));
    path.closePath();
    cameras.globalCompositeOperation = "source-over";
    cameras.fill(path);
    cameras.globalCompositeOperation = "destination-out";
    cameras.stroke(path);
  }
  const camera = cameras.getImageData(0,0,w,h).data;
  // Replay the individual editor's absolute Fabric.Path on the saved native objects.
  const editor = new fabric.StaticCanvas(null,{width:w,height:h,enableRetinaScaling:false,renderOnAddRemove:false});
  const faceValue=JSON.parse(item.canvas_json)[areas[0].target.face];
  const face=typeof faceValue==="string" ? JSON.parse(faceValue) : faceValue;
  await new Promise(resolve=>editor.loadFromJSON({objects:face.objects},resolve));
  editor.getObjects().forEach((obj,index)=>{
    const placement=face.objects[index].assignedPlacementId;
    const area=areas.find(a=>a.target.placementId===placement);
    obj.clipPath=new fabric.Path(area.target.clip,{absolutePositioned:true,fillRule:"evenodd"});
  });
  editor.setViewportTransform([w/r.width,0,0,h/r.height,-r.left*w/r.width,-r.top*h/r.height]);
  editor.renderAll();
  const samples = [printed, ...await Promise.all(previews.map(image)),editor.getElement()];
  let productionPixels;
  const metrics = samples.map((img,i) => {
    const ctx = context(w,h);
    if (i===0 && mirrorMode==="OUTPUT_HORIZONTAL") ctx.setTransform(-1,0,0,1,w,0);
    ctx.drawImage(img,0,0,w,h);
    const data = ctx.getImageData(0,0,w,h).data;
    if (i === 0) productionPixels = data;
    let printUnion = 0, printCommon = 0;
    let cameraInk=0, outsideInk=0, cameraPixels=0, outsidePixels=0, union=0, common=0, rgbError=0, opaque=0;
    for(let k=3;k<data.length;k+=4) {
      const a=data[k], b=expected[k], printedAlpha=productionPixels[k];
      if (a>127 || printedAlpha>127) printUnion++;
      if (a>127 && printedAlpha>127) printCommon++;
      if(camera[k]===255){cameraPixels++; if(a) cameraInk++;}
      else if(forbidden[k]===255){outsidePixels++; if(a) outsideInk++;}
      if(a>127||b>127) union++;
      if(a>127&&b>127) common++;
      if(a===255&&b===255){opaque++; for(let j=k-3;j<k;j++) rgbError+=Math.abs(data[j]-expected[j]);}
    }
    return {cameraInk,outsideInk,cameraPixels,outsidePixels,iou:common/union,printIoU:printCommon/printUnion,rgbError:rgbError/(3*opaque)};
  });
  editor.dispose();
  printed.close();
  const sampleZip = areas.length > 1 ? new Uint8Array(await result.zip.arrayBuffer()).toBase64() : null;
  return {metrics, geometry:manifest.phoneCaseGeometry, files:manifest.files, sampleZip};
}
// The catalog uses rounded cutouts. Exercise the other supported vector exclusions
// in isolation using the saved camera box, without changing any catalog record.
function probeExclusionShapes(item) {
  const results = [];
  for (const shape of ["polygon", "ellipse"]) {
    const snapshot = JSON.parse(item.production_snapshot);
    const ps = snapshot.phone_case_snapshot;
    const ex = ps.exclusions[0];
    const {left:x, top:y, width, height} = ex.nativeRect;
    ex.shape = shape;
    ex.pointsNative = [{x,y},{x:x+width,y},{x,y:y+height}];
    const preview = resolvePhoneCasePreviewGeometry(snapshot);
    const production = validatePhoneCaseSnapshotForProduction({...item,production_snapshot:snapshot});
    if (!production.ok || !preview.ok) throw Error("Shape fixture rejected");
    const canvases = [context(300,600),context(300,600)];
    canvases.forEach(c=>c.fillRect(0,0,300,600));
    applyPhoneCasePreviewMask(canvases[0].canvas,preview.geometry);
    applyPhoneCaseCanvasMask(canvases[1].canvas,{...production,pixelWidth:300,pixelHeight:600});
    const arrays = canvases.map(c=>c.getImageData(0,0,300,600).data);
    const sample = (fx,fy) => {
      const col=Math.floor((x+fx*width-production.printRect.left)*300/production.printRect.width);
      const row=Math.floor((y+fy*height-production.printRect.top)*600/production.printRect.height);
      return arrays[0][4*(row*300+col)+3];
    };
    results.push({shape,identical:arrays[0].every((b,i)=>b===arrays[1][i]),
      inside:sample(.35,.35),outside:sample(.93,.93)});
  }
  return results;
}
Object.assign(window,{mount,compare,probeExclusionShapes});
