# تقرير تنفيذ المرحلة CASE-01: إدارة وتكوين منتجات كفرات الهواتف في لوحة Admin (`KENDINTASARLA_CASE01_ADMIN_IMPLEMENTATION_REPORT.md`)

---

## 1. الملخص التنفيذي ونطاق المرحلة (Scope)

تم تنفيذ المرحلة **CASE-01: Phone Case Admin Configuration** بالكامل داخل لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`) دون أي تعديل على كود المتجر أو محرر التصميم (`D:\kenditasarl\src\*`، `FabricCanvas.tsx`) أو السلة والدفع (`checkout.ts`) أو محرك التصدير (`production-renderer.ts`) أو قواعد الأمان (`firestore.rules`) أو بيانات Firebase الحية.

تؤسس هذه المرحلة البنية الإدارية الكاملة لمنتجات أغلفة/كفرات الهواتف في Admin لتغطي:
- سجل ديناميكي كامل لـ **ماركات الهواتف (`phone_brands`)** و**موديلات الهواتف (`phone_models`)** مع معرفات ثابتة وغير قابلة للتغيير وحماية ضد الحذف المرجعي.
- دعم وضعي المنتج (`single_model` و`multi_model`) وربط كل متغير بموديل هاتف ولون وخامة ونوع كفر وسعر ومخزون مستقلين.
- فصل صور `Ready` و`Blank` و`Gallery Extra` لكل `(modelId + hex)` عبر المفتاح `variantKey` بدون تمديد تلقائي (`normalizeGarmentImageFile`) وبدون أي نسخ تلقائي للموكاب أو المعايرة بين موديلات مختلفة.
- تفعيل معايرة **v2** في `PrintAreaEditorModal.tsx` لكفرات الهواتف (`usesV2Calibration = isHat || isPhoneCase`): قفل التناسب الهندسي، `safeMarginMm` (الافتراضي `2` مم)، قفل `outputBleedMm = 0`، وتحديد الانعكاس (`mirrorMode` / `mirrorByMethod`) صراحةً.
- محرر قناع الطباعة (`PhoneCaseMaskEditor.tsx`) الداعم لأنواع `rectangle` و`png_alpha_mask` و`svg_path` مع مناطق استثناء الكاميرا والحساسات (`exclusions[]`) وبوابة أمان صريحة تمنع إطلاق الأقنعة غير المستطيلة للإنتاج قبل استكمال `CASE-04`.
- مدقق جاهزية رباعي المستويات (`validatePhoneCaseReadiness`) يفصل بين الجاهزية الإدارية وجاهزية عقد الاستوديو وحظر النشر العام (`storePublishReady: false`) وحالة جاهزية الإنتاج.

---

## 2. مراجعة العقد القائم بين Store وAdmin والفجوات المعالجة

### الثوابت المعتمدة والملزم الحفاظ عليها:
- معرف القسم (`category` / `category_id`): `"phone_cases"`
- نوع المنتج والقطعة في التخصيص (`productType` / `garmentType`): `"phone_case"`
- الوجه القابل للطباعة في الإصدار الأول (`printableFaces`): `["front"]` (الجهة الخلفية الخارجية للكفر)
- المواضع المعتمدة (`allowedPlacements`): `["phone_full_back", "phone_lower_badge"]` والافتراضي `defaultPlacementId: "phone_full_back"`
- استراتيجية الطباعة: `"sublimation_only"` عبر `Sublimation` (مع تصحيح حقل `allowedPrintMethods` لقسم `phone_cases` في `customizationConfig.ts` إلى `['Sublimation']` وإلغاء `bleed: 3` الافتراضي ليصبح `bleed: 0`, `safeMarginMm: 2`, `outputBleedMm: 0`)

### الفجوات التي تم ردمها في `CASE-01`:
1. لم يكن هناك سجل مركزي لماركات وموديلات الهواتف في Admin (`phone_brands` / `phone_models`).
2. كانت صفحتا `products/new` و`products/[id]/edit` تطبقان معالجة الملابس (`normalizeGarmentImageFile`) وتسقطان على أوجه الملابس (`APPAREL_SUPPORTED_FACES`) أو تسرّبان معايرة موكاب لون/موديل إلى آخر عبر `facePrintAreaMap`.
3. كان مسار `/api/order-operations` يقتصر على حقول الملابس في وثيقة `variants/{variantId}`، ما يؤدي إلى فقدان `brandId` و`modelId` و`caseType` و`material` و`price` و`blankImageUrl` و`readyImageUrl` و`galleryImageUrls` و`printMaskId` و`calibrationRevision`.
4. لم تكن هناك واجهة تسعير لمواضع كفرات الهواتف (`phone_full_back` و`phone_lower_badge`) في `/settings/pricing`.
5. لم يكن هناك عقد أو محرر لأقنعة الكاميرا والحواف (`PhoneCasePrintMask`) أو فحص جاهزية مخصص لكفرات الهواتف.

---

## 3. نموذج البيانات وعقد كفرات الهواتف (`phoneCase.ts` & `customizationConfig.ts`)

تم إنشاء `kenditasarl-admin/src/lib/phoneCase.ts` لتعريف العقود والدوال النقية التالية:
- المجموعات:
  - `PHONE_BRANDS_COLLECTION = "phone_brands"`
  - `PHONE_MODELS_COLLECTION = "phone_models"`
- `PhoneBrandRecord`: يحمل `id` ثابتاً غير معتمد على تغير الأسماء، `name_ar` / `name_tr` / `name_en`، `logoUrl?`، `isActive`، `archived?`، `sortOrder`.
- `PhoneModelRecord`: مرتبط بـ `brandId`، ويحمل `id` ثابتاً، أسماء ثلاثية اللغات، `referenceImageUrl?`، `isActive`، `archived?`، `sortOrder`.
- `PhoneCaseMeta` (`schemaVersion: 1`):
  - `selectionMode`: `"single_model" | "multi_model"`
  - `caseType`: `PhoneCaseBodyType` (`"hard_2d_sublimation" | "tpu_silicone" | "bumper_shockproof" | "magsafe_hybrid" | "transparent_clear"`)
  - `material`: `PhoneCaseMaterial` (`"polycarbonate_alu_plate" | "tpu_soft" | "tpu_pc_hybrid" | "silicone" | "clear_acrylic"`)
  - `printTechnology`: `"2d_sublimation"` (التقنية النشطة في الإصدار الأول) مع `plannedTechnologies` الوصفية للمستقبل (`"3d_full_wrap"`, `"uv_printing"`, `"transparent_case"`)
  - `printableFaces`: `["front"]`
  - `brandIds: string[]`, `modelIds: string[]`
  - `masks: Record<string, PhoneCasePrintMask>`
  - `variantMetadata?: Record<string, ...>`
- دوال مساعدة موحدة في `phoneCase.ts`:
  - `makePhoneCaseVariantKey(modelId, hex)` لعزل صور ومعايرة كل `(موديل + لون)`.
  - `computePhoneCaseMaskRevision` و`computeCalibrationRevision` (تجزئة FNV-1a حتمية بطول 16 خانة سداسية عشرية).
  - `buildDefaultRectangleMask`, `validatePhoneCasePrintMask`, `isNonRectangularPhoneCaseMask`, `isSafeSvgPathData`.
  - `createDefaultPhoneCaseMeta`, `buildPhoneCaseMetaPayload`, `buildPhoneCaseVariantFirestoreData` لمنع تكرار منطق التجميع بين `new/page.tsx` و`edit/page.tsx`.
- تحديث `customizationConfig.ts`:
  - إضافة حقول اختيارية في `ProductImageItem` و`ImageSpecificGeometry`: `variantKey?`، `brandId?`، `modelId?`، `galleryExtra?`.
  - إضافة `phone_case_meta?: PhoneCaseMeta` إلى `CustomizationConfig`.

---

## 4. إدارة الماركات والموديلات الديناميكية (`/api/phone-catalog` & `/settings/phone-models`)

### أ. واجهة API محمية للمشرفين: `kenditasarl-admin/src/app/api/phone-catalog/route.ts`
- محمية عبر `verifyAdmin(req)` باستخدام `authorize(req, true, false)` + التحقق الصريح من وجود `admins/{uid}` بدور `admin` أو `superadmin` عبر Firebase Admin SDK (`serverDb()`).
- **GET**: يرجع `{ brands, models }` مرتبة حسب `sortOrder` مع `Cache-Control: no-store`.
- **POST**: يدعم الأفعال:
  - `save_brand`: إنشاء أو تعديل ماركة مع توليد `id` ثابت عند الإنشاء عبر `slugToImmutableId("brand", ...)` والتحقق من روابط الشعار `https://`.
  - `save_model`: التحقق من وجود `brandId`، وتوليد `id` ثابت عند الإنشاء، والتحقق من رابط الصورة المرجعية `https://`.
  - `toggle_brand` / `archive_brand` و`toggle_model` / `archive_model`: دعم التفعيل/التعطيل والأرشفة، مع منع الحذف النهائي (`hardDelete: true`) وإرجاع HTTP `409` (`BRAND_IN_USE` / `MODEL_IN_USE`) إذا كانت الماركة مرتبطة بموديلات أو كانت الماركة/الموديل مستخدمين في منتجات `phone_cases`.
  - `reorder`: إعادة ترتيب الماركات أو الموديلات بدفعة واحدة (`batch.commit()`).

### ب. شاشة الإعدادات: `kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx`
- مرتبطة من الشريط الجانبي في `kenditasarl-admin/src/app/(admin)/layout.tsx` تحت عنوان **"ماركات وموديلات الهواتف"**.
- تتيح إنشاء/تعديل/تفعيل/تعطيل/أرشفة وترتيب الماركات والموديلات ورفع صور اختيارية عبر Cloudinary دون الحاجة لتعديل الكود أو القواميس الثابتة.

---

## 5. إدارة المتغيرات، التسعير، والصور المستقلة (`PhoneCaseConfigPanel.tsx`)

تم إنشاء المكون `kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx` وربطه في صفحتي إنشاء وتعديل المنتج عند اختيار قسم `phone_cases`:
- **إعدادات الغلاف العامة**: التبديل بين `multi_model` و`single_model`، واختيار `caseType` و`material` الافتراضيين، وعرض تقنية `2d_sublimation` النشطة مع إشارات توضيحية للأنماط المستقبلية.
- **مصفوفة المتغيرات (`PhoneCaseVariantDraft[]`)**:
  - لكل صف `(brandId + modelId + hex)` معرف UUID ثابت (`crypto.randomUUID()`)، واسم لون ثلاثي اللغات، وسعر مستقل اختياري (`price: number | null` — عند تركه فارغاً يُورث `base_price` في المتجر تلقائياً via `sku.data.price ?? p.base_price` داخل `checkout.ts`)، ومخزون (`stock >= 0` يُحفظ في `sizes: { Standard: stock }`)، وخيارات `caseType` و`material` وحالة تفعيل المتغير `isActive`.
- **عزل الصور الكامل**:
  - رفع **صورة المتجر الجاهزة (`Ready`)** و**قالب التصميم الفارغ (`Blank`)** و**صور المعرض الإضافية (`Gallery Extra`)** لكل متغير بمفتاحه `variantKey = makePhoneCaseVariantKey(modelId, hex)`.
  - يتم رفع ملفات كفرات الهواتف بأبعادها الأصلية كما هي (`fileToUpload = file`) بدون تشغيل `normalizeGarmentImageFile` أو `normalizeHatImageFile`.
  - لا يتم نسخ أي صورة `Blank` أو معايرة `printArea` من موديل هاتف إلى آخر في الواجهة أو الحفظ أو إعادة التحميل.

---

## 6. المعايرة الهندسية v2 ومحرر قناع الطباعة (`PrintAreaEditorModal.tsx` & `PhoneCaseMaskEditor.tsx`)

### أ. تحديثات `kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx`:
- توحيد مسار المعايرة الحديثة عبر `const usesV2Calibration = isHat || isPhoneCase;`.
- تفعيل قفل التناسب الهندسي بين مستطيل البكسل والأبعاد الفيزيائية بالسنتيمتر، وعرض نسبة التفاوت والـ PNG المتوقع.
- تفعيل حقلي `safeMarginMm` (افتراضي `2` مم لكفرات الهواتف) و`outputBleedMm` (مقفول على `0` مم).
- فرض اختيار `mirrorMode` / `mirrorByMethod` صراحةً دون تعبئة تلقائية مخفية.
- تحديث منطق المطابقة في `PrintAreaEditorModal.tsx` (`initialIdx` و`getColorInfo`) وفي `onSaveAll` داخل `new/page.tsx` و`edit/page.tsx` للاعتماد على `variantKey` عندما يكون المنتج `phone_case` لمنع التصادم بين موديلين بنفس اللون `#000000`.

### ب. محرر قناع الطباعة: `kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx`:
- يعرض معاينة بصرية للقناع فوق صورة `Blank` المعايرة ومستطيل الطباعة.
- يدعم ثلاثة أشكال للقناع (`kind`):
  1. `rectangle` (مستطيل قياسي متوافق مباشرةً مع محرك الإنتاج).
  2. `png_alpha_mask` (قناع PNG شفاف مرفوع على Cloudinary مع دلالة صريحة: `maskSemantic = "alpha_opaque_printable"` حيث Alpha `>= 128` قابل للطباعة وAlpha `0` مستبعد، ولون القناع بصري فقط).
  3. `svg_path` (حدود خارجية + استثناءات كاميرا/حساسات `exclusions[]` بدلالة `"geometric_cutout"` مع فحص أمان المسار عبر `isSafeSvgPathData`).
- يحسب ويحدث `maskRevision` عند كل حفظ، ويُبقي `productionEngineSupported` مضبوطاً على `false` تلقائياً لأي قناع غير مستطيل أو يحتوي على فتحات استثناء مع تحذير واضح بأن تصدير الأقنعة غير المستطيلة يكتمل في `CASE-04`.

---

## 7. التسعير، التخصيص، الحفظ، وبوابة الجاهزية (`validatePhoneCaseReadiness`)

- **`settings/pricing/page.tsx`**: إضافة قسم تسعير مواضع كفرات الهواتف (`phone_full_back` و`phone_lower_badge`) داخل إعدادات الأسعار.
- **`CustomizationSection.tsx`**: التعامل التلقائي مع `phone_case` باستراتيجية `sublimation_only` وعرض تسمية الوجه **"ظهر الغلاف"**.
- **`order-operations/route.ts`**: توسيع معاملة `catalog` لحفظ واستبقاء حقول كفرات الهواتف الاختيارية على مستند `variants/{variantId}` (`brandId`, `modelId`, `caseType`, `material`, `price`, `blankImageUrl`, `readyImageUrl`, `galleryImageUrls`, `printMaskId`, `calibrationRevision`, `isActive`) دون المساس بسلوك التيشيرتات والهوديز والأكواب والقبعات.
- **`products/new/page.tsx` و`products/[id]/edit/page.tsx`**:
  - حفظ `phone_case_meta` داخل `productData` و`customization_config.phone_case_meta`.
  - منع fallback عبر `facePrintAreaMap` أو `faces[face].printArea` عند الحفظ أو إعادة التحميل لكفرات الهواتف حتى لا ترث موديلات أخرى معايرة موديل آخر.
  - تطبيق حارس النشر في `validatePhoneCaseReadiness` (`phoneCaseValidation.ts`):
    - **`adminConfigured`**: يكتمل عند سلامة ربط الماركة/الموديل، عدم تكرار `variantId` أو `(modelId + hex)`، صلاحية السعر والمخزون، وجود صورة `Blank` مستقلة ومعايرتها بنسبة تفاوت `<= 0.1%` و`Target DPI >= 150` و`outputBleedMm === 0` و`safeMarginMm >= 0` وتحديد `mirror` صراحةً وصلاحية القناع.
    - **`studioContractReady`**: سلامة عقد التخصيص للمتغيرات الجاهزة.
    - **`storePublishReady`**: مضبوط عمداً على `false` في `CASE-01` حتى استكمال ربط المتجر (`CASE-02`) والسلة والدفع (`CASE-03`)، ما يسمح بحفظ المنتجات كاملة كمسودة (`is_active: false`) ويمنع تفعيلها للعملاء قبل الأوان.
    - **`productionReleaseReady`**: يكون `true` فقط عند اكتمال Admin وخلو القناع من القص غير المستطيل/استثناءات الكاميرا (التي تنتظر `CASE-04`).

---

## 8. نتائج الاختبارات الآلية وبناء الإنتاج

### أ. فحوص مشروع Admin (`D:\kenditasarl\kenditasarl-admin`):
1. `npx tsc --noEmit`: نجح بكود خروج `0` (بدون أي أخطاء).
2. `..\tests\firestore\node_modules\.bin\tsx.cmd --test src\lib\phoneCaseAdmin.test.ts`: نجحت **4 / 4** حالات اختبار:
   - ثبات عقد `phone_cases` الافتراضي (`sublimation_only`, `front`, `phone_full_back`, `phone_lower_badge`).
   - عزل المتغيرات المتطابقة اللون (`#000000`) بين موديلين مختلفين ومنع تسرب موكاب/معايرة أحدهما للآخر.
   - رفض تفاوت النسبة الهندسية `> 0.1%`، غياب إعداد `mirror` الصريح، وقيم `outputBleedMm !== 0`.
   - فحص أمان مسارات SVG، تحديث `maskRevision`، وبوابة الحظر الرباعية (`adminConfigured: true`, `studioContractReady: true`, `storePublishReady: false`, `productionReleaseReady: false` عند وجود استثناء كاميرا غير مستطيل).
3. `..\tests\firestore\node_modules\.bin\tsx.cmd src\lib\printAreaEditor.test.ts`: نجحت **5 / 5** اختبارات لمحرر منطقة الطباعة البصرية.
4. `npm run build` (Next.js 16.3.0 Turbopack): نجح البناء الكامل وتوليد **25 / 25** مساراً وصفحةً شاملة `/settings/phone-models` و`/api/phone-catalog` و`/products/new` و`/products/[id]/edit` و`/settings/pricing`.

### ب. فحوص عدم التراجع في مشروع Store / Production (`D:\kenditasarl`):
1. `npm run check:canvas`: نجح فحص AST وJSX لـ `FabricCanvas.tsx` مع `tsc --noEmit` بنجاح كامل.
2. `npx tsc --noEmit` (المتجر): نجح بكود خروج `0`.
3. `.\tests\firestore\node_modules\.bin\tsx.cmd --test tests/production/hat03-snapshot-integrity.mts tests/production/hat03-recovery.mts tests/production/hat03-verification.mts tests/production/phase4a.mts`: نجحت **13 / 13** حالة اختبار بدون أي فشل أو تخطٍ.

### ملاحظة هامة حول `firestore.rules`:
لم يتم تعديل `firestore.rules` في هذه المرحلة التزاماً بنطاق CASE-01. تعمل قراءة وكتابة `phone_brands` و`phone_models` في Admin عبر المسار الخادمي المعتمد (`/api/phone-catalog` باستخدام Firebase Admin SDK). وعند الانتقال إلى **CASE-02** لقراءة الماركات والموديلات من واجهة عميل المتجر مباشرة، يلزم إضافة قواعد قراءة عامة للمجموعتين (`match /phone_brands/{id}` و`match /phone_models/{id}` مع `allow read: if true; allow write: if isCustomer() && isAdmin();`) قبل الاعتماد على Firestore Client SDK في المتجر.

---

## 9. ملخص الملفات المتأثرة وخطة المراحل القادمة

### الملفات المنشأة في `kenditasarl-admin`:
- `kenditasarl-admin/src/lib/phoneCase.ts`
- `kenditasarl-admin/src/lib/phoneCaseValidation.ts`
- `kenditasarl-admin/src/lib/phoneCaseAdmin.test.ts`
- `kenditasarl-admin/src/app/api/phone-catalog/route.ts`
- `kenditasarl-admin/src/app/(admin)/settings/phone-models/page.tsx`
- `kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx`
- `kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx`

### الملفات المعدلة في `kenditasarl-admin`:
- `kenditasarl-admin/src/lib/customizationConfig.ts`
- `kenditasarl-admin/src/app/(admin)/layout.tsx`
- `kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx`
- `kenditasarl-admin/src/app/api/order-operations/route.ts`
- `kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx`
- `kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx`
- `kenditasarl-admin/src/app/(admin)/products/new/page.tsx`
- `kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx`

### الجاهزية للمراحل التالية:
- **CASE-02 (Store & Design Studio):** تفعيل اختيار الماركة والموديل واللون وقراءة صورة `Blank` ومعايرة `image_geometries` و`masks[modelId]` في الاستوديو + تحديث `firestore.rules` ورسائل الترجمة `messages/{ar,tr,en}.json`.
- **CASE-03 (Cart & Checkout):** تمرير `brandId` و`modelId` و`variantKey` و`maskRevision` مع الطلب والتحقق في `checkout.ts` و`checkoutArt.ts`.
- **CASE-04 (Production Output & Mask Clipping):** دعم قص وتصدير الأقنعة غير المستطيلة وفتحات الكاميرا (`png_alpha_mask` و`svg_path` و`exclusions[]`) في `production-plan.ts` و`production-renderer.ts` لفتح بوابة `productionReleaseReady`.
