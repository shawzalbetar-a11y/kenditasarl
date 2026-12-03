# تقرير الإصلاح الوظيفي العاجل CASE-01C: سجل الماركات والموديلات والرفع والاختيار (`KENDINTASARLA_CASE01C_PHONE_CATALOG_HOTFIX_REPORT.md`)

---

## ملخص تنفيذي

تم تشخيص وإصلاح جميع المشكلات الستة المكتشفة أثناء الاختبار الفعلي على Firebase الحقيقي (`kanditasarl`) وCloudinary الحقيقي في لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`) دون أي تعديل على بيانات Firebase الحالية أو تعديل Store (`FabricCanvas.tsx`, `src/*`), Checkout, Production Renderer, أو Firestore Rules.

---

## 1. السبب الجذري لفشل رفع الصور

بفحص طلب الرفع من `cloudinary-upload.ts` إلى `/api/upload` (`src/app/api/upload/route.ts` و`src/lib/server/imageUpload.ts` السطر 123):
```ts
if (adminOnly) {
  const target = form.get("folder") ?? "kenditasarla";
  if (typeof target !== "string" || !["products/gallery", "stickers", "prints", "kenditasarla"].includes(target) || form.getAll("folder").length > 1) invalid();
  folder = target;
}
```
كان الخادم يفرض قائمة مجلدات مقصورة على `["products/gallery", "stickers", "prints", "kenditasarla"]` فقط، ويرد برفض **HTTP 400 (`upload_failed`)** عند إرسال أي مجلد آخر:
- `"products/phone_catalog"` (رفع شعار الماركة والصورة المرجعية للموديل في `/settings/phone-models`).
- `"products/phone_cases"` (رفع صور `Ready` و`Blank` و`Gallery` في `PhoneCaseConfigPanel.tsx`).
- `"products/phone_masks"` (رفع PNG Mask اختياري في `PhoneCaseMaskEditor.tsx`).

وبسبب التقاط الخطأ في `cloudinary-upload.ts` وإظهار الرسالة العامة `storageMessages().uploadError` (`"تعذر رفع الصورة، يرجى التحقق من الملف والاتصال."`)، لم يظهر السبب الحقيقي (`invalid_folder`) ولا تفاصيل أكواد الحالة (`401 / 403 / 413 / 415 / 503`).

---

## 2. طريقة إصلاح رفع شعار الماركة (`Brand Logo`)

1. في [imageUpload.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/server/imageUpload.ts): توسيع قائمة المجلدات المصرح بها للمشرفين `ADMIN_ALLOWED_UPLOAD_FOLDERS` لتشمل `"products/phone_catalog"`, `"products/phone_cases"`, `"products/phone_masks"`، وإرجاع `reason` واضح في `errorResponse()` دون كشف أي أسرار للخادم.
2. في [cloudinary-upload.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/cloudinary-upload.ts):
   - دعم صيغ `PNG`, `JPG`, `JPEG`, `WEBP` صراحةً (مع استنتاج `MIME Type` من الامتداد عند فراغه في بعض المتصفحات)، والإبقاء على حد 10MB والتحسين التلقائي via `optimizeImageForUpload`.
   - إضافة ترجمة دقيقة لرسائل الأخطاء حسب حالة الاستجابة (`401` انتهت الجلسة، `403` صلاحية المشرف، `413` الحجم يتجاوز 10MB، `415` صيغة غير مدعومة، `invalid_folder`, `503` تخزين غير متاح)، ودعم `suppressAlert` و`onError`.
3. في [page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx):
   - عرض معاينة فورية للشعار المرفوع، وزر **"استبدال الشعار"**، وزر **"إزالة الارتباط"** (`Unlink` — يفك الربط بدون حذف الملف من Cloudinary).
   - إيقاف حالة `uploadingLogo` وتصفير قيمة عنصر `<input type="file">` (`brandLogoInputRef.current.value = ""`) داخل `finally` سواء عند النجاح أو الفشل.

---

## 3. طريقة إصلاح رفع الصورة المرجعية لموديل الهاتف (`Model Reference Image`) وصور الكفر

- تطبيق نفس مسار الرفع الخادمي الآمن الموحد (`/api/upload` مع `Authorization: Bearer <idToken>`) نحو المجلد المصرح `"products/phone_catalog"` لصورة الموديل المرجعية، ونحو `"products/phone_cases"` لصور `Ready` / `Blank` / `Gallery` داخل [PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx).
- دعم `.png,.jpg,.jpeg,.webp`، وإظهار معاينة الصورة وزر **"استبدال الصورة"** و**"إزالة الارتباط"**، وإعادة ضبط `<input type="file">` وحالة التحميل في `finally` مع عرض رسالة الخطأ الدقيقة في الواجهة بدلاً من الرسالة العامة.

---

## 4. إصلاح تعديل الماركات والموديلات (`Edit Brand & Model`)

- **في [route.ts](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/phone-catalog/route.ts) (`save_brand` و`save_model`):**
  - التحقق الصريح من وجود المستند عند إرسال `id` (إرجاع `404` إذا لم يوجد، وعدم إنشاء مستند جديد أو اشتقاق ID جديد من `slugToImmutableId` عند التعديل).
  - الحفاظ على نفس المعرف المستقر `id` مهما تغيرت الأسماء (`name_ar`, `name_tr`, `name_en`) أو الشعار/الصورة المرجعية أو `isActive` أو قيمة `brandId` للموديل (عند نقله لماركة نشطة أخرى).
- **في [page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx):**
  - فصل واضح بين **وضع الإضافة** و**وضع التعديل** مع شريط واضح يعرض `ID` السجل الجاري تعديله وتعبئة كل الحقول الحالية (العربية/التركية/الإنجليزية/الصورة/التفعيل).
  - إضافة قائمة **"الماركة التابعة"** أثناء تعديل الموديل لتصحيح ارتباط أي موديل ونقله بين الماركات دون تعديل ID الموديل.
  - توفير زري **"حفظ التعديلات"** و**"إلغاء"** وتحديث القائمة تلقائياً بعد الحفظ.

---

## 5. آلية الحذف النهائي والأرشفة والتعطيل (`Delete / Archive / Toggle`)

في [route.ts](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/phone-catalog/route.ts) و[page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx):
- إضافة أزرار واضحة بأيقونات وتلميحات لكل سجل: **تعديل (`Edit3`)**، **تفعيل/تعطيل (`ToggleRight`/`ToggleLeft`)**، **أرشفة/استعادة (`Archive`/`ArchiveRestore`)**، و**حذف نهائي (`Trash2`)** مع نافذة تأكيد قبل الحذف النهائي.
- **فحص المراجع على مستوى API (`checkBrandReferences` & `checkModelReferences`) قبل الحذف النهائي:**
  - **حذف الموديل (`delete_model`):** يفحص وجود أي مرجع للموديل في `products` (`phone_case_meta.modelIds`, `masks[modelId]`, `images[].modelId`)، و`products/*/variants` (`modelId`)، و`orders` (و`production_snapshot` / `coordinateFaces`)، و`saved_designs` / `user_designs`، و`carts`. إذا وُجد أي مرجع، يرفض الحذف بـ **HTTP 409 (`MODEL_IN_USE`)** موضحاً الأعداد، ويُسمح بالتعطيل أو الأرشفة بدلاً منه.
  - **حذف الماركة (`delete_brand`):** يفحص `phone_models` (`where("brandId", "==", brandId)`)، و`products`، و`variants`، و`orders`، والتصاميم المحفوظة والسلال. إذا كانت الماركة مرتبطة بموديلات أو منتجات أو طلبات، يرفض الحذف بـ **HTTP 409 (`BRAND_IN_USE`)** ويظهر عدد الموديلات والمراجع، **ولا ينفذ أي Cascade Delete** كما **لا يحذف الصور من Cloudinary**.
- إضافة قسم قابل للعرض **"المؤرشفة / غير المرتبطة"** لإتاحة استعادة أو نقل أو حذف السجلات المؤرشفة واليتيمة يدوياً من الواجهة.

---

## 6. آلية منع تكرار الماركات والموديلات

- إضافة الدوال الموحدة في [phoneCase.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCase.ts):
  - `normalizePhoneCatalogName(value)`: تطبيع Unicode (`NFKC`)، إزالة الفراغات الطرفية، تقليص المسافات المتكررة، والمقارنة بدون حساسية لحالة الأحرف.
  - `findDuplicatePhoneBrand(brands, candidate, excludeId)`: تمنع إنشاء ماركتين بالاسم المطبّع نفسه عبر لغات العرض (مع استثناء `excludeId` عند التعديل).
  - `findDuplicatePhoneModel(models, brandId, candidate, excludeId)`: تمنع إنشاء موديل مكرر داخل الماركة نفسها `brandId`، مع السماح بنفس الاسم تحت ماركة أخرى مختلفة، واستثناء `excludeId` عند التعديل.
- **التحقق على مستويين:**
  1. تحذير فوري وتعطيل زر الحفظ في Admin UI ([page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx)).
  2. فحص ذري داخل `db.runTransaction(...)` على مستوى Server API (`save_brand` و`save_model`) لمنع السباق عند الطلبات المتزامنة وإرجاع **HTTP 409 (`DUPLICATE_BRAND_NAME` / `DUPLICATE_MODEL_NAME`)**.

---

## 7. السجلات المكررة واليتيمة الموجودة فعلياً في Firebase (قراءة فقط — لم تُعدَّل)

بفحص مجموعات `phone_brands` و`phone_models` الحقيقية في مشروع `kanditasarl` قراءةً فقط، وُجد التالي:

### أ. `phone_brands` (3 مستندات):
1. `apple_iphone_16_pro_efea21c8` — الاسم: `"Apple iPhone 16 Pro"` | الحالة: `isActive: false`, **`archived: true`** (مؤرشفة، ومرتبط بها موديلان).
2. `apple_iphone_f47831ee` — الاسم: `"Apple iPhone"` | الحالة: `isActive: true`, `archived: false` (لا توجد تحتها موديلات بعد).
3. `samsung_02a68bcc` — الاسم: `"Samsung"` | الحالة: `isActive: true`, `archived: false` (لا توجد تحتها موديلات بعد).

### ب. `phone_models` (2 مستندات — **سجلان مكرران ومرتبطان بالماركة المؤرشفة**):
1. `apple_iphone_16_pro_da702d84` — الاسم: `"Apple iPhone 16 Pro"` | `brandId: "apple_iphone_16_pro_efea21c8"` | `isActive: true`, `archived: false` (`inUse = false` في المنتجات/الطلبات).
2. `apple_iphone_16_pro_b35e7c6a` — الاسم: `"Apple iPhone 16 Pro"` | `brandId: "apple_iphone_16_pro_efea21c8"` | `isActive: true`, `archived: false` (`inUse = false` في المنتجات/الطلبات).

*(لم يتم حذف أو تعديل أي من هذه السجلات آلياً التزاماً بقيود المرحلة).*

---

## 8. السبب الجذري لعدم ظهور الموديلات في صفحة المنتج عند اختيار Apple

1. **مشكلة في `/settings/phone-models/page.tsx`:** كانت دالة `loadCatalog()` تختار تلقائياً `bList[0].id` عند الفتح (`apple_iphone_16_pro_efea21c8` ذات `sortOrder: 0`) **دون استبعاد الماركات المؤرشفة**، كما أن `handleArchive()` لم يكن يعيد تعيين `selectedBrandId` عند أرشفة الماركة المختارة. نتيجةً لذلك، ظلت الماركة المؤرشفة مختارة في عمود إضافة الموديلات، فحُفظ الموديلان تحت `brandId = "apple_iphone_16_pro_efea21c8"` بدلاً من `"apple_iphone_f47831ee"` (`Apple iPhone`)!
2. **في `PhoneCaseConfigPanel.tsx`:**
   - عند فتح صفحة إنشاء المنتج `/products/new`، تخفي القائمة الماركات المؤرشفة (`Apple iPhone 16 Pro`) وتعرض `"Apple iPhone"` (`apple_iphone_f47831ee`)، والتي لم تكن تملك أي موديلات مرتبطة بـ `brandId` الخاص بها.
   - كما افتقرت القائمة في `PhoneCaseConfigPanel.tsx` لتصفية `m.isActive !== false` في الموديلات، ولتحديث البيانات التلقائي عند العودة من صفحة إدارة الموديلات، وللرسائل الواضحة لحالات (التحميل / خطأ الجلب / عدم وجود موديلات نشطة لهذه الماركة).

---

## 9. إصلاح Brand → Model Selection في نماذج المنتج

في [phoneCase.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCase.ts) و[PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx):
- إضافة `filterSelectablePhoneBrands()` و`filterSelectablePhoneModels()` و`resolveCatalogSelectionAfterRefresh()`:
  - ربط صارم عبر `Selected Brand ID -> Matching Active Unarchived Models (m.brandId === selectedBrandId && !m.archived && m.isActive !== false) -> Selected Model ID -> Color -> Add Variant`.
  - عدم مسح اختيار صالح للمستخدم عند إعادة تحميل القائمة، ومسح الموديل تلقائياً إذا تم التبديل إلى ماركة أخرى لا يتبع لها الموديل.
  - إضافة حالات واضحة في القائمة: (`جاري تحميل الموديلات...`، `فشل تحميل الموديلات` مع إعادة المحاولة، `لا توجد موديلات نشطة لهذه الماركة` مع رابط مباشر للإعدادات، `اختر موديل الهاتف...`) وتعطيل زر **"إضافة متغير كفر"** عند عدم وجود موديل صالح.
  - إضافة تحديث تلقائي للقائمة عند عودة تركيز النافذة (`focus` / `visibilitychange`) بالإضافة لزر **"تحديث القائمة"**.
- في [page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx): اختيار أول ماركة **غير مؤرشفة** فقط وتبديل `selectedBrandId` تلقائياً عند أرشفة أو حذف الماركة المختارة.

---

## 10. الملفات المعدلة والمنشأة

- [imageUpload.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/server/imageUpload.ts) (معدل)
- [cloudinary-upload.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/cloudinary-upload.ts) (معدل)
- [phoneCase.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCase.ts) (معدل)
- [route.ts](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/phone-catalog/route.ts) (`/api/phone-catalog` — معدل)
- [page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx) (`/settings/phone-models` — معدل)
- [PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx) (معدل)
- [phoneCaseCatalog.test.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseCatalog.test.ts) (جديد — اختبارات CASE-01C)

---

## 11. نتائج الاختبارات البرمجية والوظيفية

### أ. ما تم اختباره وتأكيده فعلياً:
1. **`npx tsc --noEmit` (Admin):** نجح بكود `0`.
2. **بطارية اختبارات `CASE-01` + `CASE-01B` + `CASE-01C`:** نجحت **13 / 13** حالة اختبار (0 فشل، 0 تخطي) في:
   - `src/lib/phoneCaseAdmin.test.ts`
   - `src/lib/phoneCaseGeometry.test.ts`
   - `src/lib/phoneCaseCatalog.test.ts` (منع تكرار الأسماء المطبّعة، تصفية `brandId` واستبعاد المعطل والمؤرشف والاحتفاظ بالاختيار الصالح عند التحديث، منع حذف السجلات المرتبطة والسماح بحذف السجل غير المرتبط، وقبول مجلدات `products/phone_catalog` و`products/phone_cases` و`products/phone_masks` في `handleUpload` مع رفض المجلدات غير المصرح بها).
3. **`printAreaEditor.test.ts`:** نجحت **5 / 5** اختبارات.
4. **`npm run build` (Next.js 16.3.0 Turbopack):** نجح البناء وإصدار **25 / 25** مساراً.
5. **عدم التراجع في Store وHAT-03 (`d:\kenditasarl`):**
   - `npm run check:canvas`: نجح فحص JSX و`tsc` بكود `0`.
   - `hat03-snapshot-integrity.mts`, `hat03-recovery.mts`, `hat03-verification.mts`, `phase4a.mts`: نجحت **13 / 13** حالة اختبار.
6. **الفحص المباشر على `http://localhost:3001` وFirebase الحقيقي `kanditasarl` (قراءة فقط):**
   - `GET http://localhost:3001/settings/phone-models` -> **HTTP 200**.
   - `GET http://localhost:3001/products/new` -> **HTTP 200**.
   - `GET http://localhost:3001/api/phone-catalog` دون مصادقة -> **HTTP 401** (`UNAUTHORIZED`).
   - قراءة حقيقية لمجموعتي `phone_brands` و`phone_models` وتنفيذ `checkBrandReferences` / `checkModelReferences`: تأكيد ارتباط الموديلين المكررين بالماركة المؤرشفة ومنع حذفها نهائياً حتى معالجة الموديلين أولاً.

### ب. ما لم يتم اختباره تلقائياً (الكتابة والرفع الفعلي على الإنتاج):
- لم يتم تنفيذ عمليات `POST /api/upload` (رفع حقيقي إلى Cloudinary) أو `POST /api/phone-catalog` (إنشاء/تعديل/حذف على Firebase الحقيقي) أو حفظ منتج كفر حقيقي من المتصفح التزاماً بقيود عدم إنشاء بيانات أو تعديل السجلات الحية تلقائياً.

---

## 12. خطوات الاختبار التي ينفذها صاحب المشروع

> *(إذا كان خادم Admin المحلي مفتوحاً منذ قبل الإصلاح، يُرجى إعادة تشغيله على المنفذ 3001 أو عمل Refresh كامل للصفحة بعد آخر بناء).*

1. **تنظيف السجلات السابقة واختبار التعديل والنقل والحذف من `/settings/phone-models`:**
   - افتح `http://localhost:3001/settings/phone-models` واضغط زر **"المؤرشفة / غير المرتبطة"**.
   - ستجد الموديلين المكررين (`apple_iphone_16_pro_da702d84` و`apple_iphone_16_pro_b35e7c6a`) مرتبطين بالماركة المؤرشفة `apple_iphone_16_pro_efea21c8`.
   - احذف أحدهما نهائياً عبر زر **حذف نهائي** وتأكد من نجاح الحذف وتحديث القائمة.
   - اضغط **نقل / تعديل** على الموديل المتبقي (`Apple iPhone 16 Pro`)، واختر الماركة التابعة **Apple iPhone** (`apple_iphone_f47831ee`)، وارفع صورة مرجعية PNG/JPG/WEBP عبر **"صورة مرجعية للموديل"**، ثم اضغط **حفظ التعديلات** — لاحظ بقاء نفس `ID` وظهور الموديل والصورة مباشرةً تحت **Apple iPhone**.
   - ارجع للماركة المؤرشفة `apple_iphone_16_pro_efea21c8` واضغط **حذف نهائي**؛ الآن بعد عدم ارتباط أي موديل بها سيتم حذفها بنجاح.
2. **اختبار شعار الماركة ومنع التكرار:**
   - اضغط **تعديل** على ماركة **Apple iPhone**، وارفع شعار PNG/WEBP، واحفظ التعديلات وتأكد من ظهوره بعد `F5`.
   - حاول إضافة موديل جديد باسم `"  apple iphone 16 PRO "` تحت **Apple iPhone** وتأكد من منعه برسالة تكرار واضحة.
3. **اختبار الاختيار والمعايرة في `/products/new`:**
   - افتح `http://localhost:3001/products/new` واختر قسم **أغلفة هواتف (`phone_cases`)**.
   - اختر ماركة **Apple iPhone** -> يظهر **Apple iPhone 16 Pro** مباشرةً في قائمة الموديلات (أما **Samsung** فيظهر `لا توجد موديلات نشطة لهذه الماركة`).
   - أضف متغير لون أسود + آخر أبيض، ارفع `Ready` و`Blank` (PNG/JPG/WEBP)، افتح **PrintAreaEditorModal** ثم **تعديل الهندسة والكاميرا**، اختبر **Preview Clipping**، ثم احفظ كمسودة (`is_active: false`).
