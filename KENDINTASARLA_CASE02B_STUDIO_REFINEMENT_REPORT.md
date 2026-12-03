# تقرير التحسينات وإغلاق ملاحظات استوديو كفرات الهواتف — CASE-02B

- **تاريخ الإنجاز:** 26 نوفمبر 2026
- **المشروع الأساسي (Store):** `D:\kenditasarl`
- **لوحة الإدارة (Admin):** `D:\kenditasarl\kenditasarl-admin`
- **المنتج المرجعي:** `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`Apple iPhone 16 Pro — Black`، مسودة `is_active: false`)
- **المرجع السابق:** `KENDINTASARLA_CASE02_DESIGN_STUDIO_INTEGRATION_REPORT.md`

---

## 1. التحسينات المنفذة (ملخص المهام 1 – 9)

1. **إخفاء المعاينة ثلاثية الأبعاد (TASK 1):** إزالة زر ومسميات المعاينة `3D` غير المدعومة على `phone_case` من شريط الأدوات العلوي لسطح المكتب، وشريط أدوات الكانفاس، وواجهة الهاتف (`FabricCanvas.tsx`)، مع الإبقاء التام على معاينة 3D للأكواب والمنتجات المدعومة الأخرى.
2. **معاينة منتج 2D نظيفة (TASK 2):** استبدال أزرار 3D لمنتجات الكفر بزر معاينة ثنائية الأبعاد (`معاينة 2D` / `2D Önizleme` / `2D Preview`) مع عنوان مخصص في نافذة المعاينة (`preview2DTitle`) يعتمد على `handlePreview` و `generateFaceMockupPreview`.
3. **ربط إرشادات الكاميرا بخيار الإظهار والإخفاء (TASK 3):** قصر عرض التظليل الأحمر وخطوط استثناء الكاميرا وحدود `SVG Overlay` على حالة `showSafeZone` فقط (`studioProfile.family === 'phone_case' && activePhoneGeometry && showSafeZone`) مع استمرار عمل `applyPrintBoundaryClip` دائماً.
4. **تصحيح وتوحيد مسميات كفرات الهواتف (TASK 4):**
   - تحديث `getLocalizedFaceLabel` في `printPlacementConfig.ts` و`GarmentPlacementGuide.tsx` و`messages/ar.json` لعرض الوجه `"front"` كـ **`ظهر الكفر`** بالعربية، **`Arka Yüzey`** بالتركية، و**`Case Back`** بالإنجليزية دون تغيير المعرف الداخلي `"front"`.
   - إضافة ترجمة تصنيف `"phone_cases"` في `categoryTranslations.ts` (`كفرات هواتف` / `Telefon Kılıfları` / `Phone Cases`) واستخدامها في المواصفات العلوية للرأس (`realProductHeaderSpecs`).
   - استبدال تسمية `"على القماش"` في مؤشر الأبعاد العائم بدالة `studioProfile.getPrintSurfaceNoun(locale)` (`سطح الغلاف` / `Kılıf Yüzeyi` / `Case Surface`).
5. **تعطيل أزرار الشراء والإضافة للسلة بصرياً ووظيفياً أثناء معاينة المسودة (TASK 5):**
   - تعطيل زر **أضف للسلة** وزر **اشتري الآن** في الشريط العلوي لسطح المكتب، واللوحة الجانبية اليمنى، والشريط السفلي الثابت على الجوال، ونافذة المعاينة، ونافذة المصفوفة (`MultiVariantMatrixModal.tsx`) بإضافة `disabled`, مظهر معتم (`opacity-60 cursor-not-allowed`) وأيقونة قفل (`Lock`) مع بقاء الحجز الوظيفي داخل `handleAction` و `executeAction` و `handleConfirmDesignAndAddToCart`.
6. **تحسين استجابة واجهة الهاتف (TASK 6):** توسيط منصة الكفر عمودياً على الهاتف، وتقليل الفراغ السفلي، وتمكين التفاف/تصغير شارات شريط مواضع الطباعة ومنع اقتصاصها على الشاشات الضيقة.
7. **تحسين أسماء العناصر والطبقات (TASK 7):** تحسين `addSticker` ومولّد الذكاء الاصطناعي (`FabricCanvas.tsx`) ودالة `getLayerLabel` في `LayerPanel.tsx` لتجاهل المسميات الفارغة أو الوهمية (`بدون عنوان` / `دون عنوان` / `Untitled`) والاعتماد على اسم الأصل الفعلي أو الفئة المترجمة أو مسمى النوع المناسب (`صورة مرفوعة` / `ملصق` / `نص`).

---

## 2. الملفات المعدلة

- [`D:\kenditasarl\src\components\editor\FabricCanvas.tsx`](file:///D:/kenditasarl/src/components/editor/FabricCanvas.tsx)
- [`D:\kenditasarl\src\components\editor\MultiVariantMatrixModal.tsx`](file:///D:/kenditasarl/src/components/editor/MultiVariantMatrixModal.tsx)
- [`D:\kenditasarl\src\components\editor\GarmentPlacementGuide.tsx`](file:///D:/kenditasarl/src/components/editor/GarmentPlacementGuide.tsx)
- [`D:\kenditasarl\src\components\editor\tools\LayerPanel.tsx`](file:///D:/kenditasarl/src/components/editor/tools/LayerPanel.tsx)
- [`D:\kenditasarl\src\lib\printPlacementConfig.ts`](file:///D:/kenditasarl/src/lib/printPlacementConfig.ts)
- [`D:\kenditasarl\src\lib\categoryTranslations.ts`](file:///D:/kenditasarl/src/lib/categoryTranslations.ts)
- [`D:\kenditasarl\messages\ar.json`](file:///D:/kenditasarl/messages/ar.json)
- [`D:\kenditasarl\messages\tr.json`](file:///D:/kenditasarl/messages/tr.json)
- [`D:\kenditasarl\messages\en.json`](file:///D:/kenditasarl/messages/en.json)
- [`D:\kenditasarl\src\lib\phoneCaseStudio.test.ts`](file:///D:/kenditasarl/src/lib/phoneCaseStudio.test.ts)

*(لم تُعدل أي ملفات في `kenditasarl-admin` خلال CASE-02B لأن التغييرات المطلوبة خاصة بواجهة وسلوك استوديو المتجر).*

---

## 3. طريقة عمل المعاينة 2D Clean Product Preview

- عند النقر على زر **معاينة 2D** في الشريط العلوي أو شريط الكانفاس أو شريط الجوال، يُستدعى `handlePreview()` الذي ينشئ معاينات عبر `generateAllFacePreviews()` و `generateFaceMockupPreview()`.
- داخل `generateFaceMockupPreview()`، يُنشأ `fabric.StaticCanvas` منفصل تماماً بالأبعاد الطبيعية للوجه (`1024×1024`) دون المساس بعناصر أو حالة الكانفاس التفاعلي الأصلي.
- يُعاد تطبيق `applyPrintBoundaryClip(obj, fnw, fnh)` على كل عنصر قبل التصيير والدمج فوق صورة `Blank` النظيفة، ما يضمن:
  - ظهور القص الدقيق حول حيز الكاميرا والزوايا والحواف على الصور والنصوص والملصقات.
  - خلو المعاينة النهائية تماماً من التظليل الأحمر، الحدود المتقطعة، خطوط المحاذاة، ومقابض التحديد.
  - عودة المستخدم فور الإغلاق (`closePreviewModal`) إلى تصميمه النشط دون فقدان أي عنصر.

---

## 4. فصل الإرشادات البصرية عن القص الفعلي (`ClipPath`)

- **طبقة الإرشادات البصرية (DOM `<svg>` Overlay):** تعرض الإطار المتقطع والتظليل الأحمر فوق منطقة الكاميرا وتخضع بالكامل لحالة مربع الاختيار **الحدود** (`showSafeZone`). عند إلغاء تفعيله تختفي فوراً التظليلات الحمراء والحدود المتقطعة حتى أثناء السحب والتعديل.
- **طبقة القص الهندسية الفعلية (`obj.clipPath`):** مبنية عبر `fabric.Path` (`fillRule: 'evenodd'`, `absolutePositioned: true`) من `buildPhoneCaseClipSvgPath` وتعمل بشكل مستقل ومستمر داخل الكانفاس التفاعلي وداخل `StaticCanvas` الخاص بالمعاينة سواء أظهرت الإرشادات أم أخفيتها.

---

## 5. تحسينات واجهة الهاتف (Mobile Responsive)

- **شريط مواضع الطباعة:** إضافة التفاف مرن للشريط على الهواتف (`flex-wrap sm:flex-nowrap`) مع شارة أكثر إحكاماً (`text-[11px] sm:text-xs px-2.5 py-0.5`) لتفادي اقتصاص اسم الموضع والأبعاد بجانب زر `+ إضافة موضع`.
- **إزالة الفراغ السفلي غير المستغل:** توسيط منطقة العرض `mockupContainerRef` (`items-center`) وحاوية المنصة `canvasContainerRef` (`justify-center pt-1 pb-2`) لمنتجات `phone_case` وتقليص الحشو السفلي الزائد (`pb-[7.25rem]`)، مع إنزال شريط التكبير `Zoom Dock` إلى `bottom-2` عند وجود وجه واحد فقط، ما يمنح الغلاف تمركزاً أفضل مع الإبقاء على `1024×1024` ونسب المعايرة الأصلية دون تكبير مصطنع أو Overflow أفقي.
- **توافق الأزرار والتعريب:** الأزرار واستخدام منطق `start-*` / `ms-*` متوافقان مع RTL و LTR ومع أشرطة الأدوات والتحكم بالطبقات.

---

## 6. نتائج اختبار الصور والنصوص والقص (Raster Verification)

تم إضافة اختبار بكسل راستر فعلي باستخدام `sharp` داخل `src/lib/phoneCaseStudio.test.ts` (مرّ جميعه ضمن `11 / 11` اختباراً ناجحاً):
- **المنتج الحي `Apple iPhone 16 Pro` (`1024×1024`):**
  - نقطة خارج الإطار `(100, 100)`: قيمة Alpha = `0` (شفاف تماماً).
  - نقطة داخل فتحة الكاميرا `(420, 220)`: قيمة Alpha = `0` (مقصوص بالكامل).
  - نقطة داخل منطقة الطباعة الآمنة `(540, 620)`: قيمة Alpha = `255` (ظاهر بالكامل).
- **موضع `phone_lower_badge`:** الكاميرا مقصوصة (`Alpha = 0`) والمركز السفلي يطبع بالكامل (`Alpha = 255`).
- **اختبار الاستثناءات المتداخلة (`E1 ∩ E2`) تحت `evenOdd`:** تم التحقق من بقاء تقاطع الاستثناءين `(190, 190)` شفافاً بالكامل (`Alpha = 0`) دون انقلاب التناوب الزوجي/الفردي وإعادة إظهار الحبر.

---

## 7. نتائج الحفظ والاستعادة

- تحققت الاختبارات الآلية (`CASE-02B Task 9` و `CASE-02 Revision mismatch`) في `phoneCaseStudio.test.ts` من:
  - تجريد `clipPath` العابر عند الحفظ دون إثقال JSON، مع الحفاظ على `assetName` والعناصر ومراجع `maskId` / `maskRevision` / `calibrationRevision` / `modelId` / `variantId`.
  - إعادة بناء `clipPath` بدقة متطابقة (`rebuilt === fullBackSvgPathNative`) عند الاستعادة، وكشف عدم تطابق المراجعات عند تعديل القناع، وعزل هندسة كل موديل ومتغير عن الآخر.
- **ملاحظة:** لم تُنشأ تصاميم حقيقية في Firebase التزاماً بقيد عدم إنشاء بيانات اختبار دون إذن صاحب المشروع.

---

## 8. نتائج اختبارات عدم التراجع والبناء

تم تشغيل كافة الفحوصات التالية بعد آخر تعديل برمجي واجتازت جميعها بنجاح:

1. **`npm run check:canvas` (`D:\kenditasarl`):** اجتاز (`AST & JSX parse clean`, `TypeScript compilation passed`).
2. **`npx tsc --noEmit` (`D:\kenditasarl\kenditasarl-admin`):** اجتاز بدون أخطاء.
3. **`npx tsx --test src/lib/phoneCaseStudio.test.ts`:** **11 / 11 اختباراً ناجحاً** (`0` فشل).
4. **اختبارات التراجع في المتجر (`10` ملفات اختبار متعلقة بالاستوديو والتسعير):** اجتازت جميعها (`10 / 10` حزم: `coordinateMapping.test.ts`، `crossProjectIntegration.test.ts`، `fabricCustomControls.test.ts`، `fabricSmartGuides.test.ts`، `hat02CartValidation.test.ts`، `hat02Integration.test.ts`، `integrationFixes.test.ts`، `pricing.test.ts`، `productsExpansion.test.ts`، `studioFaceIsolation.test.ts`).
5. **اختبارات الإدارة (`kenditasarl-admin`):** **18 / 18 اختباراً ناجحاً** (`phoneCaseAdmin`, `phoneCaseCatalog`, `phoneCaseGeometry`, `printAreaEditor`, `uploadDiagnostics`).
6. **البناء الإنتاجي للمشروعين (`npm run build`):**
   - `D:\kenditasarl`: `STORE_BUILD_OK` (Next.js 14.2.5).
   - `D:\kenditasarl\kenditasarl-admin`: `ADMIN_BUILD_OK` (Next.js 16.3.0 Turbopack).

---

## 9. الوظائف التي لم يتم التحقق منها فعلياً في متصفح حي

- **اختبار المتصفح التفاعلي (Chromium / Playwright UI):**
  - حزمة Playwright غير مثبّتة في البيئة (`no-pw`)، ومحاولتنا تشغيل `chrome.exe --headless=new --dump-dom` انتهت بمهلة زمنية (`ETIMEDOUT` في `spawnSync`). بناءً على ذلك **لم يتم تشغيل اختبار عرض متصفح تفاعلي حي** في هذه الجولة على الكمبيوتر أو الجوال، وتم الاعتماد برمجياً على فحص Sharp RGBA Raster و Next.js Build واختبارات TypeScript/Node.
- **الحفظ الفعلي في قاعدة البيانات الحيّة (`designs` collection):**
  - التزاماً بالقيود، لم يتم إنشاء مستند تصميم اختباري حقيقي داخل Firestore؛ وللتحقق اليدوي المباشر:
    1. افتح مسودة المنتج من Admin عبر زر **"معاينة المنتج في Design Studio"**.
    2. أضف نصاً وملصقاً وحركهما فوق فتحة الكاميرا، ثم أخفِ **"الحدود"** وتحقق من اختفاء التظليل الأحمر وبقاء القص.
    3. افتح **"معاينة 2D"** وتحقق من نظافة المعاينة ورجوع العناصر كما هي عند الإغلاق.
    4. جرب زر **حفظ التصميم** من حساب مسجّل وأعد فتح الرابط مع `?designId=...` للتأكد من استعادة الأسماء والقص والمراجعات.

---

## 10. الجاهزية للانتقال إلى CASE-03

- التعديلات البرمجية والبناء الإنتاجي واختبارات القص راستر وعزل المراجعات وتعطيل أزرار الشراء في المسودة **جاهزة ومثبتة**.
- بعد مراجعة صاحب المشروع البصرية السريعة للتحسينات على الجوال وسطح المكتب (بما في ذلك المعاينة 2D وإخفاء التظليل الأحمر والتأكد من الحفظ/الاستعادة يدوياً)، يكون المشروع **جاهزاً للانتقال إلى CASE-03** (محرك التصدير/الإنتاج النهائي لقناع `svg_path` غير المستطيل).
