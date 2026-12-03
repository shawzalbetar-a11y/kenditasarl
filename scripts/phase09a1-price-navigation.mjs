import {createRequire}from'node:module';import fs from'node:fs';
const req=createRequire(new URL('../tests/firestore/package.json',import.meta.url));const{chromium}=req('playwright-core');
const browser=await chromium.launch({channel:'chrome',headless:true});const result=[];const out='docs/phase09a1/price-navigation';fs.mkdirSync(out,{recursive:true});
for(const [label,base]of [['before','http://localhost:3101'],['after','http://localhost:3102']]){
 const page=await browser.newPage({viewport:{width:375,height:812}});await page.route('**/*',async r=>{
  const u=new URL(r.request().url());if(!['localhost','127.0.0.1'].includes(u.hostname))return r.abort();
  if(u.pathname.includes('design-studio')&&u.searchParams.has('_rsc'))await new Promise(r=>setTimeout(r,400));
  return r.continue();
 });
 await page.goto(`${base}/tr/products/phase09a1-mugs?color=white&size=Standard&quantity=3`);const link=page.locator('a[href*="design-studio/phase09a1"]').first();await link.waitFor();await link.click();
 const busy=await page.locator('a[aria-busy="true"]').count()>0;await page.screenshot({path:`${out}/${label}-product-click-feedback.png`});
 await page.waitForURL('**/design-studio/**');await page.locator('canvas.upper-canvas').waitFor({timeout:60000});result.push({name:`${label}-delayed-navigation`,pass:label==='before'||busy,busy,url:page.url(),artificialRscDelayMs:400});await page.close();
}
const page=await browser.newPage({viewport:{width:375,height:812}});await page.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
try{
 await page.goto('http://localhost:3102/tr/design-studio/phase09a1-mugs?color=white');await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
 await page.locator('#mobileNavStickersBtn').click();await page.getByTestId('mobile-mug-graphics-drawer').getByRole('button',{name:'Tümü',exact:true}).first().click();await page.locator('[data-asset-id="phase09a1-crown"]').click();await page.waitForTimeout(700);
 const price=async()=>Number((await page.getByTestId('mobile-sticky-order-bar').innerText()).match(/([\d.]+) ₺/)[1]);const unit=await price();
 await page.locator('#mobileNavMatrixBtn').click();await page.getByTestId('quantity-dialog').locator('input[inputmode="numeric"]').fill('3');await page.getByTestId('quantity-confirm').click();const triple=await price();
 for(let i=0;i<3;i++){await page.locator('#mobileNavMatrixBtn').click();await page.getByTestId('quantity-confirm').click();}
 const repeated=await price();await page.screenshot({path:`${out}/paid-asset-three-items.png`});result.push({name:'paid-fee-not-duplicated',pass:triple===unit*3&&repeated===triple,unit,triple,repeated});
 // Direct-add uses the same parent callback and must preserve the updated matrix before preview.
 await page.locator('#mobileNavMatrixBtn').click();await page.getByTestId('quantity-dialog').locator('input[inputmode="numeric"]').fill('4');await page.getByRole('button',{name:'Tümünü Sepete Ekle',exact:true}).click();await page.waitForTimeout(1000);
 result.push({name:'direct-add-updated-quantity',pass:(await page.getByTestId('mobile-sticky-order-bar').innerText()).includes('4 Adet'),text:await page.locator('body').innerText()});await page.screenshot({path:`${out}/direct-add.png`});
}catch(e){result.push({name:'paid-quantity',pass:false,error:e.message});}
await page.close();await browser.close();fs.writeFileSync(`${out}/results.json`,JSON.stringify(result,null,2));console.log(result.map(({text,...r})=>r));
