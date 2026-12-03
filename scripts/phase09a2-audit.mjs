import fs from'node:fs';import crypto from'node:crypto';import {execFileSync}from'node:child_process';
const root='docs/phase09a2',hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');const before=JSON.parse(fs.readFileSync(`${root}/baseline-hashes.json`));const changed=[];
for(const[p,h]of Object.entries(before))if(!fs.existsSync(p)||hash(fs.readFileSync(p))!==h)changed.push(p);
const added=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=`${dir}/${e.name}`;if(e.isDirectory())walk(p);else if(!(p in before))added.push(p)}}walk('src');
const scripts=fs.readdirSync('scripts').filter(s=>s.startsWith('phase09a2-')).map(s=>`scripts/${s}`);
const archivePaths=['D:/kenditasarl-rc1-backups/RC1_2026-11-21/store-rc1-source.zip','D:/kenditasarl-rc1-backups/RC1_2026-11-21/admin-rc1-source.zip'];
const archives=archivePaths.filter(p=>fs.existsSync(p)).map(p=>({path:p,sha256:hash(fs.readFileSync(p))}));
const result={changedExisting:changed,newRuntime:added,newTooling:scripts,environmentUnchanged:!changed.includes('.env.local'),rulesUnchanged:!changed.includes('firestore.rules'),messagesUnchanged:!changed.some(p=>p.startsWith('messages/')),priorEvidenceUnchanged:!changed.some(p=>p.startsWith('docs/phase09a1/')),rc1HandoffUnchanged:!changed.some(p=>p.startsWith('docs/mug-mobile-ui-handoff/')),archives};
fs.writeFileSync(`${root}/file-inventory.json`,JSON.stringify(result,null,2));
let diff='';for(const p of changed.filter(p=>p.startsWith('src/')||p==='.gitignore')){try{diff+=execFileSync('git',['diff','--no-index','--',`scratch/phase09a2/before-source/${p}`,p],{encoding:'utf8',stdio:['ignore','pipe','ignore']})}catch(e){diff+=e.stdout||''}}
fs.writeFileSync(`${root}/task-changes.patch`,diff);console.log(result);
