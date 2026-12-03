import { createRequire } from 'module';
const req = createRequire('file:///D:/kenditasarl/tests/firestore/package.json');
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
import { productionPlan } from '../kenditasarl-admin/src/lib/production-plan';
import { assetUrl } from '../kenditasarl-admin/src/lib/production-quality';
import sharp from 'sharp';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
const db = getFirestore(initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'inspector2'));

async function main() {
  const ordersSnap = await db.collection('orders').orderBy('created_at', 'desc').limit(1).get();
  const orderDoc = ordersSnap.docs[0];
  const items = await orderDoc.ref.collection('items').get();
  const item = { id: items.docs[0].id, ...items.docs[0].data() };
  const plan = productionPlan(item);
  for (const p of plan) {
    for (const [idx, o] of p.objects.entries()) {
      if (o.type === 'image') {
        const url = assetUrl(o);
        console.log(`Image [${idx}]: name=${o.name}`);
        console.log(`  o.width=${o.width}, o.height=${o.height}, o.scaleX=${o.scaleX}, o.scaleY=${o.scaleY}`);
        console.log(`  o.cropX=${o.cropX}, o.cropY=${o.cropY}`);
        const res = await fetch(url);
        const buf = Buffer.from(await res.arrayBuffer());
        const meta = await sharp(buf).metadata();
        console.log(`  Actual Source: width=${meta.width}, height=${meta.height}`);
        const exceeds = ((o.cropX ?? 0) + (o.width || 0) > meta.width!) || ((o.cropY ?? 0) + (o.height || 0) > meta.height!);
        console.log(`  Exceeds Source Dimensions? ${exceeds}`);
      }
    }
  }
}
main().catch(console.error);
