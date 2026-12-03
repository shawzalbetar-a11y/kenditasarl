import fs from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const deps = createRequire(
  new URL("../firestore/package.json", import.meta.url),
);
const dir = process.argv.includes("--personal-layers") ? "scratch/matching03a1" : "scratch/matching03a";
const fixtures = JSON.parse(fs.readFileSync(dir + "/converted.json", "utf8"));
const bundle = await deps("esbuild").build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {raster} from "./src/components/matching/ProductPreview";
import {memberArt} from "./src/lib/matchingStudio";
import {productionPlan} from "./kenditasarl-admin/src/lib/production-plan";
import {buildPackage} from "./kenditasarl-admin/src/lib/production-job";
window.compareName=async ({layer,member,cart})=>{
 const item={...cart,id:member.id}, plan=productionPlan(item)[0];
 const {files}=await buildPackage("local-personalization-qa",item);
 const printed=await createImageBitmap(files[0].blob);
 const preview=new Image();preview.src=await raster(memberArt([layer],member),{x:0,y:0,width:plan.objects[0].clipPath.width,height:plan.objects[0].clipPath.height});await preview.decode();
 const canvas=()=>Object.assign(document.createElement("canvas"),{width:printed.width,height:printed.height});
 const ref=canvas(),actual=canvas(),ctx=ref.getContext("2d");
 const sx=ref.width/plan.width,sy=ref.height/plan.height,clip=plan.objects[0].clipPath;
 if(plan.mirror){ctx.translate(ref.width,0);ctx.scale(-1,1)}
 ctx.scale(sx,sy);ctx.translate(-plan.origin.x,-plan.origin.y);ctx.drawImage(preview,clip.left,clip.top,clip.width,clip.height);
 actual.getContext("2d").drawImage(printed,0,0);
 const a=actual.getContext("2d").getImageData(0,0,ref.width,ref.height).data,b=ctx.getImageData(0,0,ref.width,ref.height).data;
 let union=0,intersection=0,pixels=0,colorSum=0,common=0;
 for(let k=0;k<a.length;k+=4){const x=a[k+3]>64,y=b[k+3]>64;if(x||y)union++;if(x&&y)intersection++;if(x)pixels++;
 if(a[k+3]>230&&b[k+3]>230){common++;for(let j=0;j<3;j++)colorSum+=Math.abs(a[k+j]-b[k+j]);}}
 return {pixels,iou:intersection/union,colorError:colorSum/(common*3),preview:preview.src,print:actual.toDataURL()};
};`,
  },
  bundle: true,
  platform: "browser",
  outfile: "render.js",
  write: false,
  loader: { ".module.css": "empty" },
  define: { "process.env": JSON.stringify({ NODE_ENV: "test" }) },
  logLevel: "silent",
});
const browser = await deps("playwright-core").chromium.launch({
  channel: "chrome",
});
try {
  const page = await browser.newPage();
  await page.goto("http://localhost:3000/production-fonts/cairo-LICENSE.txt");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const [i, fixture] of fixtures.entries()) {
    const result = await page.evaluate(
      (f) => (window as any).compareName(f),
      fixture,
    );
    for (const key of ["preview", "print"]) {
      fs.writeFileSync(
        dir + "/" + key + "-" + i + ".png",
        Buffer.from(result[key].split(",")[1], "base64"),
      );
      delete result[key];
    }
    console.log(fixture.member.personalization.values, result);
    assert.ok(
      result.pixels > 500 && result.iou > 0.85 && result.colorError < 2,
    );
  }
} finally {
  await browser.close();
}
