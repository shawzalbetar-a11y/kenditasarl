import {createRequire} from 'node:module';import fs from 'node:fs';
const req=createRequire(new URL('../tests/firestore/package.json',import.meta.url));const {chromium}=req('playwright-core');
const base=process.argv[2]||'http://localhost:3101',label=process.argv[3]||'before-parity';const out=`docs/phase09a1/${label}`;fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
for(const type of ['tshirts','hoodies','hats','phone_cases','generic']){
 const page=await browser.newPage({viewport:{width:375,height:812}});page.setDefaultTimeout(3000);await page.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 const row={type,controls:[]};
 try{
  await page.goto(`${base}/tr/design-studio/phase09a1-${type}`,{waitUntil:'domcontentloaded'});await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
  for(const id of ['mobileNavStickersBtn','mobileNavUploadBtn','mobileNavLayersBtn','mobileNavPlacementBtn']){
   await page.locator('#'+id).click();await page.waitForTimeout(200);
   const controls=await page.locator('button:visible,input:visible,[role="button"]:visible').evaluateAll(es=>es.map(e=>({text:e.textContent?.trim(),title:e.title,label:e.getAttribute('aria-label'),id:e.id,test:e.dataset.testid,disabled:e.disabled,rect:JSON.stringify(e.getBoundingClientRect().toJSON())})));
   row.controls.push({parent:id,controls});await page.screenshot({path:`${out}/${type}-${id}.png`});
   if(id!=='mobileNavPlacementBtn')await page.keyboard.press('Escape');
   else {
    const confirm=page.getByRole('button',{name:/Baskı Alanlarını Onayla/});
    row.placementConfirm=await confirm.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{visible:r.y>=0&&r.bottom<=innerHeight,hit:hit===e||e.contains(hit)}});
    await confirm.click();await page.waitForTimeout(150);row.placementConfirm.closed=!await confirm.isVisible();
   }
  }
  await page.locator('#mobileNavTextBtn').click();await page.waitForTimeout(200);
  const placement=page.getByRole('button',{name:/Orta Göğüs|Ön Panel|Ön Baskı|Tam Ön|Tam Arka|Merkez|Center|Tam Kılıf Yüzeyi|Ana Baskı Alanı/}).first();
  if(await placement.isVisible())await placement.click();
  await page.screenshot({path:`${out}/${type}-text.png`});
  row.text=await page.locator('body').innerText();
  row.textControls=await page.locator('button:visible').evaluateAll(es=>es.map(e=>({text:e.textContent,title:e.title,label:e.getAttribute('aria-label')})));
  // Cart button also traverses validation and design confirmation, with no order submission.
  await page.getByTestId('mobile-add-to-cart-btn').click();await page.waitForTimeout(700);
  await page.screenshot({path:`${out}/${type}-cart-preview.png`});
  row.cart=await page.locator('body').innerText();row.cartControls=await page.locator('button:visible').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{text:e.textContent,title:e.title,label:e.getAttribute('aria-label'),hit:hit===e||e.contains(hit)}}));
  const keep=page.getByRole('button',{name:/Mevcut Düzenle Devam Et/});
  if(await keep.isVisible()){await keep.click();await page.waitForTimeout(1200);}
  await page.screenshot({path:`${out}/${type}-confirmation.png`});
  row.confirmation=await page.locator('body').innerText();
  const confirm=page.getByRole('button',{name:/Tasarımı Onayla ve Sepete Ekle/});
  if(await confirm.count()){
   row.confirmHit=await confirm.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{visible:r.y>=0&&r.bottom<=innerHeight,hit:hit===e||e.contains(hit)}});
   if(row.confirmHit.hit){await confirm.click();await page.waitForTimeout(300);row.afterConfirm=await page.locator('body').innerText();}
  }
 }catch(e){row.error=e.message;}finally{results.push(row);fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));await page.close();}
}
await browser.close();console.log(results.map(x=>({type:x.type,error:x.error})));
