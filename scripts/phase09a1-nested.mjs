import { createRequire } from 'node:module';
import fs from 'node:fs';
const req=createRequire(new URL('../tests/firestore/package.json',import.meta.url));
const {chromium}=req('playwright-core');
const base=process.argv[2]||'http://localhost:3102';
const label=process.argv[3]||'nested';
const out=`docs/phase09a1/${label}`;fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
const page=await browser.newPage({viewport:{width:375,height:812}});
page.setDefaultTimeout(2500);
await page.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
await page.addInitScript(()=>{
  window.__qaRoots=[];
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>1,onCommitFiberRoot:(_,root)=>{if(!window.__qaRoots.includes(root))window.__qaRoots.push(root)},onCommitFiberUnmount:()=>{}};
  window.__qaCanvas=()=>{
    const visit=f=>{if(!f)return;let h=f.memoizedState;for(let n=0;h&&n<200;n++,h=h.next){if(h.memoizedState?.getObjects&&h.memoizedState?.getActiveObject)return h.memoizedState;}return visit(f.child)||visit(f.sibling)};
    for(const root of window.__qaRoots){const c=visit(root.current);if(c)return c;}
  };
});
async function state(){return page.evaluate(()=>{
  const c=window.__qaCanvas();if(!c)return null;
  const items=c.getObjects().filter(o=>!['background','mockup','guideline'].includes(o.name)&&!o.isSystemObject&&o.excludeFromExport!==true);
  return items.map(o=>({id:o.id,type:o.type,name:o.name,text:o.text,font:o.fontFamily,fontSize:o.fontSize,bold:o.fontWeight,italic:o.fontStyle,underline:o.underline,align:o.textAlign,fill:o.fill,stroke:o.stroke,shadow:o.shadow?true:false,left:o.left,top:o.top,scaleX:o.scaleX,scaleY:o.scaleY,angle:o.angle,flipX:o.flipX,flipY:o.flipY,opacity:o.opacity,locked:o.lockMovementX,visible:o.visible}));
});}
async function record(name,fn){try{const detail=await fn();results.push({name,...detail});}catch(e){results.push({name,pass:false,error:e.message.slice(0,1000),visible:await page.locator('body').innerText()});await snap(`error-${name}`);}fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));}
async function snap(name){await page.screenshot({path:`${out}/${name}.png`});}
async function click(id){const b=page.locator(`[data-testid="${id}"]:visible`).first();await b.click();await page.waitForTimeout(350);}
async function operation(id,expectChange=true){await record(id,async()=>{if(id.startsWith('mobile-controls-')&&!await page.getByTestId('mobile-mug-controls-drawer').isVisible())await click('mobile-open-controls-btn');const before=await state();await click(id);const after=await state();const changed=JSON.stringify(before)!==JSON.stringify(after);return{pass:!!after&&(!expectChange||changed),before,after,changed};});}
await page.goto(`${base}/tr/design-studio/phase09a1-mugs`,{waitUntil:'domcontentloaded',timeout:120000});
await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
await page.waitForTimeout(800);
await record('text-content',async()=>{
  await page.locator('#mobileNavTextBtn').click();
  await page.getByTestId('mobile-text-input').fill('Phase 09A.1');
  await page.waitForTimeout(200);
  const s=await state();await snap('text');return{pass:s?.some(o=>o.text==='Phase 09A.1'),state:s};
});
await record('font-picker',async()=>{
  await click('mobile-text-tab-fonts');
  const cards=page.locator('[data-testid^="mobile-font-family-card-"]');
  const names=await cards.evaluateAll(es=>es.map(e=>e.textContent));
  await cards.last().click();await snap('fonts');return{pass:(await state())?.some(o=>o.font),fonts:names,state:await state()};
});
await record('text-format-tab',async()=>{await click('mobile-text-tab-format');return{pass:await page.getByTestId('mobile-text-bold').isVisible()};});
for(const id of ['mobile-font-size-increase','mobile-font-size-decrease','mobile-text-bold','mobile-text-italic','mobile-text-underline','mobile-text-align-right','mobile-text-align-center','mobile-text-align-left'])await operation(id);
await record('text-color',async()=>{await click('mobile-text-tab-color');const swatch=page.locator('[data-testid^="mobile-text-color-swatch-"]').nth(3);await swatch.click();await snap('text-color');return{pass:true,state:await state()};});
await record('text-effects-tab',async()=>{await click('mobile-text-tab-effects');return{pass:await page.getByTestId('mobile-text-stroke-toggle').isVisible()};});
for(const id of ['mobile-text-stroke-toggle','mobile-text-shadow-toggle'])await operation(id);
await record('text-done',async()=>{const before=await state();await click('mobile-text-done-btn');return{pass:!await page.getByTestId('mobile-mug-text-drawer').isVisible()&&JSON.stringify(before)===JSON.stringify(await state())};});
await record('text-duplicate',async()=>{await page.locator('#mobileNavTextBtn').click();await click('mobile-text-tab-text');const before=await state();await click('mobile-text-duplicate-btn');const after=await state();await click('mobile-text-done-btn');return{pass:after.length>before.length,before,after};});
await record('controls-open',async()=>{await click('mobile-open-controls-btn');return{pass:await page.getByTestId('mobile-mug-controls-drawer').isVisible()};});
for(const id of ['mobile-controls-nudge-up','mobile-controls-nudge-left','mobile-controls-nudge-right','mobile-controls-nudge-down','mobile-controls-center-h','mobile-controls-center-v','mobile-controls-fit-btn','mobile-controls-snap-left','mobile-controls-snap-center','mobile-controls-snap-right','mobile-controls-fill-panorama'])await operation(id);
await record('controls-transform-tab',async()=>{await click('mobile-controls-tab-transform');return{pass:await page.getByTestId('mobile-controls-panel-transform').isVisible()};});
for(const id of ['mobile-controls-rotate-cw-15','mobile-controls-rotate-ccw-15','mobile-controls-rotate-cw-90','mobile-controls-rotate-ccw-90','mobile-controls-flip-h','mobile-controls-flip-v','mobile-controls-scale-up','mobile-controls-scale-down','mobile-controls-duplicate','mobile-controls-lock','mobile-controls-lock'])await operation(id);
await record('guides',async()=>{await click('mobile-controls-tab-guides');for(const id of ['mobile-controls-toggle-safe-zone','mobile-controls-toggle-smart-align','mobile-controls-toggle-grid']){const b=page.getByTestId(id);if(await b.count())await click(id);}await snap('guides');return{pass:true};});
await record('quality',async()=>{await click('mobile-controls-tab-quality');await snap('quality');return{pass:await page.getByTestId('mobile-controls-panel-quality').isVisible()};});
await record('close-controls',async()=>{await click('mobile-controls-drawer-close');return{pass:!await page.getByTestId('mobile-mug-controls-drawer').isVisible()};});
await record('layers-open',async()=>{await page.locator('#mobileNavLayersBtn').click();return{pass:await page.getByTestId('mobile-mug-layers-drawer').isVisible()};});
for(const id of ['mobile-layer-lock-0','mobile-layer-lock-0','mobile-layer-vis-0','mobile-layer-vis-0','mobile-layer-down-0','mobile-layer-up-1','mobile-layer-delete-0'])await operation(id);
await record('layers-close',async()=>{await snap('layers');await click('mobile-layers-drawer-close');return{pass:!await page.getByTestId('mobile-mug-layers-drawer').isVisible()};});
await operation('mobile-mug-undo-btn');await operation('mobile-mug-redo-btn');
await record('placements',async()=>{await page.locator('#mobileNavPlacementBtn').click();const modes=page.locator('[data-testid^="mobile-placement-mode-"]');const ids=await modes.evaluateAll(es=>es.map(e=>e.dataset.testid));for(const id of ids){await click(id);if(!await page.getByTestId('mobile-mug-placement-drawer').isVisible())await page.locator('#mobileNavPlacementBtn').click();}await snap('placements');await click('mobile-placement-drawer-close');return{pass:true,ids,state:await state()};});
await record('preview',async()=>{await click('mobile-mug-3d-preview-btn');await page.waitForTimeout(1500);await snap('preview');const controls=await page.locator('button:visible').evaluateAll(es=>es.map(e=>({text:e.textContent,title:e.title,test:e.dataset.testid})));const close=page.getByRole('button',{name:/Close Preview|Önizlemeyi Kapat|Kapat/}).last();await close.click();return{pass:true,controls,state:await state()};});
await record('upload-options',async()=>{await page.locator('#mobileNavUploadBtn').click();const device=page.getByTestId('mobile-upload-choose-device-btn');const chooser=page.waitForEvent('filechooser');await device.click();const file=await chooser;await file.setFiles('public/images/stickers/multicolor-art.png');await page.waitForTimeout(6500);await snap('upload');const visible=await page.locator('body').innerText();return{pass:await page.getByTestId('mobile-mug-action-deck').isVisible()&&!visible.includes('yüklenemedi'),localPreview:await page.getByTestId('mobile-mug-action-deck').isVisible(),state:await state(),visible};});
await record('remove-failed-upload',async()=>{if(await page.getByTestId('studio-toast').isVisible())await page.getByTestId('studio-toast').locator('div').first().click();if(await page.getByTestId('mobile-action-delete').isVisible())await click('mobile-action-delete');return{pass:true};});
await record('cart-confirmation',async()=>{if(await page.getByTestId('mobile-upload-drawer-close').isVisible())await click('mobile-upload-drawer-close');await click('mobile-add-to-cart-btn');await page.waitForTimeout(1200);await snap('cart-confirmation');return{pass:false,reviewRequired:true,visible:await page.locator('body').innerText(),buttons:await page.locator('button:visible').evaluateAll(es=>es.map(e=>({text:e.textContent,title:e.title,test:e.dataset.testid})))};});
await browser.close();console.log(JSON.stringify({total:results.length,passed:results.filter(r=>r.pass).length,failures:results.filter(r=>!r.pass).map(r=>({name:r.name,error:r.error}))},null,2));
