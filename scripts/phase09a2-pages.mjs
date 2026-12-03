import {chromium,isolate,instrument,save} from './phase09a2-browser-lib.mjs';import fs from 'node:fs';
const base=process.argv[2],label=process.argv[3],out=`docs/phase09a2/${label}`;const browser=await chromium.launch({channel:'chrome',headless:true});const rows=process.env.QA_PAGE&&fs.existsSync(`${out}/pages.json`)?JSON.parse(fs.readFileSync(`${out}/pages.json`)).filter(r=>r.path!==process.env.QA_PAGE):[];
const paths=process.env.QA_PAGE?[process.env.QA_PAGE]:['/tr','/tr/products','/tr/products/phase09a2-mugs','/tr/design-studio/phase09a2-mugs','/tr/design-studio','/tr/cart','/tr/checkout'];
for(const cpu of [1,4])for(let round=0;round<3;round++)for(const path of paths){
 const context=await browser.newContext({viewport:cpu===1?{width:1440,height:900}:{width:375,height:812}});const page=await context.newPage();await isolate(page);await instrument(page,!label.includes('dev'));const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});const row={path,cpu,round};let firebase=0;page.on('request',r=>{if(r.url().includes('18080'))firebase++});
 try{await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:90000});
 if(path.includes('design-studio/'))await page.locator('canvas.upper-canvas').waitFor({timeout:90000});
 else if(path.includes('/products/'))await page.locator('a[href*="design-studio/phase09a2"]').first().waitFor();
 else if(path==='/tr/design-studio')await page.getByText('Test tshirts',{exact:true}).first().waitFor({timeout:15000});
 else await page.locator('main').waitFor();
 row.contentMs=await page.evaluate(()=>performance.now());await page.waitForTimeout(400);
 row.metrics=await page.evaluate(()=>({paint:performance.getEntriesByType('paint').map(e=>e.toJSON()),navigation:performance.getEntriesByType('navigation').map(e=>e.toJSON()),longTasks:window.__qa.longTasks,commits:window.__qa.commits,resources:performance.getEntriesByType('resource').map(e=>({name:e.name,start:e.startTime,duration:e.duration,bytes:e.encodedBodySize,type:e.initiatorType}))}));row.firebaseRequests=firebase;row.pass=true;
 }catch(e){row.error=e.message;row.pass=false;}finally{rows.push(row);save(`${out}/pages.json`,rows);await context.close();console.log({label,path,cpu,round,ms:Math.round(row.contentMs||0),pass:row.pass});}
}
await browser.close();
