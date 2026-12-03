const assert=require("node:assert/strict"), fs=require("node:fs");
const {chromium}=require("../firestore/node_modules/playwright-core");
const root="http://localhost:3000", dir="scratch/matching03a2";
(async()=>{
 fs.mkdirSync(dir,{recursive:true});
 const browser=await chromium.launch({channel:"chrome"});
 try {
  for(const [lang,width,height] of [["ar",1440,980],["en",820,1080],["tr",390,844]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:"reduce"});
   page.setDefaultTimeout(25000);
   const d=require("../../messages/"+lang+".json").MatchingStudio;
   const catalog=await (await page.request.get(root+"/api/matching-collections?catalog=1")).json();
   const p=catalog.products.find(p=>p.category==="phone_cases");
   const v=p.variants.find(v=>v.modelId.includes("iphone_16_pro_")&&v.sizes.Standard>0), t=v.targets.find(t=>t.placementId==="phone_full_back");
   const key="matching-studio:v2:guest:custom";
   const layer={id:"tile",type:"rect",originX:"center",originY:"center",width:820,height:980,left:500,top:500,fill:"#277976",strokeWidth:0};
   const member={id:"one",roleId:"father",roleLabel:"",personalName:"Adam",productId:p.id,variantDocId:v.docId,face:t.face,placementId:t.placementId,size:"Standard",quantity:1,personalization:{mode:"shared"},revision:v.revision,geometryKey:t.geometryKey,geometryFamily:t.geometryFamily};
   const s={version:2,id:"qa-03a2",templateId:null,slug:"",title:"Studio",revision:0,layers:[layer],members:[member,{...member,id:"two",roleId:"mother",personalName:"Mina"}]};
   await page.addInitScript(({key,s})=>{if(location.hostname==="localhost"&&!sessionStorage.getItem(key))sessionStorage.setItem(key,JSON.stringify(s));},{key,s});
   await page.goto(root+"/"+lang+"/matching-collections/design-studio?custom=1",{waitUntil:"domcontentloaded"});
   const button=k=>page.getByRole("button",{name:d[k],exact:true}).first();
   await button("containArt").click();
   const saved=()=>page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),key);
   await page.waitForFunction(key=>!!JSON.parse(sessionStorage.getItem(key)).members[0].fitting,key);
   const contain=(await saved()).members[0].fitting;
   await button("coverArt").click();
   await page.waitForFunction(({key,scale})=>JSON.parse(sessionStorage.getItem(key)).members[0].fitting.scale>scale,{key,scale:contain.scale});
   const cover=(await saved()).members[0].fitting;
   assert.deepEqual((await saved()).layers,[layer]); assert.ok(!(await saved()).members[1].fitting);
   await button("zoomin").click();assert.deepEqual((await saved()).members[0].fitting,cover);await button("fitView").click();
   await page.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.complete&&i.naturalWidth&&i.src.includes("cloudinary")));
   await button("coverArt").evaluate(el=>el.scrollIntoView({block:"center"}));
   assert.ok(await button("coverArt").locator("span").isVisible());
   await page.screenshot({path:dir+"/studio-"+lang+".png"});
   await button("manualArt").click();
   const slider=page.getByRole("slider",{name:d.shiftX});await slider.focus();await slider.press("ArrowRight");
   await page.waitForFunction(({key,x})=>JSON.parse(sessionStorage.getItem(key)).members[0].fitting.x!==x,{key,x:cover.x});
   const manual=(await saved()).members[0].fitting;
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
   await page.reload();await button("review").click();
   await page.getByRole("dialog").waitFor();await page.waitForFunction(()=>!!document.querySelector('dialog img[src^="data:image/png"]'));
   await page.screenshot({path:dir+"/group-"+lang+".png"});assert.deepEqual((await saved()).members[0].fitting,manual);
   console.log("PASS",lang,width,"contain, cover, manual offset, zoom, draft restore, second member unchanged");await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});