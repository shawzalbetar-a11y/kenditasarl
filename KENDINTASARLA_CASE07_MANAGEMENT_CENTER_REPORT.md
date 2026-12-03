# KENDIN TASARLA — CASE-07: تقرير مركز إدارة كفرات الهواتف (Phone Case Management Center)

## 1. نظرة عامة على النظام الجديد

تم بناء مركز إدارة مستقل وعالي التنظيم لكفرات الهواتف في لوحة التحكم (`D:\kenditasarl\kenditasarl-admin`) لتسهيل إدارة مئات الماركات والموديلات والألوان دون تكديس البطاقات داخل نموذج تعديل المنتج العام.

### المسار في القائمة الجانبية للإدارة:
- تمت إضافة العنصر **"إدارة كفرات الهواتف"** (`/phone-cases`) في `src/app/(admin)/layout.tsx` مع الإبقاء على مسار **"ماركات وموديلات الهواتف"** (`/settings/phone-models`) عاملاً دون تغيير.

---

## 2. الصفحات والواجهات المنفذة

1. **لوحة نظرة عامة (`/phone-cases`):**
   - ملف التنفيذ: `src/app/(admin)/phone-cases/page.tsx`
   - تعرض مؤشرات الأداء الفورية من `catalog_models` دون تحميل وثائق المعايرة الثقيلة:
     - إجمالي الماركات والموديلات النشطة، عدد الموديلات المربوطة، وإجمالي متغيرات الألوان.
     - توزيع الحالات: منشور (`published`)، جاهز للنشر (`ready`)، مسودة (`draft`)، معطل (`disabled`)، مؤرشف (`archived`).
     - تنبيهات النواقص (الموديلات التي ينقصها Ready/Blank أو بدون معايرة) وتنبيهات المخزون (نافد `0` ومنخفض `1-5`).
     - جدول عائلات منتجات `phone_cases` مع إشارة واضحة لإصدار التخزين (`V1 Adapter` / `Firestore V2`).

2. **جدول الموديلات والألوان بحد 25 موديل/صفحة (`/phone-cases/catalog`):**
   - ملف التنفيذ: `src/app/(admin)/phone-cases/catalog/page.tsx`
   - يدعم Cursor Pagination (`limit=25`)، والبحث بالاسم/اللون/SKU، والفلترة حسب العائلة، الماركة، الموديل، الحالة، الجاهزية، والمخزون، والترتيب.
   - يتضمن **أداة التحديث الجماعي الآمن (Bulk Operations Modal)**:
     - استبدال المخزون (`stock_replace`)، زيادة المخزون (`stock_increment`)، أو خصم المخزون (`stock_decrement` مع رفض أي كمية تؤدي لرصيد سالب).
     - تعديل السعر الموحد، النشر الانتقائي للجاهز فقط (`status_publish` مع تقرير تفصيلي بالأسباب للمتغيرات التي رُفض نشرها)، التعطيل (`status_disable`)، والأرشفة الآمنة (`status_archive`).

3. **إدارة الماركات والموديلات (`/phone-cases/models`):**
   - ملف التنفيذ: `src/app/(admin)/phone-cases/models/page.tsx`
   - يعيد تغليف واستخدام صفحة `PhoneModelsSettingsPage` القائمة دون تكرار أي كود أو استبدال لمسار `/settings/phone-models`.

4. **معالج إضافة كفر لموديل جديد من 4 خطوات (`/phone-cases/new`):**
   - ملف التنفيذ: `src/app/(admin)/phone-cases/new/page.tsx`
   - الخطوة 1: اختيار عائلة المنتج، الماركة، الموديل، نوع الغلاف، والخامة.
   - الخطوة 2: إضافة لون أو عدة ألوان دفعة واحدة مع الاسم العربي/التركي/الإنجليزي، Hex، SKU، السعر الخاص، والمخزون الابتدائي.
   - الخطوة 3: رفع صور Ready و Blank اختيارياً إلى Cloudinary (`products/phone_cases`) دون إجبار.
   - الخطوة 4: المراجعة النهائية والإنشاء بالحالة الافتراضية **`draft` (مسودة)** عبر قفل منع التكرار الذري `variant_keys`.

5. **محرر تفاصيل الموديل ذو 6 تبويبات (`/phone-cases/[productId]/models/[modelId]`):**
   - ملف التنفيذ: `src/app/(admin)/phone-cases/[productId]/models/[modelId]/page.tsx`
   - شريط تبديل ألوان الموديل + تنبيه التغييرات غير المحفوظة (`beforeunload`) + زر **"اختبار في المحرر (Admin Test)"** المرتبط بـ `/api/products/preview-link`.
   - التبويبات الستة:
     1. **صور العرض والتصميم:** Ready, Blank، وصور المعرض الإضافية.
     2. **المعايرة والهندسة:** يفتح محرر `PhoneCaseMaskEditor` الحقيقي مع خيار الاعتماد الفوري لإصدار `CalibrationRevision` جديد في V2.
     3. **السعر والمخزون:** مع عرض رقم `revision` وحماية التعديل المتزامن (HTTP 409 عند التضارب).
     4. **الطباعة والنسخ الآمن:** نسخ إعدادات النوع والخامة والسعر للألوان المستهدفة (مع **حظر نسخ المخزون أو SKU** ومنع نسخ المعايرة بين موديلات مختلفة).
     5. **الجاهزية والنشر:** فحص المتطلبات الـ 6 تلقائياً، أزرار Publish / Disable / Archive / Delete (الحذف النهائي محجوب برمجياً عند وجود ارتباط في `orders` أو `designs` أو `cart_items`).
     6. **سجل المعايرات (History):** عرض جميع المراجعات غير القابلة للتعديل وتمييز الإصدار النشط.

6. **تنظيم نموذج المنتج العام (`/products/[id]/edit`):**
   - تم عرض لوحة ملخص واضحة لمنتجات `phone_cases` تربط مباشرة بمركز الإدارة وجدول الموديلات والمعالج.
   - عند تعديل البيانات العامة لمنتج V2 في `/products/[id]/edit`، تمت إضافة حماية `preserveExistingVariants` في `src/app/api/order-operations/route.ts` (بما يشمل تمرير `variants: []` دون رفض HTTP 400 وتجاوز مسح المتغيرات الحالية) لمنع الكتابة فوق `variants` المفصولة أو إعادة تضخيم الوثيقة الأم.

---

## 3. طبقة المستودعات والـ API الآمنة

- **المستودعات الخادمية:** `src/lib/server/phoneCaseRepositories.ts` (`PhoneCaseRepository`, `PhoneCaseVariantRepository`, `PhoneCaseCalibrationRepository`, `PhoneCaseCatalogRepository`) متوافقة مع عقود [`universalProduct.ts`](file:///D:/kenditasarl/kenditasarl-admin/src/lib/universalProduct.ts).
- **مصدر الحقيقة للمخزون:** تعتمد جميع عمليات الإنشاء والتحديث الفردي والجماعي في المركز على `buildSyncedStockPayload` لتحديث `stock` (المصدر المعتمد) ومزامنة `sizes.Standard` ذرياً في نفس الـ Transaction.
- **نقطة النهاية الإدارية:** `src/app/api/phone-cases/manager/route.ts` — محمية بـ `verifyAdmin(req)` + `admins/{uid}` + Allowlist للحقول المصرح بتعديلها فقط + Transaction Atomic `variant_keys` + قفل التنافس التفاؤلي `409 REVISION_CONFLICT`.
