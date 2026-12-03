# KENDIN TASARLA — CASE-07: تقرير الترحيل التجريبي (Dry-Run) وخطة النسخ الاحتياطي الآمن

> **تنبيه تشغيلي:** تم تنفيذ خطوتي `--inspect` و `--dry-run` فقط في وضع **القراءة فقط (0 Writes)**. **لم يتم تشغيل `--apply`** على قاعدة البيانات الحية، ولم تتغير أي أسعار أو مخزون أو معايرة أو حالة نشر.

---

## 1. أداة الترحيل القابل لإعادة التشغيل (Idempotent Migration Script)

- المسار: [`scripts/migrate-phone-case-v2.ts`](file:///D:/kenditasarl/scripts/migrate-phone-case-v2.ts)
- الأوضاع المدعومة (تتطلب تمرير `--product=<productId>` صراحة):
  - `--inspect`: فحص حجم الوثيقة الأم والمجموعات الفرعية بدون أي كتابة.
  - `--dry-run`: محاكاة خطة التحويل V1 → V2 وحساب الأحجام وبصمات SHA-256 المعيارية بدون أي كتابة (`writesExecuted: 0`).
  - `--apply`: (موقوف حالياً بانتظار موافقة صاحب المشروع) ينشئ نسخة احتياطية كاملة خارج Git أولاً، ثم ينفذ دفعات كتابة Idempotent وينظف الوثيقة الأم ويوسمها بـ `variantStorageVersion: 2`.
  - `--verify`: يتحقق بعد التنفيذ من سلامة المراجع بين `variants` و `calibrations` و `catalog_models`.

---

## 2. خطة النسخ الاحتياطي الآمن خارج Git (Backup Plan)

- المسار الافتراضي للنسخ الاحتياطي: `D:\kenditasarl-backups\case07\` (خارج مستودع Git بالكامل).
- قبل أي تنفيذ فعلي (`--apply`):
  - حفظ نسخة JSON شاملة للوثيقة الأم وجميع المجموعات الفرعية تحتها (`variants`, `calibrations`, `catalog_models`, `variant_keys`).
  - حفظ أنواع بيانات Firestore الدقيقة (`_firestoreType`: `Timestamp`, `GeoPoint`, `DocumentReference`, `Null`, مع الحفاظ التام على `Number` و `Boolean`) دون تسطيح التواريخ أو القيم الفارغة.
  - توليد ملف تحقق `.sha256` للنسخة الاحتياطية لضمان عدم تلف الملفات قبل البدء بالترحيل.
  - لا تحتوي النسخة الاحتياطية على أي مفاتيح أو أسرار أو بيانات حساسة (No PII/Credentials).

---

## 3. نتائج التشغيل الفعلي لـ `--inspect` و `--dry-run` على المنتج المرجعي

المنتج المستهدف: `c593db2e-c7db-4f72-8b99-7811b0e0a11c`

### أ) الفحص الأولي المحدث (`--inspect` — قراءة فقط):
- **`storageVersion` الحالي:** `1` (`productUpdateTimeMs: 1795763956378`)
- **حجم الوثيقة الأم في V1:** `27,478` بايت (`2.62%` من حد 1 MiB)
- **المجموعات الفرعية الحالية:** `variants: 4`, `calibrations: 0`, `catalog_models: 0`, `variant_keys: 0`
- **حالة موديلات الكتالوج (تأكيد TASK 1):** يوجد 3 ماركات (`phone_brands`) و 5 موديلات (`phone_models`: 3 موديلات iPhone لها متغيرات محفوظة، وموديلان Samsung هما `samsung_galaxy_s24_3aab65f2` و `samsung_galaxy_s24_ultra_68fc2d4b` مسجلان في الكتالوج العام فقط ولم تُنشأ لهما متغيرات على المنتج المرجعي بعد — لم يتم إنشاؤهما تلقائياً).
- **المجموعات المشتركة الحية:** `matching_collection_templates: 0`, `master_designs: 0`, `matching_bundle_drafts: 0`.

### ب) الترحيل التجريبي المحدث (`--dry-run` — `writesExecuted: 0`):
- **عمليات الكتابة المنفذة (`writesExecuted`):** `0`
- **حجم الوثيقة الأم قبل الترحيل (V1):** `27,478` بايت
- **حجم الوثيقة الأم بعد الترحيل (V2 Compact المحدود بلا مصفوفات `brandIds`/`modelIds`):** `2,105` بايت
- **الوفر المحقق على الوثيقة الأم:** `25,373` بايت (**انخفاض بنسبة `92.34%`**)
- **بصمة قفل التعارض (`lockManifest`):**
  - `manifestChecksum`: `1faedf2d81518c7686a5374a79d9c118505f821c2301fc215213fec12bfe5ecc`
  - يسجل `productUpdateTimeMs` و `stock_revision` (قيم `7, 8, 6, 10`) لكل متغير لمنع الكتابة فوق أي تعديل أو طلب حدث بعد Dry-Run.
- **خطط الكتابة المحسوبة:** `parentProduct: 1`, `variants: 4` (`1,128–1,159` B), `calibrations: 4` (`3,685–3,745` B), `variant_keys: 4`, `catalog_models: 3` (`2,087` / `3,243` / `2,111` B), و `warnings: []`.

### ج) تطابق بصمة SHA-256 المعيارية (`allCanonicalDigestsMatch: true`):
| Variant ID | Model ID | Hex | المخزون | البصمة (SHA-256) | التطابق |
|---|---|---|---:|---|---|
| `6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb` | `apple_iphone_16_6b034927` | `#000000` | `10` | `a1be0d4d...0847ee5` | **MATCH** |
| `a7000f9d-141e-43c3-b8c6-bd1e49cf40ca` | `apple_iphone_16_pro_1efb41cf` | `#ffffff` | `10` | `b2dfd87a...b97daa09` | **MATCH** |
| `bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c` | `apple_iphone_16_pro_max_80a50237` | `#000000` | `10` | `3ea1020d...1caeada` | **MATCH** |
| `ddeb8b4e-161a-479d-b106-0170f5b734b9` | `apple_iphone_16_pro_1efb41cf` | `#000000` | `10` | `d8d65102...3b258d04` | **MATCH** |

---

## 4. حماية التعارض أثناء النقل واستراتيجية التراجع الآمن (Conflict & Rollback)

- **حماية التعارض (`STALE_DRY_RUN_MANIFEST` / Transaction Guard):** يعيد `--apply` التحقق من `lockManifest` (عبر `verifyDryRunManifestMatch`) ويعيد قراءة الوثيقة الأم والمتغيرات داخل Firestore Transaction (`freshProd.updateTime` + `stock_revision`) قبل تبديل `variantStorageVersion` إلى `2`؛ إذا تغير المخزون أو السعر أو الوثيقة بعد Dry-Run يتوقف التنفيذ تلقائياً دون تلف.
- **التراجع قبل استقبال طلبات جديدة (`pre_writes_full_restore`):** استعادة كاملة لوثيقة V1 ومجموعات النسخة الاحتياطية عبر `deserializeTypedValue` (مع الحفاظ التام على `Timestamp`, `GeoPoint`, `DocumentReference`, `Null`, `Number`, `Boolean`).
- **التراجع بعد حدوث طلبات أو تعديلات مخزون (`post_writes_stock_preserving_restore`):** تعيد الدالة `buildSafeRollbackPlan` بناء وثيقة V1 الأم (الصور و `masks` و `image_geometries`) من النسخة الاحتياطية **مع الإبقاء التام على `stock` و `sizes.Standard` و `stock_revision` الحية الأحدث** — فلا يتم أبداً استبدال مخزون حالي بمخزون قديم من النسخة الاحتياطية.
- **التعامل مع الفشل الجزئي:** كتابة المجموعات الفرعية (`calibrations`, `variant_keys`, `variants`, `catalog_models`) تتم بـ `{ merge: true }` قبل تبديل مؤشر الوثيقة الأم في آخر خطوة؛ لذا فإن إعادة تشغيل `--apply` تكمل بسلاسة بدون تكرار وبدون التأثير على قراءة V1 الحية.

## 5. خطوة الموافقة المطلوبة قبل التنفيذ الفعلي (`--apply`)

التنفيذ جاهز ومتوقف عمداً عند هذه النقطة بانتظار أمرك الصريح (بعد التأكد من نشر نسخ المتجر والإدارة الداعمة لـ V2):
1. **لترحيل المنتج المرجعي إلى V2 مع أخذ نسخة احتياطية مسبقة خارج Git:**
   ```bash
   npx tsx scripts/migrate-phone-case-v2.ts --apply --product=c593db2e-c7db-4f72-8b99-7811b0e0a11c
   ```
2. **للتحقق التلقائي بعد الترحيل:**
   ```bash
   npx tsx scripts/migrate-phone-case-v2.ts --verify --product=c593db2e-c7db-4f72-8b99-7811b0e0a11c
   ```
