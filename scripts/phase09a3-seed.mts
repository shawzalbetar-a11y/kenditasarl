import fs from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { CATEGORY_CUSTOMIZATION_DEFAULTS } from '../src/lib/customizationConfig';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:18080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:19099';

const db = getFirestore(initializeApp({ projectId: 'demo-kenditasarla-rules' }, 'phase09a3'));

fs.mkdirSync('docs/phase09a3', { recursive: true });
fs.mkdirSync('public/phase09a3-fixtures', { recursive: true });

for (const [category, config] of Object.entries(CATEGORY_CUSTOMIZATION_DEFAULTS)) {
  const id = `phase09a3-${category}`;
  const isApparel = ['tshirts', 'hoodies'].includes(category);
  const image = `/phase09a3-fixtures/${category}.png`;

  await sharp(Buffer.from(`<svg width="1000" height="1000" xmlns="http://www.w3.org/2000/svg"><rect width="1000" height="1000" fill="#f1f5f9"/><rect x="120" y="100" width="760" height="800" rx="80" fill="white" stroke="#94a3b8" stroke-width="8"/></svg>`)).png().toFile(`public${image}`);

  const testConfig = JSON.parse(JSON.stringify(config));
  if (category === 'mugs') {
    delete testConfig.faces.front.printArea.bleed;
    testConfig.faces.front.printArea.mirrorHorizontal = true;
    testConfig.faces.front.printArea.targetDPI = 300;
    testConfig.faces.front.printArea.printMethod = 'Sublimation';
    testConfig.faces.front.printArea.physicalWidthCm = 23;
    testConfig.faces.front.printArea.physicalHeightCm = 9.5;

    testConfig.faces.mug_full_wrap = {
      enabled: true,
      name: 'Wrap',
      nativeWidth: 1840,
      nativeHeight: 760,
      printArea: {
        id: 'mug_full_wrap',
        name: 'Wrap',
        left: 0,
        top: 0,
        width: 1840,
        height: 760,
        nativeWidth: 1840,
        nativeHeight: 760,
        physicalWidthCm: 23,
        physicalHeightCm: 9.5,
        targetDPI: 300,
        printMethod: 'Sublimation',
        mirrorHorizontal: true,
      }
    };
  }

  const faces = Object.keys(config.faces);
  await db.doc(`products/${id}`).set({
    name_en: `Calibrated Test ${category}`,
    name_tr: `Kalibre Edilmiş Test ${category}`,
    name_ar: `اختبار معاير ${category}`,
    category_id: category,
    is_active: true,
    base_price: 120,
    customization_config: testConfig,
    base_images: Object.fromEntries(faces.map(f => [f, image])),
    images: faces.map((f, i) => ({ id: `${i}`, url: image, face: f, type: 'blank', colorHex: '#ffffff' })),
    created_at: new Date()
  });

  const colors = category === 'mugs' ? ['white'] : ['white', 'black'];
  for (const color of colors) {
    for (const size of isApparel ? ['S', 'M', 'L', 'XL', '2XL'] : ['Standard']) {
      await db.doc(`products/${id}/variants/${color}-${size}`).set({
        color,
        size,
        stock: 50,
        price_adjustment: 0
      });
    }
  }
}

// -------------------------------------------------------------
// Seed 3 Semantic Mug Style Fixtures for Style Parity Verification:
// 1. Standard White Mug (Klasik Beyaz)
// 2. Two-Tone Inner Color Mug (Siyah / Kırmızı İç ve Kulp)
// 3. Magic Heat-Reveal Mug (Sihirli Isıya Duyarlı)
// -------------------------------------------------------------
const mugBaseConfig = {
  garmentType: 'mugs',
  faces: {
    front: {
      enabled: true,
      name: 'Front',
      nativeWidth: 1000,
      nativeHeight: 1000,
      printArea: {
        id: 'front',
        name: 'Front',
        left: 100,
        top: 100,
        width: 800,
        height: 800,
        nativeWidth: 800,
        nativeHeight: 800,
        physicalWidthCm: 23,
        physicalHeightCm: 9.5,
        targetDPI: 300,
        printMethod: 'Sublimation',
        mirrorHorizontal: true
      }
    },
    mug_full_wrap: {
      enabled: true,
      name: 'Wrap',
      nativeWidth: 1840,
      nativeHeight: 760,
      printArea: {
        id: 'mug_full_wrap',
        name: 'Wrap',
        left: 0,
        top: 0,
        width: 1840,
        height: 760,
        nativeWidth: 1840,
        nativeHeight: 760,
        physicalWidthCm: 23,
        physicalHeightCm: 9.5,
        targetDPI: 300,
        printMethod: 'Sublimation',
        mirrorHorizontal: true
      }
    }
  }
};
const mugImg = '/phase09a3-fixtures/mugs.png';

// 1. Standard Mug (Klasik Beyaz Seramik Kupa)
await db.doc('products/phase09a3-mug-standard').set({
  name_tr: 'Klasik Beyaz Seramik Kupa (Standart)',
  name_en: 'Classic White Ceramic Mug (Standard)',
  name_ar: 'كوب سيراميك أبيض كلاسيكي (قياسي)',
  category_id: 'mugs',
  is_active: true,
  base_price: 120,
  mug_meta: { mugStyle: 'standard', supportsFullWrap: true, capacities: ['11oz'] },
  customization_config: { ...mugBaseConfig, mug_meta: { mugStyle: 'standard', supportsFullWrap: true, capacities: ['11oz'] } },
  base_images: { front: mugImg, mug_full_wrap: mugImg },
  images: [{ id: '0', url: mugImg, face: 'front', type: 'blank', colorHex: '#ffffff' }],
  created_at: new Date()
});
await db.doc('products/phase09a3-mug-standard/variants/white-Standard').set({
  color: 'white', size: 'Standard', stock: 50, price_adjustment: 0
});

// 2. Inner Color Mug (Renkli Kulp & İçi Renkli Kupa)
await db.doc('products/phase09a3-mug-inner-color').set({
  name_tr: 'Renkli Kulp ve İçi Renkli Seramik Kupa',
  name_en: 'Two-Tone Colored Handle & Inner Rim Ceramic Mug',
  name_ar: 'كوب سيراميك بمقبض وداخل ملون',
  category_id: 'mugs',
  is_active: true,
  base_price: 135,
  mug_meta: { mugStyle: 'inner_color', supportsFullWrap: true, capacities: ['11oz'] },
  customization_config: { ...mugBaseConfig, mug_meta: { mugStyle: 'inner_color', supportsFullWrap: true, capacities: ['11oz'] } },
  base_images: { front: mugImg, mug_full_wrap: mugImg },
  images: [
    { id: '0', url: mugImg, face: 'front', type: 'blank', colorHex: '#000000' },
    { id: '1', url: mugImg, face: 'front', type: 'blank', colorHex: '#ef4444' }
  ],
  created_at: new Date()
});
await db.doc('products/phase09a3-mug-inner-color/variants/black-Standard').set({
  color: 'black', size: 'Standard', stock: 50, price_adjustment: 0
});
await db.doc('products/phase09a3-mug-inner-color/variants/red-Standard').set({
  color: 'red', size: 'Standard', stock: 50, price_adjustment: 0
});

// 3. Magic Mug (Sihirli Isıya Duyarlı Kupa)
await db.doc('products/phase09a3-mug-magic').set({
  name_tr: 'Sihirli Isıya Duyarlı Seramik Kupa',
  name_en: 'Magic Heat-Reveal Ceramic Mug',
  name_ar: 'كوب سحري حساس للحرارة',
  category_id: 'mugs',
  is_active: true,
  base_price: 160,
  mug_meta: { mugStyle: 'magic', magicRevealCoverColor: '#141414', supportsFullWrap: true, capacities: ['11oz'] },
  customization_config: { ...mugBaseConfig, mug_meta: { mugStyle: 'magic', magicRevealCoverColor: '#141414', supportsFullWrap: true, capacities: ['11oz'] } },
  base_images: { front: mugImg, mug_full_wrap: mugImg },
  images: [{ id: '0', url: mugImg, face: 'front', type: 'blank', colorHex: '#000000' }],
  created_at: new Date()
});
await db.doc('products/phase09a3-mug-magic/variants/black-Standard').set({
  color: 'black', size: 'Standard', stock: 50, price_adjustment: 0
});

// Seed also assets
for (const [id, type, file, price] of [
  ['phase09a3-coffee', 'sticker', 'sticker-coffee', 0],
  ['phase09a3-art', 'print', 'multicolor-art', 0],
  ['phase09a3-crown', 'sticker', 'vip-crown', 25]
] as const) {
  await db.doc(`design_assets/${id}`).set({
    name: id,
    name_en: id,
    name_tr: id,
    name_ar: id,
    category: type,
    url: `http://localhost:3000/api/mock-storage/stickers/${file}.png`,
    type,
    price,
    is_active: true,
    published: true
  });
  await db.doc(`asset_categories/${type}`).set({
    name: type,
    order: 1
  });
}

console.log('Seeded phase09a3 calibrated fixtures successfully!');
process.exit(0);
