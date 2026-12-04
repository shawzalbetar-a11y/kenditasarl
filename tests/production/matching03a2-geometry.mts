import fs from "node:fs";
import assert from "node:assert/strict";
import { serverDb } from "../../src/lib/server/cloudinaryServer";
import { matchingProductContext } from "../../src/lib/server/matchingProducts";
import { buildHydratedProductForV2Variant } from "../../src/lib/phoneCaseV2";
import { resolvePhoneCaseVariantGeometry } from "../../src/lib/phoneCase";
import { buildEffectivePhoneCaseCustomizationConfig } from "../../src/lib/phoneCaseSnapshot";
import { serializeEditorFace, templateRevision } from "../../src/lib/faceCoordinates";
import { isColorMatch } from "../../src/lib/colorTranslations";
import { isFaceMatching } from "../../src/lib/printPlacementConfig";
import { resolveImagePrintAreaGeometry } from "../../src/lib/coordinateMapping";
import { memberArt, newMember, fitArtwork, projectStudioArt, targetsFor } from "../../src/lib/matchingStudio";

const out = "scratch/matching03a2";
fs.mkdirSync(out,{recursive:true});
const live = process.argv.includes("--live");
const file = (path:string) => JSON.parse(fs.readFileSync(path,"utf8"));
const fixtures = file("scratch/matching01/live-catalog.json").products;
const phones = file("scratch/case07e3/live.json").variants;
const seed = new Map<string,any>();
for (const p of fixtures) {
  seed.set("products/"+p.id,p);
  for (const v of p.variants) seed.set("products/"+p.id+"/variants/"+v.id,v);
}
for (const v of phones) seed.set("products/"+v.calibration.productId+"/calibrations/"+v.activeCalibrationRevisionId,v.calibration);
const ref = (path:string):any => ({id:path.split("/").pop(),collection:(k:string)=>({doc:(id:string)=>ref(path+"/"+k+"/"+id)}),
  get:async()=>({exists:seed.has(path),id:path.split("/").pop(),data:()=>seed.get(path),get:(k:string)=>seed.get(path)?.[k]})});
const db:any = live ? serverDb() : {collection:(p:string)=>({doc:(id:string)=>ref(p+"/"+id)})};
const rows:any[]=[];
const master=[{type:"rect",id:"art",left:275,top:375,width:450,height:250,scaleX:1,scaleY:1,fill:"#3b6698",strokeWidth:0}];
for (const entry of fixtures.filter((p:any)=>["phone_cases","tshirts","hats"].includes(p.category_id))) {
  const productRef=db.collection("products").doc(entry.id), product=(await productRef.get()).data();
  const variants=live?(await productRef.collection("variants").get()).docs.map((v:any)=>({...v.data(),id:v.id})):entry.variants;
  for (const v of variants) {
    if (v.isActive===false || v.archived) continue;
    const c=await matchingProductContext(db,entry.id,v.id,undefined,true);
    let config=product.customization_config, geo:any=null;
    if (c.phone) {
      const calibration=(await productRef.collection("calibrations").doc(v.activeCalibrationRevisionId).get()).data();
      const hydrated=buildHydratedProductForV2Variant({parentProduct:product,variant:v,calibration});
      geo=resolvePhoneCaseVariantGeometry({product:hydrated,variant:v});assert.ok(geo.ok);
      config=buildEffectivePhoneCaseCustomizationConfig(hydrated.customization_config,geo);
      for (const k of ["brandId","modelId","calibrationRevision","maskId","maskRevision","mask","studioGeometry","safeMarginMm","outputBleedMm","mirrorMode"]) assert.deepEqual(c.phone[k],geo[k]);
    }
    const revision=await templateRevision(config);
    for(const target of c.targets) {
      const {placementId,face,width,height}=target;
      if (!["phone_full_back","phone_lower_badge","full_front","left_chest","hat_front_crown","hat_back_arch"].includes(placementId)) continue;
      let effective=config;
      if (!geo && config.image_geometries) {
        const blanks=product.images.filter((i:any)=>i.type==="blank" && isFaceMatching(i.face,face));
        const image=blanks.find((i:any)=>isColorMatch(i.colorHex||i.color,v))||blanks.find((i:any)=>!i.colorHex&&!i.color);
        if (image) effective={...config,faces:{...config.faces,[face]:{...config.faces[face],printArea:resolveImagePrintAreaGeometry({config,faceId:face,currentImage:{imageId:image.id,imageUrl:image.url}})}}};
      }
      const area=effective.faces[face].printArea;
      const coords=serializeEditorFace({objects:[]},{face,panorama:false,nativeWidth:area.nativeWidth,nativeHeight:area.nativeHeight,canvasWidth:area.nativeWidth,canvasHeight:area.nativeHeight},{revision,config:effective,family:c.family,garment:c.garment,selected:[placementId],free:false,method:area.printMethod || effective.defaultPrintMethod}).coordinates;
      assert.deepEqual(target.coordinates,coords);
      if (geo) {
        const expected=placementId==="phone_full_back"?geo.studioGeometry.printRect:geo.lowerBadgeBounds;
        for(const [i,k] of ["left","top","width","height"].entries())assert.ok(Math.abs(coords.placements[0].rect[k]-expected[k])<1e-9);
        assert.equal(target.clip,placementId==="phone_full_back"?geo.fullBackSvgPathNative:geo.lowerBadgeSvgPathNative);
      }
      const member=newMember("father"), before=JSON.stringify(master);
      for (const mode of ["contain","cover"] as const) {
        const fitting=fitArtwork(master,target.rect,mode)!;assert.ok(fitting);
        const adapted=projectStudioArt(memberArt(master,{...member,fitting}),target.rect,!!geo);
        // Cover retains oversized layers; checkout and production clip to the calibrated area.
        assert.equal(adapted.validationStatus,"valid");
        const [o]=adapted.adaptedObjects;assert.equal(o.scaleX,o.scaleY);
      }
      assert.equal(JSON.stringify(master),before);
      const template:any={suggestedRoles:[{id:"father",placements:[{productId:entry.id,face,placementId},{productId:"other",face,placementId:"alien"}]}]};
      assert.deepEqual(targetsFor(template,"father",entry.id,{targets:c.targets} as any).map(t=>t.placementId),[placementId]);
      rows.push({productId:entry.id,variant:v.id,model:v.modelId,color:v.hex,face,placementId,native:[width,height],rect:coords.placements[0].rect,cm:[coords.placements[0].widthCm,coords.placements[0].heightCm],dpi:coords.targetDPI,mirror:coords.mirror,space:coords.frame.space,calibration:geo?.calibrationRevision,mask:geo?.maskRevision,delta:0});
    }
    if(geo)for (const id of ["phone_full_back","phone_lower_badge"])assert.ok(c.targets.some(t=>t.placementId===id),v.id+" "+id);
  }
}
for(const id of ["full_front","left_chest","hat_front_crown","hat_back_arch","phone_full_back","phone_lower_badge"])assert.ok(rows.some(r=>r.placementId===id),id);
fs.writeFileSync(out+"/geometry-"+(live?"live":"fixtures")+".json",JSON.stringify({checkedAt:new Date().toISOString(),rows},null,2));
console.log("PASS",rows.length,"individual vs matching geometry comparisons",live?"read-only Firestore":"isolated fixtures");
