# KENDIN TASARLA — CASE-07D: تقرير الترحيل الحي المعتمد إلى Firestore V2

**القرار النهائي:** **MIGRATION SUCCESS — READY FOR OWNER ACCEPTANCE**

تم تنفيذ الترحيل المصرح به إلى **Firestore V2** على المنتج المرجعي الحي `c593db2e-c7db-4f72-8b99-7811b0e0a11c` في مشروع Firebase الحقيقي `kanditasarl` بعد إتمام جميع البناءات والفحوصات والنسخ الاحتياطي الموثق وإعادة تشغيل خادمي التطوير المحليين بنجاح.

---

## 1. حالة إيقاف خوادم التطوير
- تم التحقق قبل البناء والترحيل عبر `netstat -ano` و `Win32_Process`: كان خادما التطوير على المنفذين `3000` (Store) و `3001` (Admin) متوقفين مسبقاً (0 مستمعين على المنفذين).
- بقيت عمليات Node.js الأخرى المرتبطة بالبيئة والأدوات (`16760`, `10784`, `16768`) تعمل دون مساس.

## 2. نتائج TypeScript
- **Store (`D:\kenditasarl`):** `npx tsc --noEmit` → **PASS (`0` أخطاء)**، `npm run check:canvas` (`check-jsx.mjs`) → **PASS (`0` أخطاء)**.
- **Admin (`D:\kenditasarl\kenditasarl-admin`):** `npx tsc --noEmit` → **PASS (`0` أخطاء)**.

## 3. نتائج Build للمشروعين
- **Store (`npm run build`):** `Next.js 14.2.5` اكتمل بنجاح (`exit code 0`) وشمل جميع المسارات بما فيها `/[locale]/phone-cases`, `/[locale]/products/[id]`, `/[locale]/design-studio/[[...productId]]`, `/api/phone-cases`, `/api/phone-cases/variant-geometry`, و `/api/matching-bundles/[id]/add-to-cart`.
- **Admin (`npm run build`):** `Next.js 16.3.0 (Turbopack)` اكتمل بنجاح (`exit code 0`) وشمل جميع المسارات بما فيها `/phone-cases`, `/phone-cases/catalog`, `/phone-cases/models`, `/phone-cases/new`, `/phone-cases/[productId]/models/[modelId]`, و `/api/phone-cases/manager`.

## 4. حالة Firestore Rules و Indexes
- **القواعد الحية (`firestore.rules`) والفهارس الحية (`firestore.indexes.json`):** لم يتم تعديلها أو نشرها.
- تمت إزالة الحاجة لأي فهارس مركبة جديدة في `phoneCaseRepositories.ts` عبر الاقتصار على الاستعلامات المفردة (`modelId` أو `brandId` أو `publishedCount > 0`) مع التصفية اللاحقة؛ وتعمل جميع نقاط قراءة وكتابة V2 في المتجر ولوحة الإدارة عبر Firebase Admin SDK (`serverDb()`).

## 5. مسار النسخة الاحتياطية الفعلية
- **المجلد المؤرّخ:** `D:\kenditasarl-backups\case07\2026-11-27T08-44-54-362Z\` (خارج مستودع Git بالكامل).
- **ملف النسخة الاحتياطية:** `D:\kenditasarl-backups\case07\2026-11-27T08-44-54-362Z\backup-c593db2e-c7db-4f72-8b99-7811b0e0a11c.json`
- **ملف البصمة:** `D:\kenditasarl-backups\case07\2026-11-27T08-44-54-362Z\backup-c593db2e-c7db-4f72-8b99-7811b0e0a11c.json.sha256`
- **قفل الترحيل المحفوظ قبل Apply:** `D:\kenditasarl-backups\case07\dryrun-manifest-c593db2e-c7db-4f72-8b99-7811b0e0a11c.json`

## 6. نتيجة التحقق من النسخة الاحتياطية
- **SHA-256:** `0d5a7756989e73de89558833c2a0e5cef46291345b55e63419d7e7bd94543110` (تم التحقق منه قراءةً وتطابقاً مباشرة قبل بدء الكتابة).
- تم التحقق برمجياً من إمكانية قراءة الملف وفك ترميز أنواع Firestore الأصلية (`deserializeTypedValue` للمستند الأب والـ `variants`)، مع خلوّه التام من مفاتيح Firebase أو Cloudinary.

## 7. نتيجة Inspect (قبل Apply)
- `storageVersion: 1`, `productUpdateTimeMs: 1795763956378`
- `parentDocBytes: 27478` (`2.62%` من حد 1 MiB)
- `subcollections`: `variants: 4`, `calibrations: 0`, `catalog_models: 0`, `variant_keys: 0`
- موديلات الكتالوج: 3 موديلات iPhone مربوطة بـ 4 متغيرات، وموديلان Samsung (`samsung_galaxy_s24_3aab65f2`, `samsung_galaxy_s24_ultra_68fc2d4b`) بدون متغيرات محفوظة (بقيا دون إنشاء تلقائي).

## 8. نتيجة Dry Run (قبل Apply)
- `writesExecuted: 0`
- `allCanonicalDigestsMatch: true`
- `warnings: []`
- `manifestChecksum`: `1faedf2d81518c7686a5374a79d9c118505f821c2301fc215213fec12bfe5ecc`
- تقليص الوثيقة الأم المتوقع: من `27,478` بايت إلى `2,105` بايت (انخفاض بنسبة **`92.34%`**).

## 9. نتيجة Apply (الترحيل الفعلي)
- تمت مطابقة `--manifest` والتحقق داخل Transaction من عدم حدوث أي تعديلات متزامنة (`freshProd.updateTime` و `stock_revision`).
- `committedOps: 16` (`4` معايرات + `4` مفاتيح تفرد + `4` متغيرات + `3` موديلات كتالوج + تحديث ذري واحد للوثيقة الأم).
- لم تُمس أي منتجات أخرى، ولم تتأثر الطلبات أو الصور أو الأسعار أو المخزون.

## 10. نتيجة Verify (ما بعد Apply)
- `verified: true`
- `storageVersion: 2`, `schemaVersion: 2`
- `brokenRefs: []`

## 11. حجم المستند الأب قبل وبعد الترحيل
- **قبل الترحيل (V1):** `27,478` بايت.
- **بعد الترحيل (V2):** **`2,105` بايت** (تطابق تام 100% مع توقع Dry-Run؛ وفر فعلي `25,373` بايت بنسبة **`92.34%`**).

## 12. عدد المستندات الفعلية بعد الترحيل
- **Parent Product (`products/c593db2e-c7db-4f72-8b99-7811b0e0a11c`):** `1`
- **`variants`:** `4`
- **`calibrations`:** `4` (`cal_mig_6a6c370f_ce333f5abf785721`, `cal_mig_a7000f9d_dd0aaa6f3ffb1dfb`, `cal_mig_bb7ef8a5_55d4c1cac99a5f95`, `cal_mig_ddeb8b4e_cbcf623b9141cf91`)
- **`variant_keys`:** `4`
- **`catalog_models`:** `3` (`apple_iphone_f47831ee__apple_iphone_16_6b034927`, `apple_iphone_f47831ee__apple_iphone_16_pro_1efb41cf`, `apple_iphone_f47831ee__apple_iphone_16_pro_max_80a50237`)

## 13. تطابق المعرفات
تم التحقق الحرفي من بقاء Product ID وجميع Variant IDs الأربعة كما هي:
- `6a6c370f-9691-4fdc-a73b-b8dc0dfbd2cb` — iPhone 16 (`#000000`)
- `a7000f9d-141e-43c3-b8c6-bd1e49cf40ca` — iPhone 16 Pro (`#ffffff`)
- `ddeb8b4e-161a-479d-b106-0170f5b734b9` — iPhone 16 Pro (`#000000`)
- `bb7ef8a5-5af2-4249-b36a-0a41c3a8c08c` — iPhone 16 Pro Max (`#000000`)

## 14. تطابق الأسعار والمخزون
- الأسعار كما هي (`price: null` أي ترث السعر الأساسي للمنتج دون تغيير).
- المخزون متزامن ومتطابق تماماً في المتغيرات الأربعة (`stock: 10`, `sizesStandard: 10`) مع حفظ قيم `stock_revision` (`7, 8, 10, 6`)، ومجموع مخزون موديلات الكتالوج (`10 + 20 + 10 = 40`).

## 15. تطابق الصور والمعايرات
- عبر فحص نقطة النهاية الحية `/api/phone-cases/variant-geometry?productId=c593db2e-c7db-4f72-8b99-7811b0e0a11c` وكذلك Verify:
  - البصمات المعيارية الأربعة (`SHA-256`) مطابقة تماماً لبصمات Dry-Run (`a1be0d4d...0847ee5`, `b2dfd87a...b97daa09`, `d8d65102...3b258d04`, `3ea1020d...1caeada`).
  - جميع المتغيرات الأربعة تحمل `ready=True` و `blank=True` و `outer=rounded_rectangle` و `exclusions=1` لكل قناع.

## 16. حالة Phone Case Manager (Admin)
- استجابت جميع مسارات مركز الإدارة على `http://localhost:3001` بالحالة `HTTP 200`:
  - `/phone-cases`
  - `/phone-cases/catalog`
  - `/phone-cases/models`
  - `/phone-cases/new`
  - `/phone-cases/c593db2e-c7db-4f72-8b99-7811b0e0a11c/models/apple_iphone_16_pro_1efb41cf`
- تحققت نقطة `/api/phone-cases/manager?action=overview` من جدار الحماية وأعادت `401` لغير المصادقين كما هو مطلوب.

## 17. حالة Store و Design Studio
- استجابت مسارات المتجر الحية على `http://localhost:3000` بالحالة `HTTP 200`:
  - `/ar`, `/ar/phone-cases`, `/ar/products/c593db2e-c7db-4f72-8b99-7811b0e0a11c`, `/ar/design-studio/c593db2e-c7db-4f72-8b99-7811b0e0a11c`, `/ar/matching-collections`.
- أكدت نقطة `/api/phone-cases` عودة **`3` بطاقات موديلات** فقط (`Apple iPhone 16 Pro (2)`, `Apple iPhone 16 (1)`, `Apple iPhone 16 Pro Max (1)`), وعرض نقطة `/api/phone-cases/variant-geometry` لـ `storageVersion: 2`, `variants: 4`, `calibrationsCount: 4`, و `blankImgs: 4`.

## 18. نتيجة التحقق من المنتجات القديمة
- استجابت صفحات الفئات القائمة (`HTTP 200` على `/ar/tshirts`, `/ar/hats`, `/ar/mugs`) و `/api/matching-collections`.
- اجتاز اختبار التوافق [`phoneCaseV2Compat.test.ts`](file:///D:/kenditasarl/src/lib/phoneCaseV2Compat.test.ts) (`5/5` اختبارات) واختبار السعة [`phoneCaseV2Scale.test.ts`](file:///D:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseV2Scale.test.ts) (`3/3` اختبارات) بعد التعديلات الأخيرة مع بقاء V1 للتيشيرتات والقبعات والأكواب دون أي تغيير.

## 19. حالة إعادة تشغيل الخوادم
- **Store (`npm run dev`):** يعمل حالياً على المنفذ `3000` (PID `7012`) متصلاً بقاعدة Firebase الحية `kanditasarl`.
- **Admin (`npm run dev`):** يعمل حالياً على المنفذ `3001` (PID `5908`) متصلاً بقاعدة Firebase الحية `kanditasarl`.

## 20. العوائق أو الاختبارات التي لم تنفذ فعلياً
- **أتمتة المتصفح التفاعلية (Chrome DevTools Subagent):** تعذر الاتصال بمتصفح Chrome الآلي بسبب عدم توفر ملف التصحيح البعيد (`DevToolsActivePort ENOENT`) على الجهاز؛ لذا تم التحقق الحي من الخادمين عبر استجابات SSR (`HTTP 200`) وحمولات API الفعلية من `kanditasarl`، بينما يوصى بالتحقق البصري المباشر منك وفق الخطوات أدناه.
- **ملاحظة:** اختبار الواتساب القديم غير المرتبط بالمهمة (`src/lib/whatsapp.test.ts`) لم يُعدّل كما طُلب.

## 21. خطوات الاختبار اليدوي لصاحب المشروع
1. افتح المتجر على [`http://localhost:3000/ar/phone-cases`](http://localhost:3000/ar/phone-cases): تأكد من ظهور 3 بطاقات (iPhone 16، iPhone 16 Pro بلونين أسود وأبيض، iPhone 16 Pro Max) دون ظهور موديلات Samsung غير المنشأة.
2. افتح صفحة المنتج [`http://localhost:3000/ar/products/c593db2e-c7db-4f72-8b99-7811b0e0a11c`](http://localhost:3000/ar/products/c593db2e-c7db-4f72-8b99-7811b0e0a11c) وبدّل بين الموديلات والألوان وتأكد من ظهور Ready و Blank والسعر والمخزون (`10`).
3. افتح [`http://localhost:3000/ar/design-studio/c593db2e-c7db-4f72-8b99-7811b0e0a11c`](http://localhost:3000/ar/design-studio/c593db2e-c7db-4f72-8b99-7811b0e0a11c): أضف صورة أو نصاً وتأكد من القص الدقيق حول فتحة الكاميرا والزوايا الدائرية (`rounded_rectangle`).
4. سجل الدخول إلى لوحة الإدارة على [`http://localhost:3001/phone-cases`](http://localhost:3001/phone-cases) واستعرض:
   - `/phone-cases/catalog` (جدول الـ 3 موديلات والـ 4 متغيرات، والبحث والفلترة).
   - محرر iPhone 16 Pro وتبويبات الصور والمعايرة وسجل المعايرات (مع فتح `PhoneCaseMaskEditor` للمراجعة دون الحاجة لتعديل).
   - `/products/c593db2e-c7db-4f72-8b99-7811b0e0a11c/edit` للتأكد من ظهور لوحة الملخص المنظمة بدل تكديس البطاقات.
5. افتح [`http://localhost:3000/ar/tshirts`](http://localhost:3000/ar/tshirts) و [`http://localhost:3000/ar/hats`](http://localhost:3000/ar/hats) و [`http://localhost:3000/ar/mugs`](http://localhost:3000/ar/mugs) للتأكد من استمرار المنتجات القديمة بشكل طبيعي.
