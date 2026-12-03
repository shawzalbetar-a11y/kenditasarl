# تقرير تنفيذ المرحلة HAT-01: تطوير إعدادات القبعات في لوحة الإدارة (`kenditasarl-admin`)

**التاريخ:** 24 نوفمبر 2026  
**المشروع المنفذ عليه:** `D:\kenditasarl\kenditasarl-admin` (Admin فقط — دون أي تعديل على Store أو Firebase أو Rules)  
**المرجع:** [`KENDINTASARLA_ADMIN_COMPLETE_CURRENT_STATE_AUDIT.md`](file:///d:/kenditasarl/KENDINTASARLA_ADMIN_COMPLETE_CURRENT_STATE_AUDIT.md)

---

## 1. الوظائف التي تم تنفيذها

تم استكمال دعم إنشاء وتعديل وإعداد تخصيص منتجات القبعات (`hats` / `hat`) في الإصدار الأول (`v1 — Front Crown`) داخل لوحة Admin الحالية دون إنشاء لوحة جديدة أو تغيير تصميم الصفحات:

1. **فصل خصائص وأوجه القبعات عن الملابس (`HAT_SUPPORTED_FACES`):**
   - إنشاء وتصدير [`HAT_SUPPORTED_FACES`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/StructuredImageFacesGrid.tsx#L27-L29) للوجه الأمامي فقط (`front`: `الواجهة الأمامية للقبعة (Front Crown)`).
   - إزالة ظهور أوجه الملابس (`right_shoulder`, `left_shoulder`, `collar`) والوجه الخلفي من إعدادات صور ومعايرة القبعات في الإصدار الأول.
   - الإبقاء على تعريفات المواضع الجانبية والخلفية (`hat_left_side`, `hat_right_side`, `hat_back_arch`) محفوظة داخل [`printPlacementConfig.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/printPlacementConfig.ts#L680-L750) للتوسع المستقبلي دون تفعيلها تلقائيًا.

2. **قسم خصائص القبعة (`hat_meta`) والمخزون الموحد (`Standard`):**
   - إضافة قسم اختيار طراز القبعة `hat_meta.hatStyle` في صفحتي إنشاء وتعديل المنتج بدعم الأنواع الخمسة كبيانات وصفية للمنتج:
     - `baseball` — **Baseball Cap (الافتراضي)**
     - `snapback` — Snapback
     - `trucker` — Trucker
     - `bucket` — Bucket Hat
     - `beanie` — Beanie
   - الإبقاء على نظام الألوان والمخزون الحالي مع المفتاح `Standard` في `products/{id}/variants/{vid}.sizes` حفاظًا على التوافق المباشر مع Store وCheckout.

3. **إصلاح معالجة وتطبيع صور القبعات (`normalizeHatImage` / `normalizeHatImageFile`):**
   - استبدال مرور صور القبعات عبر `normalizeGarmentImageFile` (المخصصة لارتفاع التيشيرت `740px`) بدالة مستقلة [`normalizeHatImage`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/garmentNormalizer.ts#L708-L810) و[`normalizeHatImageFile`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/garmentNormalizer.ts#L812-L819).
   - تحافظ المعالجة الجديدة على نسبة العرض إلى الارتفاع (`scale = Math.min(...)` متساوي المحاور)، وتحافظ على الشفافية (`clearRect`) وعلى الخلفيات الاستوديوية غير الشفافة دون قص قسري أو تمديد، وترجع الأبعاد الأصلية (`originalWidth`, `originalHeight`, `scale`) ضمن إطار `1000×1000` متوافق مع محرر مناطق الطباعة والرفع الحقيقي إلى Cloudinary.

4. **تخصيص ومعايرة منطقة الطباعة الأمامية (`hat_front_crown`) وطرق الطباعة المتوافقة:**
   - ربط `hats` -> `hat` وافتراض الموضع `hat_front_crown` فقط في `CATEGORY_CUSTOMIZATION_DEFAULTS.hats` و`CustomizationSection.tsx`.
   - تهيئة [`PrintAreaEditorModal.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) للقبعات بالوجه الأمامي وموضع `hat_front_crown` وقيم ابتدائية قابلة للتعديل (`Width: 11 cm`, `Height: 5.5 cm`, `Target DPI: 300`) مع السماح بالسحب/التكبير وتعديل الأبعاد وتطبيق المعايرة عبر كافة ألوان القبعة.
   - قصر طرق الطباعة المتاحة للقبعات في `PrintAreaEditorModal` و`CustomizationSection` على **`DTF`** (الافتراضي) و**`Sublimation`** فقط، ومنع عرض `Embroidery` و`UV` و`DTG` للقبعات.

5. **تسعير موضع القبعات (`hat_front_crown`) في `/settings/pricing`:**
   - إضافة حقل إدارة سعر `hat_front_crown` في واجهة التسعير [`settings/pricing/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx#L846-L892) متطابقًا مع `Store/src/lib/pricing.ts` دون تعديل أي بيانات حية في Firebase ودون تغيير مفاتيح التيشيرتات أو الأكواب أو الهوديز.

---

## 2. الملفات المعدلة وسبب تعديل كل ملف

جميع التعديلات محصورة في **8 ملفات** فقط داخل `D:\kenditasarl\kenditasarl-admin`:

| # | مسار الملف | سبب التعديل |
|---|---|---|
| 1 | [`src/lib/customizationConfig.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/customizationConfig.ts) | إضافة `hat_meta?: { hatStyle }` إلى `CustomizationConfig`، وضبط `CATEGORY_CUSTOMIZATION_DEFAULTS.hats` ليقتصر افتراضيًا على `allowedPlacements: ['hat_front_crown']` و`defaultPlacementId: 'hat_front_crown'` و`printStrategy: 'dtf_only'` و`11×5.5 cm` و`300 DPI`. |
| 2 | [`src/lib/garmentNormalizer.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/garmentNormalizer.ts) | إضافة `normalizeHatImage` و`normalizeHatImageFile` لحفظ نسبة العرض إلى الارتفاع والشفافية والأبعاد المرجعية دون إجبار ارتفاع `740px` الخاص بالتيشيرتات. |
| 3 | [`src/components/admin/StructuredImageFacesGrid.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/StructuredImageFacesGrid.tsx) | تصدير `HAT_SUPPORTED_FACES` (الوجه الأمامي فقط)، وإضافة prop اختيارية `isHat` لعرض شارة القبعة 🧢 بدل 👕. |
| 4 | [`src/components/admin/PrintAreaEditorModal.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) | حصر `visibleSupportedFaces` و`approvedPlacements` للقبعات في `front` و`hat_front_crown`، تهيئة القيم الابتدائية (`11×5.5 cm`, `300 DPI`, `DTF`)، ربط زر التوحيد بـ `normalizeHatImage`، وإزالة خيارات `Embroidery` / `UV` / `DTG` عن القبعات. |
| 5 | [`src/app/(admin)/products/new/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx) | إضافة state وواجهة `hat_meta.hatStyle`، فصل رفع Blank للقبعات إلى `normalizeHatImageFile`، تمرير `HAT_SUPPORTED_FACES` و`isHat`، إصلاح fallback الأبعاد (`11×5.5 cm`)، وحفظ `hat_meta` عبر `/api/order-operations`. |
| 6 | [`src/app/(admin)/products/[id]/edit/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) | قراءة وترطيب `hat_meta` عند فتح منتج موجود، إضافة واجهة تعديل `hatStyle`، استخدام `normalizeHatImageFile` و`HAT_SUPPORTED_FACES`، وإصلاح fallback وحفظ البيانات عبر `/api/order-operations`. |
| 7 | [`src/app/(admin)/products/[id]/edit/CustomizationSection.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx) | افتراض `['hat_front_crown']` عند اختيار `hat`، وعرض موضع `hat_front_crown` فقط في الواجهة مع ملاحظة أن المواضع الجانبية والخلفية للتوسع المستقبلي دون تفعيل تلقائي. |
| 8 | [`src/app/(admin)/settings/pricing/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx) | إضافة `hat_front_crown?: number` في الواجهة و`0` كقيمة مبدئية احتياطية مطابقة للمتجر عند عدم وجود حقل محفوظ، مع بطاقة إدخال مستقلة للموضع وتوضيح قاعدة الموضع الأول. |

---

## 3. شكل بيانات القبعة النهائي (Firestore `products/{id}`)

عند حفظ منتج قبعة من Admin عبر [`/api/order-operations`](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/order-operations/route.ts), تُحفظ الوثيقة بالبنية المتوافقة التالية:

```json
{
  "name_ar": "...",
  "name_tr": "...",
  "name_en": "...",
  "description_ar": "...",
  "description_tr": "...",
  "description_en": "...",
  "category": "hats",
  "category_id": "hats",
  "base_price": 250,
  "is_active": true,
  "isActive": true,
  "colors": ["#000000"],
  "print_strategy": "dtf_only",
  "default_print_method": "DTF",
  "hat_meta": {
    "hatStyle": "baseball"
  },
  "images": [
    {
      "id": "img_...",
      "url": "https://res.cloudinary.com/...",
      "type": "blank",
      "face": "front",
      "angle": "straight",
      "colorHex": "#000000",
      "title": "موكاب - front",
      "printArea": {
        "x": 300,
        "y": 340,
        "width": 400,
        "height": 240,
        "nativeWidth": 1000,
        "nativeHeight": 1000,
        "physicalWidthCm": 11,
        "physicalHeightCm": 5.5,
        "targetDPI": 300,
        "printMethod": "DTF",
        "bleed": 3,
        "placementId": "hat_front_crown",
        "offsetFromCollarCm": 0
      }
    }
  ],
  "base_images": {
    "front": "https://res.cloudinary.com/...",
    "back": "",
    "left": "",
    "right": ""
  },
  "customization_config": {
    "enabled": true,
    "productType": "hats",
    "garmentType": "hat",
    "printStrategy": "dtf_only",
    "defaultPrintMethod": "DTF",
    "allowedPrintMethods": ["DTF"],
    "allowedPlacements": ["hat_front_crown"],
    "defaultPlacementId": "hat_front_crown",
    "hat_meta": { "hatStyle": "baseball" },
    "allowCustomerUpload": true,
    "allowText": true,
    "allowStickers": true,
    "allowFreeMode": true,
    "calibratedPlacements": {
      "hat_front_crown": {
        "placementId": "hat_front_crown",
        "x": 300,
        "y": 340,
        "width": 400,
        "height": 240,
        "nativeWidth": 1000,
        "nativeHeight": 1000,
        "physicalWidthCm": 11,
        "physicalHeightCm": 5.5,
        "offsetFromCollarCm": 0
      }
    },
    "freeModeBounds": {},
    "image_geometries": { "...": "..." },
    "faces": {
      "front": {
        "name": "FRONT",
        "enabled": true,
        "printArea": {
          "id": "front",
          "name": "FRONT",
          "left": 300,
          "top": 340,
          "width": 400,
          "height": 240,
          "nativeWidth": 1000,
          "nativeHeight": 1000,
          "physicalWidthCm": 11,
          "physicalHeightCm": 5.5,
          "targetDPI": 300,
          "printMethod": "DTF"
        }
      }
    }
  }
}
```

---

## 4. طريقة حفظ الصور والألوان والمتغيرات

- **المتغيرات (`products/{productId}/variants/{variantId}`):**
  - يمرّ الحفظ عبر `orderOperation({ action: "catalog", ... })` في `/api/order-operations` داخل Transaction آمنة.
  - لكل لون تُحفظ الحقول: `colorName_ar`, `colorName_tr`, `colorName_en`, `hex`, `image_front`, `image_back` (تُسحب أولًا من صور `ready` للوجه `front`/`back` ثم تسقط لصور أخرى لنفس اللون).
  - **المقاس والمخزون:** يُحفظ حقل `sizes` بصيغة `{ "Standard": <number> }` (وعند إعادة الفتح في `edit/page.tsx:227-229, 909-912` تُحفظ القيمة على المفتاح الموجود `Standard` أو `One Size` دون كسر `stock_revision` أو Checkout).
- **الصور (`images` + `base_images` + Cloudinary):**
  - صور **Ready** للوجه الأمامي ترفع إلى مجلد Cloudinary `products/gallery` كما هي دون تطبيع قسري.
  - صور **Blank** للوجه الأمامي للقبعات تمر عبر `normalizeHatImageFile` (إطار مرجعي `1000×1000` شفاف عند وجود شفافية، مع تحجيم موحد `scaleX === scaleY` يحفظ الأبعاد والنسبة دون تمديد)، ثم ترفع إلى Cloudinary.

---

## 5. عقد منطقة الطباعة الأمامية (`hat_front_crown`)

- **المعرفات المعتمدة:** `face = "front"`, `placementId = "hat_front_crown"`.
- **الإعدادات الابتدائية القابلة للتعديل في `PrintAreaEditorModal`:**
  - `physicalWidthCm = 11`، `physicalHeightCm = 5.5` (قابلة للتعديل يدويًا أو بالسحب).
  - `targetDPI = 300` (خيارات `150` / `300` / `600`).
  - `printMethod`: `DTF` (افتراضي) أو `Sublimation` فقط.
  - `offsetFromCollarCm = 0` (`!isApparel`).
- **مسارات التخزين المتزامنة عند الحفظ:**
  1. `images[i].printArea` لصورة الموكاب الفارغة.
  2. `customization_config.calibratedPlacements.hat_front_crown`.
  3. `customization_config.faces.front.printArea`.
  4. `customization_config.image_geometries[imageId].printArea`.

---

## 6. إعدادات التسعير وتحليل التوافق بين العميل والخادم

- **ما تم في Admin:** إضافة حقل **`hat_front_crown`** تحت قسم المواضع في [`settings/pricing/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx#L846-L892) لقراءة وتحديث `settings/pricing.customization.placement_prices.hat_front_crown`.
- **آلية الاحتساب الحالية في Store ([`Store/src/lib/pricing.ts:570-618`](file:///d:/kenditasarl/src/lib/pricing.ts#L570-L618)) والخادم ([`Store/src/lib/server/checkoutArt.ts:87-110, 643-675`](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L87-L110)):**
  - يقرأ كلا من واجهة المتجر و`checkoutArt.ts` نفس وثيقة `settings/pricing` (مدمجة مع `DEFAULT_PRICING_CONFIG` حيث `hat_front_crown: 0`).
  - عند اختيار العميل لموضع `hat_front_crown` كأول موضع أمامي (`idx === 0` في `frontList`):
    - إذا كانت قيمة `hat_front_crown === 0` و`include_first_placement_free === true`: يُحسب مجانًا (`0 ₺`) ضمن سعر القبعة الأساسي.
    - إذا ضبط الأدمن `hat_front_crown > 0`: يُضاف المبلغ حتى مع تفعيل `include_first_placement_free` (كترقية موضع)، أو يُضاف مباشرة إذا كان `include_first_placement_free === false`.
- **نواقص توافق موثّقة يجب معالجتها في `HAT-02` (داخل Store):**
  1. **تسمية الترقية الثابتة في `Store/src/lib/pricing.ts:581-585`:** عند `hat_front_crown > 0` مع `include_first_placement_free: true`، يُسمي Store الرسم الإضافي حرفيًا `"A3 Size Upgrade"` / `"ترقية مقاس A3"` / `"Büyük Baskı Farkı"` لأنه يفترض أن أي موضع أمامي مدفوع إما كوب `360°` أو تيشيرت `A3`. يجب تخصيص التسمية للقبعة في `HAT-02`.
  2. **محرك التسعير المرقّم `pricing_policies/default` (`05B`):** `getKnownPlacementIds()` في [`versionedPricing.ts:165`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/versionedPricing.ts#L165) يعرف `hat_front_crown` بالفعل، لكن [`checkout.ts:500-523`](file:///d:/kenditasarl/src/lib/server/checkout.ts#L500-L523) لإضافة السلة يقرأ `settings/pricing` مباشرة؛ لذا فإن `settings/pricing` هو المرجع الفعال الفعلي في السلة حاليًا.

---

## 7. أدلة عدم التأثير على المنتجات الحالية والملفات المحظور لمسها

- **فحص Git لـ Store (`D:\kenditasarl\src/`):** `git diff --stat src/` متطابق 100% مع الحالة قبل بدء `HAT-01` — **صفر تعديلات** في أي ملف بـ Store أو `FabricCanvas.tsx`.
- **فحص Git لـ Admin (`D:\kenditasarl\kenditasarl-admin`):** اقتصرت التعديلات على الملفات الثمانية المذكورة في القسم 2 فقط، ولم تُمس ملفات:
  - `server/cloudinaryServer.ts`, `firebase.ts`, `next.config.ts`
  - `production-plan.ts`, `production-renderer.ts`, `production-quality.ts`, `production-job.ts`
  - `orders/page.tsx`, `orders/[id]/page.tsx`
- **عزل المسارات البرمجية:**
  - `isMug`, `hasSizes`, `APPAREL_SUPPORTED_FACES`, `MUG_SUPPORTED_FACES`, `normalizeGarmentImageFile`, `normalizeMugImageFile` لم تتغير للتيشيرتات والأكواب والهوديز؛ جميع الإضافات مشروطة بـ `isHat` / `currentGarmentType === 'hat'`.
  - مفاتيح التسعير الحالية (`left_chest`, `center_chest`, `full_front`, `back_collar`, `full_back`, `left_sleeve`, `right_sleeve`, `mug_full_wrap`, `mug_front`, `mug_back`) بقيت دون تغيير.

---

## 8. صور واجهة القبعات (الحالة البصرية)

- تلتزم مسارات `(admin)/*` في Admin بالمصادقة عبر `admins/{uid}` وإعادة التوجيه إلى `/login`. ونظرًا لعدم توفر جلسة دخول Admin مصرح بها في بيئة التنفيذ الآلية (ومع المنع التام لتجاوز المصادقة)، لم يتم التقاط صور حية للشاشات المحمية؛ وتم التحقق بالكامل من تجميع JSX والبناء والأنواع ومنطق الحقول على مستوى الكود المصدري.

---

## 9. الاختبارات المنفذة ونتائجها الفعلية

نُفذت حزمة التحقق التالية **بعد آخر تعديل برمجي** في `D:\kenditasarl\kenditasarl-admin` وخرجت جميعها بكود `0`:

| الاختبار / الأمر | النتيجة | التفاصيل الفعلية |
|---|---|---|
| `npx tsc --noEmit` | **PASS (`exit code 0`)** | 0 أخطاء TypeScript في كامل مشروع Admin. |
| `npx tsx src/lib/printAreaEditor.test.ts` | **PASS (`5 / 5`)** | نجاح كافة اختبارات تحويل الإحداثيات والتقريب (`<0.1px`) والحدود والثبات. |
| `npm run build` (`next build` 16.3.0 Turbopack) | **PASS (`exit code 0`)** | نجح Compile (`12.1s`) وفحص TypeScript (`5.2s`) وتوليد الـ 23 مسارًا (`/products/new`, `/products/[id]/edit`, `/settings/pricing`, إلخ) دون أخطاء. |

---

## 10. ما يحتاج إلى اختبار فعلي من صاحب المشروع

يُرجى من صاحب المشروع تسجيل الدخول إلى لوحة الإدارة وتنفيذ السيناريو التالي للتحقق التشغيلي الحقيقي على `kanditasarl` وCloudinary:
1. فتح `/products/new` واختيار التصنيف **"قبعات (Hats)"**.
2. التأكد من ظهور قسم **`hat_meta`** واختيار طراز (افتراضي: `Baseball Cap`).
3. إضافة لون أو أكثر وإدخال مخزون كل لون (المقاس الموحد `Standard`).
4. التأكد في شبكة الصور من ظهور وجه واحد فقط **`الواجهة الأمامية للقبعة (Front Crown)`** وعدم ظهور الكتف الأيمن أو الأيسر أو الياقة.
5. رفع صورة **Ready** وصورة **Blank** حقيقية للقبعة والتأكد من نجاح الرفع إلى Cloudinary وعدم تشوه نسبة الصورة.
6. فتح محرر المعايرة (`PrintAreaEditorModal`) والتأكد من ظهور القيم الابتدائية (`11 × 5.5 cm`, `300 DPI`, `hat_front_crown`, طرق `DTF`/`Sublimation` فقط دون تطريز)، وتجربة التحريك/التكبير والحفظ.
7. حفظ المنتج ثم إعادة فتحه عبر `/products/[id]/edit` وتعديل نوع القبعة/المخزون/المعايرة والتأكد من حفظها وعودتها كاملة.
8. فتح `/settings/pricing` والتأكد من ظهور خانة `hat_front_crown` بالقيمة الحالية دون تغيير أسعار المنتجات الأخرى.

---

## 11. بيانات وتعليمات تنفيذ المرحلة التالية `HAT-02` (ربط القبعات بـ Design Studio في Store)

لربط منتجات القبعات المُنشأة من Admin مع محرر `Design Studio` في `D:\kenditasarl` خلال المرحلة التالية:

1. **قراءة البيانات من وثيقة المنتج في `D:\kenditasarl\src\app\[locale]\design-studio\[[...productId]]\page.tsx`:**
   - يقرأ المحرر تلقائيًا `category === "hats"`, `customization_config.garmentType === "hat"`, `allowedPlacements: ["hat_front_crown"]`, `calibratedPlacements.hat_front_crown`, `faces.front.printArea`, و`images` (حيث `face: "front"`, `type: "blank"`).
   - يتعرف [`productStudioProfile.ts`](file:///d:/kenditasarl/src/lib/productStudioProfile.ts#L73-L100) بالفعل على `family === "hat"`.
   - يمكن قراءة `data.hat_meta?.hatStyle` لعرض نوع القبعة (Baseball / Snapback / ...) في معلومات المنتج أو دليل الطباعة.
2. **ضبط الواجهة والأوجه في `FabricCanvas.tsx` ومكونات الاستوديو:**
   - قصر أزرار تبديل الأوجه للقبعة في الإصدار الأول على الوجه الأمامي (`front`) مع `hat_front_crown`.
   - الالتزام بقواعد `AGENTS.md`: استخدام التسميات التركية المعتمدة للطباعة (`Baskı Alanı` / `Yerleşim` / `Ön Yüz`) وعدم استخدام `"Konum"`.
   - معالجة التسمية في [`Store/src/lib/pricing.ts:581-585`](file:///d:/kenditasarl/src/lib/pricing.ts#L581-L585) عند احتساب رسوم `hat_front_crown > 0` بدل تسمية `"ترقية مقاس A3"`، ومعالجة أزرار اختيار المقاس في صفحة منتج القبعة والـ Studio لأن المخزون في Firestore مخزن على المفتاح `"Standard"`.
3. **تنبيه هام قبل اختبار طلب إنتاج فعلي للقبعة:**
   - ناتج الحفظ الافتراضي في `PrintAreaEditorModal` ما زال يمرّر `bleedMm` (افتراضي `3` في `PrintAreaEditorModal.tsx:251`) ولم يُعدل ضمن نطاق `HAT-01` التزامًا بالتعليمات؛ لذا عند الوصول إلى توليد ZIP الإنتاج لطلب قبعة في `ProductionFileGenerator` يجب مراعاة بوابة `bleed` في `production-plan.ts:87` ضمن مهمة الإنتاج المخصصة لاحقًا.
