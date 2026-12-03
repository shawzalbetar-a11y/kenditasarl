import{chromium,isolate,instrument,save}from'./phase09a2-browser-lib.mjs';
const base='http://localhost:3202',out='docs/phase09a2/texture';const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
for(const width of[375,1440]){const page=await browser.newPage({viewport:{width,height:width===375?812:900}});await isolate(page);await instrument(page);const row={width};try{
 await page.goto(base+'/tr/design-studio/phase09a2-mugs');await page.locator('canvas.upper-canvas').waitFor();
 if(width===375){await page.locator('#mobileNavTextBtn').click();await page.getByTestId('mobile-text-input').fill('TEXTURE CHECK');await page.getByTestId('mobile-text-done-btn').click();}else{await page.getByRole('button',{name:'Metin Ekle',exact:true}).first().click();await page.getByRole('button',{name:'Yeni Metin Ekle',exact:true}).click();await page.locator('textarea:visible').first().fill('TEXTURE CHECK');}
 await page.waitForTimeout(800);row.encodesIn2D=await page.evaluate(()=>window.__qa.encodes.length);row.liveCanvases=await page.getByTestId('mug-3d-canvas').count();
 await page.getByTestId(width===375?'mobile-mug-3d-preview-btn':'mug-3d-preview-btn').click();await page.getByTestId('mug-3d-modal-canvas').waitFor();await page.waitForTimeout(800);
 row.preview=await page.getByTestId('mug-3d-modal-canvas').evaluate(e=>{const ctx=e.getContext('2d'),p=ctx.getImageData(0,0,e.width,e.height).data;let count=0;for(let i=3;i<p.length;i+=4)if(p[i])count++;let f=e[Object.keys(e).find(k=>k.startsWith('__reactFiber'))];while(f){if(f.memoizedProps?.frontDesignUrl)return{pixels:count,textureBytes:f.memoizedProps.frontDesignUrl.length};f=f.return;}return{pixels:count,textureBytes:0}});
 await page.screenshot({path:`${out}/${width}-preview.png`});row.pass=(width===375?row.encodesIn2D===0:row.encodesIn2D>0)&&row.preview.pixels>0&&row.preview.textureBytes>100;
}catch(e){row.error=e.message;row.pass=false;}finally{results.push(row);save(`${out}/results.json`,results);await page.close();}}
await browser.close();console.log(results);
