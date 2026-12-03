import assert from 'node:assert/strict';import fs from 'node:fs';import{allowLocalSeed}from'../src/lib/server/localSeedGuard';import{isMockStorageEnabled}from'../src/lib/server/mockStorage';
const baseline={NODE_ENV:'development',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-kenditasarla-rules',FIRESTORE_EMULATOR_HOST:'127.0.0.1:18080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:19099',MOCK_STORAGE:'1'};
const rows=[];
for(const[name,patch,url,allowed]of[
 ['local-development',{},'http://localhost:3200/api/seed',true],
 ['production',{NODE_ENV:'production'},'http://localhost:3200/api/seed',false],
 ['non-demo-project',{NEXT_PUBLIC_FIREBASE_PROJECT_ID:'real-project'},'http://localhost:3200/api/seed',false],
 ['missing-emulator',{FIRESTORE_EMULATOR_HOST:''},'http://localhost:3200/api/seed',false],
 ['remote-host',{},'https://example.test/api/seed',false],
 ['remote-emulator',{FIRESTORE_EMULATOR_HOST:'example.test:18080'},'http://localhost:3200/api/seed',false],
]as const){Object.assign(process.env,baseline,patch);const actual=allowLocalSeed(new Request(url));assert.equal(actual,allowed);rows.push({name,pass:true,allowed:actual});}
Object.assign(process.env,baseline,{NODE_ENV:'production'});assert.equal(isMockStorageEnabled(),false);rows.push({name:'production-mock-storage-disabled',pass:true,allowed:false});
for(const route of ['seed','seed-delivery'])for(const method of ['GET','POST']){const r=await fetch(`http://localhost:3202/api/${route}`,{method});assert.equal(r.status,method==='GET'?405:403);rows.push({name:`production-${route}-${method}`,pass:true,status:r.status});}
fs.writeFileSync('docs/phase09a2/guard-tests.json',JSON.stringify(rows,null,2));console.log(`${rows.length} safety checks passed`);
