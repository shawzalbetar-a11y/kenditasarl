import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import {createRequire} from "node:module";
export async function inventoryBrowser(db:any,operations:any,fixture:any) {
  const deps=createRequire(new URL("../firestore/package.json",import.meta.url));
  const pid="qa-hat",base="products/"+pid;
  db.store.set(base,{...fixture,id:pid,is_active:false,linked_ready_designs:[]});
  db.store.set(base+"/variants/white",{...fixture.variants[0],sizes:{Standard:0},stock_revision:1});
  const admin=path.resolve("kenditasarl-admin"), source=path.join(admin,"src");
  const mocks:Record<string,string>={
    "next/navigation":'export const useParams=()=>({id:"qa-hat"}),useRouter=()=>({push:()=>window.didSave=true});',
    "next/link":"export default () => null",
    "firebase/firestore":`export const doc=(_, ...p)=>p.join("/"), collection=doc, serverTimestamp=()=>null;
      export async function getDoc(p){const data=await(await fetch("/fixture/"+p)).json();return {exists:()=>!!data,data:()=>data};}
      export async function getDocsFromServer(p){const docs=await(await fetch("/fixture/"+p)).json();return docs.map(({id,data})=>({id,data:()=>data}));}`,
    "@/lib/firebase":'export const auth={currentUser:{getIdToken:async()=>"admin"}},db={};',
    "./firebase":'export const auth={currentUser:{getIdToken:async()=>"admin"}},db={};',
    "@/lib/cloudinary-upload":"export function uploadToCloudinary(){throw Error('unexpected upload')}",
    "@/components/admin/PhoneCaseConfigPanel":"export const PhoneCaseConfigPanel=()=>null",
    "@/components/admin/PrintAreaEditorModal":"export default ()=>null",
    "./CustomizationSection":"export const CustomizationSection=()=>null",
    "@/components/admin/StructuredImageFacesGrid":"export const StructuredImageFacesGrid=()=>null,APPAREL_SUPPORTED_FACES=[],HAT_SUPPORTED_FACES=[],MUG_SUPPORTED_FACES=[]",
  };
  const code=await deps("esbuild").build({stdin:{resolveDir:admin,contents:`import React from "react";import {createRoot} from "react-dom/client";import Edit from "./src/app/(admin)/products/[id]/edit/page";createRoot(document.querySelector("main")).render(React.createElement(Edit));`},bundle:true,write:false,jsx:"automatic",tsconfig:path.join(admin,"tsconfig.json"),define:{"process.env.NODE_ENV":'"test"'},plugins:[{name:"isolated",setup(b:any){b.onResolve({filter:/.*/},(a:any)=>mocks[a.path]?{path:a.path,namespace:"fixture"}:undefined);b.onLoad({filter:/.*/,namespace:"fixture"},(a:any)=>({contents:mocks[a.path]}));}}]});
  const adminDeps=createRequire(path.join(admin,"package.json"));
  const stylesheet=path.join(source,"app/globals.css");
  const css=await adminDeps("postcss")([adminDeps("@tailwindcss/postcss")({base:admin})]).process(fs.readFileSync(stylesheet,"utf8"),{from:stylesheet});
  const browser=await deps("playwright-core").chromium.launch({channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:1040,height:800}});page.setDefaultTimeout(9000);
    await page.route("**/*",async(r:any)=>{
      const u=new URL(r.request().url());
      if(u.hostname!=="admin.invalid")return r.abort();
      if(u.pathname==="/style.css")return r.fulfill({contentType:"text/css",body:css.css});
      if(u.pathname==="/bundle.js")return r.fulfill({contentType:"application/javascript",body:code.outputFiles[0].text});
      if(u.pathname.startsWith("/fixture/")){
        const key=u.pathname.slice(9);
        const data=key.endsWith("/variants")?(await db.collection(key).get()).docs.map((d:any)=>({id:d.id,data:d.data()})):db.store.get(key)||null;
        return r.fulfill({json:data});
      }
      if(u.pathname==="/api/order-operations"){
        const result=await operations.POST(new Request("http://fixture",{method:"POST",headers:{authorization:"Bearer admin","content-type":"application/json"},body:r.request().postData()}));
        return r.fulfill({status:result.status,json:await result.json()});
      }
      return r.fulfill({contentType:"text/html",body:'<html lang="ar" dir="rtl"><link rel="stylesheet" href="/style.css"><main></main><script src="/bundle.js"></script></html>'});
    });
    page.on("dialog",(d:any)=>d.accept());page.on("pageerror",(e:any)=>console.error(e.message));
    await page.goto("https://admin.invalid/");
    const input=page.locator("input[type=number][required]").filter({visible:true}).last();
    assert.equal(await input.inputValue(),"0");await input.fill("12");
    await page.locator('button[type=submit]').last().click();
    await page.waitForFunction(()=>Boolean((window as any).didSave));assert.equal(db.store.get(base+"/variants/white").sizes.Standard,12);
    await page.reload();assert.equal(await input.inputValue(),"12");
    await page.locator('input[value="Baseball Cap"]').first().fill("QA");
    await page.locator('button[type=submit]').last().click();
    await page.waitForFunction(()=>Boolean((window as any).didSave));
    await page.reload();assert.equal(await input.inputValue(),"12");
    await input.scrollIntoViewIfNeeded();
    fs.mkdirSync("scratch/matching03a2",{recursive:true});
    await page.screenshot({path:"scratch/matching03a2/admin-reopened.png"});
    console.log("PASS isolated actual Admin form save → HTTP catalog transaction → reopen shows 12");
  }finally{await browser.close();}
}
