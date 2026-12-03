# KENDIN TASARLA — CASE-07: التقرير النهائي للجاهزية قبل الترحيل (Final Pre-Migration Verification)

**القرار الهندسي النهائي:** **READY FOR MIGRATION APPROVAL** *(مشروط بتنفيذ قائمة النشر التتابعي الموضحة أدناه قبل تشغيل `--apply`)*.

---

## 1. ملخص حالة التحقق للمهام (TASKS 1–10 + Addendums)

| البند | الحالة | التفاصيل والشواهد الفعلية |
|---|---|---|
| **TASK 1: Verify Live Variant Count** | **PASS (Read-Only)** | تم التحقق من `products/c593db2e-c7db-4f72-8b99-7811b0e0a11c`: توجد `4` متغيرات فعلية فقط (`iPhone 16 #000000`, `iPhone 16 Pro #ffffff`, `iPhone 16 Pro #000000`, `iPhone 16 Pro Max #000000`). موديلات Samsung (`samsung_galaxy_s24_3aab65f2`, `samsung_galaxy_s24_ultra_68fc2d4b`) موجودة في `phone_models` فقط ولم تُنشأ لها متغيرات على المنتج — لم يتم إنشاء أي بيانات وهمية أو تعديلها. |
| **TASK 2: Universal Product Foundation** | **PASS** | إنشاء [`universalProduct.ts`](file:///D:/kenditasarl/src/lib/universalProduct.ts) ونسخته المتطابقة في الإدارة، مع Discriminated Union لخصائص المنتجات (`phone_case`, `tshirt`, `hoodie`, `mug`, `hat`, `pen`, والهدايا/الإكسسوارات)، وفصل قدرات الإنتاج 4C.1 عبر `PRODUCTION_ENGINE_CAPABILITIES`. |
| **TASK 3: Matching Collections Compatibility** | **PASS** | مراجعة PHASE-06A وتحديث [`add-to-cart/route.ts`](file:///D:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts) لدعم القطع المختلطة V1+V2 (`isV2VariantPublished`, `normalizeVariantStock`, `calibration` PrintArea، وتمرير `variant_doc_id`) دون تعديل أي بيانات حية. |
| **TASK 4: Inventory Source of Truth** | **PASS** | اعتماد `stock` مصدراً وحيداً للحقيقة في V2 واشتقاق `sizes.Standard` متزامناً عبر `buildSyncedStockPayload` داخل `checkout.ts` و `phoneCaseRepositories.ts` و `migrate-phone-case-v2.ts`. فحص مسار الإلغاء في `order-operations` أكد عدم وجود مسار متعارض يعدّل المخزون، وتم إصلاح بوابة `preserveExistingVariants` في [`order-operations/route.ts`](file:///D:/kenditasarl/kenditasarl-admin/src/app/api/order-operations/route.ts). |
| **TASK 5: Parent Document Growth** | **PASS** | إزالة مصفوفات `brandIds[]` و `modelIds[]` من الوثيقة الأم المضغوطة (`buildCompactV2ParentDoc`) وحصر `featuredModelIds` في 20 عنصراً كحد أقصى؛ ثبتت الوثيقة الأم عند **`442` بايت** في اختبار `10 / 100 / 500 / 1000` موديل وعند **`2,105` بايت** في المحاكاة الحية على `c593db2e...` (وفر `92.34%`). |
| **TASK 6: Migration Conflict Protection** | **PASS** | إضافة `DryRunLockManifest` (`productUpdateTimeMs`, `stock_revision`, `digest`, `manifestChecksum`) مع تحقق Transaction نهائي قبل تبديل `variantStorageVersion: 2`. **تنبيه نشر إلزامي:** لا يجوز تشغيل `--apply` قبل نشر نسخ Store & Admin الداعمة لـ V2 إذا كانت هناك نسخ قديمة عاملة على الإنتاج. |
| **TASK 7: Backup & Rollback** | **PASS** | التحقق اختبارياً من `serializeTypedValue` و `deserializeTypedValue` (`Timestamp`, `GeoPoint`, `DocumentReference`, `Null`, `Number`, `Boolean`) ومن `buildSafeRollbackPlan` بنمطيه (قبل وبعد المبيعات للحفاظ على المخزون الحي الأحدث). |
| **TASK 8: Rules & Indexes Readiness** | **PASS (Unpublished)** | تحديث [`kenditasarl_firestore_rules_v2_candidate.rules`](file:///D:/kenditasarl/kenditasarl_firestore_rules_v2_candidate.rules) لمنع القراءة العامة لـ `calibrations` و `catalog_models` و `variants` متى كان المنتج الأم معطلاً أو المتغير غير منشور حتى لو كانت المعايرة `approved`. تظل المسودات والمقترحات [`firestore.indexes.v2.candidate.json`](file:///D:/kenditasarl/firestore.indexes.v2.candidate.json) غير منشورة. **شرط تشغيل:** في حال القراءة المباشرة من المتصفح لمجموعات V2 الفرعية بدلاً من API الخادمي (`/api/phone-cases/variant-geometry`), يجب نشر القواعد والفهارس قبل تفعيل القراءة المباشرة. |
| **TASK 9: Updated Dry Run** | **PASS (`0` Writes)** | إعادة تشغيل `--inspect` و `--dry-run` بعد التعديلات: `parentDocBytes: 27,478` → `2,105` بايت، `allCanonicalDigestsMatch: true`، و`warnings: []`. |
| **TASK 10: Final Verification** | **PASS** | اجتياز جميع اختبارات TypeScript و JSX و السعة القياسية والتوافق والعقود العامة والمجموعات المشتركة والاسترجاع (التفاصيل أدناه). |

---

## 2. نتائج الفحوصات والاختبارات المنفذة

### أ) لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`):
- `npx tsc --noEmit`: **PASS (`0` أخطاء)**.
- جميع حزم الاختبار (`7` ملفات — **`27/27` اختبارا PASS، `0` فشل، `0` متجاوز**):
  - `phoneCaseAdmin.test.ts` (CASE-01..CASE-06)
  - `phoneCaseCatalog.test.ts` (CASE-01C)
  - `phoneCaseGeometry.test.ts` (CASE-01B)
  - `phoneCaseProduction.test.ts` (CASE-04/CASE-05 — بما يشمل فحص البكسلات 886×1904 @ 300 DPI و SHA-256 ZIP)
  - `phoneCaseV2Scale.test.ts` (محاكاة 10/100/500/1000 موديل، القفل الذري، التعارض 409، النسخ الآمن، خصم المخزون، والأرشفة)
  - `printAreaEditor.test.ts`
  - `uploadDiagnostics.test.ts`

### ب) المتجر (`D:\kenditasarl`):
- `npx tsc --noEmit` و `npm run check:canvas`: **PASS (`0` أخطاء)**.
- حزم الاختبارات المشمولة (`14` ملفاً — **`31/31` اختبارا PASS، `0` فشل، `0` متجاوز**؛ وتشمل Phone Cases V1/V2, Universal Contracts, Matching Collections V1/V2, Rollback/Conflict, Coordinate Mapping, Cross-Project Integration, Fabric Controls, Smart Guides, Pricing, Hats 02, Products Expansion, Studio Face Isolation): **PASS**.
- **اختبارات/فحوصات لم تُنفذ بالكامل أو مستثناة بصراحة:**
  - لم يتم تشغيل `next build` أثناء عمل خادمي التطوير النشطين لصاحب المشروع على المنفذين `3000` (PID 17960) و `3001` (PID 17628) التزاماً بقاعدة عدم مشاركة مجلد `.next` أثناء عمل `Dev` وعدم إيقاف الخوادم.
  - الاختبار القائم مسبقاً `src/lib/whatsapp.test.ts` سجل فشلاً في اختبار نص حالة `"pending"` (`Expected "Siparişiniz Alındı ve Onaylandı", got "Onaylandı"`) وهو غير مرتبط بكفرات الهواتف ولم يُعدّل حفاظاً على عدم تغيير ملفات خارج النطاق.

---

## 3. قائمة الإجراءات الموصى بها عند منح الموافقة (Deployment Sequence)

1. نشر الكود المحدث للمتجر والإدارة الداعم لـ V1+V2 (بحيث لا تكتب أي نسخة قديمة على منتج V2 بنمط V1).
2. مراجعة ونشر الفهارس والقواعد من الملفات المقترحة (`kenditasarl_firestore_rules_v2_candidate.rules` و `firestore.indexes.v2.candidate.json`).
3. تنفيذ `--apply` في نافذة هدوء على المنتج المرجعي الوحيد أولاً ثم `--verify`:
   ```bash
   npx tsx scripts/migrate-phone-case-v2.ts --apply --product=c593db2e-c7db-4f72-8b99-7811b0e0a11c
   npx tsx scripts/migrate-phone-case-v2.ts --verify --product=c593db2e-c7db-4f72-8b99-7811b0e0a11c
   ```
