# تقرير القبول النهائي وجاهزية النشر لكفرات الهواتف — CASE-05

**المرجع البرمجي:** `CASE-01` → `CASE-01B` → `CASE-01C` → `CASE-01D` → `CASE-01E` → `CASE-02` → `CASE-02B` → `CASE-03` → `CASE-04` → **`CASE-05`**  
**المشاريع المشمولة:**
- **المتجر (Store):** `D:\kenditasarl`
- **لوحة الإدارة (Admin):** `D:\kenditasarl\kenditasarl-admin`
- **قاعدة البيانات المشتركة الحية:** Firebase `kanditasarl`
- **التخزين السحابي الحقيقي:** Cloudinary `rzrq1go8`
- **المنتج المرجعي المختبر:** `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`Apple iPhone 16 Pro — Black`، متغير `ddeb8b4e-161a-479d-b106-0170f5b734b9`)

---

## 1. حالة بوابات الجاهزية النهائية (Readiness Gates Status)

تم التحقق البرمجي والفعلي من بوابات الجاهزية عبر دالة `validatePhoneCaseReadiness` في `D:\kenditasarl\kenditasarl-admin\src\lib\phoneCaseValidation.ts` ومزامنة قراءة المخزون في المتغيرات المحفوظة داخل Firestore (`v.stock ?? v.sizes?.Standard`)، وتم تشغيل فحص القراءة فقط على قاعدة البيانات الحية `kanditasarl` للمنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c`:

| البوابة (Gate) | القيمة الحية المؤكدة | الوصف الفني |
|---|---|---|
| `adminConfigured` | `true` | تعريف التقنية، الماركة، الموديل، الصور المرجعية، والهندسة الديناميكية مكتمل. |
| `studioContractReady` | `true` | عقد الاستوديو وحسابات الإزاحة والأبعاد الدنيا 1500px والربط بـ Design Studio جاهز. |
| `productionReleaseReady` | `true` | محرك الإنتاج `4C.1` (`2d_sublimation_clipped`) وقنوات الشفافية وبيانات `Mask` صالحة 100%. |
| `storePublishReady` | `true` | بوابة الجاهزية للنشر اليدوي مفتوحة (`storePublishReady = productionReleaseReady`) بعد معالجة قراءة المخزون في `sizes.Standard`. |
| `blockingIssues` | `[]` | لا توجد أي عوائق برمجية أو هندسية تمنع التفعيل أو الاختبار. |
| `is_active` (في Firestore حالياً) | `false` | لم يتم تعديل حالة المنتج الحية تلقائياً؛ يبقى غير منشور للعملاء حتى تفعيل صاحب المشروع يدوياً أو تشغيل وضع اختبار الأدمن. |

---

## 2. طريقة تفعيل المنتج يدوياً للاختبار (Dual-Path Owner Acceptance Flow)

يوفّر النظام الآن مسارين واضحين لصاحب المشروع دون كشف المنتج لبقية العملاء أثناء الاختبار:

### المسار الأول (الموصى به قبل الاعتماد الفيزيائي): اختبار الشراء للأدمن دون نشر عام (`is_active: false`)
- من صفحة تعديل المنتج في لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin\src\app\(admin)\products\[id]\edit\page.tsx`) تم إضافة زر **"فتح اختبار الشراء للأدمن (دون نشر)"**.
- يولّد الزر عبر نقطة `/api/products/preview-link` رابطاً موقّعاً بـ HMAC يحمل `testMode: true` (`previewToken`) موجّهاً إلى صفحة المنتج في المتجر (`/[locale]/products/c593db2e-c7db-4f72-8b99-7811b0e0a11c?previewToken=...`).
- يتحقق المتجر خادميّاً في `/api/products/draft-preview` و`D:\kenditasarl\src\lib\server\checkout.ts` من:
  1. صحة التوقيع `verifyDraftPreviewToken` ووجود `testMode === true`.
  2. تطابق `uid` الخاص بالمستخدم مع جلسة Firebase Auth المسجلة.
  3. تحقق معاملة Firestore من وجود مستند `admins/{uid}` بدور `admin` أو `superadmin`.
- عند نجاح التحقق، يستطيع الأدمن فقط إتمام الدورة الكاملة (`صفحة المنتج → Design Studio → السلة → الدفع → إنشاء الطلب`) مع وسم الطلب تلقائياً بـ `is_admin_test_order: true`، بينما يظل المنتج مخفياً وممنوع الشراء تماماً على جميع العملاء ومعاينة المسودة العادية (`isDraftPreview`).

### المسار الثاني: التفعيل اليدوي للجمهور بعد الاعتماد الفيزيائي
- بعد إجراء الطلب التجريبي واعتماد الطباعة الفيزيائية بالماكينة الحرارية، يمكن لصاحب المشروع تفعيل خيار **المنتج نشط (`is_active: true`)** وحفظه من صفحة تعديل المنتج في لوحة الإدارة ليظهر فوراً في المتجر العام.

---

## 3. حالة صفحة المنتج (`/[locale]/products/[id]`)

تم التحقق من سلوك صفحة المنتج في `D:\kenditasarl\src\app\[locale]\products\[id]\page.tsx`:
- **عزل صور الموديل واللون (`displayImages`):** يتم عرض صور `Ready` و`Blank` المعزولة حسب `variantKey` / `modelId + colorHex` للموديل واللون المختارين فقط.
- **محددات الكفر:** يعمل اختيار الماركة (Apple) والموديل (iPhone 16 Pro) واللون (Black) وتحديث الصورة والسعر والمخزون الفعلي بشكل ديناميكي.
- **سعر المتغير الفعلي (`effectiveUnitPrice`):** تم إصلاح العرض ليأخذ `selectedVariant.price ?? product.base_price` في شريط الكمبيوتر وشريط الشراء السفلي للموبايل.
- **إخفاء مقاسات الملابس:** يتم إخفاء محددات المقاسات (S/M/L/XL) تلقائياً عند `category === "phone_case"`.
- **زر "صمم بنفسك":** ينقل إلى `Design Studio` مع تمرير `variant` و`previewToken` (إذا كان في وضع معاينة أو وضع اختبار الأدمن).
- **أوضاع الحماية:** في معاينة المسودة العادية (`isDraftPreview`) يُمنع زر الشراء/الإضافة للسلة نهائياً، بينما في وضع اختبار الأدمن المصرح به (`isAdminTestCheckout`) يظهر تنبيه نيلي واضح ويُمرر `admin_test_token` لإتمام اختبار الشراء.

---

## 4. حالة تكامل السلة والطلبات (`Design Studio → Cart → Checkout → Order`)

تم التحقق من التكامل الكامل في:
- `D:\kenditasarl\src\app\[locale]\design-studio\[[...productId]]\page.tsx`
- `D:\kenditasarl\src\components\editor\FabricCanvas.tsx`
- `D:\kenditasarl\src\lib\server\checkout.ts`

الميزات المؤكدة:
- تمرير `isAdminTestCheckout` و`adminTestToken` من صفحة المنتج إلى `Design Studio` و`FabricCanvas`.
- عند الإضافة للسلة من `Design Studio` في وضع اختبار الأدمن، يُرسل `admin_test_token` ضمن طلب `/api/cart/add`.
- داخل `checkout.ts`:
  - حقل `admin_test_token` مسموح في `add()`.
  - في دالة `line()` داخل المعاملة (Transaction)، تظل المنتجات غير المنشورة (`is_active === false`) محظورة تماماً على العملاء وعند معاينة المسودة العادية، ولا تُقبل إلا إذا تحقق التوقيع `testMode === true` + تطابق `uid` + صلاحية `admins/{uid}` (`admin` / `superadmin`).
  - عند تأكيد الطلب في `confirm()`، إذا كان أي عنصر معتمداً عبر `isAdminTestItem` يُسجل على الطلب الحقل `is_admin_test_order: true`.
- استمرار دعم توليد وحفظ `production_snapshot` غير القابل للتعديل (`designLayers`، `geometrySnapshot`، `maskShapes`، `placementRect`، أبعاد التصيير) مع دعم الصور المكبرة والمقصوصة.

---

## 5. حالة `Production Renderer` (`4C.1`)

تم التحقق من محرك التصيير في `D:\kenditasarl\kenditasarl-admin\src\lib\phoneCaseProduction.ts` وتكامله في صفحة تفاصيل الطلب في لوحة الإدارة (`orders/[id]/page.tsx`):
- **الإصدار والسياسة:** `Renderer Version: 4C.1`، `Output Policy: 2d_sublimation_clipped`.
- **الأبعاد والدقة الفعلية المختبرة:** `886 × 1904 px` عند `300 DPI` بصيغة `PNG RGBA` شفافة (`cornerAlpha = 0`, `camAlpha = 0`, `centerAlpha = 255`).
- **القص الهندسي:** يطبّق قص الأركان المستديرة والحدود الخارجية واستثناء فتحة الكاميرا وأي مناطق مستبعدة بدقة تطابق هندسة Firebase.
- **واجهة الطلبات في Admin:** تعرض معاينة ملف الإنتاج وشارة الحالة `"جاهز للتصدير (2D Sublimation 4C.1)"` مع أزرار تنزيل `PNG` وملف الإنتاج الشامل `ZIP`.

---

## 6. سلامة الأصول و`Production Snapshot`

تم التحقق عبر اختبارات `D:\kenditasarl\kenditasarl-admin\src\lib\phoneCaseProduction.test.ts` ومنهجية البناء غير المعتمدة على المنتج الحي:
- **حزمة `ZIP` وأصول الخام (`raw-assets/`):** تم إضافة اختبار تحقق فعلي للأصول يمرّر صوراً وملصقات خام (`rawAssets`)، ويتأكد من:
  - وجود ملفات `raw-assets/` الفعلية داخل الأرشيف المضغوط.
  - مطابقة بصمات `SHA-256` في `production-info.json` للبصمات الحقيقية للملفات المضمنة.
  - ضبط قيمة `physicalCertification: "UNVERIFIED"` بصراحة في بيانات الاعتماد.
- **حظر النقص (`Halt on Missing Assets`):** تم التحقق من أن نقص الأصول يرفع خطأً صريحاً مصنّفاً (`PACKAGE` / `IMAGE`) ويمنع إخراج ملف إنتاج ناقص.
- **عزل اللقطة التاريخية (`Snapshot Isolation`):** تعتمد الطلبات المنشأة على `production_snapshot` المحفوظ داخل مستند الطلب، ولا تتأثر بتعديلات المنتج المستقبلية أو تغيّر سعره أو هندسته.

---

## 7. الملفات المعدلة في المتجر ولوحة الإدارة خلال CASE-05

### المتجر (`D:\kenditasarl`)
1. `src/lib/server/draftPreviewAuth.ts` — دعم `testMode?: boolean` في حمولة التوكن وتوقيعه والتحقق منه.
2. `src/app/api/products/draft-preview/route.ts` — إرجاع `isAdminTestCheckout` وفك حظر الشراء حصراً للأدمن الموثّق عند `testMode: true`.
3. `src/app/[locale]/products/[id]/page.tsx` — دعم وضع اختبار الشراء للأدمن، إصلاح عرض سعر المتغير الفعلي (`effectiveUnitPrice`) على الديسكتوب والموبايل، وتمرير `previewToken` للستوديو.
4. `src/app/[locale]/design-studio/[[...productId]]/page.tsx` — تمرير `isAdminTestCheckout` و`adminTestToken` إلى `FabricCanvas`.
5. `src/components/editor/FabricCanvas.tsx` — السماح بالإضافة للسلة في وضع `isAdminTestCheckout` مع إرفاق `admin_test_token` وإبقاء معاينة المسودة العادية محظورة.
6. `src/lib/server/checkout.ts` — السماح بـ `admin_test_token` وتوثيق صلاحية `admins/{uid}` داخل معاملة السلة والطلب ووسم الطلب بـ `is_admin_test_order: true`.
7. `src/lib/phoneCaseStudio.test.ts` — تغطية اختبارات توكن `testMode: true` ومنع الشراء بدونه.

### لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`)
1. `src/lib/phoneCaseValidation.ts` — دعم `v.stock ?? v.sizes?.Standard` وتفعيل `storePublishReady = productionReleaseReady` وتحديث رسالة الخطوة التالية.
2. `src/lib/server/draftPreviewAuth.ts` — دعم `testMode?: boolean` في التوكن الموقّع.
3. `src/app/api/products/preview-link/route.ts` — دعم `testMode` و`target: "product" | "studio"` لتوليد رابط اختبار الأدمن.
4. `src/app/(admin)/products/new/page.tsx` — تحديث رسائل الجاهزية لتعكس `blockingIssues` الفعلية بدلاً من رسائل انتظار CASE-02/03/04.
5. `src/app/(admin)/products/[id]/edit/page.tsx` — إضافة زر **"فتح اختبار الشراء للأدمن (دون نشر)"** وتحديث مؤشرات الجاهزية والرسائل التوجيهية.
6. `src/components/admin/PhoneCaseConfigPanel.tsx` — تحديث بطاقات حالة التكامل والجاهزية لتعكس اكتمال CASE-02..CASE-04.
7. `src/components/admin/PhoneCaseMaskEditor.tsx` — إزالة نصوص الانتظار القديمة وتحديث عنوان حالة القالب.
8. `src/app/(admin)/orders/[id]/page.tsx` — تحديث شارة حالة الإنتاج إلى `"جاهز للتصدير (2D Sublimation 4C.1)"`.
9. `src/lib/phoneCaseProduction.test.ts` و`src/lib/phoneCaseAdmin.test.ts` و`src/lib/phoneCaseGeometry.test.ts` — اختبارات التحقق من `rawAssets` و`SHA-256` و`physicalCertification: "UNVERIFIED"` و`storePublishReady`.

---

## 8. نتائج الاختبارات وTypeScript وBuild والفحص الحي للقراءة فقط

تم تشغيل جميع الفحوصات التالية بعد التعديلات البرمجية الأخيرة وثبت نجاحها الكامل:

1. **فحص واختبارات لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):**
   - `npx tsc --noEmit` → **نجاح (Exit Code 0)**.
   - اختبارات `tsx --test` للملفات الستة (`phoneCaseProduction.test.ts`, `phoneCaseAdmin.test.ts`, `phoneCaseCatalog.test.ts`, `phoneCaseGeometry.test.ts`, `printAreaEditor.test.ts`, `uploadDiagnostics.test.ts`) → **23/23 اختباراً ناجحاً (`fail 0`, `skipped 0`, Exit Code 0)**.
   - `npm run build` (`next build` Next.js 16.3.0 Turbopack) → **نجاح (Exit Code 0، توليد 25/25 صفحة ومسارات API بدون أخطاء)**.

2. **فحص واختبارات المتجر (`D:\kenditasarl`):**
   - `npm run check:canvas` (فحص AST + JSX + `tsc --noEmit`) → **نجاح (Exit Code 0)**.
   - اختبارات المجموعات الثماني (`phoneCaseCheckout.test.ts`, `phoneCaseStudio.test.ts`, `hat02CartValidation.test.ts`, `hat02Integration.test.ts`, `pricing.test.ts`, `studioFaceIsolation.test.ts`, `coordinateMapping.test.ts`, `crossProjectIntegration.test.ts`) → **نجاح كامل (Exit Code 0)**.
   - `npm run build` (`next build` Next.js 14.2.5) → **نجاح (Exit Code 0، توليد 15/15 صفحة ومسارات API بدون أخطاء)**.

3. **الفحص الحي للقراءة فقط على Firebase (`kanditasarl`):**
   - تم تنفيذ `live_case05_readiness.ts` قراءة فقط على المنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c`:
     - `is_active: false`
     - `base_price: 199`
     - `variantCount: 1`
     - `adminConfigured: true`
     - `studioContractReady: true`
     - `productionReleaseReady: true`
     - `storePublishReady: true`
     - `blockingIssues: []`

---

## 9. خطوات تنفيذ الطلب التجريبي لصاحب المشروع (12 خطوة)

1. شغّل الخادمين محلياً إذا لم يكونا قيد التشغيل: المتجر على `http://localhost:3000` ولوحة الإدارة على `http://localhost:3001`.
2. سجّل الدخول بحساب الأدمن في لوحة الإدارة وعلى المتجر في نفس المتصفح (لتحقق صلاحية `admins/{uid}`).
3. من لوحة الإدارة، افتح تعديل المنتج `c593db2e-c7db-4f72-8b99-7811b0e0a11c` (`Apple iPhone 16 Pro — Black`).
4. تأكد من ظهور البوابات الأربع خضراء مع بقاء المفتاح `is_active` مغلقاً (`false`) إذا أردت اختباره دون ظهور للجمهور.
5. اضغط زر **"فتح اختبار الشراء للأدمن (دون نشر)"** في أعلى صفحة تعديل المنتج.
6. في صفحة المتجر المفتوحة، تحقق من ظهور شريط وضع اختبار الأدمن، وصور `Ready`/`Blank` للموديل واللون، والسعر، وغياب مقاسات الملابس.
7. اضغط **"صمم بنفسك"** لفتح `Design Studio`، ثم أضف صورة ونصاً ومكّنهما داخل منطقة الطباعة مع التحقق بصرياً من قص الكاميرا والحواف في المعاينة.
8. احفظ التصميم واضغط **"أضف إلى السلة"** من داخل `Design Studio`، وتأكد من نجاح الإضافة وعدم ظهور خطأ حظر المسودة.
9. انتقل إلى **السلة** ثم صفحة **الدفع (Checkout)** وأكمل خطوات الطلب التجريبي حتى تأكيد الطلب واستلام رقم الطلب.
10. افتح الطلب المنشأ حديثاً داخل لوحة الإدارة (`/orders/[id]`) وتأكد من ظهور شارة **`جاهز للتصدير (2D Sublimation 4C.1)`** ووسم اختبار الأدمن.
11. حمّل ملف الإنتاج `PNG` (`886 × 1904 px @ 300 DPI`) وأرشيف الإنتاج `ZIP` وافحص مطابقة القص والشفافية ووجود `raw-assets/` و`production-info.json`.
12. نفّذ الطباعة الفيزيائية التجريبية (التحويل الحراري على كفر iPhone 16 Pro الفعلي)، وبمجرد مطابقتها للعين المعتمدة، فعّل خيار **`is_active: true`** واحفظ المنتج للإطلاق الرسمي للعملاء.

---

## 10. العوائق الفعلية المتبقية

- **لا توجد أي عوائق برمجية أو تقنية متبقية** في لوحة الإدارة أو المتجر أو العقود المشتركة أو محرك الإنتاج `4C.1` أو فحص `TypeScript` أو `npm run build`.
- الخطوة الوحيدة المتبقية خارج الكود هي قيام صاحب المشروع بتنفيذ الطلب التجريبي خطوة بخطوة وإجراء الاختبار الحراري الفيزيائي الفعلي قبل تشغيل `is_active: true`.

---

## 11. التمييز الصريح بين الاعتماد الرقمي والاعتماد الفيزيائي

| نوع الاعتماد | الحالة الحالية | ما يعنيه فعلياً |
|---|---|---|
| **الاعتماد الرقمي البرمجي (`Digital Readiness`)** | **مكتمل (`READY`)** | جميع بوابات Admin (`adminConfigured`, `studioContractReady`, `productionReleaseReady`, `storePublishReady`) صالحة، مسار `Design Studio → Cart → Checkout → Order → 4C.1 PNG/ZIP` مختبر ومبني بنجاح دون أخطاء، وأدوات `SHA-256` ولقطة الإنتاج غير القابلة للتعديل تعمل بالكامل. |
| **الاعتماد الفيزيائي (`physicalCertification`)** | **غير مُعتمد بعد (`UNVERIFIED`)** | يظل مسجلاً كـ `"UNVERIFIED"` داخل مخرجات الإنتاج وتظل حالة المنتج في المتجر `is_active: false` إلى أن يُجري صاحب المشروع الطباعة الحرارية الفعلية على الكفر ويعتمد تطابق فتحة الكاميرا والأطراف بالعين والقياس الفيزيائي، ثم يفعّل المنتج يدوياً للجمهور. |
