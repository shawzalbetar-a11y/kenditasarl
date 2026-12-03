import fs from 'node:fs';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
if(process.env.FIRESTORE_EMULATOR_HOST) throw Error('Real Firebase required');
function loadFirebaseCredential(): Record<string, any> | null {
  const candidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY_PATH,
    "D:\\kenditasarl-secrets\\firebase-adminsdk.json",
    "D:\\kenditasarl-secrets\\kanditasarl-firebase-adminsdk.json",
  ].filter(Boolean) as string[];

  const directEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (directEnv && directEnv.startsWith("{")) {
    return JSON.parse(directEnv);
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    return JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    }
  }
  for (const envPath of [
    "D:\\kenditasarl\\kenditasarl-admin\\.env.local",
    "D:\\kenditasarl\\.env.local",
  ]) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        if (rawLine.startsWith("FIREBASE_SERVICE_ACCOUNT_KEY=")) {
          let raw = rawLine.slice("FIREBASE_SERVICE_ACCOUNT_KEY=".length).trim();
          if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) {
            raw = raw.slice(1, -1);
          }
          if (raw && raw.startsWith("{")) return JSON.parse(raw);
        }
        if (rawLine.startsWith("GOOGLE_APPLICATION_CREDENTIALS=")) {
          let gPath = rawLine.slice("GOOGLE_APPLICATION_CREDENTIALS=".length).trim();
          if ((gPath.startsWith("'") && gPath.endsWith("'")) || (gPath.startsWith('"') && gPath.endsWith('"'))) {
            gPath = gPath.slice(1, -1);
          }
          if (gPath && fs.existsSync(gPath)) {
            return JSON.parse(fs.readFileSync(gPath, "utf8"));
          }
        }
      }
    }
  }
  return null;
}


const svc=loadFirebaseCredential();
if(svc.project_id!=='kanditasarl') throw Error('Unexpected project');
const app=initializeApp({credential:cert(svc)}); const db=getFirestore(app);
const productId='c593db2e-c7db-4f72-8b99-7811b0e0a11c';
const product=db.collection('products').doc(productId);
const result:any={readAt:new Date().toISOString(),projectId:svc.project_id,orders:[],variants:[],product:(await product.get()).data()};
for(const n of ['ORD-1089','ORD-1090','ORD-1091']) {
 const orders=await db.collection('orders').where('order_number','==',n).get();
 for(const o of orders.docs) {
  const items=await o.ref.collection('items').get();
  result.orders.push({number:n,id:o.id,items:items.docs.map(d=>{const v=d.data();return {id:d.id,...Object.fromEntries(Object.entries(v).filter(([k])=>!['shipping_address','customer','email','phone'].includes(k)))};})});
 }
}
for(const v of (await product.collection('variants').get()).docs) {
 const data=v.data(); const cal=data.activeCalibrationRevisionId?await product.collection('calibrations').doc(data.activeCalibrationRevisionId).get():null;
 result.variants.push({id:v.id,...data,calibration:cal?.data()??null});
}
fs.writeFileSync('scratch/case07e3/live.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({orders:result.orders.map((o:any)=>({number:o.number,items:o.items.map((i:any)=>({keys:Object.keys(i),variant:i.variant_doc_id,quantity:i.quantity}))})),variants:result.variants.map((v:any)=>({id:v.id,model:v.modelId,hex:v.hex,stock:v.stock,sizes:v.sizes,revision:v.stock_revision,calibration:!!v.calibration}))},null,2));
await deleteApp(app);


