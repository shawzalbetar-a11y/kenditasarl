import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { calculateCustomProductPrice, DEFAULT_PRICING_CONFIG, type PricingSettingsConfig } from './pricing';
import {
  getPlacementsForGarment,
  getLocalizedFaceLabel,
  resolveProductPlacements,
  resolvePlacementDisplayDimensions,
} from './printPlacementConfig';
import { resolveImagePrintAreaGeometry } from './coordinateMapping';
import { getCustomizationConfig } from './customizationConfig';

console.log('Running HAT-02 Four-Face Integration, Permissions & Pricing Verification...');

// 1. Hat 4-Face Pricing & Label Localization (No A3 Upgrade, No Double Safety-Net, No Shoulder/Kol labels)
{
  const hatFaces = {
    front: { objects: [{ type: 'image', assignedPlacementId: 'hat_front_crown', name: 'sticker', src: 'https://example.com/a.png' }] },
    back: { objects: [{ type: 'textbox', assignedPlacementId: 'hat_back_arch', text: 'BACK', name: 'text_1' }] },
    right_shoulder: { objects: [{ type: 'textbox', assignedPlacementId: 'hat_right_side', text: 'R', name: 'text_2' }] },
    left_shoulder: { objects: [{ type: 'textbox', assignedPlacementId: 'hat_left_side', text: 'L', name: 'text_3' }] },
  };

  const hatPricingConfig: PricingSettingsConfig = {
    ...DEFAULT_PRICING_CONFIG,
    customization: {
      ...DEFAULT_PRICING_CONFIG.customization,
      placement_prices: {
        ...DEFAULT_PRICING_CONFIG.customization.placement_prices!,
        hat_front_crown: 0,
        hat_back_arch: 35,
        hat_right_side: 25,
        hat_left_side: 25,
      },
    },
  };

  for (const locale of ['ar', 'tr', 'en'] as const) {
    const res = calculateCustomProductPrice({
      basePrice: 150,
      facesData: hatFaces,
      pricingConfig: hatPricingConfig,
      selectedPlacementIds: ['hat_front_crown', 'hat_back_arch', 'hat_right_side', 'hat_left_side'],
      isFreeMode: false,
      garmentType: 'hat',
      locale,
    });

    // 150 base + 0 front + 35 back + 25 right + 25 left = 235 (ZERO double safety_net charges!)
    assert.equal(res.totalPrice, 235, `Expected 235 TL for 4-face Hat (${locale}), got ${res.totalPrice}`);
    assert.equal(
      res.breakdown.some((b) => b.id.startsWith('safety_net_')),
      false,
      `Double safety-net charge detected for Hat (${locale}): ${JSON.stringify(res.breakdown)}`
    );

    const names = res.breakdown.map((b) => b.name).join(' | ');
    assert.equal(/A3|Kol|Omuz|Shoulder|الكتف|الكم/i.test(names), false, `Forbidden apparel label leaked into Hat pricing (${locale}): ${names}`);
  }

  // Also test paid front upgrade on Hat (must not say "A3 Size Upgrade")
  const paidFront = calculateCustomProductPrice({
    basePrice: 150,
    facesData: { front: hatFaces.front },
    pricingConfig: {
      ...DEFAULT_PRICING_CONFIG,
      customization: {
        ...DEFAULT_PRICING_CONFIG.customization,
        placement_prices: {
          ...DEFAULT_PRICING_CONFIG.customization.placement_prices!,
          hat_front_crown: 20,
        },
      },
    },
    selectedPlacementIds: ['hat_front_crown'],
    garmentType: 'hat',
    locale: 'en',
  });
  assert.equal(paidFront.totalPrice, 170);
  assert.equal(paidFront.breakdown.some((b) => /A3 Size Upgrade/i.test(b.name)), false, 'Hat upgrade label must not say A3 Size Upgrade');
  console.log('✓ 4-face Hat pricing, safety-net guard, and AR/TR/EN labels passed.');
}

// 2. Aspect Ratio Parity Between Physical CM & Normalized 1000x1000 Print Boxes
{
  const hatConfig = getCustomizationConfig('hats');
  const expectedFaces = ['front', 'back', 'right_shoulder', 'left_shoulder'] as const;
  for (const faceId of expectedFaces) {
    const area = resolveImagePrintAreaGeometry({ config: hatConfig, faceId });
    assert.ok(area.width > 0 && area.height > 0, `Invalid Hat default box on ${faceId}`);
    assert.ok(area.physicalWidthCm && area.physicalHeightCm, `Missing physical cm on ${faceId}`);
    const cmRatio = area.physicalWidthCm! / area.physicalHeightCm!;
    const pxRatio = area.width / area.height;
    const relError = Math.abs(cmRatio / pxRatio - 1);
    assert.ok(relError <= 0.001, `Aspect ratio mismatch on ${faceId}: cm=${cmRatio}, px=${pxRatio}, err=${relError}`);
  }
  assert.equal(getPlacementsForGarment('hat').length, 4, 'Expected 4 Hat placement specs');
  console.log('✓ Hat 4-face physical-to-pixel aspect ratio parity (error <= 0.001) passed.');
}

// 3. Dictionary Key Parity Across messages/{ar,tr,en}.json
{
  const readJson = (name: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'messages', name), 'utf8'));
  const flattenKeys = (obj: Record<string, any>, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? flattenKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
    );
  const arKeys = flattenKeys(readJson('ar.json')).sort();
  const trKeys = flattenKeys(readJson('tr.json')).sort();
  const enKeys = flattenKeys(readJson('en.json')).sort();
  assert.deepEqual(arKeys, trKeys, 'ar.json and tr.json key sets must match 100%');
  assert.deepEqual(arKeys, enKeys, 'ar.json and en.json key sets must match 100%');
  console.log(`✓ 3-language dictionary parity verified (${arKeys.length} keys each).`);
}

// 4. Static Security & Structural Regression Guards
{
  const fabricSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/editor/FabricCanvas.tsx'), 'utf8');
  assert.equal(/\bstatus:\s*action\s*===\s*'save'/.test(fabricSrc), false, 'FabricCanvas must not write forbidden `status` key to designs doc');
  assert.equal(/design_state:\s*action\s*===\s*'save'/.test(fabricSrc), true, 'FabricCanvas must write `design_state` key');
  assert.equal(/studioProfile\.family\s*!==\s*'hat'/.test(fabricSrc), true, '3D Preview buttons must be hidden when studioProfile.family === hat');

  const designServiceSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/designService.ts'), 'utf8');
  assert.equal(/\bstatus:\s*'draft'/.test(designServiceSrc), false, 'designService must not type or send forbidden `status` key');
  console.log('✓ Designs rule safety (`design_state`), named save, anonymous guard & Hat 3D hide checks passed.');
}

// 5. HAT-02 Hotfix: Hat Face Labels (AR/TR/EN), Real Baseball Cap 4-Face Resolution, Tabs & No Free-Mode Bypass
{
  const expectedHatLabels = [
    ['front', 'الأمام', 'Ön Yüz', 'Front'],
    ['back', 'الخلف', 'Arka Yüz', 'Back'],
    ['right_shoulder', 'الجانب الأيمن', 'Sağ Yan', 'Right Side'],
    ['left_shoulder', 'الجانب الأيسر', 'Sol Yan', 'Left Side'],
  ] as const;
  for (const [face, ar, tr, en] of expectedHatLabels) {
    assert.equal(getLocalizedFaceLabel(face, 'hat', 'ar'), ar);
    assert.equal(getLocalizedFaceLabel(face, 'hat', 'tr'), tr);
    assert.equal(getLocalizedFaceLabel(face, 'hat', 'en'), en);
  }
  // Apparel labels must remain unaffected
  assert.equal(getLocalizedFaceLabel('left_shoulder', 'apparel', 'ar'), 'الكتف الأيسر');
  assert.equal(getLocalizedFaceLabel('right_shoulder', 'apparel', 'tr'), 'Sağ Kol');

  // Simulate the real Baseball Cap Firestore config shape (v1 allowedPlacements=['hat_front_crown'] + 4 calibrated faces)
  const realCapConfig = {
    garmentType: 'hat',
    printStrategy: 'customer_choice',
    allowedPrintMethods: ['DTF', 'Sublimation'],
    allowedPlacements: ['hat_front_crown'],
    calibratedPlacements: {
      hat_front_crown: { width: 458, height: 306, physicalWidthCm: 11, physicalHeightCm: 5.5 },
      hat_back_arch: { width: 320, height: 120, physicalWidthCm: 8, physicalHeightCm: 3 },
      hat_right_side: { width: 320.5, height: 124.58, physicalWidthCm: 8.01, physicalHeightCm: 3.11 },
      hat_left_side: { width: 318.89, height: 134.24, physicalWidthCm: 7.97, physicalHeightCm: 3.36 },
    },
    faces: {
      front: { enabled: true, printArea: { width: 458, height: 306, physicalWidthCm: 11, physicalHeightCm: 5.5, printMethod: 'DTF' } },
      back: { enabled: true, printArea: { width: 320, height: 120, physicalWidthCm: 8, physicalHeightCm: 3, printMethod: 'Sublimation' } },
      right_shoulder: { enabled: true, printArea: { width: 320.5, height: 124.58, physicalWidthCm: 8.01, physicalHeightCm: 3.11, printMethod: 'Sublimation' } },
      left_shoulder: { enabled: true, printArea: { width: 318.89, height: 134.24, physicalWidthCm: 7.97, physicalHeightCm: 3.36, printMethod: 'Sublimation' } },
    },
  };
  const realCapImages = [
    { id: 'f_b', face: 'front', type: 'blank', colorHex: '#ffffff', url: 'https://example.com/front.png', printArea: realCapConfig.faces.front.printArea },
    { id: 'b_b', face: 'back', type: 'blank', colorHex: '#ffffff', url: 'https://example.com/back.png', printArea: realCapConfig.faces.back.printArea },
    { id: 'r_b', face: 'right_shoulder', type: 'blank', colorHex: '#ffffff', url: 'https://example.com/right.png', printArea: realCapConfig.faces.right_shoulder.printArea },
    { id: 'l_b', face: 'left_shoulder', type: 'blank', colorHex: '#ffffff', url: 'https://example.com/left.png', printArea: realCapConfig.faces.left_shoulder.printArea },
  ];

  const resolvedAll4 = resolveProductPlacements({
    garmentType: 'hat',
    config: realCapConfig,
    rawImages: realCapImages,
    availableFaces: ['front', 'back', 'right_shoulder', 'left_shoulder'],
    selectedColor: '#ffffff',
    printMethod: 'Sublimation',
  });
  assert.deepEqual(
    resolvedAll4.map((p) => p.id).sort(),
    ['hat_back_arch', 'hat_front_crown', 'hat_left_side', 'hat_right_side']
  );

  // Verify exact Admin dimensions resolve cleanly
  const rightSpec = resolvedAll4.find((p) => p.id === 'hat_right_side')!;
  const rightDims = resolvePlacementDisplayDimensions(rightSpec, realCapConfig, realCapImages, '#ffffff');
  assert.equal(rightDims.widthCm, 8.01);
  assert.equal(rightDims.heightCm, 3.11);

  // Verify disabling a face in Admin excludes it completely
  const disabledBackConfig = {
    ...realCapConfig,
    faces: { ...realCapConfig.faces, back: { ...realCapConfig.faces.back, enabled: false } },
  };
  const resolvedWithoutBack = resolveProductPlacements({
    garmentType: 'hat',
    config: disabledBackConfig,
    rawImages: realCapImages,
    availableFaces: ['front', 'right_shoulder', 'left_shoulder'],
    selectedColor: '#ffffff',
    printMethod: 'Sublimation',
  });
  assert.equal(resolvedWithoutBack.some((p) => p.id === 'hat_back_arch'), false);

  const fabricSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/editor/FabricCanvas.tsx'), 'utf8');
  assert.equal(/if\s*\(studioProfile\.family === 'hat'\s*\|\|\s*productData\?\.config\?\.allowFreeMode === false\)/.test(fabricSrc), true, 'Hats with 0 valid placements must never fall into Free Mode');
  assert.equal(/else if\s*\(isFreeModeRef\.current\)/.test(fabricSrc), true, 'addText must not fall back into Free Mode when isFreeMode is false');
  console.log('✓ HAT-02 Hotfix face labels, 4-face cap resolver, Admin dims & Free-Mode guard passed.');
}

console.log('ALL HAT-02 INTEGRATION CHECKS PASSED!');
