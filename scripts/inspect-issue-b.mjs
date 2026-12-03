import { chromium } from './phase09a2-browser-lib.mjs';

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('http://localhost:3000/tr/design-studio/phase09a3-mugs');
  await page.locator('canvas.upper-canvas').waitFor();
  await page.waitForTimeout(1000);

  // Click Tek Yüz
  const tekYuz = page.locator('button:has-text("Tek Yüz"):visible').first();
  if (await tekYuz.isVisible()) {
    console.log('Clicking Tek Yüz...');
    await tekYuz.click();
    await page.waitForTimeout(800);
  }

  // Click first sticker
  console.log('Clicking first sticker...');
  const sticker = page.locator('#sidebarStickerGrid div[role="button"]').first();
  await sticker.click();
  await page.waitForTimeout(1000);

  const debug1 = await page.evaluate(() => {
    const c = window.__fabricCanvas || window._fabricCanvas;
    if (!c) return { error: 'no canvas on window' };
    const objs = c.getObjects().filter(o => !['background','mockup','print_area_guide'].includes(o.name));
    return {
      canvasSize: { w: c.getWidth(), h: c.getHeight() },
      objsCount: objs.length,
      firstObj: objs[0] ? {
        id: objs[0].id,
        name: objs[0].name,
        assignedPlacementId: objs[0].assignedPlacementId,
        hasClipPath: !!objs[0].clipPath,
        clipRect: objs[0].clipPath ? {
          left: objs[0].clipPath.left,
          top: objs[0].clipPath.top,
          width: objs[0].clipPath.width,
          height: objs[0].clipPath.height,
          abs: objs[0].clipPath.absolutePositioned
        } : null,
        left: objs[0].left,
        top: objs[0].top,
        w: objs[0].getScaledWidth(),
        h: objs[0].getScaledHeight()
      } : null
    };
  });
  console.log('DEBUG 1 (After initial sticker insertion):', JSON.stringify(debug1, null, 2));

  // Now drag towards right (handle)
  console.log('Dragging sticker towards handle...');
  const canvasBounding = await page.locator('canvas.upper-canvas').boundingBox();
  if (canvasBounding) {
    const startX = canvasBounding.x + canvasBounding.width * 0.5;
    const startY = canvasBounding.y + canvasBounding.height * 0.5;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 220, startY, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(500);
  }

  const debug2 = await page.evaluate(() => {
    const c = window.__fabricCanvas || window._fabricCanvas;
    if (!c) return { error: 'no canvas on window' };
    const objs = c.getObjects().filter(o => !['background','mockup','print_area_guide'].includes(o.name));
    return {
      firstObj: objs[0] ? {
        left: objs[0].left,
        top: objs[0].top,
        hasClipPath: !!objs[0].clipPath,
        clipRect: objs[0].clipPath ? {
          left: objs[0].clipPath.left,
          top: objs[0].clipPath.top,
          width: objs[0].clipPath.width,
          height: objs[0].clipPath.height,
          abs: objs[0].clipPath.absolutePositioned
        } : null
      } : null
    };
  });
  console.log('DEBUG 2 (After drag towards handle):', JSON.stringify(debug2, null, 2));

  // Now click Çift Yüz (Two Faces) to enable back face, then switch to back face and back to front face
  console.log('Switching to Çift Yüz (Two Faces)...');
  const ciftYuz = page.locator('button:has-text("Çift Yüz"):visible').first();
  if (await ciftYuz.isVisible()) {
    await ciftYuz.click();
    await page.waitForTimeout(800);
  }

  console.log('Looking for Arka Yüz (Back Face)...');
  const backBtn = page.locator('button:has-text("Arka Yüz"):visible, button:has-text("Arka"):visible').first();
  if (await backBtn.isVisible()) {
    console.log('Clicking Back Face...');
    await backBtn.click();
    await page.waitForTimeout(800);

    console.log('Clicking Front Face...');
    const frontBtn = page.locator('button:has-text("Ön Yüz"):visible, button:has-text("Ön"):visible').first();
    await frontBtn.click();
    await page.waitForTimeout(800);

    const debug3 = await page.evaluate(() => {
      const c = window.__fabricCanvas || window._fabricCanvas;
      if (!c) return { error: 'no canvas on window' };
      const objs = c.getObjects().filter(o => !['background','mockup','print_area_guide'].includes(o.name));
      return {
        firstObj: objs[0] ? {
          left: objs[0].left,
          top: objs[0].top,
          hasClipPath: !!objs[0].clipPath,
          clipRect: objs[0].clipPath ? {
            left: objs[0].clipPath.left,
            top: objs[0].clipPath.top,
            width: objs[0].clipPath.width,
            height: objs[0].clipPath.height,
            abs: objs[0].clipPath.absolutePositioned
          } : null
        } : null
      };
    });
    console.log('DEBUG 3 (After roundtrip through Back Face):', JSON.stringify(debug3, null, 2));
  }

  await browser.close();
}

main().catch(console.error);
