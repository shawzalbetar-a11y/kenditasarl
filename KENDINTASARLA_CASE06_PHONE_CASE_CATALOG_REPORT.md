# تقرير تجربة التسوق وكتالوج كفرات الهواتف — CASE-06

**المشاريع المشمولة:**
- **المتجر (Store):** `D:\kenditasarl`
- **لوحة الإدارة (Admin):** `D:\kenditasarl\kenditasarl-admin`
- **قاعدة البيانات الحية:** Firebase `kanditasarl`
- **التخزين السحابي الحقيقي:** Cloudinary `rzrq1go8`
- **المنتج المرجعي الحي الذي تم فحصه (قراءة فقط):** `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`is_active: true`, `category_id: "phone_cases"`, `base_price: 199`, **4 متغيرات فعلية** عبر 3 موديلات من ماركة `apple_iphone_f47831ee`: `iPhone 16`، `iPhone 16 Pro` بلونين أسود وأبيض، و`iPhone 16 Pro Max`).

---

## 1. السبب الحقيقي لطريقة عرض الموديلات الحالية والمشكلات المرصودة

1. **انهيار تجميع الموديلات في دالة التوسيع العامة (`getExpandedProductsFromData` في `src/lib/products.ts`):** كانت الدالة تجمع صور المنتج بناءً على `colorHex` فقط دون النظر إلى `modelId` أو `brandId` أو وثيقة المتغير. ومع وجود 4 متغيرات بألوان `#000000` (لثلاثة موديلات مختلفة) و`#ffffff` (لـ iPhone 16 Pro فقط)، كانت تتقلص كلها في بطاقتي لون عامة تخلط صور `iPhone 16` و`iPhone 16 Pro` و`iPhone 16 Pro Max` دون إبراز اسم الموديل أو مخزونه أو سعره الخاص.
2. **غياب مسار وقسم مخصص لكفرات الهواتف:** لم يكن هناك مسار `/[locale]/phone-cases` ولا روابط له في `Header` و`Footer` والصفحة الرئيسية.
3. **تعارض عنوان "الواجهة الأمامية" واختلاط التحديد الأولي في صفحة تفاصيل المنتج (`[id]/page.tsx`):**
   - دالة `getFaceLabel` واستخراج `images` كانت تستخدم مفتاح `frontFace` (`"الواجهة الأمامية"` / `"Ön Yüz"`) بدل تسمية ظهر الكفر (`"ظهر الكفر"` / `"Arka Yüzey"` / `"Case Back"`).
   - كتلة التهيئة العامة للألوان كانت تعيد تعيين `selectedColor` بناءً على `fetchedVariants[0]` بعد اختيار متغير الكفر، ولم تكن `brandId`, `modelId`, `variantId` تُحفظ في عنوان URL عبر `window.history.replaceState` عند التبديل.
   - استخدام حشوة مزدوجة كبيرة أعلى الصفحة مع عتبة تمرير مؤشر الماوس (`e.clientY < 150`) في `Header.tsx` كان يتسبب عند التمرير في نزول النافبار فوق عنوان المنتج وتبويبات Ready وBlank.
4. **اختلاف أبعاد موضع الطباعة في المحرر (`FabricCanvas.tsx` و`printPlacementConfig.ts`):**
   - دالة `resolvePlacementDisplayDimensions` كانت تستقبل `productData?.config` الأولي (غير المحدث مع تبديل الموديل) وتطابق `raw_images` باللون فقط (`selectedColor`) بدون `variantKey` أو `modelId`؛ فكان `#000000` يقرأ أبعاد أول صورة `#000000` (`7.5×16.12 cm` لـ iPhone 16 Pro) في الشريط العلوي/الجانبي حتى بعد التبديل إلى `iPhone 16` (`7.5×15.67 cm`) أو `iPhone 16 Pro Max` (`7.5×16.11 cm`).
   - كذلك كانت `calculateRealTimeObjectDimensions` في `FabricCanvas.tsx` تعتمد `spec.dimensions.recommended.widthCm` بدل الأبعاد المعايرة الفعلية `pBounds.calibratedWidthCm`.
5. **غياب ترجمة `phone_cases` في جدول منتجات Admin:** قائمة المنتجات في لوحة الإدارة كانت تفحص فقط `tshirts` / `hoodies` / `mugs` / `hats` وتترك `phone_cases` كما هي كنص خام.

---

## 2. آلية عرض الموديلات المستقلة دون تكرار مستندات المنتجات

تم إنشاء طبقة إسقاط مشتقة نقية (Pure Projection Layer) في:
- `D:\kenditasarl\src\lib\phoneCaseCatalogProjection.ts` (`projectPhoneCaseCatalogCards`)
- المحمّل الخادمي الخفيف في `D:\kenditasarl\src\lib\server\phoneCaseCatalog.ts` (`fetchPublishedPhoneCaseCatalogData`)

**مبادئ العمل المؤكدة:**
- **صفر تكرار في Firestore:** تبقى المنتجات متعددة المتغيرات كما هي دون إنشاء مستندات منتجات إضافية أو تنفيذ أي Migration.
- **عزل التجميع:** في الوضع الافتراضي (`catalogDisplayMode = "model"`) تُجمّع المتغيرات المفعّلة حصرياً حسب مفتاح `Product ID + Brand ID + Model ID`.
- لا يتم دمج متغيرات موديلات مختلفة، ولا يتم دمج كفرات من منتجات أو خامات مختلفة حتى لو اشتركت في نفس موديل الهاتف.
- يحتفظ كل خيار لوني داخل البطاقة بمعرف المنتج الحقيقي ومعرف المتغير الثابت (`variantId`) وسعره الفعلي ومخزونه المستقل.
- يتم استبعاد أي منتج غير منشور (`is_active: false`) أو ماركة/موديل/متغير معطل أو مؤرشف تلقائياً.

---

## 3. إعدادات الكتالوج داخل Admin

تم توسيع `PhoneCaseMeta` في `D:\kenditasarl\kenditasarl-admin\src\lib\phoneCase.ts` و`D:\kenditasarl\src\lib\phoneCase.ts` بإعدادات اختيارية متوافقة مع البيانات القديمة (Fallback آمن):
- **`catalogDisplayMode`:**
  - `"model"` (الافتراضي لكفرات الهواتف): بطاقة مستقلة لكل موديل مع تجميع ألوانه.
  - `"product"`: بطاقة واحدة للمنتج بأكمله.
  - `"variant"`: بطاقة مستقلة لكل متغير (`موديل + لون`).
- **`featuredModelIds`:** قائمة اختيار متعددة للموديلات المتوفرة داخل المنتج لتحديد ما يظهر منها في الصفحة الرئيسية.
- واجهة الإعدادات داخل `D:\kenditasarl\kenditasarl-admin\src\components\admin\PhoneCaseConfigPanel.tsx` تدعم الحفظ وإعادة التحميل من `phone_case_meta` في Firestore وتصفية القيم المزالة في `buildPhoneCaseMetaPayload`.
- **ترجمة Admin (`TASK 11`):** تم إضافة دالة `formatAdminCategoryLabel` في `D:\kenditasarl\kenditasarl-admin\src\app\(admin)\products\page.tsx` لعرض `phone_cases` كـ **"كفرات هواتف"** مع الحفاظ على المعرف الداخلي `phone_cases`.

---

## 4. صفحة قسم كفرات الهواتف (`/phone-cases`) والتنقل

- **المسار المخصص:** `D:\kenditasarl\src\app\[locale]\phone-cases\page.tsx` (`/[locale]/phone-cases`، يعمل بـ `force-dynamic` لضمان ظهور التعديلات المحفوظة من Admin فوراً).
- **الواجهة التفاعلية:** `D:\kenditasarl\src\components\ui\PhoneCasesCatalogClient.tsx` و`D:\kenditasarl\src\components\product\PhoneCaseModelCard.tsx`.
- **نقاط الإدراج المكتملة (`TASK 1`):**
  - Desktop Navbar، شريط الاستوديو الجانبي، وقائمة الموبايل في `D:\kenditasarl\src\components\layout\Header.tsx` (بأيقونة `Smartphone`).
  - `D:\kenditasarl\src\components\layout\Footer.tsx` مع ترجمة كافة روابط الفوتر في اللغات الثلاث.
  - أقسام "صمم بنفسك" داخل الاستوديو في `D:\kenditasarl\src\components\editor\ProductSelector.tsx` (تطلب `/api/phone-cases?mode=blank` وتعرض موديلات الهواتف المستقلة).
  - مسار التنقل (`Breadcrumbs`) في صفحة القسم وصفحة تفاصيل الكفر.
  - صفحة كل المنتجات `D:\kenditasarl\src\app\[locale]\products\page.tsx`.
  - الترجمات الثلاثية المتطابقة في `messages/{ar,tr,en}.json`: `كفرات الهواتف` / `Telefon Kılıfları` / `Phone Cases`.

---

## 5. آلية البحث والفلترة والتبديل (Admin → Catalog)

- توليد فلاتر **الماركات** و**الموديلات** و**الألوان** و**أنواع الكفر** ونطاق **الأسعار** تلقائياً عبر `extractPhoneCaseFilterOptions` من المنتجات المنشورة والمتغيرات النشطة فقط (بدون قوائم ثابتة داخل الكود، وبدون عرض ماركات ليس لها منتجات منشورة مثل `Samsung`).
- الفلترة والترتيب (`filterAndSortPhoneCaseCards`) تعمل على **كامل مجموعة النتائج الصحيحة** قبل تقسيم الصفحات (`Load More` بدفعات `24` بطاقة)، وتدعم: البحث بالاسم/الموديل/الماركة، الماركة، الموديل المنسدل المترابط، اللون، نوع الكفر، الحد الأقصى للسعر، المتاح في المخزون فقط، والترتيب (الأحدث، السعر من الأقل/الأعلى، الأكثر مبيعاً).
- نقطة `GET /api/phone-cases` في `D:\kenditasarl\src\app\api\phone-cases\route.ts` تسترجع البيانات الخفيفة فقط وتستبعد بيانات الماسك والهندسة الثقيلة لسرعة الأداء مع مئات الموديلات.

---

## 6. طريقة عرض Ready وBlank

داخل صفحة القسم يوجد مبدّل واضح بين 3 أوضاع:
1. **`جميع الكفرات` (`all`):** يعرض بطاقة واحدة مستقلة لكل موديل مع تجميع ألوانه.
2. **`المنتجات الجاهزة` (`ready`):** يعرض الموديلات التي تملك صوراً جاهزة حقيقية (`readyImageUrl`) ويستخدم صور Ready فقط (دون Fallback لصور Blank).
3. **`صمم بنفسك` (`blank`):** يعرض الموديلات القابلة للتخصيص التي تملك موكاب `blankImageUrl` فقط، مع زر مباشر لفتح الاستوديو بالمتغير الصحيح.

---

## 7. طريقة تجميع الألوان

- في `iPhone 16 Pro`: تضم البطاقة الواحدة اللونين `#000000` و`#ffffff`، وتبديل اللون داخل البطاقة يحدث الصورة والسعر (`effectivePrice`) وحالة التوفر ورابط الاستوديو والتفاصيل فوراً وفق المتغير المطابق.
- في `iPhone 16` و`iPhone 16 Pro Max`: يظهر اللون `#000000` فقط ولا يظهر اللون الأبيض إطلاقاً لعدم وجود متغير أبيض لهما.

---

## 8. تمرير المتغير إلى صفحة المنتج والمحرر واستمرارية التحديث

- تبني البطاقة روابط تحمل `productId` و`brandId` و`modelId` و`variantId` و`color` و`type` عبر `buildPhoneCaseDetailHref` و`buildPhoneCaseStudioHref`.
- في صفحة التفاصيل (`D:\kenditasarl\src\app\[locale]\products\[id]\page.tsx`):
  - تم عزل تهيئة الكفرات عن منطق الملابس العام حتى لا يُستبدل اللون/المتغير بـ `variants[0]`.
  - يتم تحديث URL عبر `window.history.replaceState` لـ `brandId` و`modelId` و`variantId` و`color` و`type` بحيث لا تضيع الحالة بعد تحديث الصفحة (F5).
  - عند تمرير متغير أو موديل مفقود أو معطل، يظهر تنبيه واضح للمستخدم مع رابط للعودة لصفحة كفرات الهواتف.
  - عند تبديل الموديل إلى موديل آخر لا يدعم اللون السابق، يُختار لون صالح مع إظهار إشعار `colorSwitchedNotice`.
  - تم تصحيح تسمية الوجه إلى **`ظهر الكفر`** / **`Arka Yüzey`** / **`Case Back`**.
  - تقليص الحشوة المزدوجة في الصفحة وتعديل حساسية hover للنافبار في `Header.tsx` (`e.clientY < 48`) منعاً لتداخل عنوان المنتج وأزرار Ready/Blank مع Navbar.

---

## 9. نتيجة التحقق من أبعاد كل موديل (Live Firebase `c593db2e-c7db-4f72-8b99-7811b0e0a11c`)

تم إجراء فحص قراءة فقط مقابل البيانات الحية على جميع المتغيرات الأربعة والتحقق من تطابق `physicalDimensionsCm` في `resolvePhoneCaseVariantGeometry` مع `resolvePlacementDisplayDimensions` بعد تمرير `effectiveStudioConfig` و`variantKey` و`modelId`:

| الموديل | اللون | `Variant ID` | الأبعاد الهندسية (`cm`) | الأبعاد المعروضة (`cm`) | الحالة |
|---|---|---|---|---|---|
| Apple iPhone 16 | `#000000` | `6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb` | `7.5 × 15.67` | `7.5 × 15.67` | متطابق 100% |
| Apple iPhone 16 Pro | `#ffffff` | `a7000f9d-141e-43c3-b8c6-bd1e49cf40ca` | `7.5 × 15.47` | `7.5 × 15.47` | متطابق 100% |
| Apple iPhone 16 Pro Max | `#000000` | `bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c` | `7.5 × 16.11` | `7.5 × 16.11` | متطابق 100% |
| Apple iPhone 16 Pro | `#000000` | `ddeb8b4e-161a-479d-b106-0170f5b734b9` | `7.5 × 16.12` | `7.5 × 16.12` | متطابق 100% |

---

## 10. الملفات المعدلة والمنشأة

### لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`)
1. `src/lib/phoneCase.ts` — إضافة `PhoneCaseCatalogDisplayMode` و`catalogDisplayMode` و`featuredModelIds` في `PhoneCaseMeta` و`buildPhoneCaseMetaPayload`.
2. `src/components/admin/PhoneCaseConfigPanel.tsx` — إضافة إعدادات عرض الكتالوج والموديلات المميزة في الصفحة الرئيسية.
3. `src/app/(admin)/products/page.tsx` — ترجمة معرف القسم `phone_cases` إلى **"كفرات هواتف"** ودعمه في البحث.
4. `src/app/(admin)/products/new/page.tsx` و`src/app/(admin)/products/[id]/edit/page.tsx` — توحيد تسمية `كفرات هواتف (Phone Cases)`.
5. `src/lib/phoneCaseAdmin.test.ts` — إضافة اختبار حفظ واسترجاع `catalogDisplayMode` و`featuredModelIds`.

### المتجر (`D:\kenditasarl`)
1. `src/lib/phoneCase.ts` — إضافة `catalogDisplayMode` و`featuredModelIds` ودوال ترجمة `caseType` و`material`.
2. `src/lib/phoneCaseCatalogProjection.ts` *(جديد)* — طبقة الإسقاط المشتقة، التجميع، الفلترة، الترتيب، الموديلات المميزة، وبناء الروابط.
3. `src/lib/server/phoneCaseCatalog.ts` *(جديد)* — محمل بيانات خفيف من Firebase يستبعد الماسكات والهندسة الثقيلة.
4. `src/app/api/phone-cases/route.ts` *(جديد)* — واجهة `/api/phone-cases` مع دعم `mode` و`featured` والفلاتر وPagination.
5. `src/components/product/PhoneCaseModelCard.tsx` *(جديد)* — بطاقة موديل مستقلة مع مبدل الألوان وتحديث الصورة/السعر/المخزون والروابط.
6. `src/components/ui/PhoneCasesCatalogClient.tsx` *(جديد)* — واجهة قسم كفرات الهواتف مع Breadcrumbs وReady/Blank/All وجميع الفلاتر.
7. `src/app/[locale]/phone-cases/page.tsx` *(جديد)* — صفحة القسم المستقل `/[locale]/phone-cases`.
8. `src/components/layout/Header.tsx` و`src/components/layout/Footer.tsx` و`src/app/[locale]/layout.tsx` — إضافة روابط كفرات الهواتف، تعريب وترجمة الفوتر، ومنع تداخل النافبار.
9. `src/app/[locale]/page.tsx` و`src/app/[locale]/products/page.tsx` — قسم كفرات الهواتف المميزة في الرئيسية وإسقاط الموديلات في صفحة كل المنتجات.
10. `src/components/editor/ProductSelector.tsx` و`src/app/[locale]/design-studio/[[...productId]]/page.tsx` — دعم اختيار موديل كفر الهاتف مباشرة من قائمة "صمم بنفسك" في الاستوديو.
11. `src/app/[locale]/products/[id]/page.tsx` — Breadcrumbs، الماركة والموديل والخامة، تصحيح `ظهر الكفر`، حفظ المتغير في URL، إشعارات تبديل اللون/المتغير غير المتاح، ومنع تداخل الهيدر.
12. `src/lib/printPlacementConfig.ts` و`src/components/editor/FabricCanvas.tsx` — تمرير `effectiveStudioConfig` و`variantKey` و`modelId` واستخدام الأبعاد المعايرة الفعلية في كل مواضع المحرر.
13. `messages/ar.json` و`messages/tr.json` و`messages/en.json` — إضافة جميع المفاتيح الجديدة بتطابق 100% بين اللغات الثلاث.
14. `src/lib/phoneCaseCatalogProjection.test.ts` *(جديد)* — اختبارات شاملة لوظائف CASE-06.

---

## 11. نتائج الاختبارات والبناء والفحص الحي

تم تشغيل كافة الفحوصات التالية بعد الانتهاء من كل التعديلات ونجحت جميعها برمز خروج `0`:

1. **لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
   - `npx tsc --noEmit` → نجاح (`Exit Code 0`).
   - `tsx --test` على المجموعات الست (`phoneCaseProduction.test.ts`, `phoneCaseAdmin.test.ts`, `phoneCaseCatalog.test.ts`, `phoneCaseGeometry.test.ts`, `printAreaEditor.test.ts`, `uploadDiagnostics.test.ts`) → **`24/24` ناجح** (`fail 0`, `skipped 0`).
   - `npm run build` (`Next.js 16.3.0 Turbopack`) → **نجاح (`Exit Code 0`، `25/25` صفحة ومسارات API)**.

2. **المتجر (`D:\kenditasarl`):**
   - `npm run check:canvas` (AST + JSX + `tsc --noEmit` الكامل) → **نجاح (`Exit Code 0`)**.
   - المجموعات الاختبارية التسع (`phoneCaseCatalogProjection.test.ts`, `phoneCaseStudio.test.ts`, `phoneCaseCheckout.test.ts`, `hat02CartValidation.test.ts`, `hat02Integration.test.ts`, `pricing.test.ts`, `studioFaceIsolation.test.ts`, `coordinateMapping.test.ts`, `crossProjectIntegration.test.ts`) → **نجاح كامل (`Exit Code 0`، `fail 0`, `skipped 0`)**.
   - `npm run build` (`Next.js 14.2.5`) → **نجاح (`Exit Code 0`، `16/16` صفحة بما فيها `/[locale]/phone-cases` و`/api/phone-cases`)**.

3. **الفحص الحي للقراءة فقط (`kanditasarl`):**
   - أكد وجود منتج منشور واحد، وإسقاط **3 بطاقات موديلات** مستقلة في أوضاع `all` و`ready` و`blank`، وتجميع اللونين في `iPhone 16 Pro` فقط، وظهور `Apple iPhone` فقط في فلاتر الماركات، وتطابق `variantDimensionAudit` (`dimsMatch: true`) لكل المتغيرات الأربعة.

---

## 12. صور الواجهة

- لم يتم تشغيل خوادم Dev حية ولا التقاط لقطات شاشة متصفح في هذه الجلسة؛ تم التحقق برمجياً من مكونات DOM والتوجيه والترجمات وبناء الإنتاج بنجاح. يمكن لخطوة الاختبار اليدوي أدناه التحقق البصري المباشر في المتصفح على الكمبيوتر والموبايل.

---

## 13. خطوات الاختبار اليدوي (لصاحب المشروع)

1. شغّل المتجر (`npm run dev` في `D:\kenditasarl`) ولوحة الإدارة (`npm run dev` في `D:\kenditasarl\kenditasarl-admin`).
2. افتح صفحة **المنتجات** في Admin وتأكد من ظهور تصنيف المنتج المرجعي باسم **`كفرات هواتف`** بدلاً من `phone_cases`.
3. ادخل إلى تعديل المنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c` وتصفّح قسم **"طريقة عرض المنتج في كتالوج المتجر"** و**"الموديلات المميزة في الصفحة الرئيسية"**.
4. افتح المتجر على الكمبيوتر والموبايل (`http://localhost:3000/ar` أو `/tr` أو `/en`) وتحقق من:
   - ظهور قسم **كفرات الهواتف / Telefon Kılıfları / Phone Cases** في الـ Navbar وقائمة الموبايل والفوتر.
   - ظهور قسم **"كفرات الهواتف المميزة"** في الصفحة الرئيسية ورابط **"عرض جميع كفرات الهواتف"**.
5. ادخل إلى `/ar/phone-cases`:
   - تأكد من ظهور الموديلات الثلاثة (`iPhone 16`، `iPhone 16 Pro` بلونين أسود وأبيض، `iPhone 16 Pro Max`) كبطاقات مستقلة.
   - بدّل اللون داخل بطاقة `iPhone 16 Pro` وتأكد من تحديث الصورة والسعر والمخزون، وعدم ظهور اللون الأبيض في بطاقة `iPhone 16`.
   - جرب البحث عن `Pro Max` وفلتر الماركة (`Apple iPhone` فقط) والتبديل بين **المنتجات الجاهزة** و**صمم بنفسك**.
6. افتح بطاقة `iPhone 16 Pro` (أو `iPhone 16`) إلى صفحة تفاصيل المنتج:
   - تحقق من عدم تداخل العنوان وأزرار Ready/Blank مع Navbar.
   - تحقق من تسمية الوجه باسم **ظهر الكفر** / **Arka Yüzey** / **Case Back**.
   - بدّل الموديل داخل صفحة التفاصيل وحدث الصفحة (`F5`) للتأكد من حفظ الموديل والمتغير واللون والوضع في URL.
7. اضغط **"صمم بنفسك الآن"** لفتح `Design Studio` وتحقق من تطابق الأبعاد المعروضة أعلى المحرر وداخل إطار منطقة الطباعة لكل من `iPhone 16` (`7.5×15.67 cm`) و`iPhone 16 Pro Max` (`7.5×16.11 cm`) و`iPhone 16 Pro` (`7.5×16.12` / `15.47 cm`).

---

## 14. أي قيود متبقية

- الميزات المستقلة بالمتجر (إسقاط الموديلات، صفحة `/phone-cases`، الفلاتر، وتحديثات Admin لـ `catalogDisplayMode` و`featuredModelIds`) مكتملة برمجياً، أما تفعيل `featuredModelIds` المخصص على المنتج الحي فيتوقف على قيام صاحب المشروع باختياره وحفظه من صفحة تعديل المنتج في Admin (وهو يعمل حالياً بتوافقية Fallback تحدّ الموديلات التلقائية على الرئيسية).
- لم تُلتقط صور واجهة مرئية من المتصفح خلال هذه المهمة؛ يُنصح بمراجعة الواجهة عملياً على الكمبيوتر والموبايل ضمن خطوات الاختبار اليدوي.
