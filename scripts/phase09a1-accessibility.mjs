import {createRequire} from 'node:module';import fs from 'node:fs';
const req=createRequire(new URL('../tests/firestore/package.json',import.meta.url));const {chromium}=req('playwright-core');
const base=process.argv[2]||'http://localhost:3102';const out='docs/phase09a1/accessibility';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
for(const locale of ['tr','ar','en'])for(const type of ['mugs','tshirts']){
  const page=await browser.newPage({viewport:{width:360,height:800}});page.setDefaultTimeout(5000);
  await page.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
  try{
    await page.goto(`${base}/${locale}/design-studio/phase09a1-${type}`,{waitUntil:'domcontentloaded'});await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
    await page.locator('#mobileNavMatrixBtn').click();
    const box=page.getByTestId('quantity-dialog');const inputs=box.locator('input[inputmode="numeric"]');
    await inputs.first().fill('3');
    // Add the second available color through its actual button, preserving the first row.
    const white={tr:'Beyaz',ar:'أبيض',en:'White'}[locale];
    await box.getByRole('button',{name:white,exact:true}).first().click();
    await inputs.nth(type==='mugs'?1:5).fill('2');
    const switchButton=box.getByRole('switch');const beforeSync=await inputs.evaluateAll(es=>es.map(e=>e.value));await switchButton.click();
    const afterSync=await inputs.evaluateAll(es=>es.map(e=>e.value));
    const summary=await page.getByTestId('quantity-footer').innerText();
    await inputs.first().focus();
    // Resize the visual viewport as a deterministic keyboard-constrained layout surrogate.
    await page.setViewportSize({width:360,height:380});await page.waitForTimeout(200);
    const apply=page.getByTestId('quantity-confirm');
    const hit=await apply.evaluate(el=>{let r=el.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.bottom<=innerHeight&&r.top>=0&&(e===el||el.contains(e));});
    let trapped=true;for(let n=0;n<18;n++){await page.keyboard.press('Tab');trapped&&=await page.evaluate(()=>document.activeElement?.closest('dialog')!==null);}
    await page.screenshot({path:`${out}/${locale}-${type}-keyboard.png`});
    await apply.click();await page.setViewportSize({width:360,height:800});
    await page.locator('#mobileNavMatrixBtn').click();const retained=await inputs.evaluateAll(es=>es.map(e=>e.value));
    await page.keyboard.press('Escape');
    const unlocked=await page.evaluate(()=>document.body.style.overflow!=='hidden');
    results.push({name:`${locale}-${type}`,pass:hit&&trapped&&unlocked&&JSON.stringify(beforeSync)===JSON.stringify(afterSync)&&JSON.stringify(retained)===JSON.stringify(afterSync),hit,trapped,unlocked,summary,beforeSync,afterSync,retained});
  }catch(e){results.push({name:`${locale}-${type}`,pass:false,error:e.message});}finally{await page.close();}
}
fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));console.log(results);await browser.close();
