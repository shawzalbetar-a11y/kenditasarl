# KENDIN TASARLA — CASE-07: معمارية Firestore V2 القابلة للتوسع لكفرات الهواتف

## 1. ملخص فحص البنية الحالية (V1 Live Inspection)

تم فحص المنتج المرجعي الحي `products/c593db2e-c7db-4f72-8b99-7811b0e0a11c` والمجموعات المرتبطة (`phone_brands`, `phone_models`, `designs`) في وضع القراءة فقط دون أي كتابة أو تعديل:

- **حجم وثيقة المنتج الأم (V1) عند 4 متغيرات فقط:** `27,478` بايت (`2.62%` من حد Firestore البالغ `1,048,576` بايت).
- **أسباب التضخم والتكرار المكتشفة في V1:**
  - حقل `images` (8 عناصر): `4,260` بايت (مع الحقل: `4,267` بايت).
  - حقل `customization_config`: `12,997` بايت، يتضمن `image_geometries` (`2,692` بايت) **بالإضافة إلى نسخة مكررة بالكامل** من `phone_case_meta` بحجم `9,440` بايت.
  - حقل `phone_case_meta` المستقل: `9,456` بايت، يتضمن `masks` (`7,600` بايت) و `variantMetadata` (`1,380` بايت).
- **متوسط العبء الإضافي لكل متغير على الوثيقة الأم في V1:** `6,228` بايت/متغير؛ مما يعني بلوغ حد `1 MiB` عند ~168 متغيراً (~84 موديلاً بلونين)، وفشل الحفظ والكتالوج تماماً قبل الوصول إلى 500 أو 1,000 موديل.
- **المجموعات الفرعية الحية قبل V2:** `variants` فقط (4 وثائق بأحجام `1,007` و `996` و `1,023` و `1,015` بايت، تحتوي `sizes: { Standard: 10 }` و `stock_revision: 6..10` مع `stock: null` و `price: null`).
- **كتالوج الماركات والموديلات:** 3 ماركات (`phone_brands`) و 5 موديلات (`phone_models`: 3 Apple و 2 Samsung S24/S24 Ultra لم تُنشأ لها متغيرات بعد).

---

## 2. تصميم Firestore Architecture V2 (فصل التخزين ومسار القراءة السريع)

تعتمد V2 على علم صريح على الوثيقة الأم:

- `variantStorageVersion: 2`
- `schemaVersion: 2`

### توزيع المجموعات والوثائق:
1. **`products/{productId}` (الوثيقة الأم — حجم ثابت ~2 KB):**
   - تحتفظ بالهوية العامة (`name_*`, `base_price`, `is_active`, `category_id`, `catalogDisplayMode`, `caseType`, `material`, و `featuredModelIds` بحد أقصى `20` عنصراً بدون تخزين مصفوفات `brandIds`/`modelIds` غير المحدودة).
   - تُحذف منها مصفوفات الصور الثقيلة لكل متغير و `masks` و `image_geometries` والنسخة المكررة من `customization_config.phone_case_meta`.
2. **`products/{productId}/variants/{variantId}` (~1.1 KB للوثيقة):**
   - تخزن بيانات اللون والسعر والمخزون وحالة النشر ومؤشر المعايرة النشط (`activeCalibrationRevisionId`) وحقل المراجعة التفاؤلية (`revision`) والمصدر الموحد للمخزون (`stock` + `sizes.Standard` متزامنان داخل كل Transaction).
   - حالة النشر الصريحة: `draft | ready | published | disabled | archived` (ولا يُسمح بعرض غير `published` للعملاء).
3. **`products/{productId}/calibrations/{revisionId}` (~3.7 KB للوثيقة):**
   - مراجعات معايرة غير قابلة للتعديل (Immutable Revisions) تحتوي على `printRect`, `coordinateSpace`, `physicalDimensionsCm`, `outerShape`, `outerPrintableRect`, `exclusions`, `printArea`, `mask`, `maskRevision`, `calibrationRevision`, `approvalStatus: "draft" | "approved" | "archived"`.
   - لا تُقرأ إلا عند فتح محرر التصميم، أو معايرة الموديل في الإدارة، أو التحقق داخل معاملة Checkout لمتغير واحد فقط.
4. **`products/{productId}/catalog_models/{catalogModelId}` (~2–3.3 KB لكل موديل):**
   - Read-Model مجمّع مسبقاً على مستوى `(brandId__modelId)` للعرض السريع في صفحة المتجر وجدول الإدارة (25 موديل/صفحة عبر Cursor Pagination) دون الحاجة لتحميل `calibrations`.
5. **`products/{productId}/variant_keys/{normalizedKeyDocId}`:**
   - وثيقة قفل ذرية تُفحص وتُنشأ داخل Transaction لمنع تكرار نفس `(brandId, modelId, normalizedColorHex)` تحت التزامن.

---

## 3. طبقة التوافق V1 / V2 وحماية المسارات القائمة

- **ملفات العقود والمحولات المضافة:**
  - `D:\kenditasarl\src\lib\phoneCaseV2.ts`
  - `D:\kenditasarl\kenditasarl-admin\src\lib\phoneCaseV2.ts`
  - `D:\kenditasarl\src\lib\server\phoneCaseV2Reader.ts`
  - `D:\kenditasarl\src\app\api\phone-cases\variant-geometry\route.ts`
- **تكامل المتجر والدفع والإنتاج:**
  - **الكتالوج (`/api/phone-cases` عبر `src/lib/server/phoneCaseCatalog.ts`):** يقرأ V2 مباشرة من `catalog_models` حيث `publishedCount > 0` دون تحميل المعايرات أو المسودات.
  - **تفاصيل المنتج و Design Studio (`/products/[id]` و `/design-studio/[...]`):** عند `variantStorageVersion === 2` يتم ترطيب المتغيرات المنشورة والمعايرات المعتمدة عبر `/api/phone-cases/variant-geometry`، بينما تستخدم روابط الاختبار والمراجعة الإدارية (`/api/products/draft-preview`) التحقق الخادمي الصارم (`previewToken` + فحص `admins/{uid}`).
  - **Checkout & Production (`src/lib/server/checkout.ts`):** يتحقق داخل المعاملة عبر `resolvePhoneCaseGeometryInCheckoutTx`: يرفض أي متغير غير منشور (`!isV2VariantPublished`) للعملاء حتى لو كانت الوثيقة الأم نشطة، ويقبل وضع اختبار الإدارة المصرح به فقط، ثم يخفض `stock` و `sizes.Standard` معاً بتزامن كامل مع توليد Production Snapshot 4C.1 متطابق تماماً مع V1.

---

## 4. نتائج اختبارات السعة القياسية (10 / 100 / 500 / 1000 موديل)

تم قياس السعة الفعلي عبر اختبار `src/lib/phoneCaseV2Scale.test.ts` (`BENCHMARK_METRICS`):

| عدد الموديلات | حجم الوثيقة الأم V1 (بايت) | حالة V1 بالنسبة لحد 1 MiB | حجم الوثيقة الأم V2 (بايت) | زمن استعلام صفحة الإدارة (25/صفحة) |
|---:|---:|---|---:|---:|
| **10** | `63,130` | آمن (6.0%) | `442` | `4.85 ms` |
| **100** | `634,630` | خطر التمدد (60.5%) | `442` | `4.74 ms` |
| **500** | `3,197,830` | **تجاوز حد 1 MiB — يفشل الحفظ** | `442` | `14.62 ms` |
| **1000** | `6,401,830` | **تجاوز حد 1 MiB (6.1x) — مستحيل** | `442` | `22.72 ms` |

---

## 5. مقترحات قواعد الأمان والفهارس (للمراجعة فقط — غير منشورة)

- مسودة القواعد المقترحة: [`kenditasarl_firestore_rules_v2_candidate.rules`](file:///D:/kenditasarl/kenditasarl_firestore_rules_v2_candidate.rules) — تمنع الكتابة المباشرة من العميل على `variants` و `calibrations` و `catalog_models` و `variant_keys`، وتتحقق بصرامة في أي قراءة عامة لـ `calibrations` أو `catalog_models` أو `variants` من أن المنتج الأم نشط (`is_active == true`) **و** المتغير منشور (`status == 'published'`) مع منع كشف معايرة أي متغير غير منشور أو منتج معطل.
- مسودة الفهارس المقترحة: [`firestore.indexes.v2.candidate.json`](file:///D:/kenditasarl/firestore.indexes.v2.candidate.json) — فهارس `catalog_models` و `variants` و `calibrations`.
- **لم يتم تعديل أو نشر قواعد Firestore أو الفهارس الحية.**

---

## Universal Product Architecture & Future Extensibility

### 1. العقود العامة المشتركة لجميع المنتجات
تم فصل العقود المشتركة في الملف الموحد [`universalProduct.ts` (المتجر)](file:///D:/kenditasarl/src/lib/universalProduct.ts) و [`universalProduct.ts` (الإدارة)](file:///D:/kenditasarl/kenditasarl-admin/src/lib/universalProduct.ts) بحيث تُبنى عليها عقود `phoneCaseV2.ts` دون فرض خصائص الهواتف (`brandId`, `modelId`) على الفئات الأخرى:
- `UniversalProductFamily`: الهوية العامة، التصنيف (`category`), نوع المنتج (`UniversalProductType`), روابط المجموعات التجارية غير المكررة (`collectionIds`), `base_price`, `is_active`, ومؤشر التخزين `variantStorageVersion`.
- `UniversalProductVariant`: المعرّف، `productId`, `sku`, `attributes` (من نوع Discriminated Union), `variantKey`, `price`, المخزون المعتمد `stock`, `sizes` المشتقة عند التوافق، `revision`, `stock_revision`, `status`, و `activeCalibrationRevisionId`.
- `UniversalCalibrationRevision`: تدعم كلا المسارين المرجعيين (`products/{productId}/calibrations/{revisionId}` المستخدم فعلياً في CASE-07، وكذلك المسار المستقبلي `variants/{variantId}/calibrations/{revisionId}` المعرف في مسودة القواعد) مع فصل `surfaceId` و `geometryType` و `printMethod`.
- `UniversalCatalogSummary`: ملخص الكتالوج المجمّع مسبقاً.

### 2. العقود المتخصصة بكفرات الهواتف
تظل عقود كفرات الهواتف (`PhoneCaseVariantV2Record`, `PhoneCaseCalibrationRevisionDoc`, `PhoneCaseCatalogModelDoc`, `PhoneCaseRepository`, `PhoneCaseGeometryAdapter`, `PhoneCaseVariantValidator`) مبنية فوق الأساس المشترك لتوفير التحقق من الكاميرا والزوايا وتصفية الماركات والموديلات وأقنعة السبليميشن 2D دون تلويث العقود العامة للتيشيرتات أو الأكواب.

### 3. طريقة دعم خصائص أنواع المنتجات المختلفة (Typed Product Attributes)
تعتمد البنية على **Discriminated Union (`TypedVariantAttributes`)** مع مدقق خادمي صريح (`validateTypedVariantAttributes`) ومولّد تفرد (`computeUniversalVariantUniquenessKey` / `makeUniversalVariantKeyDocId`):
- `phone_case`: `brandId`, `modelId`, `colorHex`, `caseType`, `material`
- `tshirt` / `hoodie`: `colorHex`, `size`
- `mug`: `colorHex`, `capacityMl`, `mugStyle`
- `hat`: `colorHex`, `size`, `hatStyle`
- `pen`: `colorHex`, `material`, `penStyle`
- `keychain` / `photo_frame` / `cushion` / `bag` / `accessory` / `personalized_gift` / `corporate_gift` / `heart_product` / `seasonal_product`: `colorHex`, `shape`, `size`, `material`
يُمنع تخزين كائنات عشوائية غير متحقق منها، كما يُحظر تكرار `id` أو `price` أو `stock` داخل `attributes`.

### 4. طريقة دعم المنتجات V1 و V2 معاً
يُحدد حقل `variantStorageVersion` (`1` افتراضياً أو `2` صراحة) مصدر الحقيقة لكل منتج على حدة. يقرأ المتجر ولوحة الإدارة والدفع كل منتج عبر المحول المناسب (`V1` يقرأ مصفوفاته المعتادة و `V2` يقرأ المجموعات الفرعية المفصولة) دون خلط أو فرض ترحيل شامل.
**مصدر الحقيقة للمخزون في V2:** حقل `stock` هو القيمة المعتمدة الوحيدة (`Authoritative`)، ويُشتق حقل `sizes.Standard` متزامناً معه من نفس دالة الكتابة الذرية (`buildSyncedStockPayload`) داخل كل Transaction (في Checkout، والتعديل الفردي، والتعديل الجماعي، والترحيل) دون السماح بتعديل مستقل لقيمتين.

### 5. طريقة توسيع البنية مستقبلاً للأكواب والقبعات والملابس والإكسسوارات والهدايا
عند إضافة فئة جديدة (مثل الأقلام `pen` أو الوسائد `cushion` أو الميداليات `keychain`)، يتم فقط:
1. استخدام فرع الـ `TypedVariantAttributes` الخاص بها.
2. تسجيل قدرات المحرك المطلوبة في `PRODUCTION_ENGINE_CAPABILITIES` بعد تنفيذ الريندر الفعلي لها.
3. استخدام نفس مسارات `products/{productId}/variants` و `calibrations` و `variant_keys` دون تغيير مخطط قاعدة البيانات.

### 6. استراتيجية Categories و Collections
تفصل البنية بين: `Category` (الفئة الأساسية)، و `Product Type` (النوع الفني)، و `Product Family` (وثيقة المنتج الأم)، و `Variant` (النسخة القابلة للشراء)، و `Collection` (المجموعات التجارية/المناسبات مثل عيد الأم وعيد الحب وهدايا الشركات)، و `Design Template`، و `Print Method`. تظهر المنتجات ضمن المناسبات عبر مرجع `collectionIds` أو وثائق Collections مستقلة دون تكرار مستند المنتج أو مخزونه.

### 7. حدود قدرات محرك الإنتاج الحالي
يميز السجل `PRODUCTION_ENGINE_CAPABILITIES` (`isEngineCapabilitySupported`) بوضوح بين ما يدعمه المحرك 4C.1 فعلياً اليوم (`rectangle`, `rounded_rectangle`, `circle`, `ellipse`, `polygon`, `exclusion_zones`, `multiple_faces` عبر `DTF` و `Sublimation`) وبين القدرات المعلنة معمارياً للمستقبل ولكنها غير مدعومة إنتاجياً بعد (`cylindrical_wrap` للأكواب الحقيقية و `custom_surface_geometry` لطابعات `UV_Printing` — تُرجع `false` وتمنع الإطلاق قبل تطوير محركها). تم الحفاظ على Production Renderer 4C.1 دون أي إعادة تطوير.

### 8. خطة نقل تدريجية مستقبلية لكل فئة
1. **المرحلة الحالية (CASE-07):** كفرات الهواتف ذات الكثافة العالية من الموديلات فقط.
2. **مراحل لاحقة اختيارية (خارج CASE-07):** الفئات الجديدة (الأقلام، الهدايا، الحقائب، الهوديز الجديدة) تبدأ مباشرة على V2؛ بينما تبقى التيشيرتات والأكواب والقبعات الحالية على V1 مستقرة وتُرحّل فقط عند الحاجة عبر نفس نمط الأداة المعيارية وبنفس ضوابط النسخ الاحتياطي.

### 9. القرارات المعمارية المانعة للتكرار وتضخم المستندات
- إزالة المصفوفات غير المحدودة من الوثيقة الأم: تمت إزالة `images[]` الخاصة بكل متغير، و `image_geometries`, و `masks`, و `variantMetadata`, والنسخة المكررة `customization_config.phone_case_meta`, وكذلك عدم تخزين مصفوفات `brandIds[]` / `modelIds[]` داخل `products/{productId}` (تُشتق مباشرة من `catalog_models`). تم تحديد `featuredModelIds` بحد أقصى `20` عنصراً فقط على الوثيقة الأم مع إبقاء `isFeatured` على كل وثيقة في `catalog_models`.

### 10. تأكيد عدم تعديل البيانات الحية للفئات السابقة
لم يتم تعديل أي وثيقة حية للتيشيرتات أو الأكواب أو القبعات أو الطلبات السابقة أو إعدادات المنتجات، ولم تُنقل بيانات أي فئة أخرى.

---

## Matching Collections Compatibility

تمت مراجعة نظام المجموعات المشتركة (**PHASE-06A**: `matching_collection_templates`, `master_designs`, `matching_bundle_drafts`, `matching_bundle_drafts/{bundleId}/items`, `designs`, `cart_items`, `orders`) والتأكد من توافقه الكامل مع V1 و V2:

1. **استقلال القطع داخل المجموعة:** يحتفظ كل عنصر داخل `matching_bundle_drafts/{bundleId}/items` بـ `productId`, `variantDocId`, `variantId`, `sku`, `color`, `size`, `quantity`, `targetPlacementRect`, وبمستند تصميم مستقل `designs/bundle_{bundleId}_{itemId}` مع Production Snapshot مستقل لكل قطعة داخل `orders/{orderId}/items/{itemId}`.
2. **التوافق المختلط V1 + V2 في `add-to-cart`:** تم تحديث [`add-to-cart/route.ts`](file:///D:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts) بصورة محدودة وآمنة للتحقق عند وجود منتج V2 ضمن المجموعة من:
   - أن المتغير منشور فعلاً (`isV2VariantPublished(variantData)`).
   - قراءة المخزون عبر مصدر الحقيقة (`normalizeVariantStock`).
   - قراءة `printArea` و `blankImageUrl` من `calibrations/{activeCalibrationRevisionId}` عند غياب `customization_config.faces` عن الوثيقة الأم المضغوطة.
   - تمرير `variant_doc_id: item.variantDocId` إلى `checkoutRequest(..., "add")` بحيث يدعم Checkout تحديد متغير V2 بدقة حتى عند تشابه اللون `#111111` بين موديلات مختلفة.
3. **حفظ مفهوم Master Design:** يظل `master_designs/{masterId}` مجرد فن منطقي (Logical Art) تتبعه تحويلات `adaptMasterDesignToTargetPlacement` لكل قطعة ولا يُستخدم بديلاً عن Production Snapshot الخاص بكل منتج.
4. **اختبارات عدم التراجع والتعديلات المستقبلية للمجموعات المختلطة:**
   - تم التحقق اختبارياً في [`phoneCaseV2Compat.test.ts`](file:///D:/kenditasarl/src/lib/phoneCaseV2Compat.test.ts) من تكييف `masterDesign` على تيشيرت V1 وكفر هاتف V2 في الوقت نفسه مع اختلاف `mapping` وتطابق المخزون الموحد.
   - **تعديل مستقبلي موصى به عند توسيع محرر المجموعات ليشمل كفرات V2 أو هدايا V2 مباشرة:** تحديث واجهة اختيار القطع في محرر `/matching-collections` مستقبلاً لقراءة منتج V2 عبر نقطة `/api/phone-cases/variant-geometry` (أو endpoint مخصص موحد) عند بناء `targetPlacementRect` ومعاينة الكفر بقناع الكاميرا قبل استدعاء `add-to-cart`. لم يتم تعديل محرر المجموعات أو أي بيانات حية لها في هذه المرحلة.
