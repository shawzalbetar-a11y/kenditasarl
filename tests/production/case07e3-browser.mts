import React from '../../kenditasarl-admin/node_modules/react';
import {createRoot} from '../../kenditasarl-admin/node_modules/react-dom/client';
import CoordinatesInspectionModal from '../../kenditasarl-admin/src/components/admin/CoordinatesInspectionModal';
import {buildPackage} from '../../kenditasarl-admin/src/lib/production-job';
import {productionPlan} from '../../kenditasarl-admin/src/lib/production-plan';
import JSZip from '../../kenditasarl-admin/node_modules/jszip';
(window as any).case07e3=async(item:any, polygons:any)=>{
 const p=productionPlan(item)[0], before=JSON.stringify(item);
 const result=await buildPackage('isolated-case07e3',item);
 const blob=result.files[0].blob, bitmap=await createImageBitmap(blob);
 const w=bitmap.width,h=bitmap.height,c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d')!;ctx.drawImage(bitmap,0,0);const actual=ctx.getImageData(0,0,w,h).data;
 const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d')!;
 if(p.mirror){m.translate(w,0);m.scale(-1,1);}
 m.scale(w/p.width,h/p.height);m.translate(-p.origin.x,-p.origin.y);
 function trace(points:any[]){m.beginPath();points.forEach((v,i)=>i?m.lineTo(v.x,v.y):m.moveTo(v.x,v.y));m.closePath();m.fill();}
 trace(polygons.outer);m.globalCompositeOperation='destination-out';for(const ex of polygons.exclusions)trace(ex);
 const expected=m.getImageData(0,0,w,h).data;let expectedPixels=0,actualPixels=0,missing=0,unexpected=0,diff=0,maxDeviation=0; const missingSamples:any[]=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4+3,a=actual[i],e=expected[i];if(e===255)expectedPixels++;if(a===255)actualPixels++;diff+=Math.abs(a-e)/255;
  if(a===e)continue;
  let edge=false;for(let dy=-3;dy<=3&&!edge;dy++)for(let dx=-3;dx<=3;dx++){
   const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h){edge=true;break;}
   if(expected[(yy*w+xx)*4+3]!==e){edge=true;break;}
  }
  if(!edge){if(e===255&&a!==255){missing++;if(missingSamples.length<8)missingSamples.push({x,y,a});}if(e===0&&a!==0)unexpected++;}
  if((e===255&&a===0)||(e===0&&a===255))maxDeviation=Math.max(maxDeviation,edge?2:3);
 }
 const archive=await JSZip.loadAsync(await result.zip.arrayBuffer());const manifest=JSON.parse(await archive.file('production-info.json')!.async('string'));
 const pngBase64=btoa(Array.from(new Uint8Array(await blob.arrayBuffer()),b=>String.fromCharCode(b)).join(""));
 const zipBase64=btoa(Array.from(new Uint8Array(await result.zip.arrayBuffer()),b=>String.fromCharCode(b)).join(""));
 return {pngBase64,zipBase64,missingSamples,w,h,expectedPixels,actualPixels,missing,unexpected,alphaDifference:diff,maxAlphaBoundaryDeviationUpperBound:missing||unexpected?null:3,manifest,unchanged:before===JSON.stringify(item)};
};



(window as any).auditCase07e3=(item:any)=>{
  const host=document.createElement('div');document.body.replaceChildren(host);
  createRoot(host).render(React.createElement(CoordinatesInspectionModal,{isOpen:true,onClose:()=>{},designData:item,garmentType:'phone_case',locale:'en'}));
};
