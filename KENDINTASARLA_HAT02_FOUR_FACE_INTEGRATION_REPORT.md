# تقرير تنفيذ المرحلة HAT-02 — تكامل القبعات رباعية الوجوه، إصلاح الصلاحيات، وضبط هندسة الطباعة والتسعير

- **المشاريع المشمولة:**
  - المتجر (`Store`): `D:\kenditasarl`
  - لوحة الإدارة (`Admin`): `D:\kenditasarl\kenditasarl-admin`
- **بيئة Firebase المستهدفة:** `kanditasarl` الحقيقية مع Cloudinary (دون استخدام Emulator أو Mock Seed أو نشر تلقائي لـ Firestore Rules).

---

## 1. ملخص تنفيذي وحالة المهام (Tasks 1 – 9)

| المهمة | الوصف | الحالة |
|---|---|---|
| Task 1 (عاجل) | إصلاح `Missing or insufficient permissions.` عند حفظ التصميم / الإضافة للسلة / الشراء الآن + حراسة `isAnonymous` + مطابقة `checkoutArt` متعددة الألوان | ✅ منفّذ ومختبر |
| Task 2 | حفظ التصميم باسم مستقل (`design_name`) + حفظ كنسخة جديدة بمعرف مستقل (`Save as New Copy`) + إعادة فتح من `/account/designs` والإضافة للسلة مباشرة | ✅ منفّذ |
| Task 3 | توسيع إعدادات القبعة في Admin لتشمل الوجوه الأربعة (`front`, `back`, `right_shoulder`, `left_shoulder`) مع تفعيل/تعطيل مستقل لكل وجه وحفظ التوافق العكسي لمنتجات v1 | ✅ منفّذ |
| Task 4 | رفع صور `Ready` و`Blank` للوجوه الأربعة عبر `normalizeHatImageFile` دون نسخ تلقائي من الأمام، مع تحقق واضح قبل الحفظ لأي وجه مفعّل بدون Blank أو معايرة | ✅ منفّذ |
| Task 5 | توسيع `PrintAreaEditorModal.tsx` للوجوه الأربعة + توحيد نسبة الطول/العرض بين البيكسل والسنتيمتر (`11×5.5` -> `440×220 px`, `8×3` -> `320×120 px`, `6×4` -> `240×160 px`) ومنع الكتابة المتقاطعة | ✅ منفّذ ومختبر |
| Task 6 | دعم الوجوه الأربعة المفعّلة للقبعة في `Design Studio` (`FabricCanvas.tsx` + `design-studio/page.tsx`) بوضع قص طبيعي من التحميل الأول وتسميات صحيحة دون ذكر الكتف/الكم | ✅ منفّذ |
| Task 7 | تسعير المواضع الأربعة للقبعات في Admin `/settings/pricing` + إصلاح منع تكرار رسوم `safety_net` للجانبين في `pricing.ts` + استبدال تسمية `A3 Size Upgrade` | ✅ منفّذ ومختبر |
| Task 8 | تدقيق خط الإنتاج الكامل وتوثيق تعارض `bleed` (`3mm` / `2mm`) مع `production-plan.ts` دون تصفير عشوائي أو تعطيل بوابات الجودة | ✅ موثّق |
| Task 9 | إخفاء زر `3D Preview` للقبعات (`studioProfile.family === 'hat'`) في كل أشرطة الأدوات دون التأثير على الأكواب | ✅ منفّذ ومختبر |

---

## 2. تفاصيل Task 1 — السبب الجذري لخطأ الصلاحيات وإصلاحه + مسار Cart/Checkout

### السبب الجذري المثبت في الكود
1. في [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L7087-L7091) (وقبله في [designService.ts](file:///d:/kenditasarl/src/lib/designService.ts#L4-L11)) كان يتم إرسال الحقل `status: action === 'save' ? 'saved' : 'draft'` ضمن وثيقة `designs/{designId}` عند `addDoc` أو `updateDoc`.
2. في [firestore.rules](file:///d:/kenditasarl/firestore.rules#L161-L170) تمنع القاعدة كتابة الحقل `'status'` من العميل صراحةً:
   - في `create`: `!request.resource.data.keys().hasAny(['is_approved', 'approved_by', 'approved_at', 'status', 'royalty_rate', 'market_price', 'designer_payout'])`
   - في `update`: `!request.resource.data.diff(resource.data).affectedKeys().hasAny([..., 'status', ...])`
   - وبسبب رفض `designs` مباشرةً كان مسار `Save` و`Add to Cart` و`Buy Now` يفشل قبل الوصول إلى `/api/cart/add` برسالة `Missing or insufficient permissions.`.
3. **ثغرة المصادقة المجهولة (`isAnonymous`):** كانت عدة مواضع في [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) تفحص `if (!auth?.currentUser)` دون فحص `auth.currentUser.isAnonymous`، رغم أن `isCustomer()` في `firestore.rules` و`checkoutClient.ts` يرفضان الجلسة المجهولة.
4. **توافق هندسة الصور متعددة الألوان مع Checkout:** كان [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L373-L407) يقارن `snapshot.printAreas[faceId]` فقط مع `product.customization_config.faces[faceId].printArea` متجاهلاً `image_geometries` الخاصة بصورة اللون المختار التي يحمّلها الاستوديو عبر `resolveImagePrintAreaGeometry`. تم تحديث `checkoutArt.ts` لاستخدام `resolveImagePrintAreaGeometry` لصورة اللون المناظر مع الإبقاء على التحقق الصارم مقابل إعدادات Admin المخزنة في Firestore.

### الإصلاحات المنفذة
- استبدال `status` بالحقل المسموح `design_state` (`'saved' | 'draft'`) في [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) و[designService.ts](file:///d:/kenditasarl/src/lib/designService.ts)، وقراءة `design.design_state || design.status` في [account/designs/page.tsx](file:///d:/kenditasarl/src/app/[locale]/account/designs/page.tsx) للحفاظ على التوافق مع الوثائق القديمة.
- فرض التحقق `!auth?.currentUser || auth.currentUser.isAnonymous` في إجراءات الحفظ والإضافة للسلة والشراء والكتابة في `user_uploads` وشارة الحساب في الشريط العلوي.
- ملاحظة اختيارية لـ Firestore Rules (لم يتم نشر أي تعديل تلقائي): الحل في العميل يعمل مباشرةً مع القواعد المنشورة حالياً دون الحاجة لتعديلها؛ وفي حال الرغبة مستقبلاً بالسماح بقيمة `design_state` فقط أو الإبقاء على القواعد كما هي، فالقواعد الحالية متوافقة تماماً ولا تتطلب تغيير الحقول المحمية.

---

## 3. تفاصيل Task 2 — حفظ التصميم باسم مستقل، حفظ نسخة جديدة، وإعادة الفتح

- إضافة حالة `designName` ونافذة الحفظ المسماة (`isSaveDialogOpen`) في [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx):
  - حفظ حقل `design_name` داخل وثيقة `designs` (مع تعبئة افتراضية باسم المنتج واللون وفق اللغة النشطة).
  - استعادة `data.design_name` عند فتح التصميم عبر `?designId=...`.
  - إتاحة زر **"حفظ كنسخة جديدة مستقلة / Save as New Copy / Yeni Kopya Olarak Kaydet"** عندما يكون هناك تصميم مفتوح مسبقاً، بحيث يصفّر `currentDesignIdRef.current = null` قبل `addDoc` لإنشاء وثيقة مستقلة بمعرف جديد دون المساس بالتصميم السابق أو `products`.
- تحديث صفحة حسابي [account/designs/page.tsx](file:///d:/kenditasarl/src/app/[locale]/account/designs/page.tsx) لعرض `design.design_name` وحالة التصميم وزر مباشر للإضافة إلى السلة (`checkoutCall('cart/add', ...)`) أو إعادة الفتح في الاستوديو.
- إضافة مفاتيح الترجمة الثلاثية بالكامل (`ar`, `tr`, `en`) في [ar.json](file:///d:/kenditasarl/messages/ar.json)، [tr.json](file:///d:/kenditasarl/messages/tr.json)، و[en.json](file:///d:/kenditasarl/messages/en.json) بتطابق تام (684 مفتاحاً في كل ملف).

---

## 4. تفاصيل Tasks 3, 4, 5 — تكامل الوجوه الأربعة للقبعات في Admin ونسبة الأبعاد

### 1. تعريف الوجوه الأربعة المعتمد (`HAT_SUPPORTED_FACES` و`PRINT_CONFIG.hat`)
| المعرّف الداخلي للوجه | معرّف الموضع (`placementId`) | التسمية العربية | التسمية التركية (وفق AGENTS.md) | المقاس الموصى به (300 DPI) | الإحداثيات المتزنة على 1000×1000 px |
|---|---|---|---|---|---|
| `front` | `hat_front_crown` | الواجهة الأمامية للقبعة | Ön Yüz / Ön Taç | `11 × 5.5 cm` | `440 × 220 px` (`left: 280, top: 340`) |
| `back` | `hat_back_arch` | الجهة الخلفية للقبعة | Arka Yüz / Arka Kemer | `8 × 3 cm` | `320 × 120 px` (`left: 340, top: 360`) |
| `right_shoulder` | `hat_right_side` | الجانب الأيمن للقبعة | Sağ Yan | `6 × 4 cm` | `240 × 160 px` (`left: 380, top: 400`) |
| `left_shoulder` | `hat_left_side` | الجانب الأيسر للقبعة | Sol Yan | `6 × 4 cm` | `240 × 160 px` (`left: 380, top: 400`) |

### 2. سبب ونتيجة إصلاح تشويه الأبعاد (`400×240 px` مقابل `11×5.5 cm`)
- **السبب الجذري السابق:** في HAT-01 كان `PrintAreaEditorModal.tsx` يُنشئ مستطيلاً افتراضياً بنسبة `400 × 240 px` (`1.667:1`) مع أبعاد فيزيائية `11 × 5.5 cm` (`2.0:1`)، وكان `getBasePhysicalDimensions` يرجع `{ baseW: 24, baseH: 18 }` (غير متناظر `1.333:1` رغم كون الموكاب مربعاً `1000×1000`) مما ينتج معاملات قياس غير متساوية (`sx !== sy`) ويكسر شرط التناسب الصارم في [production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L94).
- **الحل المطبّق في [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx):**
  - إرجاع أساس متناظر للقبعات في `getBasePhysicalDimensions` (`baseW = 25`, `baseH = 25 * (nh / nw)`).
  - ربط المعايرة الابتدائية و`handleNormalizeActiveMockup` بدالة `getHatFaceCalibrationDefaults(face)` لحساب الارتفاع انطلاقاً من نسبة `cmH / cmW`، وزيادة دقة التقريب في السنتيمتر إلى منزلتين عشريتين أثناء السحب/التحجيم، ومزامنة `calibratedPlacements` مع `imagesState[currentImageIndex].printArea` للوجه النشط فقط دون التأثير على باقي الوجوه.
- إضافة التحقق الصارم قبل حفظ منتج القبعة في [products/new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx) و[products/[id]/edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) لتنبيه المدير عند تفعيل وجه للقبعة دون صورة `Blank` أو معايرة، مع الحفاظ التام على منتجات v1 ذات الوجه الأمامي فقط دون أي ترحيل إجباري.
- إزالة الفلتر القديم الذي حصر القبعات في `hat_front_crown` داخل [CustomizationSection.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx)، وإضافة أزرار تفعيل/تعطيل مستقلة لكل وجه من وجوه القبعة الأربعة متزامنة مع `faces[faceId].enabled` و`allowedPlacements`.

---

## 5. تفاصيل Tasks 6, 7, 9 — Design Studio والتسعير وإخفاء 3D للقبعات

- **فلترة الوجوه في المتجر:** تحديث [design-studio/[[...productId]]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx) و[FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) بحيث لا يظهر في شريط تبديل الوجوه إلا الوجوه المفعّلة من Admin (`enabled !== false`) والتي تملك صورة `Blank` صالحة.
- **التسميات والقص (`Clipping`):**
  - استبدال تسميات `الكتف الأيمن/الأيسر` و`Sağ Kol / Sol Kol` في شريط الوجوه وفي `getFaceDisplayName` عندما يكون `studioProfile.family === 'hat'` إلى `الجانب الأيمن / الجانب الأيسر` و`Sağ Yan / Sol Yan` و`Right Side / Left Side`.
  - التحقق من أن `prepareAndAddObject` و`addText` و`useEffect` الخاص بمقاس الموكاب الطبيعي تطبق `applyPrintBoundaryClip` منذ التحميل الأول مباشرةً مع السماح بالحركة الحرة بدون جدار اصطدام.
- **التسعير في [settings/pricing/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx) و[pricing.ts](file:///d:/kenditasarl/src/lib/pricing.ts):**
  - إضافة تسعير `hat_back_arch` (افتراضي `35 ₺`)، `hat_right_side` (`25 ₺`)، `hat_left_side` (`25 ₺`) بجانب `hat_front_crown` (`0 ₺`) في لوحة الإدارة.
  - إصلاح ثغرة في `pricing.ts` كانت تتسبب في احتساب رسوم `safety_net_left_sleeve` / `safety_net_right_sleeve` فوق `hat_left_side` / `hat_right_side` (لأن الفحص القديم كان يتحقق فقط من `!sleeveList.includes('left_sleeve')`).
  - إصلاح تسمية الترقية في `pricing.ts` لمنع ظهور `A3 Size Upgrade` مع القبعات.
- **إخفاء زر 3D للقبعات:** إخفاء أزرار المعاينة ثلاثية الأبعاد عندما `studioProfile.family === 'hat'` في الأشرطة العلوية والمحمولة داخل [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx).

---

## 6. تفاصيل Task 8 — تدقيق خط الإنتاج وتوثيق تعارض `bleed` مع `production-plan.ts`

- **المشكلة المثبتة في الكود:**
  - يضع [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx#L252) (وكذلك قيم البداية في `customizationConfig.ts`) قيمة `bleed` غير صفرية (`3` أو `2` مم) في `printArea`، وتُنسخ إلى `customization_config` ثم إلى `production_snapshot`.
  - في المقابل يفرض [production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L87) الشرط التالي:
    ```ts
    if (area?.bleed || area?.bleedMm || area?.clipPath || (area?.shape && area.shape !== "rectangle")) throw Error("MAPPING");
    ```
  - كما يتحقق [production-zip.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-zip.ts#L125-L126) من مطابقة أبعاد PNG تماماً مع `Math.round(physicalWidthCm / 2.54 * targetDPI)` بدون توسيع الهامش الفعلي للـ `bleed`.
- **لماذا لم نُصفّر `bleed` أو نعطّل البوابة عشوائياً:** لأن تصفير `bleed` يخفي المتطلب الفعلي للمطبعة عند التصدير، كما أن إزالة التحقق من `production-plan.ts` دون توسيع لوحة الإخراج الفعلي في المخرجات يؤدي إلى ملف طباعة يفتقر لهوامش القص رغم إعلانه بوجود `bleed`.
- **الحل المعماري المقترح لإغلاق الفجوة في مرحلة الإنتاج القادمة:**
  1. تحديد مصدر حقيقة واضح لـ `bleedMm`: إما أن يضيف مُصدّر الإنتاج (`production-plan.ts` + `production-zip.ts` + مصيّر PNG) توسيع اللوحة الفعلي بمقدار `2 * bleedMm` ملم بالبكسل (`pixelWidth = cmToPx(physicalWidthCm + bleedMm*0.2)`, ضبط `outputTransform` مع إزاحة داخلية للـ `bleed`) مع تحديث `manifest.files[].bleed`.
  2. أو الفصل الصريح بين **`bleedGuidelinesMm`** (كمرجع إرشادي بصري للعميل والمصمم فقط لا يغيّر أبعاد ملف الطباعة المقصوص) وبين **`outputBleedMm`** (الذي يوسّع فعلياً إطار الـ PNG النهائي)، بحيث يمرّر Snapshot الإنتاجي التحقق في `production-plan.ts` بدون كسر بوابات الجودة.

---

## 7. نتائج الاختبارات والفحص الفعلي (Verified Execution Outputs)

تم تنفيذ كافة الأوامر التالية بعد آخر تعديل وبدون أي أخطاء:

1. **فحص Store JSX & TypeScript:**
   - `npx tsc --noEmit` -> Exit Code `0`
   - `npm run check:canvas` -> AST & JSX + full TypeScript passed cleanly.
   - `npm run build` (`D:\kenditasarl`) -> Exit Code `0` (بناء جميع المسارات والـ API Routes والصفحات الساكنة `15/15`).
2. **فحص Admin TypeScript & Build:**
   - `npx tsc --noEmit` (`D:\kenditasarl\kenditasarl-admin`) -> Exit Code `0`.
   - `npm run build` (`D:\kenditasarl\kenditasarl-admin`) -> Exit Code `0` (بناء جميع المسارات وصفحات الإدارة `23/23`).
3. **الاختبارات الآلية المنفذة بعد آخر تعديل:**
   - [pricing.test.ts](file:///d:/kenditasarl/src/lib/pricing.test.ts): `15/15` PASSED.
   - [coordinateMapping.test.ts](file:///d:/kenditasarl/src/lib/coordinateMapping.test.ts): `10/10` PASSED.
   - [crossProjectIntegration.test.ts](file:///d:/kenditasarl/src/lib/crossProjectIntegration.test.ts): `22/22` PASSED.
   - [studioFaceIsolation.test.ts](file:///d:/kenditasarl/src/lib/studioFaceIsolation.test.ts): `6/6` PASSED.
   - [hat02Integration.test.ts](file:///d:/kenditasarl/src/lib/hat02Integration.test.ts): جميع اختبارات تسعير الوجوه الـ4 للقبعة، منع الـ Double Charge، تساوي نسبة البيكسل/السنتيمتر (`<= 0.001`)، تطابق مفاتيح الترجمة الثلاثية (`684` مفتاح)، واستبعاد حقل `status` من `designs` + إخفاء `3D` للقبعات PASSED.
   - [printAreaEditor.test.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/printAreaEditor.test.ts): `5/5` PASSED.
