# تقرير مرحلة MATCHING-03A5B: مركز الإنتاج الموحد والتشخيص الجنائي للدقة

**معرّف الطلب الحقيقي المفحوص:** `cZGUe8cPSyzdTUNTfOry` (`ORD-1093` — الإجمالي `2684`، الحالة `pending`، عدد القطع `7` موزعة على `3` أفراد)  
**حكم الجاهزية الإنتاجية:** **جاهزية جزئية (NOT Full Production PASS)** — `6 / 7` قطع بحالة `READY_FOR_PRODUCTION` وجاهزة تماماً للطباعة، بينما القطعة السابعة (تيشيرت الطفل `g7TsrBjQFWHc8t7KlyM6`) بحالة `NEEDS_QUALITY_REVIEW` وتستلزم فعلياً استبدال التصميم النقطي منخفض الدقة (`474×636 px`) بتصميم عالي الدقة أو ملف متجهي SVG قبل اعتمادها للإنتاج النهائي.

---

## 1. التشخيص الجنائي لخطأ الدقة المنخفضة (Forensic Low-DPI Diagnosis)

تم فحص الطلب الحقيقي `orders/cZGUe8cPSyzdTUNTfOry` وملفات الأصول الفعلية على Cloudinary بشكل للقراءة فقط (Read-Only):

### أ. السبب الجذري للقطعة السابعة (تيشيرت الطفل — `g7TsrBjQFWHc8t7KlyM6`)
- **المنتج / المتغير:** `tt` (`KK8nOfDgL9KTChh1M1bM`) — اللون `#000000`، المقاس `M`، التقنية `DTF`، موضع الطباعة `full_front`.
- **الأصل المستخدم:** صورة نقطية حقيقية `PNG` مخزنة في `design_assets/2IfJZklY9DHvqQ2vgfFY` باسم `"design_06"` عبر الرابط:
  `https://res.cloudinary.com/rzrq1go8/image/upload/v1788032278/prints/oqxfhgfrj188kgpotjc4.png`
- **الخصائص الفعلية للملف الأصلي (وليست صورة مصغرة أو خطأ حساب):**
  - الأبعاد الطبيعية: **`474 × 636 px`**
  - القنوات اللونية: 3 قنوات RGB
  - بيانات DPI الوصفية: `72`
  - الحجم الفعلي: `294,773 bytes`
- **تحليل التحويل والأبعاد الفيزيائية:**
  - مساحة الطباعة: `rect { left: 350, top: 195, width: 300, height: 400 }` تمثل **`30 × 40 cm`** بدقة هدف **`300 DPI`** (حجم الإخراج النهائي **`3543 × 4724 px`**).
  - تحويل العنصر داخل القماش: `scaleX = 0.330188679245283`, `scaleY = 0.330188679245283`, `angle = 0`, `cropX = 0`, `cropY = 0`.
  - الأبعاد الفيزيائية المطبوعة على القماش: **`15.65 × 21.00 cm`** (`6.162 × 8.268 in`).
  - الدقة الفعلية المحسوبة (`Effective DPI`):
    `Math.floor(474 / 6.162) = 76 DPI` — وهي أقل من الحد الأدنى المطلوب **`MIN_PRODUCTION_DPI = 120 DPI`** وأقل بكثير من دقة الهدف `300 DPI`.
- **مقارنة حساب المتجر مقابل الأدمن:**
  - حساب استوديو المتجر الفردي في `src/components/editor/FabricCanvas.tsx` يستخدم `Math.round((sourceWidthPx * 2.54) / widthCm)` ما يعطي **`77 DPI`**.
  - محرك الأدمن في `kenditasarl-admin/src/lib/production-quality.ts` يستخدم تفكيك القيم المفردة للمصفوفة التآلفية `Math.floor(1 / worst)` ما يعطي **`76 DPI`**.
  - كلا المحركين يكشفان المشكلة الحقيقية (مصدر `474×636 px` مطبوع على عرض ~15.65 سم) دون أي تزييف أو خفض لحدّ 120 DPI.

### ب. سبب نجاح القطع الست الأخرى وتمييز SVG المتجهي
- القطع الست الأخرى تستخدم ملفي `SVG` متجهيين نقيين مصدّرين من Adobe Illustrator (`unhbrpatfhuil5etsinl.svg` بحجم `31,968 bytes` و`mnli5l9f0cudm3hsydom.svg` بحجم `30,885 bytes`) بـ `viewBox` أبعاده `714 × 714` وخاليين تماماً من أي وسوم `<image>` أو بيانات صور نقطية مضمنة (`hasImageTag: false`, `hasDataImage: false`).
- تم تثبيت دالة `classifySvgBlob` بحيث تُعفى ملفات `vector_svg` النقية من قيود DPI النقطية (لأنها ترسم متجهياً بالدقة الكاملة 300 DPI)، بينما تخضع ملفات SVG المحتوية على صور نقطية مضمنة (`svg_embedded_raster`) لفحص DPI الصارم مثل الصور النقطية.

---

## 2. الملفات المعدلة والمنشأة في مسار الأدمن

تم تطوير وتوحيد مركز الإنتاج في `D:\kenditasarl\kenditasarl-admin` دون إنشاء محرك موازٍ ودون تعديل لقطات الطلبات غير القابلة للتعديل:

1. [`production-quality.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-quality.ts)
   - تصدير الثابت `MIN_PRODUCTION_DPI = 120` والأنواع `ProductionReleaseStatus` (`READY_FOR_PRODUCTION` | `NEEDS_QUALITY_REVIEW` | `BLOCKED_ERROR`) و`SourceAssetKind` و`AssetQualityDetail`.
   - إضافة `classifySvgBlob` للتمييز الدقيق بين `vector_svg` و`svg_embedded_raster`.
   - إضافة `extractItemRawAssets` لجلب روابط الأصول الأصلية الخام مباشرة من لقطات التصميم، وحسابات مصفوفة 2D نقية متوافقة مع المتصفح وNode، وتفاصيل `assetDetails` و`minEffectiveDpi` و`thresholdDpi`.
2. [`production-zip.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-zip.ts)
   - توسيع `ProductionManifest` لحفظ بيانات الحزمة والفرد والقطعة (`bundleId`, `bundleTitle`, `memberId`, `memberName`, `recipientRole`, `pieceId`, `quantity`, `productTitle`, `color`, `size`, `phoneModel`, `qualityStatus`, `qualityWarnings`, `effectiveDpiDetails`, `sourceAssetType`, `productionReleaseStatus`, `verificationScope`) مع الحفاظ التام على حقول التحقق SHA-256 الحالية و`verifyProductionZip`.
   - إضافة `generateProductionPackageWithManifest` وبادئة `REVIEW_ONLY-` لملفات المراجعة مع إبقاء `generateProductionZip` متوافقاً مع المسارات السابقة.
3. [`production-job.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-job.ts)
   - تحديث `buildPackage(orderId, item, reviewOverride?, options?)` لدعم `allowReviewPackage`: يرفض الوضع الصارم تصدير الإنتاج عند `LOW_DPI`، بينما يسمح وضع الاسترداد المتتبع بتوليد حزمة `REVIEW_ONLY` كاملة لتقييم الجودة دون المساس بالتحقق الهندسي أو السماح بتجاوز أخطاء الهندسة أو الملفات التالفة.
4. [`route.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/production/quality-review/route.ts)
   - نقطة API إدارية (`GET` / `POST`) لتسجيل قرارات مراجعة الجودة بشكل متتبع في مجموعة `production_quality_reviews` مع التحقق من الصلاحيات وبصمة القطعة، دون أي تعديل على وثيقة الطلب الأصلية أو لقطات التصميم.
5. [`production-batch.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-batch.ts)
   - منسّق التصدير التسلسلي (`concurrency = 1`) للدُفعات عبر `buildBatchProductionZip` لنطاق الطلب الكامل (`scope: "order"`) أو لكل فرد (`scope: "member"`).
   - دعم وضعي `ready_only` (القطع الجاهزة فقط) و`full_review_bundle` (يشمل قطع `REVIEW_ONLY` بوسم صريح)، مع مجلدات منظمة خالية من التصادم وملف `order-production-manifest.json` في الجذر يسجل جميع القطع دون إسقاط صامت لأي قطعة.
6. [`OrderPiecePreview.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/OrderPiecePreview.tsx)
   - دعم الخاصية الاختيارية `thumbClassName` (افتراضياً `"w-16 h-16"`).
7. [`ProductionFileGenerator.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx)
   - إعادة بناء المكون ليصبح **مركز الإنتاج الموحد** باللغة العربية عبر جميع العائلات (`tshirt`, `hoodie`, `hat`, `mug`, `phone_case`, وغيرها)، مع عرض المستلم، المنتج، اللون/المقاس أو طراز الهاتف، شارة الحالة ثلاثية المستويات، طريقة الطباعة وموضعها، معاينة التصميم على القالب، معاينة PNG شفافة على خلفية شطرنجية، الأبعاد بالسم والبكسل، Target DPI، Effective DPI / حالة المتجهات، المرآة، الهامش الآمن، bleed، التحذيرات، أزرار تنزيل PNG / ZIP / `REVIEW_ONLY` ZIP، روابط الأصول الخام الأصلية (متاحة دائماً)، نموذج تسجيل مراجعة الجودة، ومعاينة JSON للمانيفيست.
8. [`page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx)
   - رفع حالة الحزم والبيانات المولدة إلى `productionCache` على مستوى صفحة الطلب لمنع فقدانها عند التبديل أو الطي، وإضافة شريط **«تنزيل جميع ملفات إنتاج الطلب»** وأزرار **«تنزيل ملفات هذا الفرد»** مع عداد التقدم وتفصيل الجاهز مقابل المراجعة.
9. [`matching03a5bProductionCenter.test.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/matching03a5bProductionCenter.test.ts)
   - اختبارات وحدة وتكامل تغطي حساب DPI للتيشيرت (`76 DPI`)، التمييز بين SVG النقي والـ SVG ذي الصورة المضمنة، حفظ SHA-256 ووسم `REVIEW_ONLY` في `production-info.json`، والتصدير التسلسلي بالوضعين دون إسقاط صامت.

---

## 3. نتائج فحص وتصدير القطع السبع للطلب الحقيقي `cZGUe8cPSyzdTUNTfOry` (`ORD-1093`)

تم تنفيذ تصدير محلي للقراءة فقط عبر السكربت التحققي والتحقق من كل ملف مخرَج بالـ `sharp` (RGBA 4 قنوات + 300 DPI) و`verifyProductionZip` (SHA-256):

| # | المستلم | معرّف القطعة | المنتج / المتغير | الحالة | الأبعاد الفيزيائية | المخرج (px @ DPI) | الأصل و Effective DPI | بصمة SHA-256 للـ PNG | المسار المحلي المصدّر (`scratch/matching03a5b-local-export/pieces/`) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | الأب (`الاب`) | `S9fA3fzAUsCntnU8cx6n` | `tt` / `XXL` | `READY_FOR_PRODUCTION` | `30×40 cm` | `3543×4724 @ 300` | `vector_svg` (`714×714` -> `21×21 cm`، معفى) | `69aec93855675111cf9187b42532316176a175b52b447d59304e9a7b7aa86ccd` | `0-0-S9fA3fzAUsCntnU8cx6n.png` / `.zip` |
| 2 | الأب (`الاب`) | `ZmRDHFsBRAjaSw7I7Paa` | `Baseball Cap` / `Standard` | `READY_FOR_PRODUCTION` | `11×5.5 cm` | `1299×650 @ 300` | `vector_svg` (`714×714` -> `3.85×3.85 cm`، معفى) | `4f46ee33dc99e876907cc634c814fc72c25ea586c7116a2b6116441823550823` | `0-1-ZmRDHFsBRAjaSw7I7Paa.png` / `.zip` |
| 3 | الأم (`الام`) | `ZsyZMJwoxAwVyFEvnQU1` | `tt` / `XXL` | `READY_FOR_PRODUCTION` | `30×40 cm` | `3543×4724 @ 300` | `vector_svg` (`714×714` -> `21×21 cm`، معفى) | `69aec93855675111cf9187b42532316176a175b52b447d59304e9a7b7aa86ccd` | `1-0-ZsyZMJwoxAwVyFEvnQU1.png` / `.zip` |
| 4 | الأم (`الام`) | `Zf0LtkzCGO0Cd9rPhMf1` | كفر هاتف / `Apple iPhone 16` | `READY_FOR_PRODUCTION` | `7.5×15.67 cm` | `886×1851 @ 300` | `vector_svg` (`714×714` -> `5.25×5.25 cm`، معفى) | `0d6eb67270d1c75e85036d43166c7ed0e4e7916750612f8a8872fd02c6b8f98b` | `1-1-Zf0LtkzCGO0Cd9rPhMf1.png` / `.zip` |
| 5 | الطفل (`الطفل`) | `g7TsrBjQFWHc8t7KlyM6` | `tt` / `M` | `NEEDS_QUALITY_REVIEW` (`REVIEW_ONLY`) | `30×40 cm` | `3543×4724 @ 300` | `raster` PNG (`474×636` -> `15.65×21 cm` = **`76 DPI < 120`**) | `167656cbb57221d53a03f9c5403f9fc2d0db265d97107000158607218940fc60` | `REVIEW_ONLY-2-0-g7TsrBjQFWHc8t7KlyM6.png` / `.zip` |
| 6 | الطفل (`الطفل`) | `TtaATg0S8nvnopjztlly` | `Baseball Cap` / `Standard` | `READY_FOR_PRODUCTION` | `11×5.5 cm` | `1299×650 @ 300` | `vector_svg` (`714×714` -> `3.85×3.85 cm`، معفى) | `789adc2c08e5693a1a1fd124eec12b4ebced945571dd417b3379c988a06bf11c` | `2-1-TtaATg0S8nvnopjztlly.png` / `.zip` |
| 7 | الطفل (`الطفل`) | `SuOduWHOSlzHSJHfFofO` | كفر هاتف / `Apple iPhone 16` | `READY_FOR_PRODUCTION` | `7.5×15.67 cm` | `886×1851 @ 300` | `vector_svg` (`714×714` -> `5.25×5.25 cm`، معفى) | `0d6eb67270d1c75e85036d43166c7ed0e4e7916750612f8a8872fd02c6b8f98b` | `2-2-SuOduWHOSlzHSJHfFofO.png` / `.zip` |

### ملفات الدفعات (Batch ZIPs) المصدّرة والمفحوصة محلياً
- **دفعات الطلب الكامل (تحت `D:\kenditasarl\scratch\matching03a5b-local-export\`):**
  - `ORDER-ORD-1093-READY_ONLY.zip` (`952,197 bytes`) — `totalPieces: 7`, `readyCount: 6`, `reviewOnlyCount: 1`, `failedCount: 0`, `includedCount: 6` (القطع الجاهزة فقط، مع توثيق القطعة السابعة في `order-production-manifest.json` دون إسقاط صامت).
  - `REVIEW_ONLY-ORDER-ORD-1093.zip` (`6,782,512 bytes`) — `totalPieces: 7`, `readyCount: 6`, `reviewOnlyCount: 1`, `failedCount: 0`, `includedCount: 7` (يتضمن القطعة السابعة في مجلد موسوم `REVIEW_ONLY-` لأغراض المراجعة).
- **دفعات الأفراد (تحت `D:\kenditasarl\scratch\matching03a5b-local-export\members\`):**
  - `ORDER-ORD-1093-FATHER.zip` (`407,331 bytes` — `2/2` جاهزة)
  - `ORDER-ORD-1093-MOTHER.zip` (`419,822 bytes` — `2/2` جاهزة)
  - `ORDER-ORD-1093-CHILD-READY_ONLY.zip` (`127,167 bytes` — `2` جاهزة من `3`، مستبعدة `1` للمراجعة)
  - `REVIEW_ONLY-ORDER-ORD-1093-CHILD.zip` (`5,957,491 bytes` — `2` جاهزة + `1` للمراجعة)

---

## 4. نتائج التحقق والاختبارات (Verification & Regression Results)

### أ. فحص TypeScript (كلا المشروعين)
- Storefront (`D:\kenditasarl`): `npx tsc --noEmit` -> **`STORE_TSC=0`**
- Admin (`D:\kenditasarl\kenditasarl-admin`): `npx tsc --noEmit` -> **`ADMIN_TSC=0`**

### ب. حزم اختبارات الأدمن (`6 / 6` PASS)
- `kenditasarl-admin/src/lib/matching03a5bProductionCenter.test.ts`: **6 / 6 PASS** *(ملاحظة تشغيل Node: تم تمرير `external: ["./production-job"]` في حزمة اختبار esbuild لأن Node على Windows لا يمتلك ملف `canvas.node` الأصلي الذي يستدعيه `fabric` عند الاستيراد الثابت، بينما في المتصفح الفعلي يعمل `import("./production-job")` مباشرة داخل حزمة المتصفح ويوفر الاختبار `packageBuilder` محقوناً للتحقق المنطقي والتجميعي).*
- `kenditasarl-admin/src/lib/phoneCaseProduction.test.ts`: **5 / 5 PASS**
- `kenditasarl-admin/src/lib/phoneCaseAdmin.test.ts`: **6 / 6 PASS**
- `kenditasarl-admin/src/lib/phoneCaseGeometry.test.ts`: **5 / 5 PASS**
- `kenditasarl-admin/src/lib/phoneCaseV2Scale.test.ts`: **4 / 4 PASS**
- `kenditasarl-admin/src/lib/printAreaEditor.test.ts`: **5 / 5 PASS**

### ج. اختبارات انحدار المتجر (`3 / 3` PASS)
- `tests/production/matching03a5-bundle-checkout.mts`: **8 / 8 PASS**
- `tests/production/matching03a4-hotfix-needs-review.mts`: **1 / 1 PASS**
- `tests/production/matching03a4-multi-product-cart.mts`: **8 / 8 PASS**

### د. سلامة بيانات الطلب الحقيقي والتحقق البصري في المتصفح
- **سلامة Firestore:** تم التحقق للقراءة فقط أن `orders/cZGUe8cPSyzdTUNTfOry` لم يُمس نهائياً (`order_number: "ORD-1093"`, `total: 2684`, `status: "pending"`, `itemCount: 7`, `updatedAt: null`)، ولا توجد أي ملفات مؤقتة `.tmp-*` متبقية في `kenditasarl-admin/src/lib` أو `tests/production`.
- **التحقق البصري عبر Chrome DevTools MCP:** تعذّر الاتصال بالمتصفح الآلي (`BROWSER_CONNECTION_FAILED`: لم يُعثر على `DevToolsActivePort` في `C:\Users\KADLO-X0X\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`)، لذا لم تُلتقط لقطات شاشة آلية من جلسة Chrome مصادَق عليها؛ ويمكن للمالك معاينة الواجهة الحية مباشرة عبر `http://localhost:3001/orders/cZGUe8cPSyzdTUNTfOry` في متصفحه.

---

## 5. حكم الجاهزية الإنتاجية النهائي

**لا يزال الطلب `ORD-1093` (`cZGUe8cPSyzdTUNTfOry`) غير مؤهل لاعتماد الإنتاج الكامل (NOT Full Production PASS) للقطعة السابعة:**
- القطع الست الأولى جاهزة تماماً للطباعة (`READY_FOR_PRODUCTION`).
- القطعة السابعة (`g7TsrBjQFWHc8t7KlyM6` — تيشيرت الطفل مقاس `M`) متوقفة بحق على مراجعة الجودة بسبب دقة مصدرها الفعلي (`474×636 px` بمقياس طباعة `15.65×21.00 cm` = **`76 DPI`**). يمكن الآن عبر مركز الإنتاج الموحد فحص معاينتها وتنزيل أصلها الخام وتوليد حزمة `REVIEW_ONLY`، ولكن للإفراج الإنتاجي النظيف يجب استبدال أصل `design_06` بصورة نقطية لا تقل عن `120 DPI` (ويُفضّل `300 DPI` أي قرابة `1850×2480 px` فأكثر لهذا الحجم) أو بملف `SVG` متجهي نقي.
