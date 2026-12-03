# تقرير تنفيذ CASE-03: تكامل السلة والدفع ولقطة الطلب الإنتاجية غير القابلة للتعديل لكفرات الهواتف

**تاريخ التنفيذ:** 26 نوفمبر 2026  
**المشاريع المعنية:**
- المتجر: `D:\kenditasarl`
- لوحة الإدارة: `D:\kenditasarl\kenditasarl-admin`
- قاعدة البيانات المستهدفة (قراءة فقط للتحقق): Firebase `kanditasarl` (`c593db2e-c7db-4f72-8b99-7811b0e0a11c` / `ddeb8b4e-161a-479d-b106-0170f5b734b9`)

---

## 1. ملخص تنفيذي وحالة الإنجاز

تم استكمال ربط كفرات الهواتف (`phone_case` / `phone_cases`) بدورة التجارة الإلكترونية الكاملة داخل نظام المتجر ولوحة الإدارة الحاليين دون إنشاء أي مجموعات (Collections) منفصلة أو أنظمة سلة وطلبات موازية:
- **إضافة للسلة وتمرير الهوية الكاملة للمتغير:** من محرر التصميم (`FabricCanvas.tsx`) وصفحة المنتج (`products/[id]/page.tsx`) وصفحة التصاميم المحفوظة (`account/designs/page.tsx`).
- **تحقق خادمي صارم (`checkout.ts` + `checkoutArt.ts` + `phoneCaseSnapshot.ts`):** يتحقق من نشاط الماركة (`phone_brands`) والموديل (`phone_models`) والمتغير (`variants/{variantDocId}`) والمنتج (`is_active`)، ويرفض تطابق اللون والمقاس الأعمى عبر الموديلات المختلفة، ويتحقق من `maskId` و`maskRevision` و`calibrationRevision` مقابل بيانات الخادم الموثوقة فقط.
- **لقطة إنتاج غير قابلة للتعديل (`phone_case_snapshot`):** تُجمَّد داخل `production_snapshot` في `checkout_art` و`cart_items` وعند تأكيد الطلب داخل `orders/{orderId}/items` بمقاس مضغوط لا يتجاوز `~2.9 KB`.
- **توافق لوحة الإدارة وتأجيل محرك الإنتاج غير المستطيل إلى `CASE-04`:** عرض بيانات الماركة والموديل ونوع الكفر والخامة وطريقة الطباعة وتسمية `"ظهر الكفر"` / `"Arka Yüzey"` / `"Case Back"` للوجه `front`، مع حجب توليد ملفات PNG/ZIP المضللة وإظهار رسالة `Phone Case Production Renderer Pending — CASE-04`.
- **الإبقاء على النشر العام مغلقاً:** يظل المنتج الحقيقي غير منشور (`is_active: false`) وبوابة النشر العام (`storePublishReady`) مغلقة حتى اكتمال محرك الإنتاج الفعلي في `CASE-04`.

---

## 2. العقود البرمجية الفعلية وعقد السلة (`cart_items` & `orders/{orderId}/items`)

بدلاً من إنشاء هيكل موازٍ، يعمل الكفر داخل نفس عقد `schema_version = 1` لـ `cart_items` و`orders/{orderId}/items` مع إضافة الحقول التعريفية التالية للمنتجات من عائلة `phone_case`:

- `product_family`: `"phone_case"`
- `garment_type`: `"phone_case"`
- `brand_id`, `model_id`, `variant_doc_id`, `variant_key` (`{modelId}::{hex}`)
- `brand_name`, `brand_name_ar`, `brand_name_tr`, `brand_name_en`
- `model_name`, `model_name_ar`, `model_name_tr`, `model_name_en`
- `color`, `color_name`, `color_name_ar`, `color_name_tr`, `color_name_en`
- `size`: `"Standard"` (تُحفظ داخلياً لتطابق خريطة المخزون `sizes.Standard` وتُخفى عن البطاقات الظاهرة للعميل والإدارة)
- `sku`: ناتج التجزئة المشفر `digest([product.id, sku.doc.id, sku.size])` لضمان عزل كل متغير وموديل ولون عن الآخر
- `case_type`, `material`, `print_method`
- `print_mask_id`, `mask_revision`, `calibration_revision`
- `ready_image_url`, `blank_image_url`
- `production_snapshot`: نص JSON يحتوي على `phone_case_snapshot` غير القابلة للتعديل.

---

## 3. الفصل الصارم للمتغيرات ومنع التداخل عبر الموديلات (`resolveSku`)

في ملف `src/lib/server/checkout.ts`، تم تحديث الدالة المصدرة `resolveSku(raw, variants, isPhoneCase)`:
- للمنتجات العادية (`isPhoneCase === false`): بقي المسار القديم 100% دون أي تغيير للتيشيرتات والأكواب والقبعات.
- لكفرات الهواتف (`isPhoneCase === true`):
  1. يُرفَض التطابق الضمني بواسطة `#000000_Standard` أو باللون وحده. يجب تطابق `variant_doc_id` (أو `v.id === raw.variant_id`) بشكل صريح ومباشر.
  2. يتم التحقق من `data.isActive !== false` ووجود `data.brandId` و`data.modelId`.
  3. في حال إرسال `brand_id` أو `model_id` أو `color` من العميل، يُرفَض الطلب فورياً إذا اختلفت عن قيم المتغير الحقيقي.
  4. داخل نفس معاملة Firestore (`tx`) في `line()`: يُقرأ مستندا `phone_brands/{brandId}` و`phone_models/{modelId}` ويُشترط `isActive === true` و`archived !== true` وتطابق ارتباط الموديل بالماركة.

كما تم تحديث صفحة السلة `src/app/[locale]/cart/page.tsx` للبحث عن مخزون المتغير باستخدام `vDoc.id === data.variant_doc_id` أولاً بدلاً من الاكتفاء بلون العنصر حتى لا يتداخل رصيد موديلين يشتركان في اللون نفسه (`#000000`).

---

## 4. التحقق الخادمي الموثوق من الهندسة والملصقات (`checkoutArt.ts` + `phoneCaseSnapshot.ts`)

تمت إضافة الوحدة المشتركة `src/lib/phoneCaseSnapshot.ts` واستدعاؤها من `artwork()` في `src/lib/server/checkoutArt.ts`:
- لا يقبل الخادم أي `printAreas` أو `masks` أو أبعاد مرسلة من المتصفح، بل يعيد حساب `resolvePhoneCaseVariantGeometry` من مستند المنتج الحي والمتغير الموثق داخل Firestore.
- يتم التحقق الصارم من المرجع المحفوظ للتصميم (`extractSavedPhoneCaseRef`) ورفض الطلب (`HTTP 409 NEEDS_REVIEW`) في الحالات التالية:
  - `PHONE_MISSING_SAVED_COORDINATE_REF`: غياب مرجع `modelId` أو `maskId` أو `calibrationRevision` في التصميم.
  - `PHONE_VARIANT_DISABLED` / `PHONE_BRAND_INACTIVE` / `PHONE_MODEL_INACTIVE`.
  - `PHONE_REVISION_MISMATCH`: اختلاف `modelId` أو `maskId` أو `maskRevision` أو `calibrationRevision` عن المعايرة الحالية.
  - عدم تطابق بصمة الإحداثيات (`coordinates_digest_mismatch`) أو خروج عنصر التصميم عن منطقة الطباعة المعتمدة (`object_fits_print_zone`).
- تم توسيع طرق الطباعة المدعومة لكفرات الهواتف داخل `checkoutArt.ts` لتشمل `["UV_DTF", "UV", "Sublimation", "DTF"]` مع الإبقاء على `["DTF", "Sublimation"]` لبقية الفئات.
- تم تقييد بحث `blankImageForFace` عند `isPhoneCase` على `img.modelId === variant.modelId` لمنع سحب صورة موديل آخر بنفس اللون.

---

## 5. اللقطة الإنتاجية غير القابلة للتعديل (`Immutable phone_case_snapshot`)

تبني الدالة `buildImmutablePhoneCaseSnapshot()` في `src/lib/phoneCaseSnapshot.ts` كائناً مجمّداً يضم:
1. **هوية المنتج الكاملة:** `productId`, `variantId`, `brandId`, `modelId`, `variantKey`, أسماء الماركة والموديل واللون باللغات الثلاث، `caseType`, `material`, `readyImageUrl`, `blankImageUrl`.
2. **التصميم والموضع وطريقة الطباعة:** `placementMode`, `selectedPlacementIds`, `printMethod`.
3. **المرجع الإحداثي والمادي:** `coordinateSpace: "FULL_MOCKUP_NATIVE"`, `nativeWidth`, `nativeHeight`, `printRect`, `printArea`, `physicalDimensionsCm`, `targetDPI`, `calibrationRevision`.
4. **القناع والاستثناءات:** `maskId`, `maskRevision`, `geometrySource`, `maskSemantic`, `outerShape`, `outerPrintableRect`, `cornerRadiusPx`, مصفوفة `exclusions` (محتويةً على `nativeRect` و`normalizedInPrintRect` لضمان تحويل دقيق بين `PRINT_AREA_LOCAL` و`FULL_MOCKUP_NATIVE`)، و`lowerBadgeBounds`.
5. **إعدادات الإنتاج وحالة المحرك:** `mirrorMode`, `safeMarginMm`, `outputBleedMm`, `nonRectangularMask`, `productionEngineSupported`, `productionRendererPending`.

وعند تأكيد الطلب (`confirm()`) يُنسخ العنصر كما هو إلى `orders/{orderId}/items`، بحيث تبقى بيانات الطلب معزولة تماماً عن أي تعديل مستقبلي على المنتج أو القناع في لوحة الإدارة.

---

## 6. المخزون، التسعير الخادمي، ومنع الشراء من المسودات

- **المخزون والخصم الذري:** يتم تجميع الكميات حسب `skuKey = digest([product.id, sku.doc.id, sku.size])`. يدعم المتغير ذو `{ sizes: { Standard: 10 } }` الخصم الذري في معاملة `confirm()` لكل متغير وموديل على حدة (`stock_revision` + `sizes.Standard`).
- **التسعير الخادمي:** يعمل عبر `priceCustom()` / `calculateCustomProductPrice()` و`calculateVersionedPrice()` باستخدام `garmentType = "phone_case"` (القاعدة من `variant.price ?? product.base_price`، أي `199 ₺` في المنتج الحقيقي، مع رسوم المواضع `phone_full_back` / `phone_lower_badge` والنصوص الإضافية والملصقات المدفوعة دون حساب مزدوج ودون الاعتماد على سعر العميل).
- **حماية المسودات:** يمنع `checkout.ts` إضافة أو إتمام شراء أي منتج `is_active === false` (سواء من السلة أو الدفع أو صفحة المنتج)، وتم الحفاظ على `is_active: false` للمنتج الحقيقي دون تعديل.

---

## 7. رحلة العميل: السلة، الدفع، والتصميم المحفوظ (`ar` / `tr` / `en`)

- **صفحة المنتج (`src/app/[locale]/products/[id]/page.tsx`):** ترسل `variant_doc_id`, `brand_id`, `model_id`, `locale` مع `cart/add` لمنتجات `Ready` و`Blank`.
- **محرر التصميم (`src/components/editor/FabricCanvas.tsx`):** يرسل `variant_doc_id`, `brand_id`, `model_id`, `locale` لكل صف في المصفوفة، مع دعم `replace_cart_item_id` (المحذوف ذرياً داخل معاملة `add()` بعد التحقق من الملكية) عند العودة لتعديل تصميم من السلة (`cartItemId`).
- **التصاميم المحفوظة (`src/app/[locale]/account/designs/page.tsx`):** تمرر هوية المتغير والموديل والماركة عند الإضافة للسلة أو عند فتح المحرر للتعديل.
- **السلة (`cart/page.tsx`) والدفع (`checkout/page.tsx`):** تعرض الماركة، الموديل، نوع الكفر، اللون، طريقة الطباعة، الموضع، وزر **"تعديل التصميم / Tasarımı Düzenle / Edit Design"** مع إخفاء شارة المقاس `Standard` ظاهرياً لكفرات الهواتف.
- **الالتزام بـ `AGENTS.md`:** تم إضافة 12 مفتاحاً متطابقاً عبر `messages/ar.json` و`messages/tr.json` و`messages/en.json` (`722` مفتاحاً مطابقاً بنسبة 100%) دون أي نصوص صلبة أو مصطلحات تركية محظورة (`Konum` / `Kendi Tasarla`).

---

## 8. تكامل لوحة الإدارة وبوابة CASE-04

في `D:\kenditasarl\kenditasarl-admin`:
- **`src/lib/production-labels.ts`:**
  - تحديث `resolveOrderItemGarmentType` للتعرف الفوري على `phone_case` (سواء لطلبات `custom` أو `ready` أو `blank`).
  - تحديث `getLocalizedFaceLabel('front', 'phone_case', locale)` ليرجع:
    - العربية: `"ظهر الكفر"`
    - التركية: `"Arka Yüzey"`
    - الإنجليزية: `"Case Back"`
  - إضافة `extractPhoneCaseSnapshotFromItem()` و`isPhoneCaseProductionRendererBlocked()` لفحص حالة القناع غير المستطيل وحظر التصدير المرحلي حتى `CASE-04`.
- **`src/app/(admin)/orders/[id]/page.tsx`:**
  - تحديث واجهة `OrderItem` وعرض الماركة والموديل ونوع الكفر والخامة وطريقة الطباعة ورقم القناع ومراجعات المعايرة، وإظهار ملخص الجهاز والكمية بدلاً من شارة مقاس الملابس `STANDARD`، وتسمية الوجه المعتمد بـ `"ظهر الكفر"` في طلبات الجاهز والمخصص، وإضافة شارة `Phone Case Production Renderer Pending — CASE-04`.
- **`src/components/ProductionFileGenerator.tsx`:**
  - عند اكتشاف `isPhoneCaseProductionRendererBlocked(item)`: يُمنع استدعاء `buildPackage()` بالكامل، وتُخفى أزرار توليد وتنزيل `PNG / ZIP` الوهمية، وتُعرض بطاقة البيانات الفنية المقروءة من `phone_case_snapshot` (الماركة/الموديل/اللون/النوع/الخامة/`maskId`/`maskRevision`/`calibrationRevision`/`coordinateSpace`/`outerShape`/الاستثناءات/الأبعاد/DPI/الانعكاس/الهوامش) مع حالة واضحة: **`Phone Case Production Renderer Pending — CASE-04`**.

---

## 9. التحقق الحي للقراءة فقط والاختبارات والبناء

### أ) الفحص الحي للقراءة فقط على Firebase الحقيقي (`kanditasarl`)
تم قراءة المستندات الفعلية دون أي كتابة أو تعديل في Firebase:
- المنتج: `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`is_active: false`, `base_price: 199`)
- المتغير: `ddeb8b4e-161a-479d-b106-0170f5b734b9` (`stock: 10`, `brand: Apple iPhone`, `model: Apple iPhone 16 Pro`, `caseType: hard_2d_sublimation`, `material: polycarbonate_alu_plate`)
- الهندسة: `maskId: mask_apple_iphone_16_pro_1efb41cf_ddeb8b4e-161a-479d-b106-0170f5b734b9`, `maskRevision: 09c71e02a446a446`, `calibrationRevision: cbcf623b9141cf91`, `coordinateSpace: FULL_MOCKUP_NATIVE`, `printRect: { left: 331, top: 124, width: 362, height: 778 }`, `exclusions: 1`
- حالة المحرك وبصمة اللقطة: `nonRectangularMask: true`, `productionEngineSupported: false`, `productionRendererPending: true`, `snapshotBytes: 2913`.

### ب) نتائج الاختبارات الآلية وفحوصات البناء بعد آخر تعديل
1. **فحوصات المتجر (`D:\kenditasarl`):**
   - `npm run check:canvas` (AST + JSX + `tsc --noEmit`): **PASS**
   - تطابق مفاتيح الترجمة (`messages/{ar,tr,en}.json`): **PASS** (`722` مفتاحاً متطابقاً)
   - `npx tsx src/lib/phoneCaseCheckout.test.ts`: **PASS** (13 مجموعة تحقق: الصالح، الرفض عبر الموديلات، انتهاء `maskRevision` و`calibrationRevision`، تعطيل المتغير/الماركة/الموديل، غياب مرجع الإحداثيات، تسعير الخادم 284 ₺ / 214 ₺، عزل مفاتيح SKU، ثبات اللقطة بعد تعديل المنتج، وصرامة `resolveSku`)
   - `npx tsx src/lib/phoneCaseStudio.test.ts`: **PASS** (`11/11`)
   - `npx tsx src/lib/hat02CartValidation.test.ts`: **PASS** (`15/15` + الاختبارات السلبية)
   - `npx tsx src/lib/hat02Integration.test.ts`: **PASS**
   - `npx tsx src/lib/pricing.test.ts`: **PASS** (`15/15`)
   - `npx tsx src/lib/studioFaceIsolation.test.ts`: **PASS** (`6/6`)
   - `npx tsx src/lib/coordinateMapping.test.ts`: **PASS** (`10/10`)
   - `npx tsx src/lib/crossProjectIntegration.test.ts`: **PASS** (`22/22`)
   - `npm run build` (`next build`): **PASS** (15/15 مساراً وصفحة)
2. **فحوصات لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
   - `npx tsc --noEmit`: **PASS**
   - `npx tsx --test src/lib/phoneCaseAdmin.test.ts src/lib/phoneCaseCatalog.test.ts src/lib/phoneCaseGeometry.test.ts src/lib/printAreaEditor.test.ts src/lib/uploadDiagnostics.test.ts`: **PASS** (`19/19`)
   - `npm run build` (`next build`): **PASS** (25/25 مساراً وصفحة)

---

## 10. الملفات المعدلة والمضافة

- **المتجر (`D:\kenditasarl`):**
  - إضافة: `src/lib/phoneCaseSnapshot.ts`
  - إضافة: `src/lib/phoneCaseCheckout.test.ts`
  - تعديل: `src/lib/server/checkout.ts`
  - تعديل: `src/lib/server/checkoutArt.ts`
  - تعديل: `src/components/editor/FabricCanvas.tsx`
  - تعديل: `src/app/[locale]/products/[id]/page.tsx`
  - تعديل: `src/app/[locale]/account/designs/page.tsx`
  - تعديل: `src/app/[locale]/cart/page.tsx`
  - تعديل: `src/app/[locale]/checkout/page.tsx`
  - تعديل: `messages/ar.json`, `messages/tr.json`, `messages/en.json`
- **لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
  - تعديل: `src/lib/production-labels.ts`
  - تعديل: `src/components/ProductionFileGenerator.tsx`
  - تعديل: `src/app/(admin)/orders/[id]/page.tsx`
  - تعديل: `src/lib/phoneCaseAdmin.test.ts`

---

## 11. الخطوة التالية المعتمدة (CASE-04)

تكامل السلة والدفع وتجميد لقطة الطلب وتوافق لوحة الإدارة مكتمل ومفحوص برمجياً وبنائياً. تظل بوابة النشر العام وإنتاج الملفات الفعلية (`PNG/ZIP`) محجوزة للمرحلة القادمة **`CASE-04: Phone Case Non-Rectangular Production Renderer`** التي ستقرأ `phone_case_snapshot` المحفوظة وتنفذ القص الدقيق للاستثناءات والأركان الدائرية والمضلع والانعكاس عند التصدير الفعلي، تمهيداً لإجراء اختبار التكامل الشامل النهائي وفتح النشر.
