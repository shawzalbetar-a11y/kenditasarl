# KENDİN TASARLA — CASE-07E.3
## Final Geometry Consistency, Visual Audit & Production Manifest Fix

التاريخ: 27 نوفمبر 2026 — Europe/Istanbul.

## 1. الملخص التنفيذي

**CASE-07E.3 PARTIAL — OWNER VERIFICATION REQUIRED**

تم تنفيذ ثلاثة إصلاحات محدودة ومثبتة:

1. Visual Audit يقرأ أبعاد الهاتف وتحويل الإنتاج من لقطة عنصر الطلب الثابتة، وموضع العنصر من `coordinateFaces` المحفوظة، بدل مقاسات الكتالوج الافتراضية.
2. `placementBounds` يحتفظ بمستطيل المعايرة وكسوره للهاتف، دون توسيعه أو تصغيره لإيجاد مستطيل صحيح الأعداد. أثبت تشغيل Checkout ثم Fabric/Chromium الحقيقي أن القص السابق كان ينقص التغطية، خصوصاً Samsung الأبيض.
3. Manifest يحافظ على `variantId` القديم ويضيف `variantDocId`, `variantKey`, `sku` من الهوية المحفوظة المتاحة، دون قراءة الكتالوج الحي وقت الإنتاج.

النتائج: Store **26/26**، Admin **24/24**، وحزمة الإنتاج الأقدم **9/12**. اختبارات الهاتف الفعلية: **6 متغيرات × 3 حالات = 18 حزمة**، تشمل NONE وOUTPUT_HORIZONTAL واستثناءات متداخلة جزئياً، نجحت جميعها. TypeScript ناجح في المشروعين و`check:canvas` ناجح.

أسباب عدم إعلان PASS شامل:

- ثلاثة اختبارات أقدم ما زالت تفشل. أُعيد إثبات الإخفاقات نفسها باستخدام مصدر ما قبل CASE-07E.3، دون تغيير تأكيداتها.
- لا تزال لقطات ORD-1089/1090/1091 تحتفظ بمستطيلات القص الأصلية. لم يُعدَّل الطلب القديم أو يُفسَّر قصّه على أنه قابل للإزالة تلقائياً. الإصلاح الهندسي ينطبق على التسلسل والحفظ الجديدين.
- الاختبار المرئي هو عرض المكوّن الحقيقي في صفحة Chromium معزولة دون CSS التطبيق الكامل؛ ليس شهادة قبول لتخطيط الإدارة المصادق عليه. محاولتا HTTP إلى localhost:3000 وlocalhost:3001 فشلتا؛ لم يبدأ أو يوقف أي خادم.

لم يحدث نشر أو ترحيل أو إنشاء طلبات حقيقية أو أي كتابة إلى Firestore، ولم تُغيّر الأنظمة العاملة للرفع والمعاينة أو الأسعار أو المخزون أو المعايرات أو الاستثناءات.

## 2. الأسباب الجذرية

جميع المسارات التالية نسبية إلى `D:\kenditasarl`، إلا ما يشار فيه إلى Admin صراحةً.

### 2.1 أبعاد Visual Audit الافتراضية

- `kenditasarl-admin/src/components/ProductionFileGenerator.tsx:107` — `calculateElementMetricsWithPlacement`.
- كان الحساب في الأسطر الحالية 130–139 يختار `spec.canvasBox` و`spec.dimensions.recommended` من `printPlacementConfig`؛ لذلك يكرر 7.5 × 15.5 cm مهما اختلف متغير الهاتف.
- `kenditasarl-admin/src/components/admin/CoordinatesInspectionModal.tsx:150` يمرر الآن عنصر الطلب إلى الحساب، و`:100` يضمّن اللقطة المفكوكة في Clean Parsed JSON.
- `kenditasarl-admin/src/lib/phoneCaseAudit.ts:4` — `phoneCaseAuditMetrics`: يعيد استخدام `productionPlan(item)`، وبالتالي نفس اللقطة والتحويل المستخدمين للإنتاج، دون أي استعلام حي. المرجع المحفوظ يحدد الموضع؛ التحويل من native إلى cm يستخدم `phone_case_snapshot.printRect` والأبعاد الفيزيائية المعتمدة.
- `ProductionFileGenerator.tsx:159` يدمج المقاييس الثابتة للهاتف فقط. يبقى المسار السابق للقمصان والقبعات والأكواب كما هو.

### 2.2 تغيير مساحة الطباعة بحثاً عن نسبة عددية

- `src/lib/placementBounds.ts` — `placementBounds`، الفرع المصحح عند `:163`، وحفظ كسور calibrated placements عند `:81`.
- كان الفرع يقرب الإحداثيات ثم يستدعي `fitAspectIntegerRect` عندما يزيد فرق النسبة بعد التقريب عن 0.08%، رغم أن التحقق الإنتاجي يسمح بـ0.1% وأن المعايرات الأصلية الست تقع ضمنه بالفعل.
- النتيجة ليست تحويلاً مشروعاً بين فضاءين: المستطيلان من نوع FULL_MOCKUP_NATIVE نفسه وبنفس الحجم المرجعي.
- `src/lib/server/checkoutArt.ts`، `artwork`، يضيف `clipPath` مستطيلاً إلى العنصر استناداً إلى `placementBounds`. لذلك يؤثر تصغير المستطيل فعلياً في ألفا الإخراج قبل تطبيق القناع المعتمد.
- الآن تحفظ left/top/width/height العشرية كما هي. تبقى بوابة النسبة 0.1% في Checkout والإنتاج دون تغيير. بقي `fitAspectIntegerRect` نفسه وسلوك القبعات دون تعديل.

### 2.3 هوية Manifest

- `kenditasarl-admin/src/lib/production-job.ts` — `buildPackage`: كان يمرر `item.variant_id` التجاري فقط إلى `generateProductionZip`.
- `production-job.ts:110` يمرر هوية وثيقة المتغير من `phonePlan.snap.variantId` ثم `item.variant_doc_id` عند الحاجة؛ و`variantKey` من اللقطة ثم عنصر الطلب، وSKU الموجود فقط.
- `kenditasarl-admin/src/lib/production-zip.ts:119` — `generateProductionZip`: يضيف الحقول الاختيارية ولا يغير `variantId` أو توقيع الاستدعاءات القديمة أو فحص ZIP/SHA-256.

## 3. Visual Audit

| الطلب | Native | مساحة الطباعة cm | إخراج px | DPI | قياس العنصر بعد التحجيم cm |
|---|---|---|---|---|---|
| ORD-1089 | 1000×1000 | 7.5×16.62 | 886×1963 | 300 | 14.70×18.37 |
| ORD-1090 | 1024×1024 | 7.5×15.47 | 886×1827 | 300 | 13.85×17.33 |
| ORD-1091 | 1000×1000 | 7.5×16.62 | 886×1963 | 300 | 16.17×20.21 |

المصدر هو `production_snapshot.phone_case_snapshot` و`production_snapshot.coordinateFaces.front` لعنصر الطلب نفسه. قارنت الاختبارات JSON قبل الحساب وبعده وأكدت عدم تغييره.

اختبار DOM للمكوّن الحقيقي أكد وجود النصين `Printable area: 7.5 × 15.47 cm` و`Printable area: 7.5 × 16.62 cm`. الأدلة:

- `scratch/case07e3/audit-ORD-1090.png`
- `scratch/case07e3/audit-ORD-1091.png`
- `scratch/case07e3/browser-tests.log`

العرض يميز بين أبعاد العنصر الخام المحفوظة، قياسه بعد التحجيم، مساحة الطباعة، وإخراج الإنتاج. أبعاد ملف الأصل الفعلية غير موجودة في قائمة assets التاريخية ولم تُفك صورة الأصل للتحقق منها؛ لذلك توصف بأنها غير متحققة، ولا تسمى أبعاد العنصر بديلاً عنها. حدود ألفا المرئية بعد القص غير محسوبة في نافذة الفحص وتظهر بصراحة كغير متاحة قبل التصيير. لا تُصنَّف الصورة الأكبر من مساحة الطباعة كخطأ.

أُضيفت الرسائل الجديدة إلى AR/TR/EN مع تطابق مفاتيح 250/250/250 في Admin، وتأكد تطابق Store 768/768/768 دون تعديله. بقيت العبارات القديمة في النافذة خارج نطاق هذه الإضافة.

## 4. اتساق الهندسة

| الطلب | Calibration `(left,top,width,height)` | Saved placement القديم | الموضع الجديد |
|---|---|---|---|
| ORD-1090 | (336,142,362,746) | (336,142,367,757) | (336,142,362,746) |
| ORD-1091 / ORD-1089 | (331.08,119.31,345.56,765.97) | (331,119,338,749) | (331.08,119.31,345.56,765.97) |

تم تأكيد هذه القيم من الطلبات الفعلية، لا من التقرير السابق وحده. `coordinateSpace` الخاص بالكاميرا/القناع قد يكون PRINT_AREA_LOCAL في iPhone، لكنه لا يجعل Saved placement المحلي: `coordinateFaces.front.frame.space` في الطلبات الثلاثة هو FULL_MOCKUP_NATIVE.

العلاقة الرياضية:

- local → native: إضافة أصل printRect مرة واحدة.
- native → production: `xPx=(xNative-left)*pixelWidth/width` و`yPx=(yNative-top)*pixelHeight/height`.
- physical: `xCm=(xNative-left)*physicalWidthCm/width`، وبالمثل للمحور الرأسي.
- normalized: نسبة داخل printRect، وليست بكسلات Fabric مستقلة.
- Fabric يحتفظ بحجم workspace المعتمد 1000 أو 1024؛ لا يفرض حجم الصورة العامة على معايرة Samsung.
- `pixelWidth/Height=round(cm/2.54*300)` هو حد التقريب الخاص بالرستر. بقيت الفروق الصغيرة المسموحة بين النسبة الفيزيائية والمعايرة ضمن عقد 0.1%، دون تغيير تناسب العنصر في المشهد أو إضافة تحجيم/إزاحة ثانية.

فروق النسبة الأصلية الست: iPhone16 الأسود 0.019533%، Samsung الأبيض 0.027298%، iPhone16Pro الأبيض 0.091783%، ProMax الأسود 0.029514%، Samsung الأسود 0.022146%، Pro الأسود 0.007540%.

القص الخارجي والزوايا واستثناءات الكاميرا باقية كما هي. Safe margin دليل داخلي وليس قصاً إضافياً. Output bleed يبقى صفرًا. Mirror يطبق مرة واحدة بعد القص بواسطة المصيّر الحالي. **لم يعدّل production-renderer.ts ولا phoneCaseProduction.ts ولا FabricCanvas.tsx.**

قبل الإصلاح، أعاد الاختبار الحقيقي لكامل المساحة في Samsung الأبيض إنتاج نقص قدره 83,429 بكسلاً داخلياً تحت معيار حافة أولي بعرض بكسلين؛ لذلك كان العيب مثبتاً بصورة معتمة، مستقلاً عن شفافية صورة العميل. توجد الأرقام الأصلية في `alpha-before.json`. تم بعد ذلك توثيق معيار الحافة النهائي 3px، لأن Fabric أظهر alpha=254 في الصف الثالث من حافة iPhone16 بسبب تخزين القص وإعادة ترشيحه. هذا تعديل لتعريف حافة antialiasing، لا لإخفاء نقص داخل المساحة.

الطلبات التاريخية لم تتغير. إعادة تنزيل حزمها تستعمل clipPath المحفوظ نفسه؛ لا ادعاء بأنها أصبحت كاملة التغطية تلقائياً. التصاميم/السلات القديمة التي تحمل المرجع المحسوب السابق قد تحتاج فتح الاستوديو وإعادة الحفظ قبل Checkout؛ لم يتم تعطيل التحقق للسماح بمرجع قديم.

## 5. نتائج Full Coverage Alpha

المسار المنفذ: قراءة معايرات حقيقية → `buildHydratedProductForV2Variant` → `serializeEditorFace` → `artwork` الفعلي لـCheckout → لقطة داخل الذاكرة → `buildPackage` → `renderProductionFile`/Fabric داخل Chrome → PNG → ZIP والتحقق الفعلي.

التصميم مستطيل معتم يغطي مساحة workspace كاملة ويتجاوز مساحة الطباعة. القناع المرجعي مستقل عن قص Checkout ويُرسم من مضلعات معاينة Store المعتمدة، مع طرح Union للاستثناءات بواسطة Canvas2D. لم يستبدل Sharp مصيّر Fabric في هذا الاختبار؛ اختبارات Sharp السابقة موجودة كاختبارات إضافية فقط.

`Expected` و`Opaque` يحصيان alpha=255؛ اختلافهما على الحواف متوقع. المقارنة الداخلية صارمة خارج نطاق 3px حول حدود القناع وحدود الرستر، ولا توجد سماحية داخلية للألفا. `Alpha diff` هو مجموع `abs(actualAlpha-expectedAlpha)/255` على الصورة كاملة بما فيها الحواف. أقصى اختلاف في إحداثيات الموضع الجديد عن المعايرة = **0 native px** لكل متغير. حد اختلاف ألفا عن الحد المرجعي ≤3 output px؛ ليس قياس Hausdorff دقيقاً.

| الموديل / اللون | Native | Output | DPI | استثناءات | Expected | Opaque | Missing interior | Unexpected excluded/outside | Δcoord | Alpha diff | النتيجة |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| iPhone16 Black | 1024² | 886×1851 | 300 | 1 | 1,376,428 | 1,368,473 | 0 | 0 | 0 | 1400.612 | PASS |
| iPhone16Pro Black | 1024² | 886×1904 | 300 | 1 | 1,442,018 | 1,435,713 | 0 | 0 | 0 | 1103.973 | PASS |
| iPhone16Pro White | 1024² | 886×1827 | 300 | 1 | 1,377,597 | 1,370,815 | 0 | 0 | 0 | 1864.365 | PASS |
| iPhone16ProMax Black | 1024² | 886×1903 | 300 | 1 | 1,443,992 | 1,436,373 | 0 | 0 | 0 | 1515.082 | PASS |
| Samsung S24Ultra Black | 1000² | 886×1910 | 300 | 2 | 1,487,963 | 1,481,503 | 0 | 0 | 0 | 1144.271 | PASS |
| Samsung S24Ultra White | 1000² | 886×1963 | 300 | 2 | 1,527,100 | 1,517,216 | 0 | 0 | 0 | 1996.490 | PASS |

لكل متغير نجحت أيضاً نسخة OUTPUT_HORIZONTAL ونسخة استثناء متداخل جزئياً (إزاحة 5 native px في نسخة داخل الذاكرة فقط)، مع Missing=0 وUnexpected=0. اكتملت 18 حزمة باستخدام دوال الحزم الحقيقية التي تتحقق من pHYs وCRC وRGBA وSHA-256 وتطابق محتوى ZIP. حفظت ملفات الحالة الأساسية الست PNG وZIP في `scratch/case07e3/outputs/{variantDocId}.{png,zip}`؛ لا تحتوي تصاميم عملاء.

النتائج الرقمية: `scratch/case07e3/alpha-after.json`.

## 6. Manifest Identity

التدفق المتحقق: وثيقة variants.id → `buildImmutablePhoneCaseSnapshot.variantId` → design/cart → `order.item.variant_doc_id` و`phone_case_snapshot.variantId` → Manifest الجديد.

- `variantId` القديم يبقى commercial color/size key.
- `variantDocId` هو معرّف وثيقة Firestore المحفوظ.
- `variantKey` هو المفتاح الموجود في عقد الهاتف الحالي `modelId::normalizedColor`، وليس مفتاح اللون/المقاس القديم.
- SKU يؤخذ كما هو من عنصر الطلب إن كان موجوداً. لا يتم توليده أو استنتاجه من اللون.
- الحقول غير الموجودة تظل غائبة في JSON وفق العقد الاختياري؛ لا تتم قراءة بيانات حية لتعويضها.
- لم تحتج اللقطات إلى حقول جديدة؛ هوية وثيقة المتغير موجودة بالفعل.

مثال هوية ORD-1091 المتاحة للحزمة الجديدة:

```json
{
  "productId": "c593db2e-c7db-4f72-8b99-7811b0e0a11c",
  "variantId": "#F5F5F7_Standard",
  "variantDocId": "8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6",
  "variantKey": "samsung_galaxy_s24_ultra_68fc2d4b::#f5f5f7",
  "sku": "87b9d2f823f8c07577b537e117bcf6dc04e419b49c70000220a7ae27e4abb792",
  "brandId": "samsung_02a68bcc",
  "modelId": "samsung_galaxy_s24_ultra_68fc2d4b"
}
```

هذا مثال حقول الهوية المستخرجة من الطلب، وليس ادعاء إعادة تصيير صورة العميل التاريخية. حزم الاختبار المعزولة تحتوي هوية المتغير الحقيقية دون SKU مختلق. بقيت حزم المنتجات غير الهاتفية قابلة للاستخدام دون الحقول الجديدة.

## 7. تحقق المخزون الحي — قراءة فقط

تم استخدام Firebase Admin SDK وإعداد اكتشاف credentials القائم، مع رفض Emulator ومشروع غير `kanditasarl`. البحث بـ`orders.where('order_number','==',number)`، ثم قراءة subcollection items، وليس تخمين document IDs.

آخر قراءة: **27 نوفمبر 2026، 20:40:14 بتوقيت إسطنبول**.
المنتج المشترك: `c593db2e-c7db-4f72-8b99-7811b0e0a11c`.

| الطلب | Order doc | Variant doc | اللون | الكمية | stock | sizes.Standard | stock_revision |
|---|---|---|---|---:|---:|---:|---:|
| ORD-1089 | NaCsE92mB9p31gzVI2vx | 8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6 | #F5F5F7 | 1 | 8 | 8 | 7 |
| ORD-1090 | gwmvN5a5BHd8orrV5LAW | a7000f9d-141e-43c3-b8c6-bd1e49cf40ca | #ffffff | 1 | 9 | 9 | 9 |
| ORD-1091 | ZV6PPNZ70kcdtUTqj0lx | 8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6 | #F5F5F7 | 1 | 8 | 8 | 7 |

Samsung: brandId=`samsung_02a68bcc`، modelId=`samsung_galaxy_s24_ultra_68fc2d4b`، variantKey=`samsung_galaxy_s24_ultra_68fc2d4b::#f5f5f7`.
Apple: brandId=`apple_iphone_f47831ee`، modelId=`apple_iphone_16_pro_1efb41cf`، variantKey=`apple_iphone_16_pro_1efb41cf::#ffffff`.

المتغيرات الأربعة الأخرى: stock=10 وsizes.Standard=10؛ stock_revision: iPhone16 Black=7، Pro Black=10، ProMax Black=6، Samsung Black=4.

الأرصدة تتفق مع فرضية البداية 10 وخصم الطلبات المذكورة، لكن هذا ليس إثباتاً لسجل كل تعديل مخزون منذ الإنشاء. لم تظهر مخالفة تستوجب توسيع البحث إلى معاملات أخرى. لا تُفسَّر stock_revision بأنها عدد المبيعات.

مراجعة المصدر: `phoneCaseV2.ts:219` يعطي stock الأولوية على sizes، و`checkout.ts:1330` يخصم nextStock ويحدث stock وsizes.Standard ضمن المعاملة عند V2 ويزيد stock_revision. مصدر البيانات الفعلي وحقلا المخزون متوافقان في الستة.

إعادة القراءة أعطت البصمات نفسها قبل/بعد:

- orders: `506f4767dbc7f14e3f2a866c82f5dda81182fe484f2c60d38640a56c119db890`
- variants مع calibrations: `306238de20f27592f3c75cf3d49ff8bdd19da9c5cb89f98d865511a8e49b6745`

**عدد عمليات كتابة Firebase المنفذة في هذه المهمة: صفر.**

## 8. الملفات المعدلة والمضافة

ملفات المصدر/الاختبار المقصودة فقط:

| الملف | الغرض |
|---|---|
| src/lib/placementBounds.ts | حفظ المعايرة العشرية للهاتف |
| src/lib/phoneCaseCoordinateCheckoutFix.test.ts | تمديد مصفوفة E.2 باختبار تطابق geometry |
| kenditasarl-admin/src/lib/phoneCaseAudit.ts | حساب read-only من خطة الإنتاج الثابتة |
| kenditasarl-admin/src/components/ProductionFileGenerator.tsx | قبول عنصر الطلب ودمج قياسات الهاتف |
| kenditasarl-admin/src/components/admin/CoordinatesInspectionModal.tsx | تمرير اللقطة وعرض أنواع القياسات وClean Parsed |
| kenditasarl-admin/messages/ar.json | رسائل VisualAudit العربية |
| kenditasarl-admin/messages/tr.json | رسائل VisualAudit التركية |
| kenditasarl-admin/messages/en.json | رسائل VisualAudit الإنجليزية |
| kenditasarl-admin/src/lib/production-job.ts | تمرير الهوية المحفوظة للحزمة |
| kenditasarl-admin/src/lib/production-zip.ts | حقول هوية اختيارية متوافقة |
| kenditasarl-admin/src/lib/phoneCaseProduction.test.ts | اختبار audit التاريخي وتوجيه عينات الاختبار إلى workspace |
| tests/production/case07e3.mts | امتداد harness الإنتاج الحالي للمعايرات الحقيقية وCheckout وDOM |
| tests/production/case07e3-browser.mts | تنفيذ Fabric/ZIP والمقارنة في Chrome |
| scripts/case07e3-read-only.mts | استعلامات قراءة فقط للطلبات والمتغيرات والمعايرات |
| KENDINTASARLA_CASE07E3_FINAL_PRODUCTION_CONSISTENCY.md | هذا التقرير |

الأدلة المحلية المولدة في `scratch/case07e3/`: نسخ `.before` من الملفات المستهدفة، حالات Git الأولية، `live.json` و`inventory.log`، بصمات قبل/بعد، `alpha-before.json` و`alpha-after.json`، صور Audit، 6 PNG و6 ZIP، سجلات الاختبارات وTypeScript، وبرنامج إنشاء baseline وسجلاته. توجد نسخة أولية من قارئ البيانات في المجلد نفسه. لا تتضمن ملفات credentials.

أعاد الاختبار القديم توليد عينات CASE-04 في `kenditasarl-admin/scratch/case04_sample_output/` بدل المسار الشخصي الخارجي، وقد تعيد suites القديمة توليد أدلتها المحلية المعتادة في docs. أزيل ملفا baseline المؤقتان اللذان أنشأتهما هذه المهمة داخل tests بعد تنفيذهما؛ السجلات وبرنامج إعادة الإنشاء محفوظة. لم تُحذف ملفات مشروع سابقة.

تمت مقارنة تغييرات المصدر بنسخ العمل التي حفظت قبل التعديل، لا بـGit HEAD وحده؛ يوجد عمل سابق غير ملتزم في المستودعين ولم يُسترجع أو يُعاد ضبطه. لم يحدث commit أو push.

## 9. نتائج الاختبارات والأوامر

كل الأوامر من `D:\kenditasarl` ما لم يذكر Admin. استُخدمت الحزم المثبتة دون تثبيت أو ترقية dependencies.

```powershell
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm run check:canvas
node kenditasarl-admin/node_modules/typescript/bin/tsc --noEmit --incremental false -p kenditasarl-admin/tsconfig.json

node tests/firestore/node_modules/tsx/dist/cli.mjs --test src/lib/coordinateMapping.test.ts src/lib/phoneCaseStudio.test.ts src/lib/phoneCaseCoordinateCheckoutFix.test.ts src/lib/phoneCaseCheckout.test.ts src/lib/phoneCaseV2Compat.test.ts src/lib/hat02CartValidation.test.ts src/lib/studioFaceIsolation.test.ts

# داخل kenditasarl-admin:
node ../tests/firestore/node_modules/tsx/dist/cli.mjs --test src/lib/phoneCaseProduction.test.ts src/lib/phoneCaseGeometry.test.ts src/lib/phoneCaseV2Scale.test.ts src/lib/phoneCaseAdmin.test.ts src/lib/phoneCaseCatalog.test.ts

# داخل Store:
$env:CASE07E3_PHASE='after'
node tests/firestore/node_modules/tsx/dist/cli.mjs tests/production/case07e3.mts
node tests/firestore/node_modules/tsx/dist/cli.mjs --test tests/production/phase4a.mts tests/production/phase4b.mts tests/production/phase4-compatibility.mts tests/production/hat03-verification.mts tests/production/hat03-snapshot-integrity.mts
node tests/firestore/node_modules/tsx/dist/cli.mjs scripts/case07e3-read-only.mts
```

| الفحص | النتيجة |
|---|---|
| Store TypeScript | PASS، exit 0 |
| Admin TypeScript | PASS، exit 0 |
| check:canvas، AST وTypeScript | PASS |
| Store focused | 26 PASS، 0 FAIL، 0 SKIP |
| Admin focused | 24 PASS، 0 FAIL، 0 SKIP |
| CASE-07E.3 browser | 18 حزمة PASS + 3 historical metric assertions + 2 actual DOM assertions |
| Older production regressions | 9 PASS، 3 FAIL، 0 SKIP |
| V1/V2، cart/checkout، snapshot والمواضع | مغطاة بالمجموعات المركزة السابقة وartwork الفعلي في harness |
| Hats Chromium/ZIP، snapshot integrity | PASS ضمن حزمة الإنتاج الأقدم |
| Historical editor compatibility / shirt & mug server gates / nested assets and fonts package | PASS ضمن الحزمة الأقدم؛ لا يلغي إخفاق text golden أدناه |
| AR/TR/EN key parity | PASS في المشروعين |
| Git diff --check للملفات المستهدفة | PASS بعد تنظيف whitespace في import المعدل |

الإخفاقات بالتحديد:

1. `phase4a.mts:34`: يتوقع `editorFrame(..., null)` أن يعود null. المصدر القائم منذ E.2 يقبل null لمسودة جديدة. لم يُعدَّل `faceCoordinates.ts` هنا.
2. `phase4a.mts:48`: يتوقع غياب coordinates في تسلسل المسودة ذات loaded:null، خلاف الإصلاح نفسه.
3. `phase4b.mts:82`: `type/front raster difference 230 / 0.6163133169934639`؛ المتوسط يتجاوز 0.4. بقي المصيّر والخطوط دون تعديل.

تم إثبات الثلاثة على baseline السابق لهذه المهمة، باستخدام bundling يستبدل الملفات المستهدفة بنسخ `.before` دون استبدال الملفات العاملة:

```powershell
node scratch/case07e3/build-baselines.cjs
node --test --test-name-pattern='identical points|active face serializer' tests/production/case07e3-baseline-a.mjs
node tests/firestore/node_modules/tsx/dist/cli.mjs --test tests/production/case07e3-baseline-b.mts
```

Baseline A: نفس الإخفاقين. Baseline B: نفس 230 / 0.6163133169934639 تماماً. السجلات `baseline-a.log` و`baseline-b.log` محفوظة. لم تُخفَّض thresholds أو تُغيَّر assertions.

أثناء التنفيذ فشل اختبار CASE-04 أول مرة بـEPERM لأنه يكتب PNG إلى مسار Antigravity شخصي خارج workspace؛ حُوّل مسار مخرجات الاختبار إلى scratch محلي ثم نجح. أخطاء التجميع الأولية الخاصة بإضافة UI/dictionaries أُصلحت، وفحصا TypeScript النهائيان ناجحان. كانت هناك محاولات أولية غير مكتملة لقارئ Firebase ولتهيئة fixture قبل اكتمال harness؛ لا تُحسب كنجاح.

غير المنفذ:

- Matching Collections Firestore integration: الاختبار القائم يعتمد Emulator وعمليات كتابة fixtures؛ لم يُشغَّل التزاماً بمنع Emulator وعدم إنشاء معاملات حية. لم تتغير ملفات Matching Collections؛ ليس ذلك ادعاء نجاح E2E لها.
- Next.js Build لم يُشغَّل؛ لا يوجد دليل build ناجح لهذه المهمة. اكتفي بالفحوص المركزة ولم يُمس مجلد .next أو أي عملية Dev قائمة. فشل HTTP على المنفذين لا يثبت وحده غياب كل عمليات التطوير.
- قبول كامل عبر الواجهة المصادق عليها، تخطيط CSS على الهاتف، وطباعة مادية: غير منفذة، وتتطلب قبول المالك.

## 10. خطوات قبول المالك

1. شغّل Store وAdmin بالطريقة المحلية المعتادة إذا كانا متوقفين، دون نشر.
2. افتح ORD-1090 ثم ORD-1091، وVisual Audit: تحقق من 7.5×15.47 و7.5×16.62، والمقاسات 886×1827 و886×1963، مع تمييز أبعاد العنصر ومساحة الطباعة.
3. نزّل حزمة طلب موجود وتحقق من `variantId` و`variantDocId` و`variantKey` المنفصلة. يجب أن تبقى اللقطة التاريخية دون تغيير؛ لا تعتبر قص الطلبات القديمة قد أُصلح بأثر رجعي.
4. افتح تصميماً جديداً لكل متغير واستعمل صورة معتمة كبيرة تغطي مساحة الطباعة. للتصميم القديم، أعد فتحه وحفظه قبل اختبار Checkout حتى يُسلسل المرجع الدقيق الجديد.
5. راجع حزم الاختبار الست في `scratch/case07e3/outputs`؛ الزوايا والكاميرا يجب أن تبقى شفافة، ولا توجد شرائط شفافة داخلية غير مقصودة.
6. راجع عرض AR/TR/EN والواجهة الضيقة، ثم اختبر تدفق قميص وقبعة وكوب وMatching Collections يدوياً دون افتراض أن الاختبارات غير المنفذة نجحت.

## 11. القرار النهائي

**CASE-07E.3 PARTIAL — OWNER VERIFICATION REQUIRED**

الإصلاحات المحددة واختبارات الهاتف الرقمية نجحت، لكن الإغلاق الشامل مشروط بمراجعة إخفاقات الاختبارات السابقة والقبول اليدوي والتعامل الواعي مع اللقطات القديمة التي لم تُعدَّل. الجاهزية الرقمية لا تمثل اعتماداً للطباعة المادية؛ بقي `physicalCertification: UNVERIFIED`.
