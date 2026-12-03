import fs from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { CATEGORY_CUSTOMIZATION_DEFAULTS } from '../src/lib/customizationConfig';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:19099';
const db = getFirestore(initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'phase09a2'));
fs.mkdirSync('docs/phase09a2', { recursive: true });
const inventory = await db.collection('products').get();
if (!fs.existsSync('docs/phase09a2/original-local-inventory.json')) {
  fs.writeFileSync('docs/phase09a2/original-local-inventory.json', JSON.stringify(inventory.docs.map(d => ({ id: d.id, ...d.data() })), null, 2));
}
fs.mkdirSync('public/phase09a2-fixtures', { recursive: true });
for (const [category, config] of Object.entries(CATEGORY_CUSTOMIZATION_DEFAULTS)) {
  const id = `phase09a2-${category}`;
  const isApparel = ['tshirts', 'hoodies'].includes(category);
  const image = `/phase09a2-fixtures/${category}.png`;
  await sharp(Buffer.from(`<svg width="1000" height="1000" xmlns="http://www.w3.org/2000/svg"><rect width="1000" height="1000" fill="#f1f5f9"/><rect x="120" y="100" width="760" height="800" rx="80" fill="white" stroke="#94a3b8" stroke-width="8"/></svg>`)).png().toFile(`public${image}`);
  const testConfig = JSON.parse(JSON.stringify(config));
  if (category === 'mugs') {
    delete testConfig.faces.front.printArea.bleed;
    testConfig.faces.mug_full_wrap = { enabled: true, name: 'Wrap', nativeWidth: 1840, nativeHeight: 760, printArea: { id: 'mug_full_wrap', name: 'Wrap', left: 0, top: 0, width: 1840, height: 760, nativeWidth: 1840, nativeHeight: 760, physicalWidthCm: 23, physicalHeightCm: 9.5, targetDPI: 300, printMethod: 'Sublimation' } };
  }
  const faces = Object.keys(config.faces);
  await db.doc(`products/${id}`).set({ name_en: `Test ${category}`, name_tr: `Test ${category}`, name_ar: `اختبار ${category}`, category_id: category, is_active: true, base_price: 120, customization_config: testConfig, base_images: Object.fromEntries(faces.map(f => [f, image])), images: faces.map((f, i) => ({ id: `${i}`, url: image, face: f, type: 'blank', colorHex: '#ffffff' })), created_at: new Date() });
  for (const color of ['white', 'black']) for (const size of isApparel ? ['S', 'M', 'L', 'XL', '2XL'] : ['Standard']) {
    await db.doc(`products/${id}/variants/${color}-${size}`).set({ color, size, stock: 50, price_adjustment: 0 });
  }
}
for (const [id, type, file, price] of [['phase09a2-coffee', 'sticker', 'sticker-coffee', 0], ['phase09a2-art', 'print', 'multicolor-art', 0], ['phase09a2-crown', 'sticker', 'vip-crown', 25]] as const) {
  await db.doc(`design_assets/${id}`).set({ name: id, name_en: id, name_tr: id, name_ar: id, category: type, url: `/images/stickers/${file}.png`, type, price, is_active: true, published: true });
  await db.doc(`asset_categories/${type}`).set({ name: type, order: 1 });
}
console.log('Seeded local fixtures only; original inventory saved.');
process.exit(0);
