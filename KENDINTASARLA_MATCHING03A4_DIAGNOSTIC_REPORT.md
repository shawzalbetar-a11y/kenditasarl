# تقرير التشخيص الفني — MATCHING-03A4-DIAG
## تشخيص سبب تعطيل زر «إضافة المجموعة إلى السلة» وظهور رسالة عدم الاكتمال

> **نطاق التقرير:** تشخيصي فقط (Read-Only Diagnosis) — لم يتم تعديل أي ملف مصدر (`src/` أو `messages/` أو `tests/`). بانتظار موافقة المالك قبل تنفيذ خطة الإصلاح.

---

## 1. السبب الجذري الفعلي

### أ. أين يتعطل الزر ومن أين تأتي الرسالة بالضبط؟
1. زر **«إضافة المجموعة إلى السلة»** داخل نافذة المراجعة (`src/components/matching/MatchingStudio.tsx:1922-1929`) معطل بالشرط:
   ```tsx
   disabled={!!problem || store.busy}
   ```
2. المتغير `problem` (`src/components/matching/MatchingStudio.tsx:827-835`) يُحسب أثناء فتح نافذة المراجعة (`panel === "review"`) عبر:
   ```ts
   validate() ||
     (renderCheck.key !== reviewKey
       ? "assetLoading"
       : !renderCheck.ok
         ? "assetFailed"
         : "")
   ```
3. الرسالة الظاهرة للمستخدم: **«أكمل اختيار المنتجات ومساحات الطباعة وأضف تصميماً لكل قطعة.»** (`messages/ar.json:158`, المفتاح `MatchingStudio.incomplete`) لا تُعاد في الكود كله **إلا من موضع واحد فقط** داخل الدالة `validate()` في `src/components/matching/MatchingStudio.tsx:789-800`:
   ```ts
   if (
     !allPieceRows.length ||
     allPieceRows.some(
       (r) =>
         !r.v ||
         !r.target ||
         !r.price ||
         !r.art.length ||
         !(r.piece?.size || r.m.size),
     )
   )
     return "incomplete";
   ```

### ب. تحليل التصفية المسبقة داخل `validate()`
قبل الوصول إلى السطر `789`، تنفذ `validate()` السطرين `785-786`:
```ts
const invalid = allPieceRows.find((r) => r.issue);
if (invalid) return invalid.issue;
```
وبما أن `resolvePieceRow` (`MatchingStudio.tsx:256, 285, 294`) تمرر `issue` من `selectionIssue` (`src/lib/matchingStudio.ts:605-619`) الذي يتحقق مسبقًا من وجود المنتج واللون (variant) وموضع الطباعة (target) والمقاس (size) ويعيد أكوادًا نوعية مثل `"missing"` أو `"colorUnavailable"` أو `"badCalibration"` أو `"sizeUnavailable"`, فإن وصول التنفيذ إلى السطر `789` يعني أن كل القطع اجتازت `selectionIssue` بالفعل (أي أن `!r.v` و`!r.target` و`!(r.piece?.size || r.m.size)` مستبعدة في الحالات الصالحة).

وبذلك لا يبقى لعودة `"incomplete"` في السطر `800` إلا **أحد الأسباب الثلاثة الفعلية التالية**:
1. **`!r.art.length` (السبب الجذري الأول والرئيسي في تجربة المستخدم متعددة المنتجات):**
   `pieceFinalArt(s.layers, pieceToUse)` (`MatchingStudio.tsx:255`, `matchingStudio.ts:999-1001`) أعادت مصفوفة فارغة `[]` لقطعة واحدة على الأقل:
   - **السبب 1أ — خطأ التهيئة الإجبارية في `confirmAddProduct()` (`MatchingStudio.tsx:542`) و`newPiece()` (`matchingStudio.ts:234`):** عند الضغط على «+ إضافة منتج»، يثبت الكود `personalization: { mode: "shared" }` دون النظر إلى وضع القالب (`template?.designMode === "individual"`) أو حالة التصميم المشترك (`s.layers.length === 0`) أو وضع القطع الحالية (`independent`). إذا كان المستخدم يصمم القطع بشكل مستقل (وبالتالي `s.layers` فارغة)، فإن أي قطعة جديدة تُضاف تصبح في وضع `shared` بلا طبقات، فيعود `pieceFinalArt([], newPiece)` = `[]` ← `!r.art.length` ← `"incomplete"`.
   - **السبب 1ب — قطعة مستقلة فارغة:** تبديل أي قطعة إلى وضع `"independent"` عندما تكون `s.layers` فارغة، أو مسح طبقات قطعة مستقلة، يتركها `{ mode: "independent", layers: [] }`، فتُعيد `"incomplete"` حتى لو كانت باقي القطع تملك تصميماً مشتركاً.
   - **السبب 1ج — نص شخصي فقط دون تصميم مشترك (`mode: "text"`):** إضافة نص شخصي (`addPersonal`, `MatchingStudio.tsx:727-768`) على قطعة واحدة مع بقاء `s.layers === []` يترك أي قطعة أخرى في وضع `shared` بلا تصميم؛ كما أن اختيار وضع `"text"` عبر `setPolicy("text")` (`MatchingStudio.tsx:674`) دون إضافة `personalLayers` مع فراغ `s.layers` يجعل `r.art.length === 0` ← `"incomplete"`.
2. **`!r.price` (حماية السعر الفارغ):**
   `resolvePieceRow` (`MatchingStudio.tsx:258`) تحسب `price` فقط إذا كان `v.price != null`. إذا وُجد منتج/variant بلا `variant.price` وبلا `product.base_price` (حيث يعيد الخادم `price: null` في `src/app/api/matching-collections/route.ts:60`), تبقى `r.issue = ""` و`r.price = null` فتطلق `"incomplete"`.
3. **`!allPieceRows.length`:** عدم وجود أي أفراد في مساحة العمل.

### ج. لماذا تبدو كل القطع "جاهزة" في الواجهة رغم ظهور رسالة `incomplete`؟ (النقطة العمياء التشخيصية)
- في `resolvePieceRow` (`MatchingStudio.tsx:279-283`):
  ```ts
  status = issue
    ? t(issue)
    : target?.missingDtfMirror
      ? t("nameCalibration")
      : "";
  ```
  لا تفحص `status` لا `!r.art.length` ولا `!r.price`! لذلك تعرض قائمة الأفراد (`MatchingStudio.tsx:1022-1034`) حالة **«جاهزة» (`t("configured")`)** لقطعة تفتقد التصميم أو السعر.
- وفي نافذة المراجعة (`MatchingStudio.tsx:1861-1875`)، يعرض الكود أزرار الانتقال التفصيلية فقط للعناصر التي فيها `r.issue` حقيقي:
  ```tsx
  {allPieceRows.filter((r) => r.issue).map((r) => ( ... ))}
  ```
  وبما أن `r.issue === ""` عندما يقع الخطأ في `!r.art.length` أو `!r.price`، **لا يظهر للمستخدم أي زر أو إشارة تحدد له أي فرد وأي قطعة هي الناقصة**، ولا يظهر له إلا النص العام `MatchingStudio.incomplete` وزر السلة معطلاً.

### د. هل تستخدم المعاينة والمراجعة والتحقق مصدر الحالة نفسه؟
نعم من حيث القراءة الأساسية: كل من المعاينة (`MatchingStudio.tsx:1734-1809`)، و`reviewArt` (`140-166`)، و`allPieceRows` (`327-335`)، و`validate()` (`781-826`) تقرأ من `s.members` عبر `memberPieces(m)` وتستخرج التصميم النهائي عبر `pieceFinalArt(s.layers, piece)` (أو `memberArt(s.layers, m)` للوضع التراثي).

لكن توجد **3 تباينات فرعية مثبتة في الاشتقاق**:
1. `resolvePieceRow` (`250-254`) و`reviewArt` (`155-159`) تبحثان عن `target` في `v.targets.find(...)` مباشرة دون تصفية `targetsFor` عبر `memberSelection`، بينما تعتمد `selectionIssue` و`DesignWorkbench` على `memberSelection`.
2. `resolvePieceRow` (`246`) تفحص `if (pieceToUse && pieceToUse.productId)`؛ وبالتالي إذا وُجدت قطعة داخل `m.pieces[]` قيمتها `productId === ""` (فارغة)، يسقط الكود في فرع `else` التراثي (`288-321`) الذي يفحص `m` (الذي يعكس `pieces[0]` عبر `updateMemberPieces:317`) فيُخفي نقص القطعة الفارغة (أثبتناه في الاختبار `10F`).
3. `DesignWorkbench` (`MatchingStudio.tsx:1122`) تمرر `memberSourceArt` (التي تطبق تطبيع ارتفاع الصندوق `safeNameBox` في وضع `text` عند `matchingStudio.ts:377`)، بينما تعتمد `pieceFinalArt` → `pieceArt` (`matchingStudio.ts:881-895`) على الطبقات دون هذا التطبيع.

---

## 2. جميع شروط المنع المكتشفة

### أ. شروط الواجهة الأمامية (زر «إضافة المجموعة إلى السلة»)
في `MatchingStudio.tsx:1924` يتعطل الزر إذا تحقق `store.busy` أو كانت `problem` غير فارغة (`MatchingStudio.tsx:827-835`):

| الترتيب | الشرط | قيمة `validate()` / `problem` | الموضع |
|---:|---|---|---|
| 1 | فشل مزامنة الكتالوج أو القالب (`store.syncFailure`) | `"refreshFailed"` | `MatchingStudio.tsx:782` |
| 2 | تغير سياسة التخصيص في القالب أو مخالفة أي قطعة لها (`policyChanged`) | `"policyChanged"` | `MatchingStudio.tsx:783, 365-368` |
| 3 | تجاوز إجمالي القطع 30 قطعة (`allPieceRows.length > 30`) | `"limit"` | `MatchingStudio.tsx:784` |
| 4 | أي خطأ اختيار في أي قطعة (`r.issue`): `"missing"`, `"productUnpublished"`, `"roleRestricted"`, `"ineligible"` / قيود العمر والجنس, `"maskUnsupported"`, `"phoneProcessUnsupported"`, `"badCalibration"`, `"colorUnavailable"`, `"sizeUnavailable"`, `"stockChanged"`, `"incompatibleGeometry"`, `"calibrationChanged"` | `invalid.issue` | `MatchingStudio.tsx:785-786`, `matchingStudio.ts:605-619` |
| 5 | عدم أهلية المستلم للمنتج (`!recipientEligible(r.p, r.m)`) | `"ineligible"` | `MatchingStudio.tsx:787-788` |
| 6 | فراغ المجموعة أو نقص `(v / target / price / art.length / size)` لأي قطعة | `"incomplete"` | `MatchingStudio.tsx:789-800` |
| 7 | تجاوز الطلب المجمع لـ SKU مشترك (`aggregateMatchingQuantities`) للمخزون | `"stockChanged"` | `MatchingStudio.tsx:802-811` |
| 8 | مخالفة قيود الأدوار والكميات ومواضع الطباعة في القالب (`validateMatchingRoles`) | `"limit"` | `MatchingStudio.tsx:812-816`, `matchingCollections.ts:533-591` |
| 9 | فشل مراجعة النص الشخصي في وضع `text` أو `personal-*` (`needsTextReview`) | `"nameCheck"` | `MatchingStudio.tsx:817-822`, `matchingStudio.ts:417-443` |
| 10 | موضع DTF يفتقد إعداد الانعكاس (`target?.missingDtfMirror`) | `"nameCalibration"` | `MatchingStudio.tsx:823-824` |
| 11 | خروج أي طبقة عن حدود منطقة الطباعة (`projectStudioArt(...).issues.length`) | `"bounds"` | `MatchingStudio.tsx:769-780, 825` |
| 12 | استمرار تصيير المعاينة في `Effect` (`renderCheck.key !== reviewKey`) | `"assetLoading"` | `MatchingStudio.tsx:169-183, 830-831` |
| 13 | فشل تحميل صورة/خط أو خلو الرسم من البكسلات المرئية في `raster()` | `"assetFailed"` | `MatchingStudio.tsx:832-833`, `ProductPreview.tsx:32-88` |
| 14 | انشغال الحفظ/التحديث (`store.busy`) | تعطيل مباشر للزر | `MatchingStudio.tsx:1924` |

### ب. شروط التحديث المسبق قبل الحفظ (`useWorkspace.ts:save(true)`)
عند الضغط على الزر (إذا كان مفعلاً)، تستدعي `save(true)` الدالة `refresh(true)` (`useWorkspace.ts:435, 340-389`) وتوقف العملية إذا:
- كان القالب غير منشور (`TEMPLATE_NOT_PUBLISHED`)، أو تغير السعر/المخزون التجاري (`commercialChange` عبر `offerKey`)، أو تغيرت `policy`، أو فشل `memberPermitsPersonalization`، أو ظهر `selectionIssue` لأي قطعة.

### ج. شروط الخادم عند الحفظ والإضافة إلى السلة
1. **`POST /api/matching-bundles/studio`** (`src/app/api/matching-bundles/studio/route.ts:36-114`):
   - يرفض المسودة (`INVALID_DRAFT`) إذا تجاوزت 30 قطعة أو احتوت على `piece.id` مكرر (`37-42`).
   - يتحقق عبر `expandMemberPieces` و`pieceToMemberView` من كل قطعة ضد القالب والسياسة والأدوار ومواضع الطباعة (`66-113`).
2. **`POST /api/matching-bundles/[id]/add-to-cart`** (`src/app/api/matching-bundles/[id]/add-to-cart/route.ts:82-270`):
   - يتحقق من `studioVersion === 2`، عدم تكرار `piece.id` (`120-122`)، اكتمال الحقول (`INCOMPLETE_BUNDLE` في `142-144`)، السياسة (`DESIGN_POLICY`)، `needsTextReview` (`PERSONALIZED_TEXT_REVIEW`)، أهلية المستلم (`RECIPIENT_ELIGIBILITY`)، المخزون المجمع عبر `aggregateMatchingQuantities` (`OUT_OF_STOCK` في `233-237`)، مطابقة `offerKey` (`PRICE_CHANGED` في `238-248`)، تطابق المعايرة (`TEMPLATE_STALE` في `250-258`)، وجود تصميم نهائي via `pieceFinalArt` (`EMPTY_ARTWORK` في `262-265`)، والحدود (`OUT_OF_BOUNDS` في `267-270`).

### د. تأكيد حالة المانع القديم لتعدد المنتجات
- المانع القديم في الواجهة (`hasMultiPieceMember` و`alert(...)`) أُزيل بالفعل في `MATCHING-03A4-FIX`؛ **لا يوجد أي شرط في `MatchingStudio.tsx` يمنع إضافة عضو يمتلك أكثر من منتج واحد إلى السلة**.
- المانع المؤقت الوحيد المتبقي الخاص بتعدد القطع موجود فقط في خطوة **إتمام الطلب (Checkout `prepare()`)** في `src/lib/server/checkout.ts:1016` (`MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY`) والمؤجل رسمياً للمرحلة `03A5` — ولا يؤثر إطلاقاً على زر أو مسار «إضافة المجموعة إلى السلة».

---

## 3. أسماء الملفات وأرقام الأسطر المسؤولة

| الملف | الأسطر | الدور في المسار |
|---|---|---|
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L236-L335) | `236-335` | `resolvePieceRow` وبناء `memberGroups` و`allPieceRows`، وترك `status` فارغة عند `!r.art.length` أو `!r.price`، والسقوط التراثي عند فراغ `pieceToUse.productId` |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L378-L419) | `378-419` | `roleCount` / `maxQty` / `choose` / `selectPiece` ومزامنة `individual` |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L523-L546) | `523-546` | `confirmAddProduct` — تثبيت `personalization: { mode: "shared" }` عند إضافة منتج جديد |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L636-L654) | `636-654` | `add(id, copy)` — نسخ العضو متعدد القطع مع إبقاء نفس `piece.id` و`memberId` القديم |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L655-L768) | `655-768` | `setPolicy` و`updateArt` و`addPersonal` |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L781-L835) | `781-835` | `validate()` و`problem` — السطر `800` هو المصدر الوحيد لكود `"incomplete"` |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L1022-L1034) | `1022-1034` | شارة «جاهزة» في قائمة الأفراد المعتمدة على `!r.status` دون فحص التصميم أو السعر |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L1859-L1898) | `1859-1898` | عرض `problem` وأزرار `allPieceRows.filter((r) => r.issue)` فقط في نافذة المراجعة |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L1921-L1945) | `1921-1945` | زر السلة `disabled={!!problem || store.busy}` وزر تأكيد `addProduct` |
| [matchingStudio.ts](file:///d:/kenditasarl/src/lib/matchingStudio.ts#L223-L353) | `223-353` | `newPiece`, `memberPieces`, `updateMemberPieces`, `addPieceToMember`, `updatePieceInMember` |
| [matchingStudio.ts](file:///d:/kenditasarl/src/lib/matchingStudio.ts#L515-L653) | `515-653` | `memberSelection`, `chooseProduct`, `selectionIssue`, `canAdd`, `canRemove` |
| [matchingStudio.ts](file:///d:/kenditasarl/src/lib/matchingStudio.ts#L785-L814) | `785-814` | `extractAllProductConfigs` (دالة غير مستخدمة في `MatchingStudio.tsx`) |
| [matchingStudio.ts](file:///d:/kenditasarl/src/lib/matchingStudio.ts#L863-L1075) | `863-1075` | `pieceArt`, `pieceFinalArt`, `pieceToMemberView`, `expandMemberPieces`, `memberPermitsPersonalization` |
| [useWorkspace.ts](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts#L102-L124) | `102-124` | `observe` لمزامنة `offerKey` والمعايرة لكل قطعة |
| [useWorkspace.ts](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts#L340-L473) | `340-473` | `refresh(true)` و`save(true)` ونداء `add-to-cart` |
| [matchingCollections.ts](file:///d:/kenditasarl/src/lib/matchingCollections.ts#L533-L610) | `533-610` | `validateMatchingRoles` و`aggregateMatchingQuantities` |
| [ProductPreview.tsx](file:///d:/kenditasarl/src/components/matching/ProductPreview.tsx#L32-L88) | `32-88` | `raster()` وتحقق وجود حبر فعلي (`hasInk`) لتحديد `renderCheck` |
| [route.ts](file:///d:/kenditasarl/src/app/api/matching-collections/route.ts#L60) | `60` | إسناد `price = c.variant.price ?? c.product.base_price ?? null` |
| [studio/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/studio/route.ts#L36-L175) | `36-175` | حفظ المسودة على الخادم والتحقق من جميع القطع |
| [add-to-cart/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts#L115-L357) | `115-357` | التوسيع الفعلي لكل قطعة وإنشاء تصاميم وعناصر السلة على الخادم |
| [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts#L1016) | `1016` | الحاجز المؤقت لخطوة `checkout prepare()` فقط (`MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY`) |
| [ar.json](file:///d:/kenditasarl/messages/ar.json#L158) | `158` | نص رسالة `incomplete`: «أكمل اختيار المنتجات ومساحات الطباعة وأضف تصميمًا لكل قطعة.» |

---

## 4. نتائج الاختبارات التشخيصية (على بيانات الكتالوج الحقيقي)

تم تشغيل سكربت تشخيصي غير مُعدِّل (`read-only`) مباشرة ضد دوال المشروع الحقيقية (`src/lib/matchingStudio.ts`، `src/lib/matchingCollections.ts`، `src/lib/matchingDemographics.ts`، `src/lib/pricing.ts`) ومرآة `resolvePieceRow` / `validate()` باستخدام بيانات الكتالوج الفعلي في `scratch/matching01/live-catalog.json` و`scratch/case07e3/live.json`:
- تيشيرت: `KK8nOfDgL9KTChh1M1bM` (`base_price: 550`, مقاسات `L:6, S:2, XXL:4, XL:6, M:7`)
- قبعة: `81b769e8-e80e-427b-90ad-66835d2dfb30` (`base_price: 150`, مخزون فعلي خام `Standard: 0`)
- كوب: `6eZKK1wiiYGt4ftFTRjj` (`base_price: 221.96`, مقاس `11oz: 7`)
- كفر هاتف: `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`base_price: 199`, مقاس `Standard: 10`)

| # | السيناريو | النتيجة (`validate`) | `canAddToCart` | معرّف العضو (`memberId`) | معرّف القطعة (`pieceId`) | الشرط المانع / الملاحظة الدقيقة |
|---:|---|---|---:|---|---|---|
| 1 | عضو واحد ومنتج واحد (تصميم مشترك) | `OK` | نعم | `m-1` | — (تراثي) | لا يوجد مانع؛ `schemaOk: true` |
| 2 | عضو واحد ومنتجان مختلفان (تيشيرت + قبعة، مشترك) | `OK` | نعم | `m-father` | `p-shirt-1`, `p-hat-2` | لا يوجد مانع عند وجود `s.layers` |
| 3 | ثلاثة أفراد وأربعة منتجات (تصميم مشترك) | `OK` | نعم | `m-father`, `m-mother`, `m-child` | `p-f-1`, `p-f-2`, `p-m-1`, `p-c-1` | لا يوجد مانع |
| 4 | تصميم مشترك لجميع المنتجات (تيشيرت + كوب) | `OK` | نعم | `m-father` | `p-f-1`, `p-f-2` | لا يوجد مانع |
| 5أ | تصميم مستقل مكتمل لكل منتج (`s.layers=[]`) | `OK` | نعم | `m-father` | `p-f-1`, `p-f-2` | ينجح إذا كانت كل قطعة في وضع `independent` ولها طبقات |
| 5ب | تصميم مستقل + إضافة منتج جديد عبر `confirmAddProduct` (`s.layers=[]`) | **`incomplete`** | **لا** | `m-father` | `p-f-3-added` | **`!r.art.length`** لأن `confirmAddProduct:542` يثبت `mode: "shared"` و`s.layers` فارغة |
| 6 | تصميم مستقل فارغ على قطعة ثانية (حتى مع وجود `s.layers`) | **`incomplete`** | **لا** | `m-father` | `p-f-2-empty-indep` | **`!r.art.length`** لأن `pieceFinalArt` تُرجع `layers: []` للقطعة المستقلة |
| 7أ | نص شخصي فقط على قطعة واحدة (`s.layers=[]`, مع `personalLayers`) | `OK` | نعم | `m-father` | `p-f-1-text` | ينجح لأن `personalLayers` غير فارغة |
| 7ب | نص شخصي فقط على قطعة 1 + قطعة 2 بوضع `shared` (`s.layers=[]`) | **`incomplete`** | **لا** | `m-father` | `p-f-2-shared` | **`!r.art.length`** لأن القطعة 2 بوضع `shared` ولا توجد طبقات مشتركة |
| 7ج | وضع `text` بدون `personalLayers` و`s.layers=[]` | **`incomplete`** | **لا** | `m-father` | `p-f-1-text-empty` | **`!r.art.length`** |
| 8 | منتجات مختلطة: تيشيرت + قبعة + كفر هاتف (مشترك) | `OK` | نعم | `m-father` | `p-mix-shirt`, `p-mix-hat`, `p-mix-phone` | لا يوجد مانع |
| 9أ | مخزون غير كافٍ: القبعة الحية `Standard: 0` | **`stockChanged`** | **لا** | `m-father` | `p-hat-oos` | `r.issue === "stockChanged"` (من `selectionIssue:615`) |
| 9ب | مخزون مجمّع متجاوز لـ SKU مشترك (`L`: متاح 6، طلب 6+1) | **`stockChanged`** | **لا** | `m-a`, `m-b` | `p-a-1`, `p-b-1` | `aggregateStock < demand` (`totals` عند `MatchingStudio.tsx:802-811`) |
| 10أ | مسودة قديمة (`pieces: undefined`) | `OK` | نعم | `m-legacy` | — (تراثي) | متوافقة؛ `schemaOk: true` |
| 10ب/ز | مسودة حديثة (`pieces: [...]`) بمراجعات صالحة | `OK` | نعم | `m-mod` | `p-1`, `p-2` | متوافقة؛ `schemaOk: true` |
| 10ج (فحص إضافي) | variant سعره `price: null` | **`incomplete`** | **لا** | `m-modern` | `p-mod-2` | **`!r.price`** لأن `resolvePieceRow:258` تشترط `v.price != null` |
| 10د (فحص إضافي) | تكرار عضو متعدد القطع (`MatchingStudio.tsx:644`) | واجهة: `OK` | نعم (خادع) | `m-dup` | نسخ مكررة | `duplicatePieceIds: true` — **يرفضها الخادم** (`INVALID_DRAFT` / `INCOMPLETE_BUNDLE`) |
| 10هـ (فحص إضافي) | قالب `designMode: "individual"` + `confirmAddProduct` | **`incomplete`** | **لا** | `m-tpl-f` | `p-tpl-2-added` | **`!r.art.length`** لأن القطعة المضافة فُرض لها `mode: "shared"` و`s.layers=[]` |
| 10و (فحص إضافي) | قطعة ثانية فارغة (`productId: ""`) داخل `pieces[]` | واجهة: `OK` | نعم (خاطئ) | `m-empty2` | `p-empty-2` | `resolvePieceRow:246` سقطت إلى فرع `m` التراثي فأخفت نقص القطعة 2! |

---

## 5. الشروط القديمة التي لم تعد متوافقة مع البنية الجديدة

1. **`MatchingStudio.tsx:542` و`matchingStudio.ts:234`:** `confirmAddProduct` و`newPiece` تفرضان `personalization: { mode: "shared" }` وكأن هناك طبقة مشتركة واحدة دائماً، ما يتعارض مع وضع `individual` وتعدد القطع ذات التصميم المستقل.
2. **`MatchingStudio.tsx:644`:** عند تكرار عضو (`add(id, copy)`) يُنسخ العضو بـ `structuredClone(copy)` مع الإبقاء على نفس `piece.id` و`piece.memberId` داخل `pieces[]`، ما يسبب تصادم معرّفات يرفضه الخادم.
3. **`MatchingStudio.tsx:246-288`:** `resolvePieceRow` تتحقق من `if (pieceToUse && pieceToUse.productId)` بدلاً من `if (pieceToUse)`؛ فأي قطعة بلا منتج محدد داخل `pieces[]` تهبط خطأً إلى مسار العضو التراثي (`m`)، كما أن `resolvePieceRow:250` و`reviewArt:155` تتجاوزان فلترة `memberSelection` / `targetsFor`.
4. **`MatchingStudio.tsx:797`:** الشرط `!(r.piece?.size || r.m.size)` يسمح بسقوط مقاس القطعة المفقود إلى `r.m.size` التراثية.
5. **`MatchingStudio.tsx:378-388` و`matchingStudio.ts:637, 650`:** `roleCount` و`maxQty` و`canAdd` و`canRemove` ما زالت تجمع `m.quantity` (التي أصبحت مجموع كميات القطع في `updateMemberPieces:323`) بينما حُدّثت `validateMatchingRoles` في `matchingCollections.ts:560-563` لحساب عدد الأفراد عند وجود عضو متعدد القطع.
6. **`MatchingStudio.tsx:1079-1083` و`MatchingStudio.tsx:1890`:** زر `restorePersonal` لا يحدّث `setIndividual`، وزر `fixLayer` يفحص `mode === "independent"` فقط بدلاً من `mode !== "shared"` (فيتجاهل وضع `"text"`).
7. **`matchingStudio.ts:863-898`:** `pieceArt` في وضع `"text"` لا تطبق تطبيع ارتفاع الصندوق `safeNameBox` الموجود في `memberSourceArt` (`377`).
8. **`MatchingStudio.tsx:1944`:** زر تأكيد إضافة منتج (`panel === "addProduct"`) يفحص `productId` و`variantDocId` فقط دون اشتراط `size` و`placementId`.
9. **`matchingStudio.ts:785-814`:** الدالة `extractAllProductConfigs` معرفة دون أي مستدعٍ فعلي لها في `MatchingStudio.tsx`.

---

## 6. خطة الإصلاح بأقل عدد ممكن من التعديلات (للتنفيذ بعد الموافقة)

1. **إصلاح تهيئة القطعة الجديدة عند الإضافة (`MatchingStudio.tsx:523-546` و`matchingStudio.ts:223-236`):**
   - في `confirmAddProduct`، استنتاج وضع التخصيص الابتدائي للقطعة الجديدة من القالب وحالة مساحة العمل: إذا كان `template?.designMode === "individual"` أو (`!s.layers.length && permitted && activePersonalization.mode === "independent"`), تهيئة القطعة بوضع `{ mode: "independent", layers: [] }` (مع مزامنة `setIndividual`) بدلاً من فرض `{ mode: "shared" }` دائماً.
2. **إظهار سبب النقص الدقيق على مستوى القطعة في الواجهة والمراجعة (`MatchingStudio.tsx:236-288, 797, 1022-1034, 1861-1875` + `messages/{ar,tr,en}.json`):**
   - تعديل شرط `resolvePieceRow` إلى `if (pieceToUse)` واستخدام `memberSelection(pieceAsMember(m, pieceToUse), products, template)`.
   - تعديل فحص المقاس في السطر `797` إلى `!(r.piece ? r.piece.size : r.m.size)`.
   - إظهار سبب عدم الاكتمال تحديداً في `status` وفي أزرار التشخيص داخل نافذة المراجعة (`!r.art.length` ← «أضف تصميماً لهذه القطعة» مع زر يفتح كانفاس هذه القطعة مباشرة عبر `memberId + pieceId`؛ `!r.price` ← «السعر غير متاح لهذه القطعة»)، مع الالتزام التام بقواعد `AGENTS.md` وتساوي المفاتيح في `messages/{ar,tr,en}.json` (استخدام `"Baskı Alanı"` / `"Yerleşim"` ومنع `"Konum"` في التركية).
3. **إصلاح تكرار العضو متعدد القطع (`MatchingStudio.tsx:644`):**
   - عند استنساخ عضو (`copy`), توليد `crypto.randomUUID()` جديد لكل `piece.id` وتحديث `piece.memberId` بالمعرّف الجديد `m.id` وتحديث `m` عبر `updateMemberPieces`.
4. **مواءمة التعديلات الثانوية المكملة (`P1`):**
   - مزامنة `setIndividual` في `restorePersonal` (`1079`) و`fixLayer` (`1890`).
   - اشتراط `size` و`placementId` في زر تأكيد `addProduct` (`1944`).
   - توحيد `canAdd` / `canRemove` / `roleCount` وتطبيع `safeNameBox` في `pieceArt`.

---

## 7. أي مخاطر على الوظائف الحالية

- **المسودات التراثية أحادية المنتج (`pieces: undefined`):** أي تعديل على `resolvePieceRow` و`validate()` يجب أن يحافظ على مسار `else` للعضو بدون `pieces` كما هو دون تغيير.
- **قوالب `shared` و`personalized`:** يجب ألا يسمح إصلاح `confirmAddProduct` بتمرير `mode: "independent"` داخل قوالب لا تسمح بالتخصيص المستقل (`permitsPersonalization`).
- **الأخطاء والأسعار:** عدم إرخاء أي شرط تحقق حقيقي (`!r.art.length` أو `!r.price` أو المخزون أو الحدود أو DTF mirror)، بل فقط إزالة الفرض الخاطئ للوضع وإرشاد المستخدم للقطعة الناقصة بدقة.
- **الترجمة ثلاثية اللغات (`AGENTS.md`):** أي مفاتيح رسائل جديدة لبيان نقص التصميم أو السعر يجب إضافتها بنفس الاسم والهيكل في `ar.json` و`tr.json` و`en.json` مع مراعاة معايير التركية المعتمدة.

---

## 8. هل مسار السلة والخادم يدعم تعدد المنتجات فعليًا أم في الواجهة فقط؟

**يدعم مسار السلة والخادم تعدد المنتجات فعليًا وبشكل كامل (وليس في الواجهة فقط):**
- `POST /api/matching-bundles/studio` (`src/app/api/matching-bundles/studio/route.ts:36-175`) يحفظ `members[].pieces[]` في Firestore ويتحقق من كل قطعة بشكل مستقل.
- `POST /api/matching-bundles/[id]/add-to-cart` (`src/app/api/matching-bundles/[id]/add-to-cart/route.ts:115-357`) يفك كل عضو عبر `expandMemberPieces`، ويستخرج التصميم الخاص بكل قطعة عبر `pieceFinalArt`، ويفحص المخزون المجمّع والسعر والمعايرة، ثم ينشئ وثيقة تصميم مستقلة لكل قطعة (`designs/bundle_{bundleId}_{itemId}`) ويكتب سطراً فعلياً لكل قطعة في السلة عبر `checkoutRequest(..., 'add')` مع ربطها بـ `bundle_member_id` و`bundle_item_id` و`bundle_member_index` و`bundle_piece_index` و`bundle_personalization_mode`.
- واجهة السلة (`src/lib/matchingCart.ts`، `src/components/cart/MatchingCartGroup.tsx`، `src/app/[locale]/cart/page.tsx`) تجمّع القطع وتعرضها حسب الفرد فعلياً.
- **ملاحظة الفصل بين السلة والدفع:** الحاجز المؤقت الوحيد المتعلق بتعدد القطع على الخادم موجود فقط في خطوة **إتمام الطلب (Checkout `prepare()`)** في `src/lib/server/checkout.ts:1016` (`MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY`) والمخصّصة للمرحلة التالية `03A5`، أما الإضافة إلى السلة والعرض فيها فمدعومان بالكامل فعلياً.
