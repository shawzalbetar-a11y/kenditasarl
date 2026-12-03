import {spawn} from 'node:child_process';import fs from 'node:fs';
const mode=process.argv[2]||'dev',label=process.argv[3]||'before';
const env={...process.env,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-kenditasarla-rules',GCLOUD_PROJECT:'demo-kenditasarla-rules',NEXT_PUBLIC_FIREBASE_API_KEY:'fake-api-key',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'localhost',NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:'demo-kenditasarla-rules.appspot.com',NEXT_PUBLIC_FIREBASE_APP_ID:'demo-app',NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'123456',FIRESTORE_EMULATOR_HOST:'127.0.0.1:18080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:19099',NEXT_PUBLIC_FIREBASE_EMULATOR:'1',NEXT_PUBLIC_CHECKOUT_EMULATOR:'1',FIREBASE_SERVICE_ACCOUNT_KEY:'',GOOGLE_APPLICATION_CREDENTIALS:'',CLOUDINARY_URL:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',MOCK_CLOUDINARY:'1',NEXT_TELEMETRY_DISABLED:'1',PHASE09A1_DIST_DIR:`.next-phase09a1-09a2-${mode==='dev'?'dev':label}`};
const args=mode==='build'?['build','--profile']:[mode,'-p',mode==='dev'?(process.env.PHASE09A2_DEV_PORT||'3200'):label==='before'?'3201':'3202','-H','localhost'];
fs.mkdirSync('docs/phase09a2',{recursive:true});const log=fs.createWriteStream(`docs/phase09a2/${mode}-${label}.log`);
const child=spawn(process.execPath,['node_modules/next/dist/bin/next',...args],{env,windowsHide:true});
for(const stream of [child.stdout,child.stderr])stream.on('data',d=>{log.write(d);process.stdout.write(d)});
child.on('exit',code=>{log.end();process.exitCode=code||0});process.on('SIGINT',()=>child.kill());
