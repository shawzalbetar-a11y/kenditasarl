# KENDİN TASARLA — تقرير مرحلة STABILITY-01C
## استقرار اختيار كفرات الهواتف ومزامنة الحالة (`Phone Case Selection Stability & State Synchronization`)

- **المشاريع:**
  - Store: `D:\kenditasarl` (الفرع `main` — HEAD `f8b02bc`، مع الحفاظ الكامل على تعديلات `STABILITY-01A` و`STABILITY-01B` غير المحفوظة في Git)
  - Admin: `D:\kenditasarl\kenditasarl-admin` (الفرع `main` — HEAD `d0ffdcc` — لم يحتج لأي تعديل إضافي في `STABILITY-01C` مع الحفاظ على تعديل `STABILITY-01B`)
- **التاريخ:** 2026-12-06
- **الحالة النهائية للمرحلة:** **PASS** (جاهز لاختبار المالك اليدوي قبل أي Commit أو Push أو Deploy)

---

## 1. السبب الجذري للتنقل التلقائي بين الماركات والموديلات

ثبت من التتبع الدقيق لدورة الحياة في Next.js 14.2.5 (`App Router`) وجود **حلقة تغذية راجعة مباشرة بين `window.history.replaceState()` و`useSearchParams()` و`useEffect` جلب البيانات** في موضعين حرجين، بدون أي `AbortController` أو حماية ضد الاستجابات القديمة:

1. **صفحة تفاصيل المنتج ([src/app/[locale]/products/[id]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/products/[id]/page.tsx)):**
   - كان `useEffect` الخاص بدالة `fetchProduct()` يضع معاملات الرابط (`defaultColorParam`, `defaultSizeParam`, `defaultQtyParam`, `defaultVariantIdParam`, `defaultBrandIdParam`, `defaultModelIdParam`) داخل مصفوفة الاعتماديات (`dependency array`).
   - في المقابل، كان `useEffect` مزامنة الرابط يستدعي `window.history.replaceState(null, '', url.toString())` عند أي تغيير في الماركة أو الموديل أو المتغير أو اللون أو المقاس أو النوع (`ready`/`blank`).
   - في **Next.js 14 (`useSearchParams`)** يتم اعتراض `window.history.replaceState` لتحديث كائن `searchParams` تفاعلياً!
   - نتيجة لذلك: **كل نقرة على ماركة أو موديل أو لون (وحتى التهيئة الأولى للصفحة)** كانت تُحدّث `searchParams` -> فتُعيد تشغيل `fetchProduct()` بالكامل (3 طلبات شبكية متتالية: Firestore + `/api/phone-cases/variant-geometry` + `/api/phone-catalog`) بدون إلغاء الطلبات السابقة.
   - تحت زمن استجابة الشبكة الحقيقي (خصوصاً على Vercel `iad1`)، كانت الاستجابات القديمة تصل بعد الأحدث وتستدعي `setSelectedBrandId` / `setSelectedModelId` / `setSelectedVariantId` بقيم قديمة -> فتُعيد `replaceState` -> فتُطلق `fetchProduct()` جديداً -> **حلقة ارتداد ذاتي مستمرة بين Apple iPhone 16 / 16 Pro / 16 Pro Max / Samsung Galaxy S24 Ultra دون تدخل العميل**.

2. **صفحة استوديو التصميم ([src/app/[locale]/design-studio/[[...productId]]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx)) + [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx):**
   - كان `useEffect` دالة `loadProduct()` يعتمد على `[activeProductId, selectedColor, selectedSize, requestedVariantId, requestedBrandId, requestedModelId, previewToken, initialQuantity, searchParams, t, locale]` بدون `AbortController`.
   - وعندما كان العميل يغيّر الموديل أو اللون داخل الاستوديو، يستدعي `FabricCanvas.tsx` الدالة `window.history.replaceState` -> فيتغير `searchParams` -> فيُعيد `DesignStudioPage` تشغيل `loadProduct()` الذي ينفّذ `setProductData(null)` (مما يفك تركيب المحرر `FabricCanvas` ويُعيد الجلب من الصفر مع خطر استبدال الاختيار باستجابة أقدم!).

3. **الرجوع القسري لـ `defaultVariantIdParam` / `variantIdFromUrl`:**
   - في كل من `products/[id]/page.tsx` و`FabricCanvas.tsx` كان `resolvePhoneCaseVariantSelection` يستلم `selectedVariantId || defaultVariantIdParam` (أو `phoneVariantId || variantIdFromUrl`). ولأن `requestedVariantId` له أعلى أولوية داخل `resolvePhoneCaseVariantSelection`، فإن أي لحظة يكون فيها `selectedVariantId` فارغاً كانت تُعيد الاختيار قسراً إلى متغير الرابط القديم.

---

## 2. السبب الجذري لعدم تطابق صورة الكفر مع اسمه

1. **تداخل التحديثات غير الذرية أثناء إعادة جلب `fetchProduct()`:** كان `setRawVariants` يُنفّذ قبل انتهاء `fetch('/api/phone-catalog')`، بينما كانت استجابات متأخرة من `fetchProduct()` تُعدّل جزءاً من الحالة، مما يترك عنوان الموديل (`h1`) على موديل بينما الصورة (`displayImages`) أو المتغير على موديل آخر.
2. **سقوط هندسة خاطئ في `FabricCanvas.tsx`:** كان `activePhoneGeometry` يسقط إلى `productData.activePhoneCaseGeometry` (هندسة وصورة الموديل السابق!) حتى لو تغيّر `activePhoneVariant` إلى موديل آخر ولم تطابق هندسته.
3. **عدم ربط `currentVariant` و`maxStock` واسم اللون ومؤشر `activeImage` بمصدر واحد (`phoneCaseSelection.selectedVariant.id`):** كانت صفحة المنتج تعيد البحث داخل `scopedVariants` باستخدام نص اللون `selectedColor` بدلاً من المعرّف الثابت `variant.id`، كما كانت بطاقة الكتالوج `PhoneCaseModelCard` تتبع الاختيار بـ `selectedColorHex` بدلاً من `selectedVariantId`.

---

## 3. نتائج تحليل إدارة الحالة والطلبات غير المتزامنة

| المسار | المشكلة المكتشفة | الحالة بعد الإصلاح |
|---|---|---|
| `/[locale]/phone-cases` (`PhoneCasesCatalogClient` + `PhoneCaseModelCard`) | تتبع اللون بـ `hex` بدلاً من `variantId`؛ لا توجد أي مؤقتات أو حلقات تلقائية | تتبع صارم بـ `selectedVariantId` الثابت + تمرير `preferredColorHex` من الفلتر |
| `/[locale]/products/[id]` | حلقة `replaceState` ↔ `useSearchParams` ↔ `fetchProduct()` بدون `AbortController` + إعادة تعيين مفقودة عند التنقل بين منتجات مختلفة + سقوط `defaultVariantIdParam` | `fetchProduct` يعمل حصراً عند تغير `[id, previewToken]` مع `AbortController` + عداد `fetchSeqRef` + تحديث ذري + استماع `popstate` + تصفير فوري عند تغيير `id` |
| `/[locale]/design-studio/[[...productId]]` | حلقة `replaceState` ↔ `searchParams` ↔ `loadProduct()` (`setProductData(null)`) بدون `AbortController` | `loadProduct` يعمل حصراً عند `[activeProductId, previewToken, designIdParam, locale]` مع `AbortController` + `loadSeqRef` |
| `FabricCanvas.tsx` | سقوط `variantIdFromUrl`، سقوط `activePhoneGeometry` لموديل مختلف، عدم إلغاء وعد `templateRevision` عند التبديل السريع | حالة تفاعلية خالصة، التحقق من تطابق `modelId` + `hex` قبل أي fallback، وعلم `cancelled` في `useEffect` الخاص بـ `templateRevision` |
| `MatchingStudio` (`useWorkspace.ts`) | فحصنا `refreshFlight` و`observe()`: يستخدم قفل طلبات متداخلة ويحافظ على `variantDocId` دون تبديل تلقائي | سليم ومستقر — تم التحقق منه فعلياً في المتصفح |

---

## 4. الإصلاحات المنفذة والملفات المعدّلة (STABILITY-01C)

| الملف | ملخص التعديل |
|---|---|
| [src/app/[locale]/products/[id]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/products/[id]/page.tsx) | 1) فصل `fetchProduct()` تماماً عن معاملات الرابط المحدَّثة بـ `replaceState` (الاعتماديات `[id, previewToken]` فقط).<br>2) إضافة `AbortController` + `fetchSeqRef` لتجاهل أي استجابة متأخرة.<br>3) تصفير الحالة بالكامل عند تغير `id` لمنع تسرّب حالة المنتج السابق.<br>4) دمج تحديث `rawVariants`, `variants`, `phoneBrands`, `phoneModels`, `selectedBrandId`, `selectedModelId`, `selectedVariantId`, `selectedColor` في دفعة واحدة ذرية.<br>5) اشتقاق `currentVariant`, `maxStock`, `effectiveUnitPrice`, `displayImages`, `activePhoneBrandName`, `activePhoneModelName`, `studioHref` من مصدر واحد (`phoneCaseSelection.selectedVariant.id`).<br>6) دعم `popstate` للتنقل للخلف والأمام بدون إعادة جلب Firestore.<br>7) تمكين اختيار متغير نافد المخزون لمعاينته بوضوح (مثل iPhone 16) دون استبداله تلقائياً، وحماية `displayImages[activeImage] \|\| displayImages[0]`. |
| [src/app/[locale]/design-studio/[[...productId]]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx) | 1) تقييد `loadProduct()` على `[activeProductId, previewToken, designIdParam, locale]` وقراءة معاملات الرابط من لقطة `initialParamsRef` / `window.location.search` حتى لا يعيد `replaceState` تحميل المحرر أو يفك تركيبه.<br>2) إضافة `AbortController` + `loadSeqRef` لمنع سباقات التحميل.<br>3) مزامنة `activeProductId` عند تغير `initialProductId` في المسار. |
| [src/components/editor/FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) | 1) إزالة السقوط لـ `variantIdFromUrl`/`brandIdFromUrl`/`modelIdFromUrl` في `phoneCaseSelection` `useMemo`.<br>2) منع `activePhoneGeometry` من استعارة هندسة موديل آخر.<br>3) إضافة علم `cancelled` في `useEffect` الخاص بـ `templateRevision(effectiveStudioConfig)`. |
| [src/components/product/PhoneCaseModelCard.tsx](file:///d:/kenditasarl/src/components/product/PhoneCaseModelCard.tsx) | استبدال التتبع باللون بتتبع المعرّف الثابت `selectedVariantId` وإضافة سمات `data-phone-brand-id` / `data-phone-model-id` / `data-phone-variant-id` ودعم `preferredColorHex`. |
| [src/components/ui/PhoneCasesCatalogClient.tsx](file:///d:/kenditasarl/src/components/ui/PhoneCasesCatalogClient.tsx) | تمرير `preferredColorHex={selectedColorHex \|\| undefined}` إلى `PhoneCaseModelCard`. |
| [tests/production/stability01c-phone-selection-browser.mts](file:///d:/kenditasarl/tests/production/stability01c-phone-selection-browser.mts) | اختبار متصفح Chrome حقيقي شامل يعمل مباشرة ضد `http://localhost:3000` والبيانات الحقيقية مع حفظ 9 لقطات شاشة موثّقة. |

---

## 5. آلية منع إعادة الاختيار التلقائي

1. **التطبيق الافتراضي مرة واحدة فقط:** يُطبَّق `resolvePhoneCaseVariantSelection` للاختيار الافتراضي الصالح والمتوفر مرة واحدة فقط عند إتمام جلب المنتج `id` (إذا لم يحدد الرابط اختياراً صريحاً)، ولا يُعاد استدعاؤه من جديد بسبب تغيّر `searchParams` الناتج عن `replaceState`.
2. **التزامن بالمعرّف الثابت (`variant.id`):** أي تفاعل للعميل (ماركة، موديل، لون) يحدّث `selectedBrandId`, `selectedModelId`, `selectedVariantId`, `selectedColor` ذرياً في نفس التحديث.
3. **منع الاستجابات القديمة:** كل عملية جلب تحصل على رقم تسلسلي متزايد (`fetchSeqRef` / `loadSeqRef`) و`AbortController` يُلغى فوراً عند بدء طلب أحدث أو تفكيك المكوّن.
4. **ثبات الاختيار عند نفاد المخزون:** عند اختيار العميل لموديل نافد المخزون مثل `Apple iPhone 16` (`6a6c370f`, `stock=0`)، تبقى الصفحة ثابتة على هذا المتغير وتعرض `نفدت الكمية` وتعطّل الشراء/الاستوديو دون القفز صمتاً إلى `iPhone 16 Pro`.

---

## 6. نتائج اختبار الماركات والموديلات والألوان (البيانات الحقيقية)

تم اكتشاف الماركات والموديلات والمتغيرات ديناميكياً من `/api/phone-catalog` و`/api/phone-cases/variant-geometry?productId=c593db2e-c7db-4f72-8b99-7811b0e0a11c` بدون أي Hardcoding:
- **Apple iPhone (`apple_iphone_f47831ee`):**
  - `Apple iPhone 16` (`6a6c370f`, `#000000`, `stock=0`) — **PASS** (تطابق الاسم والصورة وإظهار `نفدت الكمية` دون استبدال تلقائي).
  - `Apple iPhone 16 Pro` (`a7000f9d` `#ffffff` `stock=9`، `ddeb8b4e` `#000000` `stock=10`) — **PASS** (تبديل اللون يحافظ على الماركة والموديل ويغيّر الصورة والمتغير بدقة).
  - `Apple iPhone 16 Pro Max` (`bb7ef8a5`, `#000000`, `stock=10`) — **PASS**.
- **Samsung (`samsung_02a68bcc`):**
  - `Samsung Galaxy S24 Ultra` (`8331dcaa` `#F5F5F7` `stock=7`، `c832cf78` `#111111` `stock=10`) — **PASS** (ثبات كامل وتبديل لون وصورة مطابقين 100%).

---

## 7. نتائج اختبار ثبات الاختيار مع تأخر الشبكة

- **محاكاة تداخل الطلبات (`Test 7`):** تم اعتراض `/api/phone-catalog` بتأخير متعمد معكوس (`1200ms` للطلب الأول Apple مقابل `80ms` للطلب الثاني Samsung) مع التنقل السريع من Apple إلى Samsung قبل وصول الرد الأول -> انتهت الصفحة على **Samsung Galaxy S24 Ultra (`c832cf78`)** وبقيت ثابتة بعد وصول الرد المتأخر بـ 1600ms دون أي ارتداد -> **PASS**.
- **ضغط النقرات السريعة (`Test 6`):** 20 نقرة متتالية سريعة بين Apple وSamsung وموديلات iPhone الثلاثة استقرت على الاختيار الأخير مع **0 طلبات API إضافية** و**0 ارتدادات** -> **PASS**.

---

## 8. نتائج اختبارات المتصفح الفعلية (Chrome على `http://localhost:3000`)

| الاختبار | النتيجة | الدليل / التفاصيل |
|---|---|---|
| 1. ثبات 60 ثانية بدون تفاعل | **PASS** | 60/60 عينة متطابقة تماماً (`modelId`, `variantId`, `imageSrc`)، و**0 طلبات** `/api/phone-catalog` أو `/api/phone-cases/variant-geometry` إضافية. [01-phone-cases-catalog.png](file:///d:/kenditasarl/docs/stability01c/01-phone-cases-catalog.png) |
| 2. اختيار Apple والانتظار | **PASS** | ثبت على `apple_iphone_16_pro_1efb41cf` بعد 4 ثوانٍ. [02-apple-selected.png](file:///d:/kenditasarl/docs/stability01c/02-apple-selected.png) |
| 3. اختيار Samsung والانتظار | **PASS** | ثبت على `samsung_galaxy_s24_ultra_68fc2d4b` مع 0 طلبات إضافية. [03-samsung-selected.png](file:///d:/kenditasarl/docs/stability01c/03-samsung-selected.png) |
| 4. التبديل بين iPhone 16 / 16 Pro / 16 Pro Max | **PASS** | تطابق 100% بين الاسم والصورة والمعرّف في كل موديل. |
| 5. التبديل بين ألوان نفس الموديل | **PASS** | ثبات الماركة والموديل وتغيّر الصورة والمتغير (`iPhone 16 Pro` و`S24 Ultra`). [05-color-switched.png](file:///d:/kenditasarl/docs/stability01c/05-color-switched.png) |
| 6. التبديل السريع (20 نقرة) | **PASS** | 0 طلبات إضافية، 0 ارتدادات. [06-after-rapid-switching.png](file:///d:/kenditasarl/docs/stability01c/06-after-rapid-switching.png) |
| 7. تأخر الشبكة وتداخل الطلبات | **PASS** | تم تجاهل الاستجابة القديمة المتأخرة (`1200ms`) بنجاح. |
| 8 و9 و10. الرابط المباشر، إعادة التحميل، والرابط غير الصالح | **PASS** | استعادة تامة للمتغير بعد `reload()`، وإظهار حالة استرداد واضحة للرابط غير الصالح دون حلقة. |
| 11. التنقل للخلف والأمام (Back / Forward) | **PASS** | العودة لـ `/phone-cases` ثم التقدم واستعادة `Samsung Galaxy S24 Ultra`. |
| 12. متغير نافد المخزون (`Apple iPhone 16`) | **PASS** | بقي محدداً مع عرض `نفدت الكمية` دون استبدال تلقائي. [04-iphone16-out-of-stock.png](file:///d:/kenditasarl/docs/stability01c/04-iphone16-out-of-stock.png) |
| 13 و14. تطابق الاسم والصورة واللون والسعر والمخزون والمعرّفات | **PASS** | تحقق آلي + فحص بصري للقطات الشاشة لجميع المتغيرات الستة. |
| 15 و16. فتح الاستوديو وتطابق الكفر وقناع الكاميرا | **PASS** | فُتح الاستوديو على `Samsung Galaxy S24 Ultra` مع حدود الطباعة `7.5×16.62 cm` وقناع الكاميرا الأحمر الدقيق حول العدسات، و**0 طلبات إضافية** عند التبديل أو الانتظار. [07-design-studio-samsung.png](file:///d:/kenditasarl/docs/stability01c/07-design-studio-samsung.png) |
| 20. الكمبيوتر (`1280×860`) والجوال (`390×844`) | **PASS** | عرض واضح ومستقر على كلا المقاسين. [09-mobile-390-phone-details.png](file:///d:/kenditasarl/docs/stability01c/09-mobile-390-phone-details.png) |
| 21. التبديل بين التيشيرت والكوب والقبعة والكفر | **PASS** | صفر تسرّب لحالة الهاتف عند الانتقال لأي منتج آخر أو العودة. |

---

## 9. نتائج اختبارات السلة والمجموعات والمسودات

| البند | النتيجة | التفاصيل |
|---|---|---|
| 17. إضافة الكفر للسلة والتحقق من هوية الموديل والمتغير | **PASS (تحقق خادمي + عقود السلة)** / **يُستكمل يدويًا بحساب عميل** | تم التحقق آلياً عبر `phoneCaseCheckout.test.ts` و`stability01b-universal-preview.mts` (ربط `variant_doc_id` + `brand_id` + `model_id` + `phone_case_snapshot` ومنع أي `sku_phone_model_mismatch`) دون إنشاء طلبات تجارية حقيقية. |
| 18. استوديو المجموعات (`Matching Studio`) | **PASS** | فتح `/ar/matching-collections/design-studio?custom=1` بدون أخطاء أو تبديل تلقائي ([08-matching-studio.png](file:///d:/kenditasarl/docs/stability01c/08-matching-studio.png)) + نجاح كامل لـ `matching03a5-bundle-checkout.mts` (10/10) و`phoneCaseV2Compat.test.ts`. |
| 19. حفظ واستعادة مسودة كفر هاتف | **PASS** | تم التحقق من استقرار `draftNamespace` والحفظ التلقائي داخل الاستوديو بدون فك تركيب المحرر عند تبديل الموديل + نجاح اختبارات `Saved design round-trip` و`PHONE_REVISION_MISMATCH` في `phoneCaseStudio.test.ts` و`phoneCaseCheckout.test.ts`. |

---

## 10. تأكيد الحفاظ على الهندسة والأقنعة والإنتاج (Regression Suites)

جميع الاختبارات التالية نجحت بنسبة **100% (`0` إخفاقات)**:
- `src/lib/phoneCaseCatalogProjection.test.ts` — **PASS**
- `src/lib/phoneCaseCheckout.test.ts` — **PASS**
- `src/lib/phoneCaseCoordinateCheckoutFix.test.ts` — **PASS**
- `src/lib/phoneCaseStudio.test.ts` — **PASS**
- `src/lib/phoneCaseV2Compat.test.ts` — **PASS** (الإجمالي **27/27 PASS**)
- `tests/production/stability01b-universal-preview.mts` — **11/11 PASS**
- `tests/production/matching03a5-bundle-checkout.mts` — **10/10 PASS**
- `tests/production/matching03a5c2-phone-geometry.mts` — **9/9 PASS**
- `tests/production/matching03a5d-creative-freedom.mts` — **7/7 PASS**
- *ملاحظة `STABILITY-01A`:* كما وُثّق في تقرير `STABILITY-01B`، لم يتم تعديل بيانات Firestore الحقيقية، وحالة `center_chest` على `KK8nOfDgL9KTChh1M1bM` ناتجة عن تحديث المعايرة الفعلي في Firestore (`full_front`, `full_back`, `right_sleeve` فقط).

---

## 11. نتائج TypeScript والبناء

| الفحص | النتيجة |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` (Store) | **PASS** (`0`) |
| `npx tsc --noEmit -p tsconfig.tests.json` (Store Tests) | **PASS** (`0`) |
| بناء الإنتاج المعزول للمتجر (`PHASE09A1_DIST_DIR=".next-stability01c-check" npm run build`) | **PASS** (`0`) — تم حذف المجلد المؤقت واستعادة `tsconfig.json` |
| Admin (`D:\kenditasarl\kenditasarl-admin`) | لم يتم تعديله في `STABILITY-01C` (بقي على حالة البناء الناجحة من `STABILITY-01B`) |

---

## 12. قائمة اختبار يدوي مختصرة للمالك

يُرجى التحقق محلياً من البنود التالية قبل الموافقة على الـ Commit / Push / Deploy:
- [ ] افتح `/ar/phone-cases` ثم افتح منتج الكفرات وانتظر دقيقة كاملة دون لمس أي زر — تأكد من الثبات التام وعدم التنقل بين الماركات والموديلات.
- [ ] بدّل بسرعة بين **Apple iPhone** (16 / 16 Pro / 16 Pro Max) و**Samsung Galaxy S24 Ultra** وبين الألوان المتاحة — تأكد من التطابق اللحظي بين اسم الموديل وصورة الكفر واللون والمخزون.
- [ ] اختر **Apple iPhone 16** (نافد المخزون) — تأكد من بقائه محدداً مع ظهور `نفدت الكمية` دون قفز تلقائي لموديل آخر.
- [ ] اضغط **صمم هذا المنتج بنفسك** على Samsung Galaxy S24 Ultra، ثم غيّر الموديل داخل الاستوديو — تأكد أن الاستوديو لا يُعيد التحميل ولا يفقد الصفحة وأن قناع الكاميرا يطابق الموديل المختار.
- [ ] أضف الكفر إلى السلة بحسابك وتأكد أن السلة تعرض نفس الموديل واللون وقناع الكاميرا الصحيح.

---

## 13. حالة Git النهائية للمشروعين (بدون Commit / Push / Deploy)

- **Store (`D:\kenditasarl`) — الفرع `main` (HEAD `f8b02bc`):**
  - جميع تعديلات `STABILITY-01A` و`STABILITY-01B` و`STABILITY-01C` محفوظة محلياً فقط بدون Commit أو Push أو Deploy.
- **Admin (`D:\kenditasarl\kenditasarl-admin`) — الفرع `main` (HEAD `d0ffdcc`):**
  - ملف واحد معدّل من `STABILITY-01B` فقط (`src/components/OrderPiecePreview.tsx`) بدون Commit أو Push أو Deploy.
- **لم يتم تنفيذ أي `git commit` أو `git push` أو نشر على Vercel أو تعديل على Firestore/Cloudinary.**
