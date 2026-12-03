import {chromium,isolate,instrument,action,save,state} from './phase09a2-browser-lib.mjs';import fs from 'node:fs';
const base=process.argv[2]||'http://localhost:3201',label=process.argv[3]||'before',rounds=Number(process.argv[4]||3);const out=`docs/phase09a2/${label}`;
save(`${out}/run-config.json`,{base,label,rounds,cpu:[1,4],network:'local unthrottled',profiling:!label.includes('dev')});
const browser=await chromium.launch({channel:'chrome',headless:true});const rows=process.env.QA_CONFIG&&fs.existsSync(`${out}/interactions.json`)?JSON.parse(fs.readFileSync(`${out}/interactions.json`)).filter(r=>r.config!==process.env.QA_CONFIG):[];
const configs=[{name:'desktop',width:1440,height:900,cpu:1},{name:'mobile-cpu4',width:375,height:812,cpu:4}].filter(c=>!process.env.QA_CONFIG||c.name===process.env.QA_CONFIG);
for(const config of configs)for(let round=0;round<rounds;round++){
 const context=await browser.newContext({viewport:config});const page=await context.newPage();page.setDefaultTimeout(12000);await isolate(page);await instrument(page,!label.includes('dev'));
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
 const row={config:config.name,round,actions:[],errors:[]};page.on('pageerror',e=>row.errors.push(e.message));const requests=[];page.on('request',r=>{if(r.url().includes('18080'))requests.push({url:r.url(),method:r.method(),body:r.postData()})});
 try{
  await page.goto(`${base}/tr/design-studio/phase09a2-mugs`,{waitUntil:'domcontentloaded'});
  await page.locator('canvas.upper-canvas').waitFor({timeout:90000});
  const mobile=config.width<1024;
  if(!mobile)await page.getByRole('button',{name:'Metin Ekle',exact:true}).first().click();
  row.actions.push(await action(page,'canvas-ready-first-text',()=>!!window.__qaCanvas()?.getObjects().find(o=>o.type==='i-text'),()=>mobile?page.locator('#mobileNavTextBtn').click():page.getByRole('button',{name:/Yeni Metin Ekle/}).click()));
  row.ready=await page.evaluate(()=>({time:performance.now(),...window.__qa.marks}));
  if(mobile){row.actions.push(await action(page,'text-edit',()=>window.__qaCanvas()?.getActiveObject()?.text==='Performance 09A.2',()=>page.getByTestId('mobile-text-input').fill('Performance 09A.2')));await page.getByTestId('mobile-text-done-btn').click();}
  else {row.actions.push(await action(page,'text-edit',()=>window.__qaCanvas()?.getActiveObject()?.text==='Performance 09A.2',()=>page.locator('textarea:visible').first().fill('Performance 09A.2')));await page.keyboard.press('Escape');}
  await page.waitForTimeout(300);
  // Deselect and select the existing object through the actual canvas pointer handler.
  const points=await page.evaluate(()=>{const c=window.__qaCanvas(),o=c.getObjects().find(o=>o.type==='i-text'),r=c.upperCanvasEl.getBoundingClientRect(),p=o.getCenterPoint(),v=c.viewportTransform;return{center:{x:r.x+(p.x*v[0]+v[4])*r.width/c.width,y:r.y+(p.y*v[3]+v[5])*r.height/c.height},blank:{x:r.x+3,y:r.y+3}}});
  await page.mouse.click(points.blank.x,points.blank.y);
  row.selectionSetup=await page.evaluate(()=>{const c=window.__qaCanvas();const wasSelected=!!c.getActiveObject();if(wasSelected){c.discardActiveObject();c.requestRenderAll();}return{wasSelected,cleared:!c.getActiveObject()}});
  row.actions.push(await action(page,'first-object-selection',()=>!!window.__qaCanvas()?.getActiveObject(),()=>page.mouse.click(points.center.x,points.center.y)));
  if(mobile){row.actions.push(await action(page,'controls-drawer',()=>!!document.querySelector('[data-testid="mobile-mug-controls-drawer"]'),()=>page.getByTestId('mobile-open-controls-btn').click()));await page.keyboard.press('Escape');}
  row.actions.push(await action(page,'graphics-drawer',()=>!!document.querySelector('[data-testid="mobile-mug-graphics-drawer"]')||!!document.querySelector('#openGalleryModalBtn')?.offsetParent,()=>mobile?page.locator('#mobileNavStickersBtn').click():page.getByRole('button',{name:'Grafikler',exact:true}).first().click()));
  if(mobile)await page.getByTestId('mobile-mug-graphics-drawer').getByRole('button',{name:'Tümü',exact:true}).first().click();
  else await page.locator('#openGalleryModalBtn').click();
  const card=page.locator('button').filter({has:page.locator('img[src*="sticker-coffee"]')}).last();await card.waitFor();
  row.actions.push(await action(page,'image-insertion',()=>!!window.__qaCanvas()?.getObjects().find(o=>o.type==='image'&&o.selectable!==false),()=>card.click()));
  row.actions.push(await action(page,'preview-open',()=>!!document.querySelector('[data-testid="mug-3d-preview-modal"]'),()=>page.getByTestId(mobile?'mobile-mug-3d-preview-btn':'mug-3d-preview-btn').click()));
  await page.locator('[data-testid="mug-3d-modal-close"]:visible').first().click();
  row.actions.push(await action(page,'cart-initiation',()=>!!document.querySelector('[data-testid="mug-3d-preview-modal"]')||!!document.querySelector('dialog'),()=>mobile?page.getByTestId('mobile-add-to-cart-btn').click():page.getByRole('button',{name:/^Sepete Ekle/}).first().click()));
  row.objects=await state(page);row.pass=true;await page.screenshot({path:`${out}/${config.name}-${round}.png`});
 }catch(e){row.error=e.message;row.pass=false;}
 finally{row.browser=await page.evaluate(()=>{const{roots,...qa}=window.__qa;return{qa,paint:performance.getEntriesByType('paint').map(e=>e.toJSON()),navigation:performance.getEntriesByType('navigation').map(e=>e.toJSON()),resources:performance.getEntriesByType('resource').map(e=>({name:e.name,duration:e.duration,bytes:e.encodedBodySize,initiator:e.initiatorType}))}}).catch(()=>null);row.firebase=requests;const{profile}=await cdp.send('Profiler.stop');save(`${out}/profile-${config.name}-${round}.json`,profile);rows.push(row);save(`${out}/interactions.json`,rows);await context.close();console.log({config:config.name,round,pass:row.pass,error:row.error,actions:row.actions});}
}
await browser.close();
