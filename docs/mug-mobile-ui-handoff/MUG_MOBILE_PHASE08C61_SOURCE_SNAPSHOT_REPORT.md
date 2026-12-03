# Kendin Tasarla — Phase 08C.6.1: Reproducible RC1 Source Snapshot & Recovery Verification Report

> **وثيقة التحقق من النسخة المصدرية المستقلة القابلة للاستعادة واختبار سلامة الأرشيف (RC1 Source Snapshot)**  
> **تاريخ الاعتماد والتنفيذ:** 21 نوفمبر 2026 (تحديث التدقيق والتسوية: Phase 08C.6.1A)  
> **حالة النسخة:** `REPRODUCIBLE_SOURCE_SNAPSHOT_VERIFIED`  
> **موقع النسخ الاحتياطية المعتمد:** `D:\kenditasarl-rc1-backups\RC1_2026-11-21\`  
> **موقع اختبار الاستعادة المعزول:** `D:\kenditasarl-rc1-backups\recovery-verification\`  
> **بيئة الإنتاج:** `kanditasarl` — **محمية ومغلقة ومحظورة تماماً (`STRICTLY_BLOCKED`)**  

---

## 1. ملخص تنفيذي (Executive Summary)

تم بنجاح تام إنجاز متطلبات المرحلة **Phase 08C.6.1** والمرحلة التكميلية **Phase 08C.6.1A** بنقل النسخة المرجعية الحالية لمحرر الأكواب (`Mobile Mug Design Studio`) من مجرد تجميد موثق في مساحة العمل (`DOCUMENTED_FREEZE`) إلى **نسخة مصدرية فيزيائية مستقلة قابلة للاستعادة وإعادة الإنتاج والتحقق التام (`REPRODUCIBLE_SOURCE_SNAPSHOT: PASS`)**، وذلك دون تعديل كود المشروع ودون إجراء أي `git commit` أو `git push` امتثالاً للقواعد الصارمة.

تم عزل مشروعي المتجر (`Store`) ولوحة الإدارة (`Admin`) في أرشيفين مستقلين تماماً، وإجراء فحص أمني دقيق منع تسريب أي أسرار، والتحقق البيكسلي والتشفيري من مطابقة كافة الملفات المستخرجة بنسبة 100% مع البصمات المرجعية، واجتياز اختبار التجميع البرمجي (`tsc --noEmit`) واختبار البناء الكامل الصارم (`next build`) بصفر أخطاء في كلا المشروعين في بيئة معزولة تماماً دون أي اتصال ببيئة الإنتاج.

---

## 2. جدول القرارات الرسمية للمرحلة (Formal Gate Decisions)

| البوابة / القرار | الحالة المعتمدة | السند الفني والدليل الميداني |
| :--- | :---: | :--- |
| **`STORE_SOURCE_BACKUP`** | **`PASS`** | أرشفة 753 ملفاً تمثل كامل كود ومكونات المتجر ومحرر الأكواب بحجم 59,899,901 بايت (~57.12 MB). |
| **`ADMIN_SOURCE_BACKUP`** | **`PASS`** | أرشفة 129 ملفاً تمثل كامل لوحة الإدارة ومحرك الرندرة الصناعي بحجم 1,544,825 بايت (~1.47 MB). |
| **`FILE_HASH_INTEGRITY`** | **`PASS`** | مطابقة تشفيرية بنسبة 100% لبصمات SHA-256 لكافة الملفات المستخرجة (882/882 ملفاً دون أي خطأ). |
| **`SECRET_EXCLUSION`** | **`PASS`** | اجتياز الفحص الأمني الاستباقي لكافة الملفات، واستبعاد تام لملفات `.env*` والمفاتيح والتوكنات. |
| **`CLEAN_RESTORE_VERIFICATION`** | **`PASS`** | استخراج الأرشيفين في مجلد معزول، واجتياز فحص المكونات الحرجة، ونجاح `tsc --noEmit` بصفر أخطاء. |
| **`CLEAN_BUILD_VERIFICATION`** | **`PASS`** | تشغيل وبناء الإنتاج الكامل (`next build`) بنجاح تام للمتجر (17/17 صفحة) ولوحة الإدارة (23/23 صفحة) بصفر أخطاء وبمعزل تام عن الإنتاج. |
| **`REPRODUCIBLE_SOURCE_SNAPSHOT`** | **`PASS`** | **ترقية الحالة من BLOCKED إلى PASS** لتوفر لقطة مصدرية مستقلة قابلة للبناء والإنتاج في أي بيئة نظيفة. |
| **`STAGING_EXECUTION`** | **`NOT_STARTED`** | **لم يتم البدء في تنفيذ بيئة Staging** التزاماً بضوابط المرحلة. |
| **`PRODUCTION_DEPLOYMENT_APPROVED`** | **`BLOCKED`** | **ممنوع النشر إلى الإنتاج منعاً باتاً** حتى استكمال الفحص الميداني في Staging والطباعة الفعلية. |

---

## 3. مسارات النسخ الاحتياطية وبصمات الأرشيف (Backup Archives & Hash Manifest)

تم إنشاء مجلد النسخ الاحتياطية خارج مستودعي المشروع في مسار مستقل ونظيف:
`D:\kenditasarl-rc1-backups\RC1_2026-11-21\`

```mermaid
graph TD
    BackupRoot["D:\kenditasarl-rc1-backups\RC1_2026-11-21\"]
    
    BackupRoot --> StoreZip["store-rc1-source.zip\n(59,899,901 Bytes | 753 ملفاً)\nSHA-256: c32206a7bb3e67f3..."]
    BackupRoot --> AdminZip["admin-rc1-source.zip\n(1,544,825 Bytes | 129 ملفاً)\nSHA-256: 09aef7c3b43c2867..."]
    BackupRoot --> ManifestJSON["MUG_MOBILE_RC1_REPRODUCIBLE_SNAPSHOT_MANIFEST.json\n(244 KB | جرد شامل للبصمات والأحجام)"]
```

### 3.1 بيانات الأرشيفات الرقمية الرسمية المقاسة فعلياً من نظام الملفات
| الحقل الهندسي | أرشيف المتجر (`Store RC1`) | أرشيف لوحة الإدارة (`Admin RC1`) |
| :--- | :--- | :--- |
| **المسار الكامل للأرشيف** | `D:\kenditasarl-rc1-backups\RC1_2026-11-21\store-rc1-source.zip` | `D:\kenditasarl-rc1-backups\RC1_2026-11-21\admin-rc1-source.zip` |
| **حجم الملف المقاس فعلياً (Bytes)** | **`59,899,901` بايت** (~57.12 MB) | **`1,544,825` بايت** (~1.47 MB) |
| **بصمة SHA-256 للأرشيف** | `c32206a7bb3e67f3bc26291738524066fba015eb7be3954e090037fc87d55aeb` | `09aef7c3b43c28671b540bcd2ee49d4b51708694803d8bc5c7418bc54b881009` |
| **إجمالي الملفات المؤرشفة** | **753 ملفاً** | **129 ملفاً** |
| **الملفات المتتبعة في Git** | 283 ملفاً | 124 ملفاً |
| **الملفات غير المتتبعة المضمنة** | 470 ملفاً (مكونات الهاتف، الأصول، التوثيق) | 5 ملفات (الملصقات، Mock Storage) |
| **Git Commit HEAD المرجعي** | `f5638922957d2ce847f0e597fed4101392933373` | `ccc56e2b23b800846d9151006cd4d124874422f0` |
| **بصمة Lockfile (SHA-256)** | `ac23b727096ccb1cb28d7dda566545301754f2c86b20f995326f05cddfd39848` | `f189d329f6e5d6709de90286da796e903fb33a1325126d86cd819b0a4081908f` |
| **إصدار Next.js المثبت** | `14.2.5` | `16.3.0` |
| **إصدار React المثبت** | `18.3.1` | `19.2.8` |
| **إصدار Fabric.js المثبت** | `5.3.0` | *غير مستخدم في لوحة الإدارة* |
| **إصدار Node.js المعياري** | `v24.20.0` | `v24.20.0` |

---

## 4. إثبات تضمين المكونات الحرجة والملفات غير المحفوظة في Git

تم التحقق من إدراج كافة الملفات المعدلة وغير المتتبعة الضرورية لتشغيل وتصنيع أكواب الشرب:

### 4.1 مكونات محرر الأكواب للهواتف (Mobile Mug Components)
- `src/components/editor/FabricCanvas.tsx` (محرك Canvas الموحد وضبط الإيماءات اللمسية للشاشات <1024px)
- `src/components/editor/Mug3DPreviewModal.tsx` و `src/components/editor/Mug3DStage.tsx` (محرك المعاينة 3D الأسطواني)
- `src/components/editor/MobileMugStudioHeader.tsx` (ترويسة الهاتف المخصصة)
- `src/components/editor/MobileMugActionDeck.tsx` (شريط التحكم العائم بالكائنات)
- `src/components/editor/MobileMugBottomControls.tsx` (شريط التبويبات السفلي الثابت)
- `src/components/editor/MobileMugTextDrawer.tsx` (درج الخطوط والنصوص)
- `src/components/editor/MobileMugGraphicsDrawer.tsx` (درج الملصقات المجانية والمدفوعة)
- `src/components/editor/MobileMugUploadDrawer.tsx` (درج رفع الصور الشخصية وضغطها)
- `src/components/editor/MobileMugLayersDrawer.tsx` (درج إدارة الطبقات والترتيب البصري)
- `src/components/editor/MobileMugPlacementDrawer.tsx` (درج تبديل مناطق الطباعة `Ön Yüz`, `Arka Yüz`, `360° Çepeçevre`)
- `src/components/editor/AssetPreviewImage.tsx` (معاينة الأصول)
- `src/app/[locale]/design-studio/[[...productId]]/layout.tsx` (تخطيط صفحة المحرر)

### 4.2 خدمات الخادم والمحاكاة والإنتاج الصناعي
- `src/lib/server/checkout.ts` (التسعير الصارم بالخادم، مطابقة 170 ₺ للمنتج، ونظام COD)
- `src/lib/server/checkoutArt.ts` (معالجة الأصول وإيصالات الرفع)
- `src/lib/server/mockStorage.ts` و `src/app/api/mock-storage/[...path]/route.ts` (بيئة المحاكاة المحلية المعزولة للتخزين)
- `kenditasarl-admin/src/lib/production-renderer.ts` (محرك الرندرة 300 DPI وإنتاج ملفات الطباعة الخالية من التشوه)
- `kenditasarl-admin/src/lib/production-job.ts` (إدارة مهام الإنتاج وحزم ZIP)
- `kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx` (لوحة تفاصيل الطلب واعتماد الطباعة)
- `kenditasarl-admin/next.config.ts` (ملف إعدادات Next.js 16 للوحة الإدارة)

### 4.3 الأصول الرسومية وقواميس الترجمة
- `public/images/stickers/vip-crown.png` (ملصق التاج الملكي المدفوع +25 ₺)
- `public/images/stickers/sticker-coffee.png` (ملصق كوب القهوة المجاني)
- `public/images/stickers/multicolor-art.png` (عنصر الرسم التجريبي)
- `messages/{ar,tr,en}.json` (قواميس الترجمة الثلاثية المتطابقة بنسبة 100%)

---

## 5. التدقيق الأمني وفحص ملفات العينات المضغوطة (Security & Samples Audit)

1. **فحص خلو الكود من الأسرار:**
   - مسح آلي لكافة الملفات الـ 882 عبر ماسحات المفاتيح الخاصة وحسابات الخدمة والتوكنات: **صفر أسرار (Zero Secrets Detected)**.
   - استبعاد تام لكافة ملفات البيئة (`.env*`).
2. **تدقيق عينات ZIP المضمنة في `docs/production/phase4b/samples/`:**
   - تم فحص الملفات الأربعة المضمنة (`handle.zip`, `mug-mirror.zip`, `mug.zip`, `shirt-proof.zip`):
     - **الحالة في Git:** ملفات متتبعة رسمياً في المستودع (`git tracked`).
     - **المحتوى الداخلي:** قوالب فحص تصنيع اصطناعية (`"orderId": "synthetic-order"`, `"productId": "synthetic"`) مع صور PNG للأبعاد الطباعية.
     - **نتيجة التدقيق:** خلو تام من أي بيانات عملاء حقيقية أو أسرار أو معلومات حساسة.
3. **أمان تكوينات Firebase (`.firebaserc` و `firebase.json`):**
   - وجود ملف `.firebaserc` (الذي يشير إلى المشروع الافتراضي `kanditasarl`) هو تكوين مصدري مشروع، ولكن:
     - **يُحظر منعاً باتاً تشغيل `firebase deploy`** أو أي اتصال بهذا المشروع أثناء الاستعادة أو الاختبار أو البناء.
     - عمليات البناء والاستعادة تمت بمعزل تام دون أي استدعاء لخدمات Firebase الإنتاجية.

---

## 6. نتائج فك الضغط واختبار البناء الكامل (Clean Restore & Full Build Verification)

تم استخراج الأرشيفين في مسار التحقق المستقل:  
`D:\kenditasarl-rc1-backups\recovery-verification\store`  
`D:\kenditasarl-rc1-backups\recovery-verification\admin`

```mermaid
flowchart TD
    Extract["استخراج الأرشيفين في recovery-verification"] --> CountCheck["فحص تطابق عدد الملفات (753 Store + 129 Admin)"]
    CountCheck --> HashCheck["مقارنة بصمة SHA-256 لكل ملف مستخرج مع Manifest (882/882 متطابقة)"]
    HashCheck --> CompCheck["التحقق من المكونات الحرجة (25 Store + 12 Admin)"]
    CompCheck --> SecCheck["فحص خلو الجذور من أسرار .env"]
    SecCheck --> TSCheck["فحص التجميع البرمجي tsc --noEmit (صفر أخطاء)"]
    TSCheck --> FullBuild["اختبار البناء الكامل next build (Store 17/17 + Admin 23/23 صفحة)"]
    FullBuild --> Approved["اعتماد النسخة المستقلة بنجاح 100%"]
```

### 6.1 مصفوفة الفحص الشامل للاستعادة والبناء
- **تطابق بصمات ملفات المتجر:** `753 / 753` ملفاً متطابقة بنسبة 100% مع البصمة المسجلة (`Mismatches: 0`).
- **تطابق بصمات ملفات الإدارة:** `129 / 129` ملفاً متطابقة بنسبة 100% مع البصمة المسجلة (`Mismatches: 0`).
- **فحص الأنواع البرمجية (`tsc --noEmit`):** اجتياز تام بصفر أخطاء في المتجر ولوحة الإدارة.
- **اختبار البناء الكامل المستقل (`Full Production Build`):**
  - **متجر العميل (Store - Next.js 14.2.5):**
    - تم تشغيل `next build` في مجلد الاستعادة المعزول.
    - النتيجة: `✓ Compiled successfully` و `✓ Generating static pages (17/17)` بصفر أخطاء، بما في ذلك مسارات المحرر السحابي والسلة وإتمام الطلب.
  - **لوحة الإدارة (Admin - Next.js 16.3.0):**
    - تم تشغيل `next build --webpack` في مجلد الاستعادة المعزول.
    - النتيجة: `✓ Compiled successfully in 10.5s` و `✓ Generating static pages (23/23)` بصفر أخطاء، بما في ذلك مسارات إدارة الطلبات والرندرة والتصاميم.

---

## 7. بيان استبعاد الملفات وتصحيح التوثيق

| النمط المستثنى | السبب الهندسي للاستثناء |
| :--- | :--- |
| **`kenditasarl-admin/` (داخل المتجر)** | مستودع مستقل تماماً، تمت أرشفته في أرشيفه الخاص `admin-rc1-source.zip` لمنع التكرار أو التداخل. |
| **`node_modules/`** | حزم خارجية قابلة لإعادة التثبيت بدقة 100% عبر `package-lock.json` المسجل ببصمته التشفيرية. |
| **`.next/`** | مخرجات بناء سابقة ومجلدات كاش مؤقتة تم تنظيفها واستبعادها بالكامل. |
| **`.git/`** | سجل النسخ الداخلي، تم استبعاده لضمان إنتاج أرشيف كودي نظيف ومستقل. |
| **`.env*` (`.env.local`, `.env.staging`, etc.)** | أسرار وبيئات محلية يُحظر أرشفة أي منها حماية للأمان ومنع تسريب بيانات الاعتماد. |
| **`.mock_storage/`** | ملفات صور اختبارية عابرة تم توليدها أثناء المحاكاة في Emulator. |
| **`*.log`, `*.tmp`** | ملفات سجلات تشغيل ومؤقتات غير مصدرية. |
| **ملفات ZIP غير المتتبعة** | استبعاد الأرشيفات الاختبارية غير المتتبعة في Git، مع الإبقاء على ملفات العينات المصدرية المتتبعة في `docs/production/phase4b/samples/`. |

---

## 8. دليل استعادة وتشغيل المشروع في بيئة جديدة (Non-Destructive Restoration Guide)

لاستعادة وتشغيل النسخة المرجعية `RC1` على أي جهاز جديد أو بيئة نظيفة دون التأثير على المشاريع الحالية:

### 8.1 استعادة متجر العميل (Storefront)
```bash
# 1. إنشاء مجلد نظيف للمتجر
mkdir C:\projects\kenditasarl-restored
cd C:\projects\kenditasarl-restored

# 2. استخراج الأرشيف
tar -xf "D:\kenditasarl-rc1-backups\RC1_2026-11-21\store-rc1-source.zip" -C .

# 3. تثبيت التبعيات المطابقة تماماً للبصمة المعتمدة
npm ci

# 4. بناء المشروع للإنتاج للتأكد من السلامة التامة
npm run build

# 5. تشغيل بيئة التطوير المعزولة
node scripts/dev-isolated.mjs start
```

### 8.2 استعادة لوحة الإدارة (Admin Panel)
```bash
# 1. إنشاء مجلد نظيف للوحة الإدارة
mkdir C:\projects\kenditasarl-admin-restored
cd C:\projects\kenditasarl-admin-restored

# 2. استخراج الأرشيف
tar -xf "D:\kenditasarl-rc1-backups\RC1_2026-11-21\admin-rc1-source.zip" -C .

# 3. تثبيت التبعيات المطابقة للبصمة
npm ci

# 4. بناء لوحة الإدارة
npm run build

# 5. تشغيل لوحة الإدارة
npm run dev
```

---

## 9. الخلاصة والاعتماد (Conclusion & Verification Sign-Off)

تم اعتماد النسخة المرجعية RC1 رسمياً بعد تسوية كافة التناقضات وتأكيد سلامة البناء:
- **`REPRODUCIBLE_SOURCE_SNAPSHOT: PASS`**
- **`CLEAN_BUILD_VERIFICATION: PASS`**

النسخة الآن مؤمنة بالكامل تشفيرياً وفيزيائياً داخل:  
`D:\kenditasarl-rc1-backups\RC1_2026-11-21\`  
وقابلة للاسترجاع والبناء في أي لحظة وبشكل مستقل تماماً عن مستودع Git الأصلي.

تظل بوابة النشر إلى الإنتاج:  
**`PRODUCTION_DEPLOYMENT_APPROVED = BLOCKED`**  
امتثالاً لضوابط السلامة وحظر الإنتاج حتى استكمال مرحلة Staging والفحص الطباعي الفعلي.
