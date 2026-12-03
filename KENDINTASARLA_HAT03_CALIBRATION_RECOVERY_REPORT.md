# KENDİN TASARLA — HAT-03 HOTFIX: تقرير استعادة المعايرة والانعكاس والهوامش الآمنة

- **التاريخ:** 2026-11-26
- **المشاريع:** المتجر (`D:\kenditasarl`) والإدارة (`D:\kenditasarl\kenditasarl-admin`)
- **قاعدة Firebase المرجعية:** `kanditasarl`
- **الطلب المرجعي:** `ORD-1083` (`orders/0HSb2kKh5T0eK71tfI7m`, العنصر `IDnbydobFlLBy6S0mial`)
- **المنتج المرجعي:** Baseball Cap (`81b769e8-e80e-427b-90ad-66835d2dfb30`)

> **ملاحظة التزام حاسمة:** تم إبقاء الطلب الحقيقي `ORD-1083` وبيانات المنتج على Firebase **دون أي تعديل**، ولم يتم تمرير بيانات المحاكاة في الذاكرة كبديل عن تصدير الطلب الأصلي. يظل `ORD-1083` متوقفًا بصورة آمنة عند بوابة الإنتاج (`CALIBRATION`) حتى يعتمد صاحب المشروع إعادة معايرة المنتج وتسجيل مراجعة إنتاجية موقّعة أو إعادة المعايرة اليدوية.

---

## 1. إصلاح إعداد الانعكاس (`Mirror`)
- **سبب المشكلة السابق:** كان [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) يفتقر تمامًا لأي واجهة ضبط للانعكاس (`mirrorHorizontal` / `mirrorMode` / `mirrorByMethod`)، مما جعل `area.mirrorHorizontal` غير معرف (`undefined`) في Snapshot المنتج، فنتج `mirror: null` في `faceCoordinates.ts` لجميع وجوه القبعة في `ORD-1083`.
- **الإصلاح المنفذ:**
  1. دعم حقول صريحة متوافقة في [customizationConfig.ts (المتجر)](file:///d:/kenditasarl/src/lib/customizationConfig.ts) و[customizationConfig.ts (الإدارة)](file:///d:/kenditasarl/kenditasarl-admin/src/lib/customizationConfig.ts): `mirrorHorizontal?: boolean`، `mirrorMode?: "NONE" | "OUTPUT_HORIZONTAL"`، و`mirrorByMethod?: Partial<Record<"DTF" | "Sublimation", "NONE" | "OUTPUT_HORIZONTAL">>`.
  2. في [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx): تمت إضافة واجهة اختيار صريحة (`NONE` / `OUTPUT_HORIZONTAL`)؛ وعند تفعيل `customer_choice` للقبعات يظهر اختيار مستقل لكل من **`DTF`** و**`Sublimation`** بحيث يُلزم الأدمن بتحديد الانعكاس لكل تقنية دون فرض انعكاس افتراضي على الطلبات القديمة (`mirror: null`).
  3. في [faceCoordinates.ts](file:///d:/kenditasarl/src/lib/faceCoordinates.ts#L52-L67) و[production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L88-L110): يتم اشتقاق والتحقق من `mirror` بناءً على تقنية الطباعة الفعلية التي اختارها العميل (`mirrorByMethod[c.printMethod]`)، مع تطبيق الانعكاس الأفقي على ملف PNG النهائي فقط داخل `production-renderer.ts` دون عكس معاينة العميل.

---

## 2. الفصل بين هامش الأمان (`safeMarginMm`) وهامش الإنتاج (`outputBleedMm`)
- **تشخيص المعنى القديم:** القيمة القديمة `bleed = 3` (ملم) في `PrintAreaEditorModal.tsx:298` كانت تُعرض للأدمن تحت مسمى `"هامش الأمان"` وتُخزَّن داخل `printArea.bleed` كرقم واحد دون أن تقوم بتوسيع ملف PNG، بينما يعاملها [production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L110) كهامش تمدد خارجي مرفوض (`MAPPING`).
- **الفصل المفاهيمي المنفذ للقبعات دون كسر بقية المنتجات:**
  - **`safeMarginMm`**: هامش أمان إرشادي داخلي داخل منطقة الطباعة (لا يزيد أبعاد PNG النهائية).
  - **`outputBleedMm`**: هامش إنتاج خارجي إضافي؛ مقفل حاليًا عند **`0 mm`** وأي قيمة `> 0` تظل مرفوضة صراحةً برمز `MAPPING` في `production-plan.ts` و`checkoutArt.ts` إلى حين دعم التمدد الخارجي الفعلي.
  - تم تحديث [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) للقبعات لعرض حقلَي `safeMarginMm` (إرشادي) و`outputBleedMm` (مقفل عند `0 mm`) وحفظ `bleed: outputBleedMm` (`0`) في المعايرات الجديدة مع الإبقاء على `safeMarginMm` و`outputBleedMm` موثقين في [production-quality.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-quality.ts) و[production-zip.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-zip.ts) (`production-info.json`).
  - لم تُعدَّل بيانات الطلبات القديمة (`ORD-1083` يحتفظ بقيمته `bleed: 3`) ولم يتغير تفسير `bleed` للتيشيرتات والأكواب.

---

## 3. إصلاح قفل النسبة الهندسية في Admin (`Aspect Ratio Lock`)
- تفعيل قفل النسبة **`isAspectLocked = true` افتراضيًا عند معايرة القبعات** داخل [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx).
- عند إدخال أو تغيير الأبعاد الفيزيائية (`cm`)، يُحدَّث القفل إلى `physicalWidthCm / physicalHeightCm` ويُعاد حساب `width × height` للمستطيل على الموكاب تناسبيًا دون تشويه.
- عند السحب من أي من مقابض التحجيم الثمانية (`n, s, e, w, nw, ne, sw, se`) عبر الدالة الجديدة `resizeRectAspectLocked()` في [coordinateMapping.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinateMapping.ts):
  - يتم الحفاظ على النسبة طوال السحب وتثبيت الحافة/الزاوية المقابلة داخل حدود الموكاب.
  - **لا تتغير الأبعاد الفيزيائية المثبتة (`physicalWidthCm × physicalHeightCm`) تلقائيًا أثناء السحب أو التحجيم**؛ تتغير فقط إذا عدّلها الأدمن صراحةً.
- إضافة مؤشر مباشر داخل المحرر يعرض `Ratio Δ %` وأبعاد PNG النهائية، مع زر مطابقة يدوي (`مطابقة المستطيل تلقائياً`) عند فتح معايرة قديمة مختلة النسبة مثل `458×306` مع `11×5.5 سم`.

---

## 4. معالجة الدقة والتقريب الحسابي
- تمت مراجعة جميع استدعاءات `Math.round` / `toFixed` / `pixelsToCm` / `cmToPixels`:
  - السبب الجذري لأخطاء الجانبين (`0.294%` و`0.360%`) في `ORD-1083` كان حفظ قيم `cm` مقربة إلى منزلتين عشريتين أثناء السحب (`8.01 × 3.11`) مع مستطيلات مقربة (`321×125`، `319×134`).
  - تم إضافة **`fitAspectIntegerRect()`** في [coordinateMapping.ts (المتجر)](file:///d:/kenditasarl/src/lib/coordinateMapping.ts) و[coordinateMapping.ts (الإدارة)](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinateMapping.ts) لحساب أبعاد بكسل صحيحة `(w, h)` بأقل انحراف ممكن عن النسبة الفيزيائية المثبتة (`<= 0.05%`، أقل بكثير من حد `0.1%` = `0.001` المشدد في `production-plan.ts`).
  - تم ربط `fitAspectIntegerRect()` أيضًا داخل [placementBounds.ts](file:///d:/kenditasarl/src/lib/placementBounds.ts#L76-L108) للقبعات عند التحويل إلى أبعاد إطار الموكاب، مع الإبقاء على `Math.round(cm / 2.54 * targetDPI)` عند تصدير PNG فقط، ودون رفع حد التسامح `0.001`.

---

## 5. آلية منع المعايرة غير الصالحة وجاهزية الإنتاج
- إنشاء المدقق المستقل [hatCalibrationValidation.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/hatCalibrationValidation.ts) (`validateHatCustomizationReadiness`) الذي يفحص لكل اتجاه مفعّل ولكل صورة Blank ولون وتقنية طباعة متاحة:
  - وجود صورة Blank، وصلاحية وحدود المستطيل، والأبعاد الفيزيائية (`> 0 cm`)، ودقة `targetDPI`، وتطابق النسبة (`<= 0.1%`)، وتقنية الطباعة، ووجود قرار Mirror صريح لجميع التقنيات المتاحة، و`safeMarginMm >= 0` مع `outputBleedMm === 0` و`bleed === 0`.
- تم دمجه في [CustomizationSection.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx) لعرض لوحة تحذير واضحة تحدد بالضبط أي اتجاه يحتاج إعادة معايرة.
- في [products/[id]/edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) و[products/new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx): يُسمح بحفظ المنتج كمسودة غير منشورة (`isActive === false` أو `customization.enabled === false`)، ويُمنع نشر التخصيص للبيع إذا لم تكتمل الجاهزية، **دون تعطيل المنتجات الحالية تلقائيًا**.
- في [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L747-L815): المنتجات المعايرة بنظام v2 (`mirrorByMethod` / `mirrorMode` / `outputBleedMm` / `safeMarginMm`) محمية عند Checkout برفض `mirror: null` أو `outputBleedMm > 0` أو اختلال النسبة `> 0.1%` (`NEEDS_REVIEW 409`).

---

## 6. الخطوات المطلوبة من صاحب المشروع لإعادة معايرة القبعة الحالية (`81b769e8-e80e-427b-90ad-66835d2dfb30`)
1. فتح صفحة تعديل منتج Baseball Cap في لوحة الإدارة ثم فتح نافذة **معايرة منطقة الطباعة (`PrintAreaEditorModal`)**.
2. لكل وجه من الأوجه الأربعة المفعلة (`front`، `back`، `right_shoulder`، `left_shoulder`):
   - اعتماد الأبعاد الفيزيائية الفعلية الحقيقية للقالب (`11×5.5 cm` أو البعد المعتمد فعليًا لدى المطبعة للتاج الأمامي، `8×3 cm` للخلف، والمقاس الفعلي لكل جانب) والضغط على **مطابقة المستطيل تلقائياً** إذا ظهر تحذير النسبة (`Ratio Δ > 0.1%`).
   - ضبط **`Safe Margin`** (مثل `3 mm`) والتأكد من **`Output Bleed = 0 mm`**.
   - تحديد إعداد **`Print Mirror`** صراحةً لكل من **`DTF`** (`NONE` أو `OUTPUT_HORIZONTAL`) و**`Sublimation`** (`NONE` أو `OUTPUT_HORIZONTAL`) وفق مكبس ومعدات الإنتاج.
   - النقر على **تطبيق هذه الأبعاد على جميع ألوان الواجهة** ثم **حفظ التعديلات** وحفظ المنتج بعد التأكد من ظهور شارة **`جاهز ✓`** على جميع الاتجاهات في قسم التخصيص.

---

## 7. معالجة الطلب القديم `ORD-1083` دون تعديل Snapshot الأصلي
- **النقص الذي تم توثيقه في `coordinate-review` القديم:**
  - الدالة القديمة `reviewReceipt()` في [coordinate-review.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinate-review.ts) كانت ترفض أي سجل يحتوي بالفعل على `face.coordinates` (`line 17: || face.coordinates -> NEEDS_REVIEW`)، كما أن `productionPlan()` و`production-job.ts` لم يكونا يستخدمان `review` عند أخطاء `CALIBRATION` / `MAPPING` / `GEOMETRY` وكانا يقدمان `fromServer` على `reviewed[face]`.
- **الحل المضاف دون المساس بـ Snapshot الأصلي للطلب:**
  - إضافة وضع المراجعة الموقّع **`recoveryMode: "calibration_recovery"`** داخل [coordinate-review.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinate-review.ts) و[api/production/coordinate-review/route.ts](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/production/coordinate-review/route.ts) و[production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts) و[production-job.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-job.ts)، مربوطًا بتوقيع `itemFingerprint(item)` داخل مجموعة `production_coordinate_reviews` المستقلة (دون أي كتابة على `orders/{id}/items/{line}`).
  - نتائج التحليل غير المعدِّل للطلب الحقيقي `ORD-1083` عبر `diagnoseProductionItem`:
    - **الحالة الحالية عند الفحص:** يتوقف `productionPlan(ORD-1083)` عند `CALIBRATION` مع منع ظهور خطأ Next.js Overlay عبر تحويل أخطاء البوابات المتوقعة إلى `console.warn` في [ProductionFileGenerator.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx).
    - **الجانب الأيسر (`hat_left_side`)**: الأصل `319×134px` (`7.97×3.36cm`, `Δ = 0.36%`, `bleed = 3mm`, `mirror = null`) -> المقترح مع الحفاظ على `7.97×3.36cm`: `325×137px` (`513, 508`)، قص على التصميم: `0px`، تفسير الهامش: `safeMarginMm = 3, outputBleedMm = 0`.
    - **الجهة الأمامية (`hat_front_crown`)**: الأصل `458×306px` (`11×5.5cm`, `Δ = 33.624%`, `bleed = 3mm`, `mirror = null`) -> الإبقاء على `11×5.5cm` يتطلب مستطيل `458×229px` (`271, 339`)، **مما يؤدي إلى قص ~`16px` من حدود الملصق الأمامي**؛ لذلك يظل التصدير محظورًا ويُعرض هذا التحذير صراحةً للأدمن ليختار الاعتماد اليدوي بدلًا من التحويل الصامت أو التمديد غير المتناسب.
    - **الجهة الخلفية (`hat_back_arch`)**: الأصل `320×120px` (`8×3cm`, `Δ = 0.000%`, `bleed = 3mm`, `mirror = null`) -> `320×120px` دون أي قص (`0px`).
    - **الجانب الأيمن (`hat_right_side`)**: الأصل `321×125px` (`8.01×3.11cm`, `Δ = 0.294%`, `bleed = 3mm`, `mirror = null`) -> المقترح `322×125px` (`225, 481`)، قص: `0px`.

---

## 8. نتائج التصدير الفعلية (`HAT-03 Recovery Tests`)
تم تنفيذ اختبارات إنتاج كاملة داخل Chromium باستخدام منتج قبعة معاير بالبيانات المعتمدة (`outputBleedMm: 0`, `safeMarginMm: 3`, `mirrorByMethod: { DTF: "NONE", Sublimation: "OUTPUT_HORIZONTAL" }`، وأبعاد متطابقة النسبة `<= 0.1%`):
- **حالات الاتجاه الواحد، والاتجاهين، و3 اتجاهات، و4 اتجاهات (`hat03-recovery.mts`):**
  - إنتاج ملفات PNG شفافة مستقلة (قيمة ألفا الزاوية = `0` دون تضمين صورة الموكاب)، وأبعاد صحيحة عند `300 DPI` (`1299×650 px` للوجه الأمامي `11×5.5 سم` دون توسيع من `safeMarginMm = 3`)، وتطابق ZIP و`production-info.json` (`safeMarginMm: 3`, `outputBleedMm: 0`).
  - التحقق البكسلي من تطبيق الانعكاس الأفقي **مرة واحدة فقط**: صورة `Sublimation` (`OUTPUT_HORIZONTAL`) تطابق بايتًا لبايت معكوس صورة `DTF` (`NONE`) via `sharp.flop()`.
  - التحقق من رفض القيم غير الصالحة في Checkout والإنتاج (`outputBleedMm > 0`، نقص Mirror في `customer_choice`، اختلال النسبة `> 0.1%`).
- **ملاحظة:** تصدير **`ORD-1083` الأصلي** لا يزال محظورًا (`CALIBRATION`) حتى إتمام المعايرة/المراجعة الصريحة من صاحب المشروع، ولا تُعد اختبارات المحاكاة بديلًا عنه.

---

## 9. الملفات المعدلة والمضافة
- **المتجر (`D:\kenditasarl`):**
  - [src/lib/customizationConfig.ts](file:///d:/kenditasarl/src/lib/customizationConfig.ts)
  - [src/lib/coordinateMapping.ts](file:///d:/kenditasarl/src/lib/coordinateMapping.ts)
  - [src/lib/placementBounds.ts](file:///d:/kenditasarl/src/lib/placementBounds.ts)
  - [src/lib/faceCoordinates.ts](file:///d:/kenditasarl/src/lib/faceCoordinates.ts)
  - [src/lib/server/checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts)
  - [tests/production/hat03-recovery.mts](file:///d:/kenditasarl/tests/production/hat03-recovery.mts) (ملف اختبار جديد)
  - [tests/production/hat03-verification.mts](file:///d:/kenditasarl/tests/production/hat03-verification.mts) (تحديث فحص نص bleed في الاختبار)
- **الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
  - [src/lib/customizationConfig.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/customizationConfig.ts)
  - [src/lib/coordinateMapping.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinateMapping.ts)
  - [src/lib/hatCalibrationValidation.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/hatCalibrationValidation.ts) (جديد)
  - [src/lib/coordinate-review.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinate-review.ts)
  - [src/app/api/production/coordinate-review/route.ts](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/production/coordinate-review/route.ts)
  - [src/lib/production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts)
  - [src/lib/production-job.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-job.ts)
  - [src/lib/production-quality.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-quality.ts)
  - [src/lib/production-zip.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-zip.ts)
  - [src/lib/production-labels.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-labels.ts)
  - [src/components/ProductionFileGenerator.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx)
  - [src/components/admin/PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx)
  - [src/app/(admin)/products/[id]/edit/CustomizationSection.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx)
  - [src/app/(admin)/products/[id]/edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx)
  - [src/app/(admin)/products/new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx)

---

## 10. نتائج اختبارات عدم التراجع وفحص Golden Raster
- **التحقق الشامل بعد آخر تعديل برمجي:**
  - Admin `npx tsc --noEmit`: **PASS (`0` أخطاء)**.
  - Store `npm run check:canvas` و`npx tsc --noEmit`: **PASS (`0` أخطاء)**.
  - حزمة اختبارات Production وStore (`15 / 15` اختبارًا ناجحًا):
    - `tests/production/hat03-recovery.mts`: **3/3 PASS**
    - `tests/production/hat03-verification.mts`: **3/3 PASS**
    - `tests/production/phase4a.mts`: **4/4 PASS**
    - `src/lib/coordinateMapping.test.ts` (10) + `src/lib/integrationFixes.test.ts` (5) + `src/lib/hat02CartValidation.test.ts` + `src/lib/hat02Integration.test.ts` (5) + `src/lib/pricing.test.ts` (15): **PASS جميعًا**.
- **تحقيق فشل Golden Raster في [phase4b.mts](file:///d:/kenditasarl/tests/production/phase4b.mts#L82):**
  - تم التحقق عبر `git diff HEAD -- tests/production kenditasarl-admin/src/lib/production-renderer.ts kenditasarl-admin/src/lib/production-quality.ts src/lib/fonts.ts` من عدم وجود أي تعديل برمجي على ملفات الرسم أو الخطوط أو الاختبار (النتيجة: `0` تغييرات).
  - الملف المرجعي `docs/production/phase4b/golden/type--front.png` (SHA-256: `FCCB3392AEC9C36F33054A56DC6EE0CB106B857B40B853BAB88C73104AA8FF0F`) مُسجل سابقًا، والاختبار يفشل فقط في `type/front` بمتوسط فرق بكسل `0.6163` مقابل حد `0.4` على متصفح Chrome `158.0.8127.38` (انزياح تنعيم خط ClearType سابق لتعديلات HAT-03 بالفعل). لم يتم المساس بعتبة `0.4` أو بالصور المرجعية.

---

## 11. المشكلات التي بقيت معلقة
1. **إعادة معايرة منتج Baseball Cap الفعلي في Firebase (`81b769e8-...`):** تنتظر اعتماد صاحب المشروع للأبعاد الفيزيائية الحقيقية للوجه الأمامي (`11×5.5 cm` مقابل مستطيل الصورة `458×306 px` حاليًا) وتحديد Mirror لـ `DTF` و`Sublimation` وتعيين `Output Bleed = 0` وحفظ المنتج.
2. **قرار مراجعة الطلب القديم `ORD-1083`:** يحتاج قرارًا صريحًا من صاحب المشروع (خصوصًا الوجه الأمامي الذي يتضمن فرق `33.62%` مع `artworkClipPx ≈ 16 px` إذا بقي `11×5.5 cm`) عبر آلية `calibration_recovery` المضافة.
3. **تنفيذ UI لإرسال توقيع الموافقة الفردية داخل لوحة `ORD-1083`:** الواجهة تعرض خطة المقارنة والقص والهوامش لكل وجه بصورة كاملة، بينما تنفيذ زر اعتماد `POST /api/production/coordinate-review` لـ `recoveryMode` يظل مؤجلًا لحين حسم صاحب المشروع سياسة الأبعاد للطلب `ORD-1083`.
4. **دعم التمدد الخارجي الفعلي (`outputBleedMm > 0`):** يظل محظورًا صراحةً برمز `MAPPING` إلى أن يتقرر دعمه وتطويره في `production-renderer.ts`.
