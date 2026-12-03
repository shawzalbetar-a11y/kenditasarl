import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';
const root='docs/phase09a2';fs.mkdirSync(root,{recursive:true});
if(fs.existsSync(`${root}/baseline-hashes.json`))throw Error('Baseline already preserved');
const hashes={};function walk(dir,copy=false){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=`${dir}/${e.name}`;if(e.isDirectory())walk(p,copy);else{hashes[p]=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');if(copy){const target=`scratch/phase09a2/before-source/${p}`;fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(p,target);}}}}
walk('src',true);walk('messages',true);walk('docs/phase09a1');walk('docs/mug-mobile-ui-handoff');
for(const p of ['.env.local','firestore.rules','firebase.json','next.config.mjs','tsconfig.json','.gitignore']){hashes[p]=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');if(p!=='.env.local'){fs.mkdirSync('scratch/phase09a2/before-source',{recursive:true});fs.copyFileSync(p,`scratch/phase09a2/before-source/${p}`);}}
fs.writeFileSync(`${root}/baseline-hashes.json`,JSON.stringify(hashes,null,2));fs.writeFileSync(`${root}/initial-git-status.txt`,execFileSync('git',['status','--short']));console.log({preserved:Object.keys(hashes).length});
