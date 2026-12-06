# KENDİN TASARLA — STABILITY-01A
## تقرير قبول السلة الموحّد والتحقق من هندسة الطباعة (`Universal Cart Acceptance & Print Geometry Validation`)

**التاريخ:** 2026-12-06  
**المستودعات:**
- Store: `D:\kenditasarl` (الفرع `main`، آخر حفظ سابق `f8b02bc`، لم يُنفّذ Commit أو Push بانتظار موافقة المالك)
- Admin: `D:\kenditasarl\kenditasarl-admin` (الفرع `main`، آخر حفظ `d0ffdcc`، دون تعديلات)

**الحالة العامة للمرحلة:** **PASS للأخطاء البرمجية والاختبارات المحلية (34 حالة)** — **PARTIAL على الإنتاج الحي والكتف الأيمن** لأن:
1. لم يُنفّذ Commit/Push/Deploy إلى Vercel بعد التزاماً بالقيود حتى موافقة المالك على التقرير والاختبار المحلي.
2. الكتف الأيمن للتيشيرت الحقيقي `KK8nOfDgL9KTChh1M1bM` يحتوي فعلياً في Firestore على تعارض معايرة بنسبة **37.31%** بين السنتيمتر والبكسل (`2.2×3.7 cm` مقابل `88.91×93.74 px`) ولم يتم تعديل بيانات Firestore تلقائياً التزاماً بالقيود.

---

## 1. السبب الجذري لرفض التيشيرتات والكتف (`KK8nOfDgL9KTChh1M1bM`)

أثبت فحص بيانات Firestore الفعلية وإعادة تشغيل التحقق الخادمي على التصاميم الحقيقية (`JjRqelY1059RkHbIEgWh`, `L5LMxof4b5rtmmU89Y3y`, `bC1PEgyhT7fg5GtN7Ug3`, `bOMFpy3E068S0X3nd9nZ`, `Deypay64sB8Ej1Pmc6Ju`) وجود **ثلاثة أسباب منفصلة**:

1. **رفض الكتف الأيمن (`right_sleeve` @ `right_shoulder`) — عيب بيانات معايرة حقيقي في Firestore (وليس خطأً في شرط `aspect_ratio_locked`):**
   - المحفوظ فعلياً في `products/KK8nOfDgL9KTChh1M1bM` داخل `faces.right_shoulder.printArea` و`calibratedPlacements.right_sleeve` و`image_geometries[img_1792621235338]`:
     - مستطيل البكسل: `left=441.86, top=311.18, width=88.91, height=93.74` (نسبة البكسل `0.94847`).
     - الأبعاد الفيزيائية: `physicalWidthCm=2.2, physicalHeightCm=3.7` (نسبة السنتيمتر `0.59459`).
     - فرق النسبة: **`37.31%`** (وبعد التقريب القديم `89×94`: **`37.2001%`**)، بينما الحد المعتمد في `aspect_ratio_locked` هو `<= 0.1%`.
   - لذلك فإن أي تصميم يضم `right_sleeve` (الكتف وحده، أو الصدر+الكتف، أو الظهر+الكتف، أو 3 مواضع تشمل الكتف) يرفضه الخادم بحق عبر `checkoutArt.ts` (`checkName: "aspect_ratio_locked"`, `HTTP 409 NEEDS_REVIEW`).
2. **أخطاء برمجية حقيقية أُصلحت في التيشيرتات:**
   - **قائمة مقاسات ثابتة خاطئة (`['S', 'M', 'L', 'XL', '2XL', '3XL']`) + مخزون وهمي `999` في `FabricCanvas.tsx`:** المتغير الحقيقي `AJPCcM5ekSiBS7QmXG57` يملك `sizes: {"S":24,"M":22,"L":26,"XL":25,"XXL":19}`، لكن `getStockForVariant()` كان يعيد `999` للمقاسات غير الموجودة، فكان `2XL` و`3XL` يظهران متاحين، وعند اختيار `2XL` (التصميم `bOMFpy3E068S0X3nd9nZ`) كان `resolveSku()` يرفضه لأن `normalizeSize("2XL") !== normalizeSize("XXL")`.
   - **تقريب مبكر بـ `Math.round()` في `placementBounds.ts` للملابس:** كانت الملابس تُقرّب `scaledW`/`scaledH` إلى أعداد صحيحة دون حفظ الدقة العشرية (بخلاف `phone_case`)، ما كان يسبّب انحراف نسبة أبعاد صناعياً قد يتجاوز `0.1%` في الأكمام/الشعارات الصغيرة ذات البكسلات العشرية حتى لو كانت معايرتها سليمة.
   - **عدم تصفية المواضع غير المهيأة في `resolveProductPlacements()`:** كان يُعيد `left_sleeve` لمنتج لا يملك وجه `left_shoulder`.
   - **تسرّب لون/مقاس/تقنية الطباعة عند التبديل من الكوب إلى التيشيرت** (التصميم الحقيقي `Deypay64sB8Ej1Pmc6Ju`: أُرسل للتيشيرت `variant_id=#ffffff_11oz` وتقنية `Sublimation`).

---

## 2. السبب الجذري لرفض القبعات (`81b769e8-e80e-427b-90ad-66835d2dfb30`)

- **بيانات المعايرة في Firestore سليمة 100%** للأوجه الأربعة (`hat_front_crown` فرق `0.0000%`، `hat_back_arch` فرق `0.0000%`، `hat_left_side` فرق `0.0101%`، `hat_right_side` فرق `0.0170%`، المخزون `{"Standard": 43}`، اللون الوحيد `#ffffff`).
- **السبب الجذري البرمجي (مثبت بالتصميمين الفعليين `qyVk27WGnaNwBIehtukB` و`rtOFTsQ2GFw97U3PtFkW`):**
  1. عند التبديل من التيشيرت الأسود (`#000000`) إلى القبعة البيضاء (`#ffffff`)، لم يمسح `design-studio/[[...productId]]/page.tsx` معاملات الرابط (`?color=#000000&size=...`) ولم يكن على `<FabricCanvas>` مفتاح `key={activeProductId}` لإعادة التهيئة.
  2. قبِل الكود `selectedColor = "#000000"` رغم عدم وجود اللون الأسود في متغيرات القبعة، وأعاد `getStockForVariant()` قيمة `999` بدلاً من `0`، ولم تتحدث مصفوفة `variantMatrix`.
  3. أُرسل للخادم `variant_id=#000000_Standard` فرفضه `resolveSku()` بـ `HTTP 409 NEEDS_REVIEW` دون رسالة تشخيصية. وبمجرد إرسال `#ffffff_Standard` (كما في `3GFnAnVTLCSMSXB1igNM` و`4mg3J7yY4JkVYs4uMlM4`) نجحت الإضافة لجميع الأوجه الفردية والمتعددة والأربعة معاً!

---

## 3. السبب الجذري لرفض الأكواب (`6eZKK1wiiYGt4ftFTRjj`)

- المتغير الحقيقي `gI1qESBnts1qKKCJBoKW` في Firestore يملك اللون `#ffffff` والمقاس/السعة `sizes: {"11oz": 6}` (وليس مقاسات ملابس)، وطريقة الطباعة `Sublimation` فقط.
- **السبب الجذري البرمجي (مثبت بالتصميمين الفعليين `WcTOD1oS0OmO8QLcrHoF` و`ppD72a1lsXxgkCfWbvgC`):**
  1. **تسرّب اللون الأسود `#000000`** من الرابط/المنتج السابق إلى الكوب الأبيض الوحيد -> أُرسل `variant_id=#000000_11oz` فرفضه `resolveSku()` بـ `HTTP 409 NEEDS_REVIEW`.
  2. **تسرّب `variantMatrix` أو مسودة محلية بمقاس قديم:** عند تصحيح `selectedSize` عبر `useEffect` في `FabricCanvas.tsx` إلى `11oz` لم يكن يتم تحديث `variantMatrix`، فكان يُرسل المقاس السابق (أو اللون السابق) إلى `/api/cart/add`.
  3. بعد ضمان اللون الحقيقي `#ffffff` والسعة `11oz`، اجتاز الكوب بنجاح جميع الحالات: الأمام فقط (`mug_front`)، الخلف فقط (`mug_back`)، الأمام والخلف (`mug_front + mug_back`)، والبانوراما (`mug_full_wrap` بمقاس `1840×760 px` و`23×9.5 cm`).

---

## 4. السبب الجذري لرفض كفرات الهواتف (`c593db2e-c7db-4f72-8b99-7811b0e0a11c`)

جميع المتغيرات الستة المنشورة (تخزين `variantStorageVersion: 2`) تملك معايرة V2 صالحة وتجتاز `resolveSku` و`artwork` لكل من `phone_full_back` و`phone_lower_badge` وكليهما معاً. الأسباب الجذرية لرفضها كانت **ثلاثة أسباب برمجية/تشغيلية**:

1. **الاختيار الافتراضي لمتغير نافد المخزون (`stock = 0`):** كانت دالة `resolvePhoneCaseVariantSelection` تختار افتراضياً أول موديل (`Apple iPhone 16` المتغير `6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb`) ومخزونه `0` رغم توفر 5 متغيرات أخرى بمخزون `7–10`، وعند الإضافة كان الخادم يرجع `NO_STOCK` وكان `FabricCanvas.tsx` يعرضه كرسالة `checkoutReview` الحمراء العامة بدلاً من توضيح نفاد المخزون!
2. **فقدان `matchedPhoneVar` بسبب عدم تطابق لون `variantMatrix` (`#ffffff`/`#000000` مقابل `#F5F5F7`/`#111111`):** عند وجود لون متسرب في `variantMatrix` لا يطابق لون متغير Samsung (`#F5F5F7` أو `#111111`)، كان `matchedPhoneVar` يصبح `null` فيُرسل الاستوديو `variant_id="#ffffff_Standard"` بلا `variant_doc_id` أو `brand_id` أو `model_id`، فيرفضه `resolveSku()` بـ `HTTP 409`.
3. **على Vercel تحديداً:** قبل إكمال متغير `FIREBASE_SERVICE_ACCOUNT_KEY` في `DEPLOYMENT-02`، كان مسارا `/api/phone-cases/variant-geometry` و`/api/phone-catalog` يعيدان `503`.

---

## 5. نتائج تحليل `resolveSku` (`src/lib/server/checkout.ts`)

- **سلوك العزل الصارم (محفوظ بالكامل دون أي fallback صامت):**
  - الملابس والقبعات والأكواب: مطابقة صارمة لـ `variant_doc_id` أو اللون (`isColorMatch`) والمقاس الحقيقي (`S..XXL`, `Standard`, `11oz`) مع رفض أي لون أو مقاس غير موجود.
  - كفرات الهواتف: مطابقة صارمة لـ `variant_doc_id` + `brand_id` + `model_id` + `color` + حالة النشر `published`/`isActive`، ورفض أي `variant_id` قديم غير محدد.
- **ما أُضيف وأُصلح في `resolveSku`:**
  1. دعم تكافؤ أسماء المقاسات القياسية للملابس (`2XL ↔ XXL` و`3XL ↔ XXXL`) كمطابقة ثانوية **فقط** عندما لا توجد مطابقة نصية مباشرة على المتغير المطابق للون، دون المساس بالأكواب أو القبعات أو الكفرات.
  2. استبدال `check(matches.length === 1 && matches[0].color)` الصامت برموز تشخيصية دقيقة ومنظمة (`checkName`):
     - `sku_color_unavailable`
     - `sku_size_unavailable`
     - `sku_phone_variant_not_found`
     - `sku_phone_model_mismatch`
     - `sku_variant_inactive`
     - `sku_ambiguous`
     - `sku_invalid_stock`
     - `sku_stock_exceeded` (مع `NO_STOCK`)

---

## 6. نتائج تحليل `aspect_ratio_locked` (`src/lib/server/checkoutArt.ts` و`placementBounds.ts`)

- تم الإبقاء على حد التفاوت الصارم **`<= 0.1%`** كما هو تماماً دون إضعافه أو تعطيله.
- أُضيف `placementId` إلى تشخيص `aspect_ratio_locked` إلى جانب `faceId` و`productId` و`variantId`.
- **إصلاح الدقة الهندسية في `src/lib/placementBounds.ts`:** أُزيل التقريب المبكر `Math.round()` على المواضع المعايرة للملابس والأكواب (مع إبقاء خوارزمية `fitAspectIntegerRect` المعتمدة للقبعات والدقة العشرية المستمرة لكفرات الهواتف)، بحيث لا يسبّب التقريب انحرافاً صناعياً في الأبعاد العشرية بينما تبقى الأخطاء الحقيقية (مثل 37.3%) مرفوضة بدقة.

---

## 7. جدول البيانات الهندسية المتعارضة في Firestore (لم تُعدّل تلقائياً)

| المنتج (`productId`) | الفئة | الجهة (`faceId`) | الموضع (`placementId`) | مستطيل البكسل (`native 1000×1000`) | الأبعاد الفيزيائية (`cm`) | نسبة البكسل | نسبة السنتيمتر | الانحراف | الحالة والأثر |
|---|---|---|---|---|---|---|---|---:|---|
| `KK8nOfDgL9KTChh1M1bM` | تيشيرت (`tt`) | `right_shoulder` | `right_sleeve` | `left=441.86, top=311.18, width=88.91, height=93.74` | `2.2 × 3.7` | `0.9485` | `0.5946` | **37.31%** | **تعارض معايرة حقيقي** — يسبب رفض `aspect_ratio_locked` في الإنتاج والـ Matching Studio، ويحتاج إعادة معايرة في الأدمن |
| `6eZKK1wiiYGt4ftFTRjj` | كوب | `front` | `printArea` (لا يوجد `calibratedPlacements`) | `left=370, top=250, width=500, height=583.81` | `18.5 × 12` | `0.8564` | `1.5417` | **80.01%** | لا يمنع السلة حالياً لعدم تفعيل `hasV2Calibration` للكوب، لكنه يمنع دخول الكوب في `Matching Studio` ويحتاج معايرة دقيقة في المرحلة القادمة |
| `6eZKK1wiiYGt4ftFTRjj` | كوب | `back` | `printArea` (لا يوجد `calibratedPlacements`) | `left=145.6, top=270, width=491.09, height=582.11` | `18.2 × 11.9` | `0.8436` | `1.5294` | **81.29%** | يحتاج معايرة دقيقة في مرحلة المعايرة المخصصة للأكواب (مع مطابقة لون صور الكوب `#fa0000` مع المتغير `#ffffff`) |
| `6eZKK1wiiYGt4ftFTRjj` | كوب | `other` | `printArea` | `left=310, top=257.12, width=380, height=593.38` | `14.1 × 12.2` | `0.6404` | `1.1557` | **80.47%** | يحتاج معايرة دقيقة في مرحلة المعايرة المخصصة للأكواب |

---

## 8. شرح الإصلاحات والملفات المعدلة (Store فقط — Admin دون تعديل)

| الملف | الإصلاح |
|---|---|
| `src/app/[locale]/design-studio/[[...productId]]/page.tsx` | إضافة `key={activeProductId}` على `<FabricCanvas>`، تنظيف معاملات URL عند تغيير المنتج، والتحقق من مطابقة `selectedColor` و`selectedSize` مع متغيرات المنتج الفعلية قبل تمريرها للاستوديو. |
| `src/components/editor/FabricCanvas.tsx` | إصلاح `getStockForVariant()` ليعيد `0` (بدلاً من `999`) لأي لون أو مقاس غير موجود، عرض `availableSizes` الحقيقية بدلاً من المصفوفة الثابتة، مزامنة `variantMatrix` عند تصحيح اللون/المقاس أو استعادة المسودة، إرسال `variant_doc_id` والمقاس/اللون المعتمدين للسلة، وتحويل أخطاء `CheckoutProblem` إلى رسائل محددة ومترجمة بدلاً من رسالة `checkoutReview` العامة. |
| `src/lib/colorTranslations.ts` | إضافة `areSizesEquivalent()` (`2XL ↔ XXL`, `3XL ↔ XXXL`) وتحديث `getStockAndKeyForSize()`. |
| `src/lib/placementBounds.ts` | الحفاظ على الدقة العشرية الكاملة للمواضع المعايرة لغير القبعات لمنع انحراف التقريب المبكر. |
| `src/lib/printPlacementConfig.ts` | تصفية مواضع الطباعة غير المتعلقة بالقبعات على الأوجه المفعّلة والمكوّنة فعلياً فقط. |
| `src/lib/phoneCase.ts` | تفضيل أول موديل/متغير متوفر في المخزون عند الفتح الافتراضي بلا معاملات صريحة، مع احترام أي اختيار صريح للعميل دون fallback. |
| `src/lib/server/checkout.ts` | إضافة تشخيص تفصيلي آمن في `resolveSku` و`NO_STOCK` و`product_unavailable`، دعم تكافؤ `2XL ↔ XXL` عند غياب المطابقة المباشرة، تمرير `faceId` و`placementId` في استجابة الخطأ، وتسجيل أخطاء 5xx عبر `logServerError`. |
| `src/lib/server/checkoutArt.ts` | إضافة `placementId` إلى تشخيص `aspect_ratio_locked` وإضافة `design_color_mismatch`. |
| `src/lib/checkoutClient.ts` | تمرير `faceId` و`placementId` ضمن `CheckoutProblem`. |
| `src/app/api/matching-bundles/[id]/add-to-cart/route.ts` | تمرير `faceId` و`placementId` مع بيانات الفرد والقطعة عند الرفض. |
| `src/components/matching/useWorkspace.ts` | ربط رموز `sku_*` و`product_unavailable` و`selected_placements_allowed` و`face_enabled` برسائل واضحة. |
| `messages/{ar,tr,en}.json` | إضافة 9 مفاتيح رسائل خطأ محددة تحت `Editor` بتكافؤ 100% ومصطلحات تركية معتمدة (`Baskı Alanı` دون `Konum`). |
| `tests/production/stability01a-cart-geometry.mts` | مصفوفة اختبارات شاملة ضد بيانات Firestore الحقيقية (قراءة فقط) والحالات السلبية المعزولة. |

---

## 9. نتائج الاختبارات الفعلية لكل حالة (الحالات 1–34)

| الحالات | الفئة والسيناريو | النتيجة | التفاصيل المثبتة |
|---|---|---|---|
| **1** | تيشيرت: الصدر فقط (`full_front`, `center_chest`, `left_chest`) + حرية التصميم | **PASS** | `KK8nOfDgL9KTChh1M1bM`, `#000000`, `L` — جميعها مقبولة |
| **2** | تيشيرت: الظهر فقط (`full_back`, `back_collar`) + تكافؤ `2XL↔XXL` | **PASS** | `size=2XL` يُحلّ إلى المفتاح الحقيقي `XXL` دون خطأ |
| **3** | تيشيرت: الكتف الأيمن فقط | **PARTIAL** | **BLOCKED على البيانات الحقيقية** بسبب تعارض معايرة Firestore `37.31%` (`aspect_ratio_locked`)؛ **PASS برمجياً** لكمّ عشري معاير سليماً (`88.91×125.9558 px` لـ `6×8.5 cm`) دون انحراف تقريب |
| **4** | تيشيرت: الكتف الأيسر | **PASS** | مستبعد تلقائياً عندما لا يكون مهيأً على `KK8nOfDgL9KTChh1M1bM`؛ ومقبول عند تفعيله ومعايرته |
| **5** | تيشيرت: الصدر + الظهر | **PASS** | سعر أساسي واحد + رسوم الوجهين + حفظ `front, back` |
| **6–7** | تيشيرت: الصدر+الكتف، الظهر+الكتف | **PARTIAL** | يرفض بدقة مع `faceId=right_shoulder, placementId=right_sleeve` بسبب تعارض المعايرة الحقيقي `37.31%` |
| **8** | تيشيرت: 3 مواضع أو أكثر (`left_chest + full_back + back_collar`) | **PASS** | سعر أساسي واحد + 3 مواضع محفوظة كاملة |
| **9–11** | قبعة: الأمام، الخلف، الجانب الأيمن، الجانب الأيسر منفردة (`DTF` و`Sublimation`) | **PASS** | `81b769e8-...`, `#ffffff`, `Standard` — جميع الأوجه الأربعة مقبولة |
| **12** | قبعة: الأمام + الخلف | **PASS** | سعر القبعة الأساسي `150 TRY` محسوب مرة واحدة + رسوم التخصيص + الوجهان محفوظان |
| **13** | قبعة: 4 جهات معاً | **PASS** | سعر أساسي واحد + حفظ `front, back, left_shoulder, right_shoulder` |
| **14–18** | كوب: الأمام، الخلف، الأمام+الخلف، البانوراما (`1840×760`)، سياسة `Sublimation` فقط | **PASS** | `6eZKK1wiiYGt4ftFTRjj`, `#ffffff`, `11oz` (بلا فرض مقاسات ملابس)؛ رفض `DTF` بـ `print_method_allowed` |
| **19–22** | كفر هاتف V2: `phone_full_back`، `phone_lower_badge`، موديلات وألوان متعددة (Apple & Samsung)، تصميم كبير متجاوز مع استثناء الكاميرا، اختيار افتراضي متوفر | **PASS** | جميع المتغيرات المتوفرة (`8331dcaa`, `a7000f9d`, `bb7ef8a5`, `c832cf78`, `ddeb8b4e`) مقبولة؛ الافتراضي يتجاوز `iPhone 16 (stock=0)` |
| **23–28** | المجموعات (`matching03a5-bundle-checkout.mts` 10/10 + `matching03a4` 8/8 + `matching03a5d` 7/7) | **PASS** | تعدد المنتجات للفرد، تعدد الجهات للقطعة، استقلال قطعتين من نفس SKU، مشترك+مستقل، كميات متعددة |
| **29–34** | حالات الرفض الصحيحة (SKU غير صالح، لون/مقاس غير متاح، مخزون غير كافٍ، معايرة غير صالحة، صفر محتوى قابل للطباعة، متغير غير نشط) | **PASS** | جميعها مرفوضة بدقة مع `checkName` واضح |
| — | اختبار المتصفح التفاعلي وبيئة Vercel بعد التعديل | **BLOCKED (معلّق بانتظار المالك)** | لم يُرفع الإصلاح إلى Vercel ولم تُعدّل سلة مستخدم حقيقية التزاماً بقيود المرحلة |

---

## 10. نتائج TypeScript والبناء والاختبارات القائمة

- `npx tsx tests/production/stability01a-cart-geometry.mts`: **PASS (16/16)**
- `npx tsx tests/production/matching03a5-bundle-checkout.mts`: **PASS (10/10)**
- `npx tsx tests/production/matching03a4-multi-product-cart.mts`: **PASS (8/8)**
- `npx tsx tests/production/matching03a5d-creative-freedom.mts`: **PASS (7/7)**
- `npx tsx src/lib/hat02CartValidation.test.ts`: **PASS**
- `npx tsx tests/production/hat03-recovery.mts`: **PASS**
- `npx tsx src/lib/phoneCaseCheckout.test.ts`: **PASS**
- `npx tsx src/lib/phoneCaseStudio.test.ts`: **PASS (11/11 — يشمل فحص تكافؤ `AGENTS.md` ومصطلحات التركية)**
- `npx tsx src/lib/phoneCaseCoordinateCheckoutFix.test.ts`: **PASS (6/6)**
- `npx tsx src/lib/phoneCaseV2Compat.test.ts`: **PASS (5/5)**
- `npx tsc -p tsconfig.json --noEmit --incremental false`: **PASS (exit 0)**
- `npx tsc -p tsconfig.tests.json --noEmit --incremental false`: **PASS (exit 0)**
- بناء Store مستقل (`PHASE09A1_DIST_DIR=.next-stability01a-check npm run build`): **PASS (15/15 صفحة، جميع مسارات API ديناميكية، دون اعتماد على Admin)**.
- Admin: لم تُعدّل ملفاته، لذلك لم يلزم إعادة بنائه.

---

## 11. تأكيد الحفاظ على حرية التصميم

- أُثبت في الحالات 1 و9–11 و22 وفي `matching03a5d-creative-freedom.mts` (7/7) أن التصميمات الكبيرة الممتدة خارج حدود الطباعة أو المتداخلة مع فتحة الكاميرا تُقبل دون تحذيرات حظر قديمة، مع الحفاظ على القص غير المدمر (`clipPath` / قناع الكفر) واستثناء الكاميرا والموافقة الصريحة قبل التأكيد، مع الاستمرار في رفض التصميم الخالي من أي محتوى مرئي داخل مساحة الطباعة (`printable_content_required`).

---

## 12. تأكيد عدم تكرار سعر المنتج متعدد الجهات

- أُثبت في الحالات 5 و8 و12 و13 و16 و`matching03a5`:
  - القبعة ذات الوجهين (`hat_front_crown + hat_back_arch`) وذات الـ 4 أوجه تحسب السعر الأساسي `150 TRY` (`15000 minor`) **مرة واحدة فقط** + رسوم تخصيص الجهات الإضافية، وبكمية فيزيائية واحدة.
  - التيشيرت ذو الوجهين وذو الـ 3 مواضع يحسب السعر الأساسي مرة واحدة فقط.
  - الكوب ذو الوجهين يحسب السعر الأساسي مرة واحدة فقط.
  - في المقابل، تحافظ قطعتان من نفس SKU بتصميمين مختلفين على استقلالهما الكامل مع جمع المخزون الكلي ذرياً (`matching03a4`).

---

## 13. ملاحظات نظام المعاينات للمرحلة `STABILITY-01B`

تم التحقق من حفظ بيانات كل جهة (`canvas_json`, `production_snapshot.printAreas`, `coordinateFaces`, `preview_images`) منفصلة وسليمة أثناء الإضافة للسلة. وتم رصد المواقع المسؤولة عن أعطال المعاينة المطلوب معالجتها في `STABILITY-01B`:
1. **تكرار صورة الوجه الأمامي عند التبديل بين `1/2` و`2/2`:**
   - في `src/components/editor/FabricCanvas.tsx` (`getFaceMockupForColor` سطر 2577 و`generateFaceMockupPreview` سطر 6791 و`preparePreviewSlides` سطر 6973) وفي صفحات السلة/الدفع (`src/app/[locale]/cart/page.tsx` و`checkout/page.tsx`): عندما لا يطابق لون المتغير لون صور الـ blank (مثل الكوب `#ffffff` وصور `#fa0000`) أو عندما تُمرّر شاشة السلة صورة `blank_image_url` واحدة بدلاً من خريطة `blank_images[face]`، تُعرض صورة الوجه الأمامي للجميع بينما تتغير الملصقات فقط.
2. **عرض البانوراما للأكواب كشريحة مسطحة (`1840×760`) دون تركيبها على الكوب:**
   - في `src/components/editor/FabricCanvas.tsx` سطر 6840 (`if (isPanoramicFace)`) يعتمد الفحص على حالة الاستوديو الخارجية بدلاً من `faceName === 'mug_full_wrap'`، كما أن شريحة البانوراما تصدّر شريحة `1840×760` المسطحة دون دمجها على المعاينة المركبة للكوب.

---

## 14. المشكلات المتبقية التي تحتاج معايرة فعلية (خارج الكود)

1. **التيشيرت `KK8nOfDgL9KTChh1M1bM` — الكتف الأيمن (`right_shoulder` / `right_sleeve`):** إعادة معايرة المستطيل أو الأبعاد الفيزيائية في لوحة الأدمن بحيث تتطابق نسبة السنتيمتر مع نسبة البكسل ضمن `0.1%` (حالياً `2.2×3.7 cm` مقابل `88.91×93.74 px` بفرق `37.31%`).
2. **الكوب `6eZKK1wiiYGt4ftFTRjj`:** ضبط معايرة الأوجه (`front`, `back`, `other`) وإضافة `calibratedPlacements` ومطابقة لون صور الكوب (`#fa0000` مقابل متغير `#ffffff`) في المرحلة المخصصة لمعايرة الأكواب.
3. **مخزون كفر `iPhone 16` (`6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb`):** مخزونه الفعلي في Firestore هو `0` (يُرفض بحق عند الطلب؛ وأصبح الاستوديو يختار افتراضياً موديلاً متوفراً).

---

## 15. قائمة اختبار يدوي مختصرة للمستخدم (على `localhost` قبل الاعتماد والرفع)

1. افتح الاستوديو على **التيشيرت الأسود** (`KK8nOfDgL9KTChh1M1bM`): تأكد أن المقاسات الظاهرة هي `S, M, L, XL, XXL` (دون `3XL` وهمي)، أضف تصميماً على الصدر + الظهر وأضفه للسلة -> يجب أن ينجح.
2. اختبر **الكتف الأيمن** على نفس التيشيرت -> يجب أن تظهر رسالة واضحة: *«تعذر التحقق من منطقة الطباعة المحددة (الكتف الأيمن)»* بدلاً من الرسالة العامة.
3. من داخل الاستوديو اضغط **تغيير المنتج** وانتقل مباشرة إلى **القبعة البيضاء** (`Baseball Cap`) -> تأكد من تصفية الرابط واختيار `#ffffff` تلقائياً، وجرّب الأمام فقط، ثم الأمام+الخلف، ثم الجهات الجانبية وأضفها للسلة -> يجب أن تنجح وبسعر أساسي `150 ₺` مرة واحدة.
4. انتقل مباشرة من الاستوديو إلى **الكوب** -> جرّب الأمام فقط، الخلف فقط، الأمام+الخلف، والبانوراما (`11oz`) وأضفها للسلة -> يجب أن تنجح جميعها.
5. انتقل إلى **كفر الهاتف** -> تأكد من فتحه افتراضياً على موديل متوفر في المخزون، جرّب `Full Back` و`Lower Badge` وتصميم كبير يتجاوز الحدود ويغطي الكاميرا، بدّل بين Apple وSamsung وأضفه للسلة -> يجب أن ينجح.

---

## 16. حالة Git النهائية (دون Commit أو Push بانتظار الموافقة)

- **Store (`D:\kenditasarl`):** الفرع `main` على `f8b02bc` (`matching-stable-02` سليم عند `ffb8a85`).
  - ملفات معدلة (14): `messages/ar.json`, `messages/en.json`, `messages/tr.json`, `src/app/[locale]/design-studio/[[...productId]]/page.tsx`, `src/app/api/matching-bundles/[id]/add-to-cart/route.ts`, `src/components/editor/FabricCanvas.tsx`, `src/components/matching/useWorkspace.ts`, `src/lib/checkoutClient.ts`, `src/lib/colorTranslations.ts`, `src/lib/phoneCase.ts`, `src/lib/placementBounds.ts`, `src/lib/printPlacementConfig.ts`, `src/lib/server/checkout.ts`, `src/lib/server/checkoutArt.ts`.
  - ملفات جديدة (2): `tests/production/stability01a-cart-geometry.mts` و`KENDINTASARLA_STABILITY01A_CART_GEOMETRY_VALIDATION_REPORT.md`.
- **Admin (`D:\kenditasarl\kenditasarl-admin`):** نظيف تماماً (0 تعديلات، على `d0ffdcc`).
