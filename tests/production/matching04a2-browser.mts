import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";

const deps = createRequire(new URL("../firestore/package.json",import.meta.url));
export async function verifyDraftBrowser({studioSave,detail,ws,products,template}:any) {
  const evidence = "docs/matching04a2";
  fs.mkdirSync(evidence,{recursive:true});
  const stubs:Record<string,string> = {
    "@/lib/firebase": "export const db=null,auth={authStateReady:async()=>{},currentUser:{uid:'buyer',getIdToken:async()=>'buyer'}};",
    "./firebase": "export const db=null;",
    "firebase/auth": "export function onAuthStateChanged(a,cb){cb(a.currentUser);return ()=>{};}",
    "firebase/firestore": "export const collection=(_db,path)=>path,doc=collection,getDocs=async()=>({docs:[],forEach:()=>{}}),getDoc=async()=>({exists:()=>false}),onSnapshot=()=>()=>{};",
    "@/lib/uploadCustomerImage": "export const existingGuestUploadToken=async()=>null,uploadCustomerImage=async()=>{throw Error('Unexpected upload')};",
  };
  const bundle=await deps("esbuild").build({
    stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from "react-dom/client";
      import {NextIntlClientProvider} from "next-intl";
      import Studio from "./src/components/matching/MatchingStudio";
      import ar from "./messages/ar.json";import en from "./messages/en.json";import tr from "./messages/tr.json";
      const q=new URLSearchParams(location.search),lang=location.pathname.split("/")[1];
      createRoot(document.querySelector("main")).render(<NextIntlClientProvider locale={lang} timeZone="UTC" messages={{ar,en,tr}[lang]}>
        <Studio draftId={q.get("draft")||""} slug={q.get("collection")||""}/>
      </NextIntlClientProvider>);`},
    bundle:true,write:false,outfile:"studio.js",platform:"browser",jsx:"automatic",
    define:{"process.env":JSON.stringify({NODE_ENV:"production"})},
    plugins:[{name:"isolated-account",setup(b:any){
      b.onResolve({filter:/.*/},(a:any)=>stubs[a.path]?{path:a.path,namespace:"fixture"}:undefined);
      b.onLoad({filter:/.*/,namespace:"fixture"},(a:any)=>({contents:stubs[a.path]}));
    }}],logLevel:"silent",
  });
  const css=bundle.outputFiles.find((f:any)=>f.path.endsWith(".css")).text;
  const js=bundle.outputFiles.find((f:any)=>f.path.endsWith(".js")).text;
  const browser=await deps("playwright-core").chromium.launch({channel:"chrome"});
  try {
    for(const [lang,width] of [["ar",1100],["tr",360],["en",850]] as const){
      const labels=JSON.parse(fs.readFileSync("messages/"+lang+".json","utf8")).MatchingStudio;
      const page=await browser.newPage({viewport:{width,height:760}});
      page.setDefaultTimeout(12000);
      const pageErrors:string[]=[];
      page.on("pageerror",error=>pageErrors.push(error.message));
      const saves:any[]=[];
      let catalogReads=0;
      const currentProducts=structuredClone(products);
      const shirt=currentProducts.find((p:any)=>p.category==="tshirts").variants[0];
      shirt.price+=5;
      shirt.offerKeys.L="f".repeat(64);
      await page.route("**/*",async(r:any)=>{
        const req=r.request(),url=new URL(req.url());
        if(url.origin!=="https://studio.test")return r.abort();
        if(url.pathname==="/api/matching-collections"){
          if(url.searchParams.has("catalog"))catalogReads++;
          return r.fulfill({json:url.searchParams.has("catalog")?{products:currentProducts,nextCursor:null}:{templates:[template]}});
        }
        if(url.pathname.startsWith("/api/matching-bundles/")){
          const request = new Request(req.url(),{method:req.method(),headers:req.headers(),...(req.method()==="POST"&&{body:req.postData()})});
          const id=url.pathname.split("/").pop();
          if(req.method()==="POST")saves.push(req.postDataJSON());
          const response=req.method()==="POST"?await studioSave.POST(request):await detail.GET(request,{params:{id}});
          return r.fulfill({status:response.status,json:await response.json()});
        }
        if(url.pathname==="/studio.js")return r.fulfill({contentType:"application/javascript",body:js});
        if(url.pathname==="/studio.css")return r.fulfill({contentType:"text/css",body:css});
        return r.fulfill({contentType:"text/html",body:`<html lang="${lang}" dir="${lang==="ar"?"rtl":"ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#fafafa;font-family:Arial,sans-serif}button{font:inherit;cursor:pointer;border:0;background:white}h1,p{margin:0}button:disabled{opacity:.5}</style><link rel="stylesheet" href="/studio.css"><main></main><script src="/studio.js"></script></html>`});
      });
      await page.addInitScript(({ws,key}:any)=>{
        if (!sessionStorage.getItem("seeded")) {
          sessionStorage.setItem(key,JSON.stringify({...ws,revision:0}));
          sessionStorage.setItem("seeded","1");
        }
      },{ws,key:"matching-studio:v2:buyer:set/"+ws.slug});
      const base="https://studio.test/"+lang+"/matching-collections/design-studio";
      await page.goto(base+(lang==="ar"?"?collection="+ws.slug:"?draft="+ws.id));
      const locked=page.locator('section[aria-labelledby="locked-design"]');
      await locked.waitFor();
      assert.equal(saves.length,0,"Opening a locked draft must not submit a save");
      await locked.locator("h1").locator("..").screenshot({path:path.join(evidence,"locked-"+lang+".png")});
      if(lang==="ar"){
        await page.getByRole("button",{name:labels.copyDraft}).click();
        await page.waitForURL((u:URL)=>!!u.searchParams.get("draft")&&u.searchParams.get("draft")!==ws.id);
        await page.getByRole("button",{name:labels.save,exact:true}).waitFor().catch(async (error:Error)=>{
          throw Error(error.message+" Studio: "+(await page.locator("body").innerText()).slice(0,800)+" "+pageErrors.join(", "));
        });
        assert.equal(saves[0].copyFrom,ws.id);
        assert.ok(catalogReads>0);
        await page.getByText(labels.commercialChange,{exact:true}).waitFor();
        await page.getByRole("button",{name:labels.save,exact:true}).click();
        await page.getByText(labels.saved,{exact:true}).waitFor();
        const copiedId=new URL(page.url()).searchParams.get("draft");
        await page.reload();
        await page.getByRole("button",{name:labels.save,exact:true}).waitFor();
        const last=await page.evaluate((key:string)=>JSON.parse(sessionStorage.getItem(key)!),"matching-studio:v2:buyer:set/"+ws.slug);
        assert.equal(last.id,copiedId);
        assert.equal(last.members.length,3);
        assert.equal(last.members[0].pieces[0].offerKey,shirt.offerKeys.L);
      } else {
        await page.getByRole("button",{name:labels.startNewDesign}).click();
        await page.getByRole("button",{name:labels.save,exact:true}).click();
        await page.getByText(labels.saved,{exact:true}).waitFor();
        const fresh=saves.at(-1);
        assert.ok(fresh.id!==ws.id && fresh.revision===0 && !fresh.layers.length && !fresh.members.length);
        await page.reload();
        await page.getByRole("button",{name:labels.save,exact:true}).waitFor();
      }
      if(lang==="en"){
        await page.goto(base+"?draft=editable-legacy");
        await page.getByText(labels.legacy,{exact:true}).waitFor();
        await page.getByRole("button",{name:labels.save,exact:true}).click();
        await page.waitForURL((u:URL)=>!!u.searchParams.get("draft") && u.searchParams.get("draft")!=="editable-legacy");
        await page.getByRole("button",{name:labels.save,exact:true}).waitFor();
      }
      assert.deepEqual(pageErrors,[]);
      await page.close();
    }
  }finally{await browser.close();}
}
