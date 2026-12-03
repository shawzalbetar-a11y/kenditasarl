import assert from 'node:assert/strict';
import {phoneCaseAuditMetrics} from '../../kenditasarl-admin/src/lib/phoneCaseAudit';
import fs from 'node:fs';import {createRequire} from 'node:module';
import {buildHydratedProductForV2Variant} from '../../src/lib/phoneCaseV2';
import {resolvePhoneCaseVariantGeometry} from '../../src/lib/phoneCase';
import {buildEffectivePhoneCaseCustomizationConfig,buildImmutablePhoneCaseSnapshot} from '../../src/lib/phoneCaseSnapshot';
import {templateRevision,serializeEditorFace} from '../../src/lib/faceCoordinates';
import {artwork} from '../../src/lib/server/checkoutArt';
import {resolveMaskScaleFactors,getOuterPolygonInNative,getExclusionPolygonInNative} from '../../src/lib/phoneCaseGeometry';
const deps=createRequire(new URL('../firestore/package.json',import.meta.url));
const live=JSON.parse(fs.readFileSync('scratch/case07e3/live.json','utf8'));
const bundle=await deps('esbuild').build({entryPoints:['tests/production/case07e3-browser.mts'],bundle:true,write:false,platform:'browser',define:{'process.env':JSON.stringify({NODE_ENV:'test',NEXT_PUBLIC_FIREBASE_API_KEY:''})}});
const browser=await deps('playwright-core').chromium.launch({channel:'chrome',headless:true});
assert.equal(live.variants.length,6);assert.equal(new Set(live.variants.map((v:any)=>v.id)).size,6);
const results=[];
for(const o of live.orders){const item=o.items[0],before=JSON.stringify(item),faces=JSON.parse(item.canvas_json),face=typeof faces.front==='string'?JSON.parse(faces.front):faces.front;const metrics=phoneCaseAuditMetrics(item,face.objects[0],'front');assert.ok(metrics);assert.equal(metrics.printableWidthCm,7.5);assert.equal(metrics.printableHeightCm,o.number==='ORD-1090'?15.47:16.62);assert.equal(JSON.stringify(item),before);console.log('Historical audit PASS',o.number,JSON.stringify(metrics));}
try{const page=await browser.newPage();await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('https://case07e3.invalid');await page.addScriptTag({content:bundle.outputFiles[0].text});
for(const o of live.orders.filter((o:any)=>o.number!=='ORD-1089')){
 await page.evaluate(item=>(window as any).auditCase07e3(item),o.items[0]);
 await page.getByText(o.number==='ORD-1090'?'Printable area: 7.5 × 15.47 cm':'Printable area: 7.5 × 16.62 cm',{exact:true}).waitFor();
 await page.screenshot({path:'scratch/case07e3/audit-'+o.number+'.png',fullPage:true});
 console.log('Visual Audit DOM PASS',o.number);
}
for(const v of live.variants){
 const product=buildHydratedProductForV2Variant({parentProduct:live.product,variant:v,calibration:v.calibration});
 const geo=resolvePhoneCaseVariantGeometry({product,variant:v,locale:'en'});if(!geo.ok)throw Error(JSON.stringify(geo));
 const cfg=buildEffectivePhoneCaseCustomizationConfig(product.customization_config,geo),rev=await templateRevision(cfg),nw=geo.printArea.nativeWidth!,nh=geo.printArea.nativeHeight!;
 const snap=buildImmutablePhoneCaseSnapshot({productId:live.product.id||v.calibration.productId,product,variant:v,geometry:geo,placementMode:'standard',selectedPlacementIds:['phone_full_back'],printMethod:'Sublimation',locale:'en'});
 const face=serializeEditorFace({version:'5.3.0',objects:[{type:'rect',left:0,top:0,width:nw,height:nh,fill:'#2468ac',strokeWidth:0,assignedPlacementId:'phone_full_back'}]},{face:'front',panorama:false,nativeWidth:nw,nativeHeight:nh,canvasWidth:nw,canvasHeight:nh},{revision:rev,config:cfg,family:'phone_case',garment:'phone_case',selected:['phone_full_back'],free:false,method:'Sublimation'});
 const design:any={user_id:'isolated-test',product_id:v.calibration.productId,variant_id:v.id,brand_id:v.brandId,model_id:v.modelId,variant_key:geo.variantKey,phone_case_snapshot:snap,color:v.hex,size:'Standard',design_type:'custom',placement_mode:'standard',selected_placement_ids:['phone_full_back'],print_method:'Sublimation',canvas_json:JSON.stringify({front:face}),production_snapshot:JSON.stringify({snapshotVersion:1,customization_config:cfg,phone_case_snapshot:snap,printAreas:{front:geo.printArea}})};
 const art=await artwork(design,v,v.hex,product,async()=>({id:'isolated',url:'',price:0,upload:false}));
 const item={...design,...art.art,schema_version:1,art_version:'isolated',id:'isolated-'+v.id,variant_doc_id:v.id,variant_id:v.hex+'_Standard',is_immutable_snapshot:true};
 const ps=JSON.parse(item.production_snapshot);const native={...geo.studioGeometry.printRect,nativeWidth:geo.studioGeometry.nativeWidth,nativeHeight:geo.studioGeometry.nativeHeight}, scale=resolveMaskScaleFactors(geo.mask,native);const polygons={outer:getOuterPolygonInNative(geo.mask,native),exclusions:geo.mask.exclusions.map(ex=>getExclusionPolygonInNative(ex,geo.mask.coordinateSpace,native,scale.sx,scale.sy))};
 const result=await page.evaluate(({item,polygons})=>(window as any).case07e3(item,polygons),{item,polygons});
 fs.mkdirSync('scratch/case07e3/outputs',{recursive:true});fs.writeFileSync('scratch/case07e3/outputs/'+v.id+'.png',Buffer.from(result.pngBase64,'base64'));fs.writeFileSync('scratch/case07e3/outputs/'+v.id+'.zip',Buffer.from(result.zipBase64,'base64'));delete result.pngBase64;delete result.zipBase64;
 const row={id:v.id,model:v.modelId,color:v.hex,native:[nw,nh],exclusions:polygons.exclusions.length,printRect:snap.printRect,placement:ps.coordinateFaces.front.placements[0].rect,...result};results.push(row);if(process.env.CASE07E3_PHASE!=='before'){assert.equal(row.missing,0);assert.equal(row.unexpected,0);assert.equal(row.unchanged,true);assert.deepEqual(row.placement,row.printRect);assert.equal(result.manifest.variantDocId,v.id);assert.equal(result.manifest.variantId,v.hex+'_Standard');assert.equal(result.manifest.variantKey,geo.variantKey);assert.equal(result.manifest.files[0].dpi,300);}
 const mirrored=structuredClone(item),ms=JSON.parse(mirrored.production_snapshot),mc=JSON.parse(mirrored.canvas_json),mf=typeof mc.front==='string'?JSON.parse(mc.front):mc.front;ms.phone_case_snapshot.mirrorMode='OUTPUT_HORIZONTAL';ms.coordinateFaces.front.mirror='OUTPUT_HORIZONTAL';mf.coordinates.mirror='OUTPUT_HORIZONTAL';mc.front=JSON.stringify(mf);mirrored.canvas_json=JSON.stringify(mc);mirrored.production_snapshot=JSON.stringify(ms);
 const mr=await page.evaluate(({item,polygons})=>(window as any).case07e3(item,polygons),{item:mirrored,polygons});if(process.env.CASE07E3_PHASE!=='before'){assert.equal(mr.missing,0);assert.equal(mr.unexpected,0);}row.mirror={missing:mr.missing,unexpected:mr.unexpected};
 const overlap=structuredClone(item),os=JSON.parse(overlap.production_snapshot),ex=os.phone_case_snapshot.exclusions[0];
 os.phone_case_snapshot.exclusions.push({...ex,id:ex.id+'-overlap',rect:{...ex.rect,left:ex.rect.left+5,top:ex.rect.top+5},nativeRect:{...ex.nativeRect,left:ex.nativeRect.left+5,top:ex.nativeRect.top+5}});overlap.production_snapshot=JSON.stringify(os);
 const or=await page.evaluate(({item,polygons})=>(window as any).case07e3(item,polygons),{item:overlap,polygons:{...polygons,exclusions:[...polygons.exclusions,polygons.exclusions[0].map((p:any)=>({x:p.x+5,y:p.y+5}))]}});
 assert.equal(or.missing,0);assert.equal(or.unexpected,0);row.overlap={missing:or.missing,unexpected:or.unexpected};
 console.log(JSON.stringify({...row,manifest:undefined}));
}
}finally{await browser.close();fs.writeFileSync('scratch/case07e3/alpha-'+(process.env.CASE07E3_PHASE||'before')+'.json',JSON.stringify(results,null,2));}


