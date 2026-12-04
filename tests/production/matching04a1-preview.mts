import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {matchingProductContext,deriveMatchingDesign,combineMatchingDesigns} from "../../src/lib/server/matchingProducts";
import {artwork} from "../../src/lib/server/checkoutArt";
import {getExclusionPolygonInNative,resolveMaskScaleFactors} from "../../src/lib/phoneCaseGeometry";

const deps=createRequire(new URL("../firestore/package.json",import.meta.url));
const fixture=JSON.parse(fs.readFileSync("scratch/case07e3/live.json","utf8"));
const evidence="docs/matching04a1";
fs.mkdirSync(evidence,{recursive:true});
const baseline=process.argv.includes("--before");
const browserBundle=await deps("esbuild").build({
  entryPoints:["tests/production/matching04a1-preview-browser.jsx"],bundle:true,write:false,
  platform:"browser",jsx:"automatic",loader:{".module.css":"empty"},logLevel:"silent",
  alias:{"react":path.resolve("node_modules/react"),"react-dom":path.resolve("node_modules/react-dom")},
  define:{"process.env":JSON.stringify({NODE_ENV:"production"})},
});
const css=(await deps("postcss")([deps("../../node_modules/tailwindcss")({
  content:["src/components/matching/BundlePieceThumbnailBrowser.tsx","kenditasarl-admin/src/components/OrderPiecePreview.tsx"],
})]).process("@tailwind base; @tailwind utilities;",{from:undefined})).css;
const browser=await deps("playwright-core").chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage({viewport:{width:900,height:800}});
  page.on("pageerror",(e:Error)=>console.error(e));
  await page.route("**/*",async (route:any)=>{
    const url=route.request().url();
    if(url==="https://parity.test/")return route.fulfill({contentType:"text/html",body:"<main></main>"});
    const variant=fixture.variants.find((v:any)=>v.calibration.blankImageUrl===url);
    if(variant){
      const cached="scratch/matching04a1/"+variant.id+".jpg";
      return fs.existsSync(cached)?route.fulfill({path:cached}):route.continue();
    }
    return route.abort();
  });
  await page.goto("https://parity.test/");
  await page.addStyleTag({content:css});
  await page.addScriptTag({content:browserBundle.outputFiles[0].text});
  const rows=[];
  const variants=fixture.variants.filter((v:any)=>v.calibration.approvalStatus==="approved"&&v.stock>0);
  for(const [index,v] of variants.entries()){
    if(baseline && index)break;
    const pid=v.calibration.productId,base="products/"+pid;
    const records:any={[base]:fixture.product,[base+"/variants/"+v.id]:v,[base+"/calibrations/"+v.activeCalibrationRevisionId]:v.calibration};
    function doc(p:string):any{return {collection:(k:string)=>({doc:(id:string)=>doc(p+"/"+k+"/"+id)}),
      get:async()=>({exists:!!records[p],id:p.split("/").pop(),data:()=>records[p],get:(k:string)=>records[p]?.[k]})};}
    const ctx=await matchingProductContext({collection:(p:string)=>({doc:(id:string)=>doc(p+"/"+id)})} as any,pid,v.id,undefined,true);
    if (process.env.MATCHING04A1_CURRENT_CATALOG) {
      const current=JSON.parse(fs.readFileSync(process.env.MATCHING04A1_CURRENT_CATALOG,"utf8")).find((entry:any)=>entry.variant===v.id);
      assert.ok(current?.sizes.Standard>0 && current.model===v.modelId);
      for (const target of ctx.targets) {
        const approved=current.targets.find((t:any)=>t.placement===target.placementId);
        assert.ok(approved && approved.geometryKey===target.geometryKey && approved.clip===target.clip && approved.image===target.image);
      }
    }
    const full=ctx.targets.find(t=>t.placementId==="phone_full_back"),badge=ctx.targets.find(t=>t.placementId==="phone_lower_badge");
    const nat={...ctx.phone.studioGeometry.printRect,nativeWidth:full.width,nativeHeight:full.height};
    const {sx,sy}=resolveMaskScaleFactors(ctx.phone.mask,nat);
    const cameraPolygons=ctx.phone.mask.exclusions.map((e:any)=>getExclusionPolygonInNative(e,ctx.phone.mask.coordinateSpace,nat,sx,sy));
    const layer={id:"art",type:"rect",left:500,top:500,width:3300,height:3900,originX:"center",originY:"center",strokeWidth:0,fill:"#237aa1"};
    const area=(target:any,change={})=>({target,layers:[{...layer,...change}],fullTarget:full,cameraPolygons});
    const cases: Record<string,ReturnType<typeof area>[]>={
      overflow:[area(full)], centered:[area(full,{width:420,height:310})],
      fill:[area(full,{width:1000,height:1000*full.rect.height/full.rect.width})],
      camera:[area(full,{top:0,width:1250,height:1650})],
      rotated:[area(full,{left:640,width:770,height:460,angle:33})],
      badge:[area(badge)], both:[area(full),area(badge,{id:"badge",fill:"#ce5734"})],
    };
    for(const [name,areas] of Object.entries(cases)){
      if((index||baseline)&&name!=="overflow")continue;
      const designs=await Promise.all(areas.map(a=>deriveMatchingDesign(ctx,{canvasData:{objects:a.layers,referenceBounds:{width:1000,height:1000}}},
        {face:a.target.face,placementId:a.target.placementId,templateRevisionId:ctx.revision,color:v.hex} as any,true,true)));
      const design=combineMatchingDesigns(ctx,designs);
      const locked=await artwork(design,ctx.variant,v.hex,ctx.product,async()=>{throw Error("Unexpected asset")});
      const item={...design,...locked.art,id:v.id+"-"+name,variant_id:v.hex+"_Standard",variant_doc_id:v.id,
        product_family:"phone_case",blank_image_url:full.image,schema_version:1,art_version:"isolated",is_immutable_snapshot:true};
      if (!baseline && !index && name==="overflow") {
        const probes=await page.evaluate((item:any)=>(window as any).probeExclusionShapes(item), item);
        for (const probe of probes) {
          assert.ok(probe.identical && probe.inside===0 && probe.outside===255, JSON.stringify(probe));
        }
        console.log("Supplemental vector exclusions", probes);
        for(const admin of [false,true]) {
          await page.evaluate(({item,admin}:any)=>(window as any).mount({...item,production_snapshot:"{}"},admin,false),{item,admin});
          if (admin) await page.getByText("تعذّر عرض التصميم",{exact:true}).waitFor();
          else await page.getByRole("status",{name:JSON.parse(fs.readFileSync("messages/en.json","utf8")).Cart.previewMaskUnverified}).waitFor();
          assert.equal(await page.locator('img[src^="data:image/png"]').count(),0);
        }
        await page.evaluate((item:any)=>(window as any).mount(item,true,false,true),item);
        const faceOverlay=page.locator('img[src^="data:image/png"]').last();
        await faceOverlay.waitFor();
        const bounds=await faceOverlay.locator("../..").boundingBox();
        assert.ok(bounds && bounds.width>0 && Math.abs(bounds.width/bounds.height-full.width/full.height)<.01,"Wide admin card must contain the native frame");
      }
      const previews=[];
      for(const [admin,large] of [[false,false],[false,true],[true,false],[true,true]]){

        await page.evaluate(({item,admin,large}:any)=>(window as any).mount(item,admin,large),{item,admin,large});
        if(large&&!admin)await page.locator("[data-piece-id]").first().click();
        const parent=large?page.getByRole("dialog"):page.locator("main");
        const overlay=parent.locator('img[src^="data:image/png"]').last();
        await overlay.waitFor({timeout:10000});
        previews.push(await overlay.getAttribute("src"));
        if(!index&&name==="overflow"&&large){
          const surface=overlay.locator("../..");
          await surface.locator("img").first().evaluate((img:HTMLImageElement)=>img.decode());
          await surface.screenshot({path:evidence+"/"+(baseline?"before":"after")+"-"+(admin?"admin":"store")+".png"});
        }
      }
      const result=await page.evaluate(({item,areas,previews}:any)=>(window as any).compare(item,areas,previews),{item,areas,previews});
      console.log(v.modelId,name,JSON.stringify(result.metrics));
      assert.equal(result.files.length,1);
      assert.equal(result.geometry.maskRevision,v.calibration.maskRevision);
      assert.equal(result.geometry.calibrationRevision,v.calibration.calibrationRevision);
      assert.equal(result.geometry.variantDocId,v.id);
      assert.deepEqual(result.files[0].placement.split("+").sort(),design.selected_placement_ids.slice().sort());
      assert.equal(result.files[0].dpi,300);
      const {sampleZip,...measurement}=result;
      if (sampleZip) fs.writeFileSync(evidence+"/two-placements.zip",Buffer.from(sampleZip,"base64"));
      rows.push({model:v.modelId,variant:v.id,name,...measurement});
      fs.writeFileSync(evidence+"/"+(baseline?"before":"after")+".json",JSON.stringify(rows,null,2));
      for(const [i,m] of result.metrics.entries()){
        assert.ok(m.cameraPixels>0);
        if(baseline && i>=1 && i<=4){assert.ok(m.cameraInk>0);continue;}
        assert.equal(m.cameraInk,0);
        assert.equal(m.outsideInk,0);
        assert.ok(m.iou>.995 && m.printIoU>.995 && m.rgbError<1.5,JSON.stringify(m));
      }
    }
  }
} finally {await browser.close();}
