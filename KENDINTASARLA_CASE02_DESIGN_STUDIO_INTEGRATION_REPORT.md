# تقرير تكامل استوديو التصميم لكفرات الهواتف — CASE-02 (KENDIN TASARLA)

- **تاريخ الإنجاز:** 26 نوفمبر 2026
- **المشروع الأساسي (Store):** `D:\kenditasarl`
- **لوحة الإدارة (Admin):** `D:\kenditasarl\kenditasarl-admin`
- **بيئة البيانات الفعلية (قراءة فقط):** Firebase `kanditasarl` و Cloudinary `rzrq1go8`
- **حالة المنتج المرجعي:** المسودة `products/c593db2e-c7db-4f72-8b99-7811b0e0a11c` بقيت غير منشورة (`is_active: false`) دون أي تعديل على بياناتها أو إنشاء طلبات أو بيانات اختبار في Firestore.

---

## 1. فحص منتج كفرات الهواتف الحي في Firebase وCloudinary (TASK 1)

تم إجراء فحص قراءة فقط (Read-Only) لبيانات كتالوج الهواتف والمنتج المحفوظ فعلياً في Firestore عبر `serverDb()` داخل `live_verify.ts`:

- **الماركات (`phone_brands` — العدد الكلي: 2):**
  - `apple_iphone_f47831ee`: `Apple iPhone` (`isActive: true`, `archived: false`, `sortOrder: 0`)
  - `samsung_02a68bcc`: `Samsung` (`isActive: true`, `archived: false`, `sortOrder: 1`)
- **الموديلات (`phone_models` — العدد الكلي: 1):**
  - `apple_iphone_16_pro_1efb41cf` يتبع `brandId: "apple_iphone_f47831ee"` (`Apple iPhone 16 Pro`, `isActive: true`, `archived: false`)
- **وثيقة المنتج (`products/c593db2e-c7db-4f72-8b99-7811b0e0a11c`):**
  - `category`: `"phone_cases"` | `category_id`: `"phone_cases"` | `is_active`: `false` | `base_price`: `199` | `print_strategy`: `"sublimation_only"` | `default_print_method`: `"Sublimation"`
- **المتغير الفرعي (`variants/ddeb8b4e-161a-479d-b106-0170f5b734b9`):**
  - `brandId`: `"apple_iphone_f47831ee"` | `modelId`: `"apple_iphone_16_pro_1efb41cf"`
  - `hex`: `"#000000"` (`أسود مطفي` / `Mat Siyah` / `Matte Black`)، `sizes: { Standard: 10 }`
  - `caseType`: `"hard_2d_sublimation"` | `material`: `"polycarbonate_alu_plate"`
  - `readyImageUrl`: `https://res.cloudinary.com/rzrq1go8/image/upload/v1795716059/products/phone_cases/bxvllp2zpvyh1pltyr5o.jpg`
  - `blankImageUrl`: `https://res.cloudinary.com/rzrq1go8/image/upload/v1795716063/products/phone_cases/qywm9al9z1hcp64n8orj.jpg`
  - `printMaskId`: `"mask_apple_iphone_16_pro_1efb41cf_ddeb8b4e-161a-479d-b106-0170f5b734b9"`
  - `calibrationRevision`: `"cbcf623b9141cf91"`
- **بيانات الصور ومعايرة الطباعة (`images[]` و `customization_config.image_geometries`):**
  - صورة `blank` للوجه `front` بالمفتاح `variantKey: "apple_iphone_16_pro_1efb41cf::#000000"` بأبعاد طبيعية `nativeWidth: 1024, nativeHeight: 1024`.
  - منطقة الطباعة المعايرة (`printArea`): `{ left: 331, top: 124, width: 362, height: 778 }`، الأبعاد الفيزيائية `7.5 × 16.12 cm`، الدقة `300 DPI`، تقنية `Sublimation`، `safeMarginMm: 2`، `outputBleedMm: 0`، `mirrorMode: "NONE"`.
- **بيانات الهندسة البصرية (`phone_case_meta.masks`):**
  - `kind: "svg_path"`, `outerShape: "rounded_rectangle"`, `geometrySource: "visual_dynamic"`, `maskSemantic: "geometric_cutout"`
  - `coordinateSpace: "PRINT_AREA_LOCAL"`, `nativeWidth: 1000`, `nativeHeight: 1000`
  - `outerPrintableRect`: `{ left: 0, top: 0, width: 353.28, height: 759.46, cornerRadiusPx: 49 }`
  - `exclusions`: فتحة كاميرا واحدة `ex_1795716100958_rs9` (`rounded_rect`, `x: 4.42, y: 0.56, width: 195.41, height: 209.55, borderRadiusPx: 52`)
  - `maskRevision`: `"09c71e02a446a446"`, `productionEngineSupported: false`

---

## 2. مواءمة الهندسة البصرية CASE-01B مع Design Studio (تحديد وحل فجوة الإحداثيات)

عند مقارنة مخرجات المحرر البصري `CASE-01B` مع إحداثيات الكانفاس الفعلية داخل Store، تم رصد تباين جوهري في وثيقة Firebase الحية:
- القناع (`mask`) محفوظ بفضاء `PRINT_AREA_LOCAL` ومرجع داخلي `1000×1000` بمستطيل خارجي `353.28 × 759.46`.
- صورة `Blank` الفعلية ومجال `image_geometries.printArea` محفوظان في الفضاء الطبيعي الحقيقي `1024×1024` ضمن المستطيل `{ left: 331, top: 124, width: 362, height: 778 }`.

لو استُخدم مسار SVG المجمّع الخام مباشرةً لظهر القناع مقصوصاً أو منزاحاً عند الإحداثية `(0, 0)` وبنسبة أبعاد مختلفة. لذا قام `serializeDynamicGeometryForStudio` في `D:\kenditasarl\src\lib\phoneCaseGeometry.ts` بالتحويل التناسبي من `outerPrintableRect` داخل `PRINT_AREA_LOCAL` إلى `printRect` الحقيقي (`331, 124, 362, 778`) داخل `FULL_MOCKUP_NATIVE` (`1024×1024`) وإعادة بناء المسار المركب `composedSvgPathNative` بحلقتين مغلقتين (`svgRingCount: 2`: الحد الخارجي + تفريغ الكاميرا).

---

## 3. عقد التكامل الصارم وتسلسل الاختيار (`phoneCase.ts` & `phoneCaseGeometry.ts`)

- **`D:\kenditasarl\src\lib\phoneCase.ts`:**
  - `filterPublicPhoneBrands` و `filterPublicPhoneModels`: استبعاد أي ماركة أو موديل غير نشط (`isActive: false`) أو مؤرشف (`archived: true`).
  - `filterPublicPhoneCaseVariants`: عزل المتغيرات المتاحة بناءً على تطابق `brandId` و `modelId` النشطين فقط.
  - `resolvePhoneCaseVariantSelection`: تطبيق أولوية `variantId` ← `brandId` ← `modelId` ← `colorHex` دون أي خلط بين ألوان أو موديلات مختلفة.
  - `resolvePhoneCaseVariantGeometry`: الربط الصارم لكل متغير مع:
    1. صورة `Blank` الخاصة بنفس `(modelId, hex)` فقط دون استخدام صورة `Ready` كقالب رسم ودون استعارة صورة موديل آخر.
    2. `printArea` الحقيقي داخل `image_geometries` أو خصائص الوجه.
    3. القناع المرتبط بـ `printMaskId` والتحقق من عدم تعارضه مع `variantId`.
    4. رفض الحالات الناقصة بأكواد أخطاء صريحة (`MISSING_VARIANT`, `MISSING_META`, `MISSING_BLANK_IMAGE`, `MISSING_PRINT_AREA`, `MISSING_MASK_REFERENCE`, `INVALID_MASK_GEOMETRY`, `MISSING_SVG_OR_ALPHA_MASK`) دون توليد أي مستطيل وهمي بديل.
- **`D:\kenditasarl\src\lib\customizationConfig.ts`:**
  - إضافة الحقول المرجعية `variantKey`, `brandId`, `modelId`, `galleryExtra` ضمن `ProductImageItem` و`variantKey`, `modelId` ضمن `ImageSpecificGeometry` وحقل `phone_case_meta` ضمن `CustomizationConfig`.

---

## 4. تكامل كتالوج الهواتف وصفحة المنتج (`/api/phone-catalog` و `products/[id]/page.tsx`)

- **نقطة النهاية العامة للكتالوج (`D:\kenditasarl\src\app\api\phone-catalog\route.ts`):**
  - لأن قواعد `firestore.rules` تحصر القراءة المباشرة لمجموعتي `phone_brands` و `phone_models` بالإدارة، تم إنشاء مسار `GET /api/phone-catalog` لقراءة الماركات والموديلات النشطة غير المؤرشفة وإرجاع حقول العرض العامة فقط (`id`, `name_ar/tr/en`, `logoUrl`, `brandId`, `referenceImageUrl`, `sortOrder`).
- **صفحة تفاصيل المنتج (`D:\kenditasarl\src\app\[locale]\products\[id]\page.tsx`):**
  - دعم سلس لـ `Brand -> Model -> Color -> Variant ID`، وإخفاء منتقي المقاسات ودليل المقاسات غير المناسب للأغلفة.
  - حصر `displayImages` والمخزون على صور ومتغيرات الموديل واللون المختارين فقط.
  - تمرير `brandId`, `modelId`, `variantId`, `color` (و `previewToken` عند المعاينة) إلى روابط `DesignStudioLink`.
  - منع التخصيص والإضافة للسلة إذا كانت هندسة الموديل غير مكتملة أو إذا كان المنتج في وضع معاينة المسودة.

---

## 5. تكامل صفحة استوديو التصميم (`design-studio/[[...productId]]/page.tsx`)

- **ملف الصفحة (`D:\kenditasarl\src\app\[locale]\design-studio\[[...productId]]\page.tsx`):**
  - قراءة معلمات الرابط `variantId`, `brandId`, `modelId`, `color`, `previewToken` (بالإضافة لقراءة مراجع المتغير المحفوظة من `designs/{designId}` عند فتح تصميم سابق).
  - جلب `/api/phone-catalog` وتمرير البيانات إلى `resolvePhoneCaseVariantSelection` و `resolvePhoneCaseVariantGeometry`.
  - حصر أوجه الكفر بالوجه الداخلي المعتمد `"front"` فقط (يُعرض للمستخدم كـ `"ظهر الغلاف"` / `"Arka Yüzey"` / `"Case Back"`) وتمرير `blankImageUrl` و `printArea` المعياريين بدون أي مستطيل احتياطي عند غياب الهندسة.

---

## 6. نظام الـ ClipPath الديناميكي وتوحيده بين الكانفاس والمعاينة (`FabricCanvas.tsx`)

تم دمج المحرك الهندسي داخل `D:\kenditasarl\src\components\editor\FabricCanvas.tsx`:
- **قص العناصر على الكانفاس (`applyPrintBoundaryClip`):**
  - استخدام `buildPhoneCaseClipSvgPath` لتكوين `new fabric.Path(clipSvgPath, { absolutePositioned: true, fillRule: 'evenodd' })` مع ترك `left`/`top` ليحسبهما Fabric 5.3.0 تلقائياً من حدود المسار المركب، بحيث يختفي أي جزء من النص أو الصورة أو الملصق خارج الإطار الخارجي للكفر أو فوق حيز الكاميرا والفتحات المستثناة.
  - دعم `png_alpha_mask` عبر تحميل قناع PNG وتحويله إلى `fabric.Image` مقصوص بالإحداثيات المعايرة، بالإضافة إلى دعم كافة الأشكال الهندسية الخارجية والاستثناءات المتداخلة.
- **طبقة التوجيه البصرية (SVG Overlay) داخل منصة الرسم:**
  - عرض المسار المركب لمنطقة الطباعة بخط متقطع (`fullBackSvgPathNative` أو `lowerBadgeSvgPathNative`) مع تمييز منطقة الكاميرا المستثناة باللون الأحمر المتقطع، وإخفاء مستطيل الحدود العام لـ `phone_full_back` كي لا يتداخل بصرياً فوق فتحة الكاميرا.
- **المعاينة الحية وتوليد الصور (`generateFaceMockupPreview`):**
  - إعادة تطبيق `applyPrintBoundaryClip(obj, fnw, fnh)` داخل `StaticCanvas` قبل تصدير المعاينة لكي تطابق المعاينة والملفات المحفوظة شكل القص الفعلي للكاميرا والحدود بدقة.

---

## 7. مواضع الطباعة المعتمدة وحدودها (`placementBounds.ts`)

في `D:\kenditasarl\src\lib\placementBounds.ts` مع الإبقاء على `src\lib\printPlacementConfig.ts` متوافقاً:
- **`phone_full_back`:** يتطابق مع `printArea` المعاير للغلاف بالكامل (مع احترام تفريغ الكاميرا والزوايا عبر الـ `ClipPath` المركب).
- **`phone_lower_badge`:** يعتمد على `computePhoneCaseLowerBadgeRect` ليحافظ آلياً على تموضع الشعار السفلي أسفل استثناء الكاميرا (في المنتج الحي: `left: 359.96, top: 370.36, width: 304.08, height: 484.96`، أي بعد انتهاء منطقة الكاميرا).
- **الوضع الحر (`Free Mode`):** يستخدم حدود منطقة الطباعة المعايرة مع بقاء استثناء الكاميرا وقص الحواف فعّالاً في `applyPrintBoundaryClip` لحماية الكاميرا من الطباعة.

---

## 8. التبديل الآمن بين الألوان والموديلات داخل المحرر

- **مبدّل الماركة والموديل واللون (`FabricCanvas.tsx` — اللوحة اليمنى ودرج الجوال):**
  - تغيير **اللون** ضمن نفس الموديل (`switchColor`) يحدّث `phoneVariantId` وصورة `Blank` ورابط URL مع الحفاظ الكامل على عناصر التصميم الموجودة على الكانفاس.
  - تغيير **الموديل** أو **الماركة** (`requestPhoneModelSwitch`): إذا كان الكانفاس يحتوي على عناصر مصممة، يظهر حوار تأكيد (`pendingPhoneModelSwitch`) ينبّه العميل لاختلاف أبعاد الغلاف وفتحة الكاميرا؛ وعند الموافقة يُحدّث الموديل والمتغير والرابط وتُعاد معايرة القص الهندسي على العناصر تلقائياً.

---

## 9. الحفظ والاسترجاع والتحقق من تطابق المراجعات

- **عند الحفظ (`buildSerializedFaceJson` و `executeAction`):**
  - تجريد كائن `clipPath` العابر من JSON الكانفاس لتفادي تضخم الحجم أو تلف استرجاع Fabric، على أن يُعاد بناؤه حياً من العقد الهندسي.
  - حفظ المراجع الهندسية الكاملة في وثيقة التصميم (`designs`) وداخل `production_snapshot`: `variant_id`, `brand_id`, `model_id`, `variant_key`, `mask_id`, `mask_revision`, `calibration_revision`, `coordinate_space`, و `phone_case_snapshot`.
- **عند الاسترجاع (`fetchDesign` و `DesignStudioPage`):**
  - قراءة مراجع التصميم المحفوظ ومطابقتها عبر `resolvePhoneCaseVariantGeometry(..., expectedSavedRef)`.
  - عند اكتشاف تغير في `modelId` أو `maskId` أو `maskRevision` أو `calibrationRevision`، يظهر شريط تنبيه واضح (`phoneRevisionMismatch`) ينبّه العميل لمراجعة الموضع قبل الطلب.

---

## 10. حماية المسودات غير المنشورة ومعاينة الإدارة الآمنة (TASK 11)

- **توقيع التحقق (`draftPreviewAuth.ts` في Store و Admin):**
  - توقيع HMAC-SHA256 مرتبط حصراً بـ `(productId, uid, exp, nonce)` وبسر الخادم (`FIREBASE_SERVICE_ACCOUNT_KEY` أو `ADMIN_PREVIEW_SECRET`).
- **مسار إصدار الرابط في الإدارة (`kenditasarl-admin/src/app/api/products/preview-link/route.ts`) وزر المعاينة في صفحة التعديل (`kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx`):**
  - يتطلب `authorize(request, true, false)` ثم يصدر `previewUrl` موقّعاً ويفتح استوديو التصميم من زر **"معاينة المنتج في Design Studio"**.
- **نقطة التحقق الخادمية في المتجر (`src/app/api/products/draft-preview/route.ts`):**
  - لا تسمح بالوصول إطلاقاً اعتماداً على `productId` وحده أو `preview=true`.
  - تشترط توكن إدارة Bearer صحيح أو `previewToken` موقع مع تحقق حي من وجود المسؤول في `admins/{uid}` في Firestore.
- **الإغلاق الإلزامي للشراء:**
  - إذا كان المنتج مسودة (`is_active === false`), يفتح Studio مع شارة **معاينة مسودة الإدارة** وتُعطل وتُمنع تماماً عمليات **أضف للسلة** و **إتمام الطلب / الشراء الآن** في كل من صفحة المنتج والمحرر ونافذة المعاينة وشريط الجوال.

---

## 11. التوطين واكتمال اللغات الثلاث (`AGENTS.md`)

- تمت إضافة كافة مفاتيح التوطين الجديدة لكفرات الهواتف ومعاينة المسودة في `messages/ar.json` و `messages/tr.json` و `messages/en.json` بتطابق هيكلي 100% (`Editor.*` و `ProductPage.*`).
- باللغة التركية، التزمنا تماماً بـ `Kendin Tasarla` و `Baskı Alanı` و `Yerleşim` و `Arka Yüzey` و `Kamera Boşluğu` مع الخلو التام من الكلمات المحظورة مثل `Konum`.

---

## 12. قائمة الملفات المنشأة والمعدلة

### في مشروع المتجر (`D:\kenditasarl`):
- `src/lib/customizationConfig.ts` (تحديث حقول `ProductImageItem`, `ImageSpecificGeometry`, `CustomizationConfig`)
- `src/lib/phoneCaseGeometry.ts` (جديد — التحويل الهندسي، التفريغ البولياني، `buildPhoneCaseClipSvgPath`, `computePhoneCaseLowerBadgeRect`)
- `src/lib/phoneCase.ts` (جديد — عقد الاختيار والاستيثاق الهندسي وكشف اختلاف المراجعات)
- `src/lib/placementBounds.ts` (تحديث فرع `phone_case` لـ `phone_full_back` و `phone_lower_badge`)
- `src/lib/server/draftPreviewAuth.ts` (جديد — توقيع والتحقق من توكن معاينة المسودة)
- `src/app/api/phone-catalog/route.ts` (جديد — واجهة قراءة عامة مصفّاة للكتالوج النشط)
- `src/app/api/products/draft-preview/route.ts` (جديد — بوابة تحقق الإدارة لمعاينة المسودات)
- `src/app/[locale]/design-studio/[[...productId]]/page.tsx` (تكامل الكتالوج، بوابة المسودة، وعقد الكفر)
- `src/app/[locale]/products/[id]/page.tsx` (منتقي الماركة/الموديل/اللون، عزل الصور، بوابة المسودة)
- `src/components/editor/FabricCanvas.tsx` (الـ `ClipPath` المركب، طبقة التوجيه SVG، مبدّل الموديل وحوار التأكيد، الحفظ والاسترجاع، إغلاق الشراء في المعاينة)
- `messages/ar.json`, `messages/tr.json`, `messages/en.json` (تحديث متطابق للغات الثلاث)
- `src/lib/phoneCaseStudio.test.ts` (جديد — حزمة اختبارات وحدة وتكامل CASE-02)

### في مشروع الإدارة (`D:\kenditasarl\kenditasarl-admin`):
- `src/lib/server/draftPreviewAuth.ts` (جديد — متطابق مع المتجر)
- `src/app/api/products/preview-link/route.ts` (جديد — إنشاء رابط معاينة موقّع للمديرين فقط)
- `src/app/(admin)/products/[id]/edit/page.tsx` (إضافة زر `"معاينة المنتج في Design Studio"`)

---

## 13. نتائج الفحوصات والاختبارات والبناء

تم تشغيل كافة الفحوصات بعد آخر تعديل برمجي واجتازت بنجاح كامل:

1. **فحص AST و JSX و TypeScript في المتجر (`npm run check:canvas`):**
   - `[JSX-CHECK] ✓ AST & JSX parse clean (0 syntax errors).`
   - `[JSX-CHECK] ✓ TypeScript compilation passed cleanly.`
2. **فحص TypeScript في الإدارة (`npx tsc --noEmit`):**
   - `ADMIN_TSC_OK` (خالي من الأخطاء).
3. **حزمة اختبارات `CASE-02` الجديدة (`npx tsx --test src/lib/phoneCaseStudio.test.ts`):**
   - **8 / 8 اختبارات ناجحة (0 فشل):** تصفية الكتالوج النشط، مواءمة `PRINT_AREA_LOCAL -> FULL_MOCKUP_NATIVE` على أبعاد `1024×1024`، رفض البيانات الناقصة دون اختراع مستطيلات وهمية، `phone_lower_badge` وتدرج الدقة (`1024` مقابل `512`)، أشكال `polygon/ellipse/circle` واستثناءات متداخلة، عدم تطابق المراجعات، أمان توكن معاينة المسودة HMAC، وتطابق مفاتيح الترجمة في `ar/tr/en` وقواعد `AGENTS.md`.
4. **اختبارات التراجع في المتجر (`npx tsx --test ...`):**
   - نجحت جميع اختبارات الاستوديو والتنسيق والتسعير والحفاظ على القبعات والأكواب والتيشيرتات: `coordinateMapping.test.ts` (10/10)، `crossProjectIntegration.test.ts` (22/22)، `fabricCustomControls.test.ts` (6/6)، `fabricSmartGuides.test.ts` (9/9)، `hat02CartValidation.test.ts`، `hat02Integration.test.ts`، `integrationFixes.test.ts`، `pricing.test.ts` (15/15)، `productsExpansion.test.ts`، و `studioFaceIsolation.test.ts` (6/6). *(ملاحظة أمانة: الملف القديم غير المتعلق بالمهمة `whatsapp.test.ts` فشل فيه فحص حالة `pending` السابق لتغيّر نصه مسبقاً).*
5. **اختبارات الإدارة (`kenditasarl-admin`):**
   - **18 / 18 اختباراً ناجحاً (0 فشل)** across `phoneCaseAdmin.test.ts`, `phoneCaseCatalog.test.ts`, `phoneCaseGeometry.test.ts`, `printAreaEditor.test.ts`, `uploadDiagnostics.test.ts`.
6. **التحقق الحي قراءة فقط ضد Firebase الحقيقي (`live_verify.ts`):**
   - نجح قراءةً على المنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`geometryOk: true`، `svgRingCount: 2`، `lowerBadgeBounds: { left: 359.96, top: 370.36, width: 304.08, height: 484.96 }`، وروابط Cloudinary الحقيقية دون تعديل قاعدة البيانات).
7. **البناء الإنتاجي للمشروعين (`npm run build`):**
   - **Store (`D:\kenditasarl`):** `STORE_BUILD_OK` (Next.js 14.2.5).
   - **Admin (`D:\kenditasarl\kenditasarl-admin`):** `ADMIN_BUILD_OK` (Next.js 16.3.0 Turbopack).

> *تنبيه:* لم يتم فتح متصفح تفاعلي حي في هذه الجلسة نظراً لعدم تشغيل اختبارات UI بمتصفح Chromium مباشرة، بينما تم التحقق رياضياً وهندسياً وعبر اختبارات Node + Next Build + قراءة Firebase الحية.

---

## 14. الخطوات والتوصيات التالية

1. فتح لوحة الإدارة على المنتج المسودة `c593db2e-c7db-4f72-8b99-7811b0e0a11c` والضغط على **"معاينة المنتج في Design Studio"** للتأكد بصرياً في المتصفح (سطح المكتب والجوال) من ظهور قص الكاميرا وحيز التصميم وتعطيل زر السلة.
2. بعد رضا صاحب المشروع، يمكن في المرحلة القادمة **CASE-03** تنفيذ محرك التصدير/الإنتاج النهائي المخصص لقناع `svg_path` غير المستطيل قبل تفعيل `is_active: true`.
3. إبقاء Checkout وقواعد `firestore.rules` على وضعها الحالي إلى حين استكمال التحقق البصري ومرحلة الإنتاج.
