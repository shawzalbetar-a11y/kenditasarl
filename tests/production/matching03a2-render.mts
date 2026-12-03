import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {matchingProductContext,deriveMatchingDesign} from "../../src/lib/server/matchingProducts";
import {memberArt,newMember,fitArtwork} from "../../src/lib/matchingStudio";
import {artwork} from "../../src/lib/server/checkoutArt";
import {resolveMaskScaleFactors,getOuterPolygonInNative,getExclusionPolygonInNative} from "../../src/lib/phoneCaseGeometry";

const deps=createRequire(new URL("../firestore/package.json",import.meta.url)), dir="scratch/matching03a2";
const fixture=JSON.parse(fs.readFileSync("scratch/case07e3/live.json","utf8"));
fs.mkdirSync(dir,{recursive:true});
const bundle=await deps("esbuild").build({stdin:{resolveDir:process.cwd(),contents:`
import "./tests/production/matching01-render-browser.mts";
import {raster} from "./src/components/matching/ProductPreview";
import {productionPlan} from "./kenditasarl-admin/src/lib/production-plan";
window.compareSurface=async ({item,layers,target,polygons})=>{
  const plan=productionPlan(item)[0], result=await window.case07e3(item,polygons);
  const img=async src=>{const im=new Image();im.src=src;await im.decode();return im;};
  const source=await img(await raster(layers,target.rect));
  const printed=await img("data:image/png;base64,"+result.pngBase64);
  const canvas=()=>Object.assign(document.createElement("canvas"),{width:printed.width,height:printed.height});
  const reference=canvas(), output=canvas(), c=reference.getContext("2d"), actual=output.getContext("2d");
  if(plan.mirror){c.translate(reference.width,0);c.scale(-1,1);}
  c.scale(reference.width/plan.width,reference.height/plan.height);c.translate(-plan.origin.x,-plan.origin.y);
  c.clip(new Path2D(target.clip),"evenodd");
  const r=target.rect;c.drawImage(source,r.x,r.y,r.width,r.height);
  actual.drawImage(printed,0,0);
  const a=c.getImageData(0,0,reference.width,reference.height).data,b=actual.getImageData(0,0,reference.width,reference.height).data;
  let union=0,common=0,rgbError=0,opaque=0;
  for(let i=0;i<a.length;i+=4){const x=a[i+3]>127,y=b[i+3]>127;union+=x||y?1:0;common+=x&&y?1:0;
    if(a[i+3]===255&&b[i+3]===255){opaque++;for(let j=0;j<3;j++)rgbError+=Math.abs(a[i+j]-b[i+j]);}}
  return {...result,iou:common/union,colorError:rgbError/(3*opaque),preview:reference.toDataURL()};
};`},bundle:true,platform:"browser",write:false,outfile:"parity.js",loader:{".module.css":"empty"},define:{"process.env":JSON.stringify({NODE_ENV:"test"})},logLevel:"silent"});
const browser=await deps("playwright-core").chromium.launch({channel:"chrome"}), results:any[]=[];
try {
  const page=await browser.newPage();
  await page.route("https://proof.invalid/",(r:any)=>r.fulfill({contentType:"text/html",body:"<html></html>"}));
  await page.goto("https://proof.invalid/");await page.addScriptTag({content:bundle.outputFiles[0].text});
  for(const v of fixture.variants.filter((v:any)=>/iphone_16_pro_|s24_ultra/.test(v.modelId)&&!v.modelId.includes("max"))){
    const pid=v.calibration.productId, base="products/"+pid;
    const seed:any={[base]:fixture.product,[base+"/variants/"+v.id]:v,[base+"/calibrations/"+v.activeCalibrationRevisionId]:v.calibration};
    function doc(path:string):any{return {id:path.split("/").pop(),collection:(s:string)=>({doc:(id:string)=>doc(path+"/"+s+"/"+id)}),get:async()=>({id:path.split("/").pop(),exists:!!seed[path],data:()=>seed[path],get:(k:string)=>seed[path]?.[k]})};}
    const c=await matchingProductContext({collection:(p:string)=>({doc:(id:string)=>doc(p+"/"+id)})} as any,pid,v.id,undefined,true);
    for(const target of c.targets) for(const mode of ["cover","contain"] as const){
      const master=[{id:"blue",type:"rect",left:150,top:250,width:600,height:700,fill:"#277976",strokeWidth:0}];
      const layers=memberArt(master,{...newMember("father"),fitting:fitArtwork(master,target.rect,mode)!});
      const design=await deriveMatchingDesign(c,{canvasData:{referenceBounds:{width:1000,height:1000},objects:layers}},{productId:pid,variantDocId:v.id,color:v.hex,size:"Standard",face:target.face,placementId:target.placementId,templateRevisionId:c.revision} as any,true,true);
      const art=await artwork(design,c.variant,v.hex,c.product,async()=>({id:"isolated",url:"",price:0,upload:false}));
      const item={...design,...art.art,id:"proof",variant_id:v.hex+"_Standard",variant_doc_id:v.id,schema_version:1,art_version:"isolated",is_immutable_snapshot:true};
      const r=target.rect, k=(mode==="cover"?Math.max:Math.min)(r.width/600,r.height/700);
      const w=Math.min(r.width,600*k),h=Math.min(r.height,700*k),left=r.x+(r.width-w)/2,top=r.y+(r.height-h)/2;
      const native={...c.phone.studioGeometry.printRect,nativeWidth:c.phone.studioGeometry.nativeWidth,nativeHeight:c.phone.studioGeometry.nativeHeight}, scale=resolveMaskScaleFactors(c.phone.mask,native);const polygons={artwork:[{x:left,y:top},{x:left+w,y:top},{x:left+w,y:top+h},{x:left,y:top+h}],
        outer:getOuterPolygonInNative(c.phone.mask,native),
        exclusions:c.phone.mask.exclusions.map((ex:any)=>getExclusionPolygonInNative(ex,c.phone.mask.coordinateSpace,native,scale.sx,scale.sy))};
      const result=await page.evaluate((args:any)=>(window as any).compareSurface(args),{item,target,layers,polygons});
      const name=v.id+"-"+target.placementId+"-"+mode;
      const {pngBase64,zipBase64,preview,manifest,...metrics}=result;
      fs.writeFileSync(dir+"/"+name+"-print.png",Buffer.from(pngBase64,"base64"));
      fs.writeFileSync(dir+"/"+name+"-preview.png",Buffer.from(preview.split(",")[1],"base64"));
      results.push({name,model:v.modelId,color:v.hex,...metrics});
      assert.equal(result.missing,0,name);assert.equal(result.unexpected,0,name);
      assert.ok(result.iou>.996,JSON.stringify(metrics));assert.ok(result.colorError<1);assert.equal(result.unchanged,true);
      console.log("PASS",name,result.iou.toFixed(6));
    }
  }
}finally{await browser.close();fs.writeFileSync(dir+"/png-comparison.json",JSON.stringify(results,null,2));}
