# KENDIN TASARLA — CASE-01D: Cloudinary Upload HTTP 503 Hotfix Report

> **Project Scope:** Admin ONLY (`D:\kenditasarl\kenditasarl-admin`)
> **Target Environment:** Real Firebase (`kanditasarl`) + Real Cloudinary (`rzrq1go8`)
> **Status:** Root Causes Diagnosed, Code Fixes & Diagnostics Verified (TypeScript, 18/18 Admin Unit Tests, `next build`, Store Regression Checks)

---

## 1. ملخص تشخيص السبب الجذري (Root Cause Analysis)

تم تتبع مسار الرفع الفعلي بالكامل عبر:
- `src/lib/cloudinary-upload.ts` (`uploadToCloudinary` و`resolveUploadErrorMessage`)
- `src/app/api/upload/route.ts` (`POST`)
- `src/lib/server/imageUpload.ts` (`handleUpload` و`errorResponse`)
- `src/lib/server/activeCloudAccount.ts` (`resolveActiveAccount`)
- `src/lib/server/cloudinaryServer.ts` (`authorize` و`sendImage`)
- `next.config.ts` وملف التجميع الفعلي لـ Turbopack (`.next/dev/server/app/api/upload/route.js`)

وكشف الفحص التفاعلي للبيئة والكود عن تداخل **سببان جذريان** وراء ظهور الرسالة `"خدمة التخزين (Cloudinary) غير مهيأة أو غير متاحة مؤقتاً (HTTP 503)."` لجميع عمليات رفع صور كفرات الهواتف (`Brand Logo`, `Model Reference Image`, `Ready Image`, `Blank Image`):

1. **ابتلاع أخطاء Cloudinary الحقيقية وتحويلها قسرياً إلى HTTP 503 (Masking Upstream Errors as 503):**
   - في `src/lib/server/cloudinaryServer.ts` (الدالة `sendImage`)، كان أي خطأ عائد من `cloudinary.uploader.upload_stream` (مثل `403` أو `401` أو `400` أو `420/429` أو أخطاء الشبكة) يُستبدل بـ `reject(new Error("upload_failed"))` بدون تسجيل أو نقل كود الحالة الفعلي.
   - في `src/lib/server/imageUpload.ts` (الدالة `errorResponse`)، كان أي خطأ غير `InvalidUpload` يُحوَّل مباشرةً إلى **HTTP 503** بدون أي تسجيل خادمي (`console.error`).
   - كما كانت `handleUpload` تحوّل حالة `authorize() === 503` (فشل بيانات اعتماد Firebase Admin) إلى `InvalidUpload(503, "invalid_upload")`.
   - وفي العميل `src/lib/cloudinary-upload.ts` (`resolveUploadErrorMessage`)، كان أي `status === 503` يُترجم تلقائياً إلى `"خدمة التخزين (Cloudinary) غير مهيأة أو غير متاحة مؤقتاً (HTTP 503)."` بغض النظر عن `reason`.

2. **تقييد صلاحيات مفتاح Cloudinary النشط بمجلدات قديمة فقط (`Media Library User` Scope):**
   - الحساب النشط الوحيد في Firestore (`settings/storage/cloudinary/1ohzfCHUsE7HzWXffvTm`, سحابة `rzrq1go8`) يطابق `.env.local` ويستخدم المفتاح المقنّع `958***235` (`kenditasarla-server-2026`).
   - فحص `cloudinary.api.ping(account)` يعيد `HTTP 200 ok`، وفحص التوقيع الجاف عبر `POST /v1_1/rzrq1go8/image/upload` للمجلدات الأربعة يعيد `400 Missing required parameter - file`، بينما فحص `cloudinary.api.usage(account)` أعاد **`HTTP 403: Request forbidden due to missing permissions (actions=["read"])`**.
   - ووفقاً لتقرير الصلاحيات السابق `CLOUDINARY_FOLDER_PERMISSIONS_FINAL_RESULT.md`، يحمل المفتاح `958***235` دور `Media Library User` ومُنح صلاحية `Contributor` صراحةً فقط للمجلدات الأربعة السابقة (`kenditasarl_products`, `products/gallery`, `stickers`, `prints`) *"ولا يملك وصولاً لأي مجلدات أخرى غير المجلدات الأربعة المصرح بها"*.
   - وبما أن ميزة كفرات الهواتف ترفع إلى مجلدات جديدة (`products/phone_catalog`, `products/phone_cases`, `products/phone_masks`) لم تحصل على دعوة `Contributor` لهذا المفتاح المقيد، فإن رفض Cloudinary (`401`/`403`) كان يُبتلع داخل `sendImage` ويُعرض للمستخدم كـ `HTTP 503`.

3. **ملاحظة حزمة Next.js / Turbopack (`next.config.ts`):**
   - لم يكن `next.config.ts` في Admin يعلن `serverExternalPackages: ["cloudinary", "sharp"]`، مما دفع Turbopack إلى تجميع مكتبة `cloudinary` داخل `.next/dev/server/chunks/node_modules_cloudinary_*.js` وإعادة كتابة مسار `package.json` الداخلي إلى مسار افتراضي `/ROOT/node_modules/cloudinary/...`.

---

## 2. حالة البيئة الفعلية المفحوصة (بدون أي طباعة للأسرار)

- **Firebase Project ID:** `kanditasarl`
- **بيانات اعتماد الخادم:** `GOOGLE_APPLICATION_CREDENTIALS=D:\firebase-admin.json` (الملف موجود)، `serverAuth().listUsers(1)` و`serverDb().collection("admins")` يعملان بنجاح.
- **حالة Firestore `settings/storage/cloudinary`:** وثيقة نشطة واحدة (`1ohzfCHUsE7HzWXffvTm`) مطابقة تماماً لقيم `.env.local` (`cloud_name: rzrq1go8`, المفتاح المقنّع `958***235`, `is_active: true`).
- **حالة محاكي التخزين:** معطل (`MOCK_CLOUDINARY` و`MOCK_STORAGE` غير مفعّلين).
- **فحص الشبكة والاتصال غير التدميري مع Cloudinary:**
  - `cloudinary.api.ping` -> `HTTP 200 ok`.
  - `cloudinary.api.usage` -> `HTTP 403 Request forbidden due to missing permissions (actions=["read"])`.
  - طلب `POST` موقّع بدون ملف على المجلدات (`products/gallery`, `products/phone_catalog`, `products/phone_cases`, `products/phone_masks`) -> `HTTP 400 Missing required parameter - file` (تأكيد صحة التوقيع والوصول لنقطة الرفع).
- **ملاحظة حول السيرفر الحي على المنفذ 3001:** العملية العاملة حالياً `PID=3676` (منبثقة من `PID=14788`) بدأت في `19:03:34` **قبل** تعديل `next.config.ts` والملفات الخادمية في CASE-01D؛ لذا يلزم إعادة تشغيل `next dev -p 3001` لتفعيل `serverExternalPackages` والتشخيص الجديد.

---

## 3. الملفات المعدلة والمضافة في Admin

1. **[next.config.ts](file:///D:/kenditasarl/kenditasarl-admin/next.config.ts)**
   - إضافة `serverExternalPackages: ["cloudinary", "sharp"]` لمنع Turbopack من إعادة تجميع حزمة `cloudinary` الأصلية وحزمة `sharp` الثنائية، وقد تأكدت إزالة chunk تجميع `cloudinary` من مخرجات `next build` (`.next/server/app/api/upload/route.js`).
2. **[cloudinaryServer.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/cloudinaryServer.ts)**
   - إضافة الفئة الآمنة `UploadServiceError` والدالة المصنّفة `classifyCloudinaryError(error, folder)` لتصنيف أخطاء Cloudinary وStream والشبكة بدقة (`cloudinary_permission_denied`، `cloudinary_auth_failed`، `cloudinary_quota_exceeded`، `cloudinary_bad_request`، `cloudinary_timeout`، `cloudinary_network_error`، `cloudinary_upstream_unavailable`).
   - تحسين `sendImage` بتنظيف مسافات الحقول (`trim`)، وإرفاق `stream.on("error", fail)` مع حارس `settled` لمنع التسرب أو الانهيار الصامت، وتسجيل تشخيص خادمي آمن (`console.error`) يقتصر على `folder`, `cloudName`, `reason`, `upstreamStatus`, `code`, `message` دون أي تسريب للمفاتيح أو التوكنات أو `request_options`.
3. **[activeCloudAccount.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/activeCloudAccount.ts)**
   - تغليف استعلامات Firestore بحماية واضحة ترمي `UploadServiceError(503, "storage_account_access_failed", ...)` عند فشل قراءة `settings/storage/cloudinary` من Firestore، مع إبقاء أسباب `ambiguous_storage` و`no_active_cloudinary_account` و`storage_unconfigured` واضحة ومفصولة.
4. **[imageUpload.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/server/imageUpload.ts)**
   - عند عودة `authorize() === 503` في `handleUpload`، يُرجع الخادم الآن `reason: "firebase_admin_unconfigured"` بدلاً من `"invalid_upload"`.
   - تحديث `errorResponse` ليميز بدقة بين `InvalidUpload` و`UploadServiceError` و`KNOWN_CONFIG_REASONS` مع تسجيل تشخيصي خادمي آمن (`console.error`) وإعادة `{ error: "upload_failed", reason, upstreamStatus? }` برمز الحالة المناسب (`502` لأخطاء صلاحيات ومصادقة Cloudinary، `400` لرفض الصيغة، `503` لأخطاء التهيئة/الشبكة/Firebase).
   - الإبقاء على `ADMIN_ALLOWED_UPLOAD_FOLDERS` شاملةً `products/phone_catalog` و`products/phone_cases` و`products/phone_masks` دون تغيير.
5. **[cloudinary-upload.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/cloudinary-upload.ts)**
   - تصدير `resolveUploadErrorMessage(status, reason)` وتوسيعها لعرض رسائل عربية واضحة ومحددة لكل سبب (`cloudinary_permission_denied`, `cloudinary_auth_failed`, `cloudinary_quota_exceeded`, `cloudinary_bad_request`, `cloudinary_timeout` / `cloudinary_network_error`, `firebase_admin_unconfigured` / `storage_account_access_failed`, `no_active_cloudinary_account`, `ambiguous_storage`, `storage_unconfigured`).
6. **[uploadDiagnostics.test.ts](file:///D:/kenditasarl/kenditasarl-admin/src/lib/uploadDiagnostics.test.ts)** *(ملف اختبارات جديد)*
   - تغطية كاملة لتصنيف أخطاء Cloudinary وفصل أخطاء `Firebase Admin` و`activeAccount` والرسائل العربية في الواجهة.

---

## 4. نتائج التحقق والاختبارات المنفذة بعد آخر تعديل

| الفحص | الأمر المنفذ | النتيجة |
|---|---|---|
| Admin TypeScript | `npx tsc --noEmit` (في `kenditasarl-admin`) | **PASS** (0 أخطاء) |
| Admin Unit Tests (CASE-01D + 01C + 01B + 01 + PrintArea) | `npx tsx --test src/lib/uploadDiagnostics.test.ts src/lib/phoneCaseAdmin.test.ts src/lib/phoneCaseGeometry.test.ts src/lib/phoneCaseCatalog.test.ts src/lib/printAreaEditor.test.ts` | **PASS** (`18/18 passed, 0 failed`) |
| Admin Production Build | `npm run build` (في `kenditasarl-admin`) | **PASS** (تجميع وبناء 25/25 مساراً بنجاح) |
| Store Canvas & TypeScript Guard | `npm run check:canvas` (في `D:\kenditasarl`) | **PASS** (0 أخطاء AST/JSX/TS) |
| Store Regression Tests | `npx tsx --test src/lib/hat02CartValidation.test.ts src/lib/hat02Integration.test.ts src/lib/studioFaceIsolation.test.ts src/lib/crossProjectIntegration.test.ts` | **PASS** (جميع الحزم مجتازة، مع نجاح 15 تركيبة قبعات و22 اختبار تكامل و6 اختبارات عزل أوجه) |

---

## 5. الخطوة التشغيلية المتبقية للتحقق الحي في المتصفح

1. **إعادة تشغيل خادم Admin (`http://localhost:3001`):** لإيقاف العملية القديمة (`PID=3676`) وتفعيل `next.config.ts` (`serverExternalPackages`) وطبقة التشخيص الجديدة.
2. **في حال ظهور رسالة `cloudinary_permission_denied` بعد إعادة التشغيل عند الرفع إلى `products/phone_catalog` أو `products/phone_cases`:**
   - أدخل إلى **Cloudinary Console -> Settings -> Access Keys** للمفتاح `kenditasarla-server-2026` (`958***235`).
   - إما قم بترقية دور المفتاح من `Media Library User` إلى **`Technical Admin`**، أو امنح المفتاح صلاحية **`Contributor`** للمجلدات الثلاثة الجديدة (`products/phone_catalog`, `products/phone_cases`, `products/phone_masks`).
   - بعدها قم باختبار رفع فعلي في المتصفح لـ: Brand Logo، Model Reference Image، Ready Image، وBlank Image.
