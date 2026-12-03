# KENDIN TASARLA — CASE-07E.1: Firestore V2 Calibration Transaction Hotfix

## 1. ملخص المشكلة والسبب الجذري (Root Cause Analysis)

عند محاولة حفظ المعايرة والهندسة (`POST /api/admin/phone-cases/[productId]/variants/[variantId]/calibrations`) لأحد ألوان **Samsung Galaxy S24 Ultra** بعد إضافة الموديل والمتغيرات في لوحة التحكم (`kenditasarl-admin`)، رفض Firestore العملية بالخطأ:

> `Firestore transactions require all reads to be executed before all writes.`

### السبب الجذري الدقيق في الكود
1. في [phoneCaseRepositories.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/phoneCaseRepositories.ts)، كانت دالة `PhoneCaseCalibrationRepository.createCalibrationRevision` تفتح Transaction وتنفذ:
   - قراءة `prodRef` و`varRef` و`exCalRef`.
   - كتابة `tx.set(calRef, savedCal)` و`tx.set(varRef, updatedVariant, { merge: true })`.
   - **ثم استدعاء** `await txGetCollection(tx, prodRef.collection("variants").where("modelId", "==", varData.modelId))` عبر `rebuildModelSummary` **بعد تنفيذ عمليات الكتابة** داخل نفس الـ Transaction.
   - في Google Cloud Firestore، يُحظر أي `get` / `query.get()` داخل Transaction بعد بدء أي عملية `set` / `update` / `delete`؛ ما أدى لفشل حفظ المعايرة واستثناءات الكاميرا وعدم إنشاء مستند المعايرة في `calibrations`.
2. بمراجعة باقي دوال الـ Transactions في [phoneCaseRepositories.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/phoneCaseRepositories.ts)، تبين وجود نفس مخالفة الترتيب (`Read-After-Write`) في **3 دوال أخرى**:
   - `PhoneCaseVariantRepository.updateVariant`
   - `PhoneCaseVariantRepository.duplicateSafeConfig`
   - `PhoneCaseVariantRepository.bulkUpdateVariants`
3. في واجهة محرر القناع والمعايرة [PhoneCaseMaskEditor.tsx](file:///D:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx) وصفحة الموديل [page.tsx](file:///D:/kenditasarl/kenditasarl-admin/src/app/(admin)/phone-cases/%5BproductId%5D/models/%5BmodelId%5D/page.tsx):
   - كان الضغط على زر الحفظ يغلق النافذة (`onClose()`) فوراً بصورة متزامنة قبل انتظار استجابة الخادم من `handleSaveMaskCalibration`؛ مما يخفي رسالة الخطأ داخل المحرر ويؤدي إلى ضياع الهندسة واستثناءات الكاميرا التي رسمها المستخدم.

---

## 2. الإصلاحات المطبقة (Exact Changes)

### أ. إعادة هيكلة جميع V2 Transactions وفق نمط 3 مراحل صارم
في [phoneCaseRepositories.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/phoneCaseRepositories.ts)، تم تحويل الدوال الأربع التالية إلى 3 مراحل منفصلة تماماً (`PHASE 1: READS ONLY` -> `PHASE 2: VALIDATION & IN-MEMORY CALCULATION` -> `PHASE 3: WRITES ONLY`):
1. **`PhoneCaseCalibrationRepository.createCalibrationRevision`**:
   - قراءة `prodRef` و`varRef` و`exCalRef` واستعلام `prodRef.collection("variants").where("modelId", "==", ...)` ووثيقة `catalog_models` بالكامل في المرحلة الأولى قبل أي `tx.set`.
   - بناء `savedCal` و`updatedVariant` وتحديث ملخص الموديل في الذاكرة باستخدام القائمة المقرؤة محدثةً بالمتغير المعدل، ثم تنفيذ جميع `tx.set` في المرحلة الثالثة فقط.
   - الحفاظ الصارم على حالة المتغير (`status: "draft"`, `isActive: false`) عند اعتماد المعايرة على متغير مسودة دون نشره تلقائياً (`varData.status === "published" ? "published" : varData.status || "draft"`).
2. **`PhoneCaseVariantRepository.updateVariant`**:
   - قراءة `prodRef` و`varRef` و`activeCalRef` ووثيقة `catalog_models` واستعلام متغيرات الموديل بالكامل في `PHASE 1` قبل أي كتابة، وحساب ملخص الموديل في الذاكرة ثم كتابة التعديلات في `PHASE 3`.
3. **`PhoneCaseVariantRepository.duplicateSafeConfig`**:
   - تنفيذ جميع قراءات المتغيرات الهدف والمعايرة المصدرية ومتغيرات الموديلات المتأثرة ووثائق `catalog_models` في `PHASE 1` قبل أي كتابة، وتنفيذ جميع `tx.set` في `PHASE 3`.
4. **`PhoneCaseVariantRepository.bulkUpdateVariants`**:
   - قراءة جميع `variantRefs` والمعايرات المرتبطة دفعة واحدة في `PHASE 1`، وحساب التغييرات والتحقق من الرصيد والجاهزية في `PHASE 2`، وتنفيذ `tx.set` في `PHASE 3`.

> ملاحظة: دالة `createModelVariantsWizard` كانت تلتزم مسبقاً بترتيب Read-Before-Write، ودالة `archiveOrDeleteVariant` لا تستخدم `runTransaction`.

### ب. حفظ تعديلات المستخدم وإبقاء محرر المعايرة مفتوحاً عند الفشل
- في [PhoneCaseMaskEditor.tsx](file:///D:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx):
  - تحديث نوع `onSave` ليقبل `void | Promise<void>`.
  - إضافة حالتي `savingMask` و`saveErrorMsg` لانتظار اكتمال الحفظ الفعلي عبر `await Promise.resolve(onSave(...))`، وتعطيل أزرار الحفظ والإلغاء أثناء الإرسال، وعرض رسالة الخطأ مباشرة داخل المحرر عند فشل الطلب مع إبقاء النافذة مفتوحة وكافة تعديلات الهندسة والاستثناءات محفوظة دون إغلاق:
    - `"تعذر حفظ المعايرة — التعديلات محفوظة في المحرر، يمكنك إعادة المحاولة:"`
- في [page.tsx](file:///D:/kenditasarl/kenditasarl-admin/src/app/(admin)/phone-cases/%5BproductId%5D/models/%5BmodelId%5D/page.tsx):
  - تعديل `handleSaveMaskCalibration` لإعادة رمي الخطأ (`throw e`) بعد تسجيل الرسالة حتى يبقى `PhoneCaseMaskEditor` مفتوحاً عند أي فشل شبكة أو تحقق أو خادم.

### ج. تحسين أداة الفحص غير المعدّلة للبيانات الحية
- في [migrate-phone-case-v2.ts](file:///D:/kenditasarl/scripts/migrate-phone-case-v2.ts):
  - توسيع مخرجات `--inspect` (للقراءة فقط) لعرض `revision` و`status` و`hasReadyImage` و`hasBlankImage` و`activeCalibrationRevisionId` لكل متغير.

---

## 3. اختبارات التراجع الصارمة لترتيب المعاملات (Regression & Read-Before-Write Tests)

في [phoneCaseV2Scale.test.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseV2Scale.test.ts):
- تشديد محاكي المعاملات `InMemoryRepoDb.runTransaction` ليتتبع `writeStarted` ويرمي فوراً الخطأ:
  `Firestore transactions require all reads to be executed before all writes.`
  عند محاولة أي `tx.get` أو `tx.getQuery` بعد أي `set` / `update` / `delete`.
- إضافة الاختبار الشامل **`CASE-07E.1: Strict Read-Before-Write & Complete Phone Case Calibration Regression Matrix`** الذي يغطي:
  1. رفض المحاكي صراحةً لأي قراءة بعد الكتابة.
  2. حفظ أول معايرة على متغير `Samsung Galaxy S24 Ultra` (`#111111`) كمسودة بدون تفعيل `activeCalibrationRevisionId`.
  3. حفظ هندسة متكاملة (`rounded_rectangle` خارجي + استثناءات متعددة: `rounded_rect`، `circle`، `ellipse`، `polygon`) وكافة حقول `FULL_MOCKUP_NATIVE` و`targetDPI: 300` و`mirrorMode: "OUTPUT_HORIZONTAL"` و`safeMarginMm: 2.5` و`outputBleedMm: 0`.
  4. اعتماد المعايرة وتحديث `activeCalibrationRevisionId` وتحديث جاهزية النشر `readyForPublish: true` مع بقاء المتغير `status: "draft"` و`isActive: false` دون نشر تلقائي.
  5. إنشاء مراجعة معايرة ثانية مع إبقاء المراجعة الأولى غير معدلة وتحديث `catalog_models` بدون قراءة بعد الكتابة.
  6. عزل المتغيرات حسب اللون (`#111111` مقابل `#F5F5F7`) على نفس الموديل.
  7. رفض تعارض المراجعة (`409 REVISION_CONFLICT`) مع بقاء المعايرة السابقة والمتغير دون تغيير.
  8. بقاء `stock` و`price` لمتغيرات Samsung وجميع متغيرات `Apple iPhone 16 Pro` المنشورة سليمة دون تأثر.

---

## 4. التحقق من قاعدة البيانات الحية (Read-Only Inspection)

تم تشغيل أمر الفحص غير المعدّل على Firebase الحقيقي (`kanditasarl`) للمنتج المرجعي `c593db2e-c7db-4f72-8b99-7811b0e0a11c`:

```powershell
npx tsx scripts/migrate-phone-case-v2.ts --inspect --product=c593db2e-c7db-4f72-8b99-7811b0e0a11c
```

النتائج المرصودة بدون أي عمليات كتابة:
- `storageVersion`: `2`
- `parentDocBytes`: `2105` (`0.2%` من حد 1 MiB)
- `subcollections`: `variants: 6`, `calibrations: 4`, `catalog_models: 4`, `variant_keys: 6`
- متغيرات **Samsung Galaxy S24 Ultra** (`brandId: samsung_02a68bcc`, `modelId: samsung_galaxy_s24_ultra_68fc2d4b`):
  - `8331dcaa-ed4f-4cd8-a50c-bac6ce3524a6` (`#F5F5F7`): `status: "draft"`, `isActive: false`, `hasReadyImage: true`, `hasBlankImage: true`, `activeCalibrationRevisionId: null`, `stock: 10`, `stock_revision: 1`, `revision: 1`, `bytes: 976`
  - `c832cf78-5b21-48c7-a00a-629e70e2ab4e` (`#111111`): `status: "draft"`, `isActive: false`, `hasReadyImage: true`, `hasBlankImage: true`, `activeCalibrationRevisionId: null`, `stock: 10`, `stock_revision: 1`, `revision: 1`, `bytes: 976`
- متغيرات **Apple iPhone** الأربعة المنشورة (`6a6c370f...`, `a7000f9d...`, `bb7ef8a5...`, `ddeb8b4e...`): جميعها `status: "published"`, `isActive: true`, ومعايراتها المعتمدة الأربعة سليمة.

---

## 5. نتائج الفحوصات البرمجية (Verification Summary)

تم تنفيذ جميع الفحوصات بعد آخر تعديل مع إبقاء خادمي التطوير (`localhost:3000` و`localhost:3001`) قيد التشغيل دون إيقاف ودون تشغيل `next build` على `.next` المشترك:

1. **Store (`D:\kenditasarl`)**:
   - `npx tsc --noEmit`: **PASS** (0 أخطاء)
   - `npx tsx --test src/lib/phoneCaseV2Compat.test.ts`: **5/5 PASS**
2. **Admin (`D:\kenditasarl\kenditasarl-admin`)**:
   - `npx tsc --noEmit`: **PASS** (0 أخطاء)
   - `phoneCaseAdmin.test.ts`: **6/6 PASS**
   - `phoneCaseCatalog.test.ts`: **4/4 PASS**
   - `phoneCaseGeometry.test.ts`: **5/5 PASS**
   - `phoneCaseProduction.test.ts`: **4/4 PASS**
   - `phoneCaseV2Scale.test.ts`: **4/4 PASS** (بما في ذلك اختبار Read-Before-Write الصارم ومصفوفة CASE-07E.1)
   - `printAreaEditor.test.ts`: **1/1 PASS** (5 فحوصات داخلية لمحرر الطباعة)
   - `uploadDiagnostics.test.ts`: **4/4 PASS**
   - الإجمالي في الإدارة: **28/28 PASS** (0 فشل، 0 تخطي)
3. **خادما التطوير المحليان**:
   - Port `3000` (PID `19416` - Store): `Listen`
   - Port `3001` (PID `8112` - Admin): `Listen`

---

## 6. خطوات إعادة الاختبار اليدوي لصاحب المشروع

بعد الانتهاء من هذه المعالجة البرمجية (مع بقاء التعديل غير منشور على المتجر العام حتى تنشره يدوياً):
1. افتح لوحة الإدارة على: `http://localhost:3001/phone-cases/c593db2e-c7db-4f72-8b99-7811b0e0a11c/models/samsung_galaxy_s24_ultra_68fc2d4b`
2. اختر أحد متغيرات **Samsung Galaxy S24 Ultra** (`#111111` الأسود أو `#F5F5F7` الأبيض).
3. افتح محرر **المعايرة والهندسة** وحدد منطقة الطباعة واستثناءات الكاميرا.
4. اضغط **اعتماد وحفظ المعايرة** (أو حفظ كمسودة):
   - يُتوقع الآن اكتمال الحفظ دون ظهور خطأ `Firestore transactions require all reads to be executed before all writes.`
   - يتغير `activeCalibrationRevisionId` إلى المراجعة المعتمدة الجديدة ويظل المتغير في حالة `draft` لحين ضغطك صراحةً على زر **نشر**.
5. إذا حدث أي خطأ آخر في الشبكة أو البيانات، ستبقى نافذة المحرر مفتوحة مع رسالة واضحة دون فقدان الاستثناءات المرسومة.
