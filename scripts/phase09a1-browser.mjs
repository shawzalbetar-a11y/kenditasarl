import { createRequire } from 'node:module';
import fs from 'node:fs';
const req = createRequire(new URL('../tests/firestore/package.json', import.meta.url));
const { chromium } = req('playwright-core');
const label = process.argv[2] || 'before';
const base = process.argv[3] || 'http://localhost:3101';
const out = `docs/phase09a1/${label}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const result = { label, base, timestamp: new Date().toISOString(), tests: [], performance: [], externalBlocked: [] };
async function makePage(viewport = { width: 375, height: 812 }) {
  const context = await browser.newContext({ viewport });
  await context.route('**/*', route => {
    const host = new URL(route.request().url()).hostname;
    if (['localhost','127.0.0.1'].includes(host)) return route.continue();
    result.externalBlocked.push(host); return route.abort();
  });
  await context.addInitScript(measureReact => {
    window.__qaCommits = measureReact ? 0 : null; window.__qaLongTasks = [];
    if(measureReact) window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberRoot: () => window.__qaCommits++, onCommitFiberUnmount: () => {} };
    new PerformanceObserver(list => window.__qaLongTasks.push(...list.getEntries().map(e=>({duration:e.duration,start:e.startTime})))).observe({type:'longtask',buffered:true});
  }, !base.includes(':3100'));
  return context.newPage();
}
async function studio(page, type) {
  await page.goto(`${base}/tr/design-studio/phase09a1-${type}`, { waitUntil:'domcontentloaded', timeout:120000 });
  await page.locator('canvas.upper-canvas').waitFor({state:'visible',timeout:60000});
  await page.waitForTimeout(700);
}
async function hit(locator) {
  return locator.evaluate(el => { const r = el.getBoundingClientRect(); const x=r.x+r.width/2,y=r.y+r.height/2; const top=document.elementFromPoint(x,y); return { rect:{x:r.x,y:r.y,width:r.width,height:r.height}, inViewport:r.y>=0 && r.bottom<=innerHeight && r.x>=0 && r.right<=innerWidth, hit:el===top || el.contains(top), coveredBy:top?.outerHTML.slice(0,350) }; });
}
async function check(name, fn) { try { const data = await fn(); result.tests.push({name,...data}); } catch(e) { result.tests.push({name,pass:false,error:e.message.slice(0,1300)}); } fs.writeFileSync(`${out}/results.json`,JSON.stringify(result,null,2)); }
for (const type of ['performance','gallery'].includes(process.env.QA_ONLY) ? [] : ['mugs','tshirts','hoodies','hats','phone_cases','generic']) {
  for (const viewport of [{width:375,height:812},{width:430,height:932},{width:360,height:800},{width:812,height:375},{width:1440,height:900}]) {
    await check(`quantity-${type}-${viewport.width}`, async () => {
      const page=await makePage(viewport);
      try {
        await studio(page,type);
        if(viewport.width<1024) await page.locator('#mobileNavMatrixBtn').click();
        else await page.locator('header button').filter({has:page.locator('svg.lucide-layers')}).click();
        const apply=page.getByRole('button',{name:'Seçimi Uygula',exact:true});
        await apply.waitFor(); await page.waitForTimeout(250);
        const before=await hit(apply);
        await page.screenshot({path:`${out}/quantity-${type}-${viewport.width}.png`});
        const inputs=page.locator('input[inputmode="numeric"]:visible');
        await inputs.first().fill('3');
        if(type==='tshirts'||type==='hoodies') await inputs.nth(1).fill('2');
        const count=await inputs.count();
        const total=await page.locator('[data-testid="quantity-footer"]').count() ? await page.locator('[data-testid="quantity-footer"]').innerText() : await apply.locator('..').locator('..').innerText();
        let applied=false, retained=false;
        if(before.hit && before.inViewport) {
          await apply.click({timeout:3000}); applied=await apply.count()===0;
          if(viewport.width<1024) await page.locator('#mobileNavMatrixBtn').click();
          else await page.locator('header button').filter({has:page.locator('svg.lucide-layers')}).click();
          retained=(await inputs.first().inputValue())==='3' && (!(type==='tshirts'||type==='hoodies') || await inputs.nth(1).inputValue()==='2');
        }
        return {pass:before.hit&&before.inViewport&&applied&&retained, before, applied, retained, count,total};
      } finally { await page.context().close(); }
    });
  }
}
for(const category of process.env.QA_ONLY === 'performance' ? [] : ['print','sticker']) await check(`gallery-${category}`,async()=>{
  const page=await makePage();
  try {
    await studio(page,'mugs');
    await page.locator('#mobileNavStickersBtn').click();
    const drawer=page.getByTestId('mobile-mug-graphics-drawer');
    await drawer.getByRole('button',{name:'Tümü',exact:true}).first().click();
    const title=page.getByText('Galerimizden Seç',{exact:true});
    await page.waitForTimeout(500);
    const card=page.locator(`[data-asset-id="phase09a1-${category==='print'?'art':'coffee'}"]`);
    let target=card;
    if(!await card.count()) target=page.locator('button').filter({has:page.locator(`img[src*="${category==='print'?'multicolor-art':'sticker-coffee'}"]`)}).last();
    const state=await hit(target);
    await page.screenshot({path:`${out}/gallery-${category}.png`});
    let inserted=false, escapedToParent=false;
    if(state.hit) {
      await page.keyboard.press('Escape');
      escapedToParent=await drawer.isVisible();
      await drawer.getByRole('button',{name:'Tümü',exact:true}).first().click();
      await target.click();
      await page.waitForTimeout(800);
      inserted=await page.getByTestId('mobile-mug-action-deck').isVisible();
    }
    return {pass:state.hit&&inserted&&escapedToParent,state,inserted,escapedToParent};
  }finally{await page.context().close();}
});
const routes=['gallery','ui'].includes(process.env.QA_ONLY) ? [] : ['/tr','/tr/products','/tr/products/phase09a1-mugs','/tr/design-studio/phase09a1-mugs','/tr/design-studio','/tr/cart','/tr/checkout'];
for (const route of routes) for(let run=0;run<3;run++) await check(`performance-${route}-${run}`,async()=>{
  const page=await makePage();const requests=[];
  page.on('request',r=>requests.push({url:r.url(),body:r.postData()?.slice(0,10000)}));
  const start=Date.now();
  await page.goto(base+route,{waitUntil:'domcontentloaded',timeout:120000});
  if(route.includes('design-studio/')) await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
  else if(route.endsWith('design-studio')) await page.getByText('Test tshirts',{exact:true}).first().waitFor({timeout:30000});
  else if(route.includes('/products/')) await page.locator('a[href*="/design-studio/phase09a1"]').first().waitFor({timeout:30000});
  else await page.locator('main').waitFor();
  const contentMs=Date.now()-start;
  await page.waitForTimeout(1000);
  const metrics=await page.evaluate(()=>({nav:performance.getEntriesByType('navigation')[0]?.toJSON(),paint:performance.getEntriesByType('paint').map(e=>e.toJSON()),js:performance.getEntriesByType('resource').filter(e=>e.name.includes('.js')).reduce((s,e)=>s+e.encodedBodySize,0),commits:window.__qaCommits,longTasks:window.__qaLongTasks,resources:performance.getEntriesByType('resource').length}));
  const firebaseRequests=requests.filter(r=>r.url.includes(':18080/'));
  const metric={route,run,contentMs,...metrics,firebaseRequests:firebaseRequests.length,firebaseTargets:firebaseRequests.flatMap(r=>{try{return [...(r.body||'').matchAll(/products[^"&\\]*/g)].map(m=>m[0])}catch{return[]}})};
  result.performance.push(metric);
  if(run===0)await page.screenshot({path:`${out}/page-${route.replaceAll('/','_')}.png`});
  if(route.includes('/products/')) {
    const link=page.locator('a[href*="/design-studio/phase09a1"]').first();
    await link.scrollIntoViewIfNeeded();
    const click=Date.now();await link.click();
    const immediate=await page.locator('[aria-busy="true"]').count();
    await page.waitForURL('**/design-studio/**',{timeout:60000});const urlMs=Date.now()-click;
    await page.locator('canvas.upper-canvas').waitFor({timeout:60000});
    result.tests.push({name:`single-click-${run}`,pass:true,url:page.url(),urlMs,canvasMs:Date.now()-click,immediateFeedback:immediate>0});
    if(run===0)await page.screenshot({path:`${out}/product-design-click.png`});
  }
  await page.context().close();return{pass:true};
});
fs.writeFileSync(`${out}/results.json`,JSON.stringify(result,null,2));
console.log(JSON.stringify({tests:result.tests.length,passed:result.tests.filter(t=>t.pass).length,failed:result.tests.filter(t=>!t.pass).map(t=>({name:t.name,error:t.error}))},null,2));
await browser.close();

