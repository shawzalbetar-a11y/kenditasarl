import{createRequire}from'node:module';import fs from'node:fs';const req=createRequire(new URL('../tests/firestore/package.json',import.meta.url));const{chromium}=req('playwright-core');const browser=await chromium.launch({channel:'chrome',headless:true});const result=[];const out='docs/phase09a1/desktop';fs.mkdirSync(out,{recursive:true});
for(const[label,base]of[['before','http://localhost:3101'],['after','http://localhost:3102']])for(const type of ['mugs','tshirts']){
 const build=label==='before'?'.next-phase09a1-before':'.next-phase09a1-final';
 const loadable=JSON.parse(fs.readFileSync(`${build}/react-loadable-manifest.json`));
 const entry=Object.entries(loadable).find(([k])=>k.includes('FabricCanvas'))[1];
 const fabricFiles=entry.files.filter(f=>new RegExp(`(?:[,\\{])${entry.id}:\\s*(?:function|\\()`).test(fs.readFileSync(`${build}/${f}`,'utf8')));
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(5000);await page.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());const row={label,type};
 try{
  await page.goto(`${base}/tr/products/phase09a1-${type}`);await page.locator('a[href*="design-studio/phase09a1"]').first().waitFor();
  row.productScripts=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('.js')).map(e=>e.name));row.fabricImplementationFiles=fabricFiles;row.fabricLoadedOnProduct=fabricFiles.length?fabricFiles.some(f=>row.productScripts.some(s=>s.endsWith(f))):null;
  await page.goto(`${base}/tr/design-studio/phase09a1-${type}`);await page.locator('canvas.upper-canvas').waitFor({timeout:60000});await page.waitForTimeout(600);await page.screenshot({path:`${out}/${label}-${type}-studio.png`});
  await page.locator('#openGalleryModalBtn').click();await page.waitForTimeout(250);await page.screenshot({path:`${out}/${label}-${type}-gallery.png`});
  const card=page.locator('button').filter({has:page.locator('img[src*="sticker-coffee"]')}).last();await card.click();await page.waitForTimeout(400);
  const choose=page.getByRole('button',{name:/Orta Göğüs/}).last();if(type==='tshirts'&&await choose.isVisible())await choose.click();
  await page.waitForTimeout(600);
  const preview=page.getByTestId(type==='mugs'?'mug-3d-preview-btn':'desktop-preview-btn');await preview.click();await page.waitForTimeout(1200);await page.screenshot({path:`${out}/${label}-${type}-preview.png`});
  row.previewText=await page.locator('body').innerText();row.pass=type==='mugs'?await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().isVisible():await page.getByRole('button',{name:/Tasarımı Düzenlemeye Dön/}).isVisible();
 }catch(e){row.pass=false;row.error=e.message.slice(0,800);}finally{result.push(row);await page.close();}
}
fs.writeFileSync(`${out}/results.json`,JSON.stringify(result,null,2));await browser.close();console.log(result.map(({productScripts,previewText,...r})=>r));
