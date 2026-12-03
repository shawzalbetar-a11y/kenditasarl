# تقرير تنفيذ CASE-04: محرك الإنتاج غير المستطيل لكفرات الهواتف (Phone Case Non-Rectangular Production Renderer)

**تاريخ التنفيذ:** 27 نوفمبر 2026  
**المشاريع المعنية:**
- المتجر: `D:\kenditasarl`
- لوحة الإدارة: `D:\kenditasarl\kenditasarl-admin`
- قاعدة البيانات المرجعية (للقراءة فقط): Firebase `kanditasarl` (`c593db2e-c7db-4f72-8b99-7811b0e0a11c` / `ddeb8b4e-161a-479d-b106-0170f5b734b9`)

---

## 1. محرك الإنتاج المستخدم
تم توسيع محرك الإنتاج الحالي داخل لوحة الإدارة (`production-plan.ts`, `production-renderer.ts`, `production-quality.ts`, `production-job.ts`, `production-zip.ts`) عبر الوحدة المشتركة `src/lib/phoneCaseProduction.ts` وإصدار المصيّر `4C.1` (`PHONE_CASE_RENDERER_VERSION`) ليدعم تصيير ملفات الطباعة غير المستطيلة لكفرات الهواتف اعتماداً كلياً على `phone_case_snapshot` الثابتة، مع إبقاء مسار التيشيرتات والأكواب والقبعات والمنتجات المستطيلة دون تغيير.

---

## 2. الملفات المعدلة والمضافة

- **لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
  - إضافة: `src/lib/phoneCaseProduction.ts` (التحقق الإنتاجي من اللقطة الثابتة، التحويل الإحداثي الدقيق، مصيّر القناع داخل الذاكرة `Outer \ Union(Exclusions)`، وفحص البكسل).
  - إضافة: `src/lib/phoneCaseProduction.test.ts` (اختبارات التحقق، الأبعاد، تعدّد المواضع، والتصيير الفعلي لـ PNG/RGBA/DPI/Mirror/ZIP).
  - تعديل: `src/lib/production-plan.ts` (دعم `phone_case` ودمج مواضع الوجه `front` في ملف إخراج واحد غير مكرر).
  - تعديل: `src/lib/production-renderer.ts` (تطبيق قناع `applyPhoneCaseCanvasMask`، التحقق من ظهور الصور بعد القص، الانعكاس مرة واحدة، وتضمين `pHYs` DPI).
  - تعديل: `src/lib/production-job.ts` و`src/lib/production-zip.ts` (تمرير بيانات الهندسة والسياسة في الحزمة والـ Manifest).
  - تعديل: `src/lib/production-quality.ts` (تجاهل أي عناصر إرشادية غير طباعية).
  - تعديل: `src/lib/production-labels.ts`, `src/components/ProductionFileGenerator.tsx`, `src/app/(admin)/orders/[id]/page.tsx` (تحديث اللوحة الفنية، معاينة PNG الشفاف، ورفع الحظر عن الحالات الصالحة لـ `2D Sublimation`).
  - تعديل: `src/lib/phoneCaseValidation.ts`, `src/lib/phoneCase.ts`, `src/components/admin/PhoneCaseConfigPanel.tsx`, `src/lib/phoneCaseAdmin.test.ts`, `src/lib/phoneCaseGeometry.test.ts` (تحديث بوابات الجاهزية ورسائل الحالة مع إبقاء النشر التلقائي مقفلاً حتى CASE-05).
- **المتجر (`D:\kenditasarl`):**
  - تعديل: `src/lib/phoneCaseSnapshot.ts` (تضمين `maskCoordinateSpace`, `outerPrintableNativeRect`, `outerPolygonNative`, `pointsNative`, `svgPathData`, `outputPolicy: "2d_sublimation_clipped"` ورفض التقنيات/الأنواع غير المدعومة).
  - تعديل: `src/lib/server/checkoutArt.ts` و`src/lib/server/checkout.ts` (قصر كفرات الهواتف على `Sublimation` / `2d_sublimation` فقط، ومعالجة `fitsPrintZone` لفرع `phone_case` بالسماح للصور المكبرة بتجاوز حدود المستطيل مع اشتراط التقاطع الفعلي مع منطقة الطباعة، وتوثيق الأصول المستخدمة داخل `production_snapshot.assets`).
  - تعديل: `src/lib/phoneCaseCheckout.test.ts` (إضافة اختبارات رفض التقنيات غير المدعومة واختبارات الصور المكبرة والخارجة كلياً عن المنطقة).

---

## 3. عقد Production Snapshot النهائي
يحتوي `production_snapshot.phone_case_snapshot` الآن على تعريف هندسي ومرجعي مكتمل دون الاعتماد على بيانات المنتج الحية وقت الإنتاج:
- `schemaVersion: 1`, `snapshotType: "phone_case"`, `geometryVersion: 1`, `outputPolicy: "2d_sublimation_clipped"`.
- الهوية: `productId`, `variantId`, `brandId`, `modelId`, `variantKey`, الأسماء متعددة اللغات، `caseType`, `material`, وروابط `readyImageUrl` / `blankImageUrl`.
- المرجع الإحداثي: `coordinateSpace`, `nativeWidth`, `nativeHeight`, `printRect`, `printArea`, `physicalDimensionsCm`, `targetDPI`, `calibrationRevision`.
- هندسة القناع الكاملة: `maskId`, `maskRevision`, `maskCoordinateSpace`, `geometrySource`, `maskSemantic`, `outerShape`, `outerPrintableRect`, `outerPrintableNativeRect`, `cornerRadiusPx`, `outerPolygonPoints`, `outerPolygonNative`, ومصفوفة `exclusions[]` (تحتوي على `rect`, `nativeRect`, `normalizedInPrintRect`, `borderRadiusPx`, `points`, `pointsNative`, `svgPathData`), بالإضافة إلى `lowerBadgeBounds` و`assets` داخل `production_snapshot`.
- ترفض `validatePhoneCaseSnapshotForProduction()` أي طلب يفتقد اللقطة الثابتة أو المراجعات أو البيانات الهندسية بحالة `NEEDS_REVIEW` / `CALIBRATION` / `GEOMETRY` / `MAPPING` دون الرجوع بصمت إلى المنتج الحالي.

---

## 4. آلية بناء هندسة القص
- تعتمد الدالة `validatePhoneCaseSnapshotForProduction()` على الشكل الخارجي (`rectangle`, `rounded_rectangle`, `circle`, `ellipse`, `polygon`) وتحوّله عبر `shapeToPolygon()` / `outerPolygonNative` إلى مضلع مرجعي بفضاء `FULL_MOCKUP_NATIVE`.
- تُبنى مضلعات الاستثناءات (`rect`, `rounded_rect`, `circle`, `ellipse`, `polygon`, `path`) بالتحويل الهندسي ذاته المستخدم في Design Studio (`getOuterPolygonInNative` و`getExclusionPolygonInNative`).
- داخل مصيّر الإنتاج في الذاكرة (`applyPhoneCaseCanvasMask`): يُرسم الشكل الخارجي بوضع `"source-over"` على قناع مؤقت بدقة الإنتاج (`pixelWidth × pixelHeight`) ثم تُطرح كل منطقة استثناء منفردة بوضع `"destination-out"` ثم يُطبّق القناع على التصميم المركب بوضع `"destination-in"`. تضمن هذه الطريقة تحقق العلاقة:
  $$\text{Printable} = \text{Outer} \setminus \bigcup_{i} \text{Exclusion}_i$$
  دون انعكاس أو ظهور أي مناطق متداخلة كما يحدث أحياناً مع قواعد `evenodd`. ولا يُرفع القناع المؤقت إلى Cloudinary ولا يُطلب من الأدمن رفع أقنعة إضافية.

---

## 5. تحويل الإحداثيات
- يتم التحويل خطياً دون تقريب مبكر:
  1. من `PRINT_AREA_LOCAL` (محلي داخل `printRect`) إلى `FULL_MOCKUP_NATIVE`: إضافة `(printRect.left, printRect.top)`.
  2. من `FULL_MOCKUP_NATIVE` إلى مساحة بكسلات الإنتاج (`pixelWidth × pixelHeight`):
     $$x_{\text{px}} = (x_{\text{native}} - \text{printRect.left}) \times \frac{\text{pixelWidth}}{\text{printRect.width}}, \quad y_{\text{px}} = (y_{\text{native}} - \text{printRect.top}) \times \frac{\text{pixelHeight}}{\text{printRect.height}}$$
- في لوحة المشهد (`production-renderer.ts`) تُطبّق `outputTransform()` مرة واحدة على الكانفاس، كما تُطبّق نسب التحويل ذاتها على `lowerBadgeOnlyRectNative` عند اختيار `phone_lower_badge` فقط.

---

## 6. طريقة معالجة الأشكال والاستثناءات ومواضع الطباعة
- يدعم المصيّر: `rectangle`, `rounded_rectangle`, `circle`, `ellipse`, `polygon` للشكل الخارجي، و`rect`, `rounded_rect`, `circle`, `ellipse`, `polygon`, `path` للاستثناءات، سواء أكانت منفردة أو متعددة أو متداخلة.
- يدعم مواضع `phone_full_back` و`phone_lower_badge` والوضع الحر (`free` إذا كان مفعلاً في القالب). وعند اشتراك أكثر من موضع على نفس السطح `front`، يدمج `productionPlan` جميع كائنات التصميم بترتيب طبقاتها الأصلي في ملف إخراج واحد (`front`) دون توليد ملفات مكررة أو تكرار للعناصر.

---

## 7. سياسة إخراج Sublimation
- **التمييز التعاقدي:**
  - `Preview Geometry`: المعاينة التفاعلية للعميل داخل المحرر على صورة Blank (دون انعكاس).
  - `Printable Surface Geometry`: السطح القابل للطباعة `Outer \ Union(Exclusions)` بفضاء الإحداثيات المرجعي.
  - `Production Output Geometry`: ملف إخراج `PNG` الشفاف المقصوص هندسياً على دقة الإنتاج المادية وفق سياسة `2d_sublimation_clipped`.
- الإصدار الأول يقتصر حصراً على **`hard_2d_sublimation`** و**`Sublimation`** (`2d_sublimation`). أي تقنية أخرى مثل `3d_full_wrap` أو `uv_printing` أو `UV` أو `UV_DTF` أو `DTF` أو `transparent_case` تُمنع صراحةً في Checkout والإنتاج.
- الملف الرقمي يحمل الحالة الصريحة `physicalCertification: "UNVERIFIED"` ولا يُعد اعتماداً صناعياً حتى يراجعه صاحب المشروع على الكفر الفعلي ومعدات الطباعة.

---

## 8. إعدادات Mirror وSafe Margin وBleed
- **`Mirror Mode`:** يدعم `NONE` و`OUTPUT_HORIZONTAL`. يُطبق القص الهندسي أولاً على الاتجاه الطبيعي ثم يُنفّذ الانعكاس الأفقي **مرة واحدة فقط** على النتيجة النهائية المركبة (`setTransform(-1, 0, 0, 1, w, 0)`), ما يحافظ على التطابق التام بين التصميم وفتحات الكاميرا والزوايا في الملف المعكوس، مع إبقاء معاينة العميل دون انعكاس.
- **`Safe Margin`:** يُحفظ كدليل داخلي في العقد والـ Manifest (`safeMarginMm: 2`) ولا يتحول إلى قص إضافي.
- **`Output Bleed`:** يظل مضبوطاً على `0 mm`؛ وأي قيمة `outputBleedMm !== 0` تُرفض برسالة خطأ واضحة (`MAPPING`).

---

## 9. طريقة إنتاج PNG
- ينفذ `renderProductionFile()` المشهد على `fabric.StaticCanvas` بأبعاد:
  $$\text{pixelWidth} = \operatorname{round}\!\left(\frac{\text{widthCm}}{2.54} \times \text{DPI}\right), \quad \text{pixelHeight} = \operatorname{round}\!\left(\frac{\text{heightCm}}{2.54} \times \text{DPI}\right)$$
- خلفية RGBA شفافة، وتتضمن العناصر الطباعية فقط (الصور، النصوص، الملصقات، SVG، الأشكال، المجموعات `Group`، العناصر المدورة والمقاسة وتعدد الطبقات) مع الاستبعاد الصارم للموكاب وخطوط الإرشاد والكاميرا والمقابض والتظليل.
- يتم التحقق من عدم خلو الناتج بعد القص (`printed` + فحص كل صورة ظاهرة) وتُحقن كتلة `pHYs` بالدقة المحددة (`targetDPI`) عبر `setDpiOnPngBlob()`.
- لا يتم تعديل `canvas_json` الأصلي أو قص أصول العميل الأصلية بأي شكل.

---

## 10. طريقة إنتاج ZIP
- يولد `generateProductionZip()` أرشيف DEFLATE يضم:
  - ملف PNG المعتمد (`front-300dpi-print-layout.png`).
  - ملف `production-info.json`.
  - مجلد `raw-assets/` للأصول الخام المستعادة من روابطها الموثوقة.
- تتحقق الدالة `verifyProductionZip()` من CRC32 وSHA-256 وتطابق `production-info.json` وأبعاد PNG وتضمين `pHYs` قبل تسليم الحزمة.

---

## 11. بنية `production-info.json`
تتضمن الحزمة الحقول الكاملة المطلوبة لكل طلب كفر:
- `orderId`, `orderItemId`, `designId`, `productId`, `variantId`, `brandId`, `modelId`, `color`.
- `rendererVersion` (`"4C.1"`), `generatedAt`, `snapshotVersion`, `source`.
- `colorManagement`: `{ "deviceProfile": null, "physicalCertification": "UNVERIFIED" }`.
- `phoneCaseGeometry`: `{ maskId, maskRevision, calibrationRevision, coordinateSpace, printRect, geometrySource, outerShape, exclusionCount, outputPolicy, mirrorMode, safeMarginMm, outputBleedMm, caseType, material }`.
- `files[]`: اسم الملف، `sha256` الفعلي للـ PNG، الأبعاد الفيزيائية، الأبعاد بالبكسل، `dpi`, `printMethod`, `coordinates`, `effectiveDpi`, `safeMarginMm`, `outputBleedMm`.
- `rawAssets[]`: اسم الأصل، النوع، و`sha256`.

---

## 12. نتائج فحص أبعاد PNG وDPI والشفافية
- للمنتج المرجعي (`7.5 × 16.12 cm` عند `300 DPI`):
  - الأبعاد الناتجة الفعلية: **`886 × 1904 px`**.
  - صيغة اللون: `RGBA (Color Type 6)` مع كتلة `pHYs = 11811 px/m` (`300 DPI`).
  - للموديل الديناميكي الآخر في الاختبار (`7.9 × 15.8 cm` عند `300 DPI`): ناتج **`933 × 1866 px`** دون أي تثبيت رقمي جامد.

---

## 13. نتائج اختبارات Raster الفعلية (Pixel-Level Verification)
في [`phoneCaseProduction.test.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseProduction.test.ts) وعبر [`live_case04_render.ts`](file:///C:/Users/KADLO-X0X/.gemini/antigravity/brain/f61f5472-3080-4e52-9d4d-a10bd6954062/scratch/live_case04_render.ts) تم تصيير PNG فعلية وفك قنوات Alpha بكسل-ببكسل:
1. صورة تغطي كامل الكفر وصورة تتجاوز حدود `printRect`: `alpha === 255` داخل السطح القابل للطباعة، و`alpha === 0` خارج الشكل والزوايا.
2. نص/رسم فوق الكاميرا واستثناءات متداخلة (`camera_cutout` + `sensor_cutout`): `alpha === 0` داخل الكاميرا وفي منطقة التقاطع `(269, 269)` دون انعكاس `evenodd`.
3. الأشكال غير المستطيلة (`rounded_rectangle`, `ellipse`, `polygon`): تطابق تام مع حدود الشكل الخارجي.
4. `phone_lower_badge`: قص المنطقة العلوية `(alpha === 0 @ y=300)` مع بقاء المنطقة السفلية `(alpha === 255 @ y=1200)`.
5. اختبار الانعكاس غير المتماثل (`NONE` مقابل `OUTPUT_HORIZONTAL`): في `NONE` فتحة الكاميرا في أعلى اليسار والعلامة الخضراء في اليمين؛ وفي `OUTPUT_HORIZONTAL` تنتقل العلامة الخضراء إلى اليسار `(alpha === 255)` وتنتقل فتحة الكاميرا إلى أعلى اليمين `(x=705, y=180 -> alpha === 0)` بتطابق مع `isPixelInPhoneCaseMask()`.
6. الفحص الحي للقراءة فقط على المنتج المرجعي `c593db2e-c7db-4f72-8b99-7811b0e0a11c`:
   - `width: 886`, `height: 1904`, `dpi: 300`, `is_active: false`.
   - `cornerAlpha: 0`, `camAlpha: 0`, `centerAlpha: 255`, `pngBytes: 119879`.

---

## 14. مقارنة Preview مع Production
تعتمد مرحلة التصميم ومرحلة التصيير على المصدر الرياضي ذاته (`getOuterPolygonInNative`, `getExclusionPolygonInNative`, `shapeToPolygon`, `pointToNative`) المنقول حرفياً عبر `phone_case_snapshot`. أي منطقة ظاهرة أو مقصوصة حول الكاميرا أو الأركان الدائرية أو الـ `lower_badge` في المعاينة 2D تقابل نفس الإحداثيات النسبية داخل ملف الإنتاج مع فارق واحد مضبوط: تطبيق `OUTPUT_HORIZONTAL` مرة واحدة على الإخراج النهائي عند ضبط التقنية عليه بينما تبقى المعاينة غير معكوسة للعميل.

---

## 15. نتائج اختبارات Checkout ذات الصلة
- عبر `src/lib/phoneCaseCheckout.test.ts`:
  - اجتياز `Sublimation` + `2d_sublimation` وبناء `phone_case_snapshot` المكتملة.
  - السماح بصورة الخلفية المكبرة (`fullBleedDesign`) المتقاطعة مع `printRect` مع قصها في الإنتاج، ورفض أي عنصر خارج منطقة الطباعة كلياً (`0 overlap`).
  - رفض `UV_DTF` و`uv_printing` و`modelId` مختلف و`maskRevision` و`calibrationRevision` القديمين وغياب المراجع الإحداثية.

---

## 16. نتائج عدم التراجع (Regression & Build)
- **المتجر (`D:\kenditasarl`):**
  - `npm run check:canvas` (AST + JSX + `tsc --noEmit`): **PASS**
  - `phoneCaseCheckout.test.ts`: **PASS**
  - `phoneCaseStudio.test.ts`: **PASS** (`11/11`)
  - `hat02CartValidation.test.ts`: **PASS** (`15/15` + السلبية)
  - `hat02Integration.test.ts`: **PASS**
  - `pricing.test.ts`: **PASS** (`15/15`)
  - `studioFaceIsolation.test.ts`: **PASS** (`6/6`)
  - `coordinateMapping.test.ts`: **PASS** (`10/10`)
  - `crossProjectIntegration.test.ts`: **PASS** (`22/22`)
  - `npm run build`: **PASS** (`15/15` صفحة ومسار)
- **لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
  - `npx tsc --noEmit`: **PASS**
  - حزمة اختبارات الإدارة الكاملة (`22/22` بما فيها `phoneCaseProduction.test.ts`, `phoneCaseAdmin.test.ts`, `phoneCaseCatalog.test.ts`, `phoneCaseGeometry.test.ts`, `printAreaEditor.test.ts`, `uploadDiagnostics.test.ts`): **PASS**
  - `npm run build`: **PASS** (`25/25` صفحة ومسار)

---

## 17. حالة بوابات الإنتاج والنشر
- `adminConfigured`: **`true`** (عند اكتمال المعايرة).
- `studioContractReady`: **`true`**.
- `productionReleaseReady`: **`true`** (للكفرات المكتملة بتقنية `2d_sublimation`؛ ويظل **`false`** للتقنيات غير المدعومة مثل `uv_printing` أو `3d_full_wrap`).
- `productionEngineSupported` / `productionRendererPending`: **`true` / `false`** للملفات المتوافقة، و**محظورة** برسالة تشخيصية صريحة لأي `outputBleedMm > 0` أو تقنية غير مدعومة أو نقص بيانات.
- `storePublishReady`: **`false`** عمداً، والمنتج المرجعي ما زال **`is_active: false`** دون أي تفعيل تلقائي.

---

## 18. الوظائف والقيود التي لم يتم اختبارها في بيئة متصفح حية أو طابعة فعلية
- لم يتم تشغيل خادم التطوير أو فتح المتصفح (`localhost:3000` / `localhost:3001`) أو النقر اليدوي داخل واجهة `Orders/[id]` لأن الموانئ متوقفة ولم تُنشأ طلبات حقيقية في Firebase طبقاً للقيود. تم التحقق من تصيير الـ PNG الفعلي بدلاً من ذلك عبر محرك Raster (`sharp` + `phoneCaseProduction.ts` + `setDpiOnPngBlob` + `JSZip`) في Node، مع إثبات تطابق الحساب الرياضي للبكسل مع قناع Canvas 2D (`applyPhoneCaseCanvasMask`).
- تظل حالة **الاعتماد الفيزيائي على الطابعة (`physicalCertification`)** مضبوطة على `"UNVERIFIED"` لأنها تتطلب طباعة عينة ورق Sublimation وكبسها حرارياً على الكفر الحقيقي.

---

## 19. المسارات الفعلية لملفات PNG وZIP الاختبارية المحلية
تم حفظ النماذج المحلية (دون لمس Firebase أو التخزين السحابي) للمراجعة البصرية والمطبعية في:
- **عينة المنتج المرجعي الحقيقي (`Apple iPhone 16 Pro` — `886×1904 @ 300 DPI`):**
  - PNG: `C:\Users\KADLO-X0X\.gemini\antigravity\brain\f61f5472-3080-4e52-9d4d-a10bd6954062\scratch\case04_sample_output\live_ref_iphone16pro_886x1904_300dpi.png`
  - ZIP: `C:\Users\KADLO-X0X\.gemini\antigravity\brain\f61f5472-3080-4e52-9d4d-a10bd6954062\scratch\case04_sample_output\live_ref_iphone16pro_case04.zip`
- **عينة الاختبار الآلي المجمعة:**
  - PNG: `C:\Users\KADLO-X0X\.gemini\antigravity\brain\f61f5472-3080-4e52-9d4d-a10bd6954062\scratch\case04_sample_output\iphone16pro_sample_886x1904_300dpi.png`
  - ZIP: `C:\Users\KADLO-X0X\.gemini\antigravity\brain\f61f5472-3080-4e52-9d4d-a10bd6954062\scratch\case04_sample_output\iphone16pro_sample_case04.zip`

---

## 20. خطوات CASE-05 للاختبار الحقيقي وتفعيل المنتج يدوياً
1. مراجعة ملفات `live_ref_iphone16pro_886x1904_300dpi.png` و`live_ref_iphone16pro_case04.zip` ومطابقة أبعاد الطباعة الفيزيائية (`7.5 × 16.12 cm`) على قالب الكبس الحراري والطابعة الفعلية، والتأكد من ضبط `Mirror Mode` المطلوب لورق Sublimation.
2. تشغيل المتجر (`3000`) والإدارة (`3001`)، وتفعيل المنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c` يدوياً (أو اختباره أولاً بحساب اختباري قبل فتحه للعملاء).
3. تنفيذ دورة طلب حقيقية تجريبية: `Design Studio -> Save -> Cart -> Checkout -> Order`, ثم توليد وتنزيل حزمة PNG/ZIP من صفحة تفاصيل الطلب في Admin وفحص المخرجات المطبوعة فعلياً.
4. عند التأكد التام من دقة الألوان والقص الفعلي على الكفر، يتم تثبيت التفعيل العام للمنتج والموديلات المعتمدة.
