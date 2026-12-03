import { createRequire } from 'module';
const req = createRequire('file:///D:/kenditasarl/tests/firestore/package.json');
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
import { productionPlan } from '../kenditasarl-admin/src/lib/production-plan';
import { assetUrl } from '../kenditasarl-admin/src/lib/production-quality';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
const db = getFirestore(initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'inspector'));

async function main() {
  const ordersSnap = await db.collection('orders').orderBy('created_at', 'desc').limit(1).get();
  if (ordersSnap.empty) {
    console.log('No orders found');
    return;
  }
  const orderDoc = ordersSnap.docs[0];
  console.log('Latest Order:', orderDoc.id, orderDoc.data().order_number);
  const items = await orderDoc.ref.collection('items').get();
  const item = { id: items.docs[0].id, ...items.docs[0].data() };
  console.log('Item ID:', item.id);
  const plan = productionPlan(item);
  console.log('Plan faces:', plan.length);
  for (const p of plan) {
    console.log('Face:', p.face, 'Objects:', p.objects.length);
    for (const [idx, o] of p.objects.entries()) {
      console.log(`  Obj [${idx}] type=${o.type} name=${o.name}`);
      console.log(`    src: ${o.src}`);
      console.log(`    originalAssetUrl: ${o.originalAssetUrl}`);
      console.log(`    originalAssetId: ${o.originalAssetId}`);
      if (o.type === 'image') {
        try {
          const url = assetUrl(o);
          console.log(`    RESOLVED assetUrl: ${url}`);
          // Test fetch
          const res = await fetch(url);
          console.log(`    FETCH STATUS: ${res.status} ${res.statusText}`);
        } catch (e: any) {
          console.error(`    RESOLVED assetUrl ERROR:`, e.message);
        }
      }
    }
  }
}
main().catch(console.error);
