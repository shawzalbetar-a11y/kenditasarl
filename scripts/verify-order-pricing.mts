import { createRequire } from 'module';
const req = createRequire('file:///D:/kenditasarl/tests/firestore/package.json');
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
const db = getFirestore(initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'pricing-inspector'));

async function main() {
  console.log('Querying Firestore for order PgJ8xgwhZ8utSEXw87I2...');
  const orderDoc = await db.doc('orders/PgJ8xgwhZ8utSEXw87I2').get();
  if (orderDoc.exists) {
    console.log('=== FOUND ORDER PgJ8xgwhZ8utSEXw87I2 ===');
    console.log(JSON.stringify(orderDoc.data(), null, 2));
    const items = await orderDoc.ref.collection('items').get();
    console.log(`=== ITEMS COUNT: ${items.size} ===`);
    items.forEach(doc => {
      console.log(`--- Item: ${doc.id} ---`);
      console.log(JSON.stringify(doc.data(), null, 2));
    });
  } else {
    console.log('Order PgJ8xgwhZ8utSEXw87I2 not found directly. Listing all orders in collection:');
    const all = await db.collection('orders').get();
    all.forEach(d => {
      console.log(`Order ${d.id}: order_number=${d.data().order_number}, total=${d.data().total_amount || d.data().total}`);
    });
  }
}

main().catch(console.error);
