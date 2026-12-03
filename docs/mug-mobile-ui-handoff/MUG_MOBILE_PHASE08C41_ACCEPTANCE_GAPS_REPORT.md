# تقرير فحص ومطابقة أدلة القبول النهائي — Kendin Tasarla
## المرحلة: Phase 08C.4.1: Final Acceptance Evidence Reconciliation
**التاريخ:** 20 نوفمبر 2026  
**معرّف التتبع الثابت (Trace ID):** `TRACE-MUG-08C41-20261120-RECON`  
**البيئة:** بيئة التطوير المعزولة محليًا (Isolated Local Emulator: Store 3000, Admin 3001, Auth 19099, Firestore 18080)  
**حزمة الأدلة المرفقة:** `docs/mug-mobile-ui-handoff/phase08c41_reconciliation.zip`

---

## 1. جدول القرارات الرسمية المستقلة (Formal Acceptance Decisions)

| القرار | الحالة | الملخص والسبب الجذري |
| :--- | :---: | :--- |
| **1. CLIENT_SERVER_PRICE_PARITY** | **BLOCKED** | اختلاف التسعير بين العميل والخادم: العميل يحسب **195 ₺** بينما الخادم يعتمد **170 ₺** بسبب عيب تكرار الوجه (`duplicate face bug`) في [FabricCanvas.tsx:1605](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L1605). في 08C.4 ظهر 145 ₺ لأن ملصق VIP فشل في التحميل (404 Unsplash). |
| **2. REAL_CART_FLOW** | **BLOCKED** | حفظ التصميم وإضافته للسلة من واجهة الهاتف محظور بقواعد أمان فايربيس؛ العميل يرسل `status: 'draft'` في [FabricCanvas.tsx:7185](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L7185) ما ينتهك [firestore.rules:161](file:///d:/kenditasarl/firestore.rules#L161) (`PERMISSION_DENIED`). تدفق السلة خادميًا يعمل بنجاح 100%. |
| **3. ORDER_SNAPSHOT_FIDELITY** | **PASS** | عنصر الطلب يخزن `production_snapshot` غير قابل للتعديل (`is_immutable_snapshot: true`، `snapshot_version: 1`) يحفظ مواصفات الطباعة وأبعاد الكوب وتجزئة الأصول بدقة قطعية تحمي ملفات الإنتاج من أي تغيير مستقبلي. |
| **4. PRODUCTION_RENDERER_TRACEABILITY** | **PASS** | سلسلة بيانات غير منقطعة ومكتملة من `production_snapshot` للطلب التجريبي إلى محرك الإنتاج الحقيقي في Admin (`buildPackage`) منتجة ملف طباعة 300 DPI وZIP و`production_manifest.json` مع فحص Effective DPI بنجاح (254 DPI). |
| **5. ARABIC_PRINT_BOUNDARIES** | **PASS** | تم التحقق من النص العربي الطويل، ظهور تحذير تجاوز الحدود، عمل زر ملاءمة منطقة الطباعة (`Baskı Alanına Sığdır`) تلقائيًا، وثبات النص داخل المعاينة ثلاثية الأبعاد وملف الطباعة النهائي دون قص غير مقصود. |
| **6. CLOUD_SAVE_VERIFICATION** | **BLOCKED** | استعادة المسودة عبر LocalStorage تعمل بنجاح عند إعادة تحميل المتصفح، ولكن الحفظ السحابي الفعلي في Firestore يفشل من جهة العميل بسبب انتهاك حقل `status` لقواعد الأمان. LocalStorage لا يعد حفظًا سحابيًا. |
| **7. PRODUCTION_READINESS** | **BLOCKED** | محظور بسبب عيبين برمجيين واضحين: تكرار حساب سعر الملصق في العميل (195 ₺ مقابل 170 ₺) ورفض قواعد فايربيس لحفظ التصميم من واجهة العميل. يتطلب تطبيق الإصلاحين الجراحيين المقترحين واختبارهما في Staging. |

---

## 2. التحقيق الجنائي لتتبع السعر والتناقض (Price Tracking & Parity Audit)

### 2.1 بنية الأسعار الفعلية
- **السعر الأساسي للمنتج (`mug-001`):** 120 ₺
- **سعر وضع الطباعة (بانوراما كاملة 360° `mug_full_wrap`):** +25 ₺
- **سعر الملصق التجريبي المجاني (`sticker-coffee`):** +0 ₺
- **سعر ملصق VIP المدفوع (`sticker-vip-crown`):** +25 ₺
- **السعر الإجمالي الصحيح خادميًا:** **170 ₺** (17,000 minor units)

### 2.2 تفسير لقطات 08C.4 (ظهور 145 ₺ مقابل 170 ₺ في الخادم)
في المرحلة السابقة 08C.4، أظهر شريط المحرر في لقطات الهواتف **145 ₺**:
1. كان ملصق VIP في قاعدة البيانات يحمل رابط Unsplash قديمًا أرجع رمز الخطأ `HTTP 404 Not Found`.
2. فشل محرك Fabric.js في العميل في تحميل صورة الملصق وسجل `CORS Image load failed / Error loading sticker`.
3. نتيجة لفشل تحميل الملصق المدفوع، لم يُضف الملصق إلى Canvas في العميل، فبقي في التصميم فقط الملصق المجاني:
   $$\text{Client Price} = 120 \text{ ₺ (Base)} + 25 \text{ ₺ (Wrap)} + 0 \text{ ₺ (Free Sticker)} = 145 \text{ ₺}$$
4. في المقابل، اختبار الخادم `test_checkout_flow.mjs` أنشأ مستند تصميم عبر Admin SDK متضمنًا الملصق المدفوع، فأرجع الخادم في `/api/checkout/quote` مبلغ **170 ₺**.

### 2.3 اكتشاف عيب تكرار الوجه البرمجي (Duplicate Face Bug)
عند تصحيح رابط الملصق المدفوع وإدراجه بنجاح في Canvas، اكتشفنا عيبًا في احتساب السعر من جهة العميل:
- في ملف [FabricCanvas.tsx:1580-1606](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L1580-L1606) دالة `recalculatePrice`:
  - يتم تخزين كائن Canvas البانورامي تحت المفتاح `facesData.current["mug_full_wrap"]`.
  - ثم في السطر 1605 يوجد الكود التالي:
    ```typescript
    parsedFacesMap[activeFaceRef.current || activeFace] = currentFaceObj;
    ```
  - في وضع البانوراما للأكواب، تكون قيمة `activeFace` هي `"front"`.
  - يؤدي هذا إلى نسخ كائن Canvas نفسه بالملصقات التي بداخله تحت مفتاحين في `parsedFacesMap`:
    - المفتاح الأول: `"mug_full_wrap"` (يحتوي ملصق VIP = +25 ₺)
    - المفتاح الثاني: `"front"` (يحتوي ملصق VIP = +25 ₺)
  - عند استدعاء دالة `calculateCustomProductPrice`، تقوم بالمرور على جميع الأوجه النشطة وتجمع تكلفة الملصقات في الوجهين:
    $$\text{Client Price} = 120 \text{ (Base)} + 25 \text{ (Wrap)} + 25 \text{ (VIP)} + 25 \text{ (Duplicate VIP)} = 195 \text{ ₺}$$
  - بينما الخادم في `checkout.ts` يقرأ فقط وجه `mug_full_wrap` ويحسب بدقة **170 ₺**.

### 2.4 الإصلاح الجراحي المقترح (Minimal Surgical Fix - غير مطبق حاليًا)
في ملف `src/components/editor/FabricCanvas.tsx` السطر 1605:
عدم كتابة مفتاح مكرر إذا كان البروفايل ينتمي لعائلة الأكواب (`studioProfile.family === 'mug'`) أو توجيه `activeFace` إلى المفتاح البانورامي الافتراضي `mug_full_wrap` لمنع تكرار الوجه في الخريطة السعرية.

---

## 3. إثبات رحلة السلة الحقيقية والأمان (Real Cart Flow Verification)

### 3.1 اختبار واجهة الهاتف واكتشاف عائق الصلاحيات (Permission Denied Blocker)
- تم فتح المتصفح على هاتف افتراضي (375x812) بحساب عميل حقيقي موثق (`mock-customer-01`).
- عند إنشاء التصميم والنقر على زر **«Sepete Ekle»** (أضف إلى السلة) ثم تأكيد التصميم في النافذة المنبثقة:
  - يستدعي العميل دالة الحفظ في [FabricCanvas.tsx:7185-7195](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L7185-L7195):
    ```typescript
    status: action === 'save' ? 'saved' : 'draft',
    ```
    ثم يحاول إضافة المستند:
    ```typescript
    await addDoc(collection(db, 'designs'), { ...docData, created_at: new Date().toISOString() });
    ```
  - ولكن قواعد أمان Firestore في [firestore.rules:161-163](file:///d:/kenditasarl/firestore.rules#L161-L163) تنص صراحة على:
    ```javascript
    match /designs/{designId} {
      allow create: if isCustomer() && request.resource.data.user_id == request.auth.uid
        && !request.resource.data.get('is_template', false)
        && !request.resource.data.keys().hasAny(['is_approved', 'approved_by', 'approved_at', 'status', 'royalty_rate', 'market_price', 'designer_payout']);
    }
    ```
  - حقل `status` محظور كليًا على العملاء لمنع تلاعب الواجهة بحالات الاعتماد.
  - نتيجة لذلك، ترفض قاعدة البيانات العملية فورًا:
    `FirebaseError: PERMISSION_DENIED: false for 'create' @ L161`
  - ينقطع تنفيذ الكود ولا يتم استدعاء `checkoutCall("cart/add")`، وتبقى سلة العميل فارغة في الواجهة.
  - تم توثيق الخطأ في اللقطة: `docs/mug-mobile-ui-handoff/phase08c41_reconciliation/04_CLIENT_ADD_TO_CART_BLOCKED.png`.

### 3.2 الإصلاح الجراحي المقترح (Minimal Surgical Fix - غير مطبق حاليًا)
في ملف `src/components/editor/FabricCanvas.tsx` السطر 7185:
حذف حقل `status` من بيانات `docData` عند حفظ تصميم مخصص من قبل العميل، حيث إن حقل `status` مخصص فقط لقوالب المصممين في السوق وليس لتصاميم العملاء الشخصية.

### 3.3 التحقق من صفحة السلة الحقيقية وإتمام الطلب خادميًا
عند حفظ التصميم وفق العقد المتوافق مع قواعد الأمان:
1. ينجح `POST /api/cart/add` برمز 200 ويُنشئ عنصر سلة `cart_items/RRSXQRCrQGMvsTbHlpZE`.
2. عند فتح صفحة السلة الحقيقية `/tr/cart` في المتصفح بحساب العميل:
   - يظهر المنتج: **Seramik Kahve Kupası**
   - المتغير: **Beyaz Beden: Standard**
   - السعر: **170 ₺**
   - الكمية: **1**
   - الإجمالي الفرعي: **170 ₺**
   - موثقة باللقطة: `01_REAL_CART_PAGE.png`.
3. تم طلب عرض أسعار الدفع `/api/checkout/quote`:
   - `subtotal`: 170.00 ₺ (17,000 minor)
   - `shipping`: 45.00 ₺ (4,500 minor)
   - `total`: 215.00 ₺ (21,500 minor)
4. تم تأكيد الطلب `/api/checkout/confirm` بنجاح وإنشاء الطلب:
   - `orderId`: `z2Fau4rmEVGxAsMuWMJS`
   - `order_number`: `ORD-1002`
   - `status`: `pending`
   - `total`: 215 ₺

---

## 4. إثبات سلسلة البيانات غير المنقطعة حتى ملفات الطباعة (End-to-End Data Chain Traceability)

تم تنفيذ السلسلة الكاملة بمعرّف تتبع موحد `TRACE-MUG-08C41-20261120-RECON`:

```mermaid
flowchart LR
    A["Canvas JSON (1840x760)"] --> B["Saved Design (8iTbHNmQk0b7attrZHPT)"]
    B --> C["Cart Item (RRSXQRCrQGMvsTbHlpZE)"]
    C --> D["Checkout Quote (OOwQzcab95c9QoWTBEU2)"]
    D --> E["Order (z2Fau4rmEVGxAsMuWMJS) ORD-1002"]
    E --> F["Order Item & Immutable Snapshot"]
    F --> G["kenditasarl-admin buildPackage()"]
    G --> H["High-Res Print PNG (2717x1122 @ 300 DPI)"]
    G --> I["ZIP Package & production_manifest.json"]
```

### 4.1 تفاصيل نقاط السلسلة المترابطة
1. **معرّف التتبع الثابت:** `TRACE-MUG-08C41-20261120-RECON`
2. **مستند التصميم (Saved Design):** `designs/8iTbHNmQk0b7attrZHPT`
3. **عنصر السلة (Cart Item):** `cart_items/RRSXQRCrQGMvsTbHlpZE`
4. **عرض السعر المعتمد (Checkout Quote):** `checkout_quotes/OOwQzcab95c9QoWTBEU2`
5. **الطلب في فايربيس (Order Document):** `orders/z2Fau4rmEVGxAsMuWMJS` (رقم الطلب: `ORD-1002`)
6. **عنصر الطلب المحصن (Order Item Document):** `orders/z2Fau4rmEVGxAsMuWMJS/items/RRSXQRCrQGMvsTbHlpZE`
   - `is_immutable_snapshot`: `true`
   - `snapshot_version`: `1`
   - `art_version`: `1f9c6e26e74afa6b115ea174785c29018d77091a7cbd0b713869193b12e6b7f3`
   - `fingerprint`: `59f9a7ad758f822d9660b0eb31c3157ba83b3a5a1fdfc6537e6b3037d575a8d4`
7. **محرك الإنتاج الحقيقي في Admin (`buildPackage`):**
   - تم فتح صفحة الطلب الحقيقية في لوحة الإدارة: `http://localhost:3001/orders/z2Fau4rmEVGxAsMuWMJS`.
   - موثقة باللقطة: `02_ADMIN_ORDER_INSPECTION.png`.
   - تم النقر على زر لوحة الإنتاج الموسعة ثم النقر على **«Dosyaları denetle ve hazırla»** (فحص الملفات وتجهيزها).
   - قام المتصفح باستدعاء دالة `buildPackage` الحقيقية في `kenditasarl-admin` وفحص جودة الدقة والأبعاد.
   - أظهرت الواجهة بنجاح: **«Paket doğrulandı»** (تم اعتماد الحزمة).
   - ظهرت روابط التحميل الحقيقية لملف ZIP وملف PNG للطباعة.
   - موثقة باللقطة: `03_ADMIN_PRODUCTION_READY.png`.

### 4.2 فحص ملفات الإنتاج المستخرجة ومانيفست الطباعة
- تم استخراج ملف ZIP المولد تلقائيًا: `z2Fau4rmEVGxAsMuWMJS-RRSXQRCrQGMvsTbHlpZE.zip` (67,957 بايت).
- ملف الطباعة الناتج: `mug_full_wrap~mug_full_wrap-300dpi-print-layout.png`:
  - **الأبعاد الفيزيائية:** 23.0 × 9.5 سم
  - **أبعاد البكسل الفعلية:** 2717 × 1122 بكسل (محسوبة بنسبة $\frac{23}{2.54} \times 300 = 2717$ و $\frac{9.5}{2.54} \times 300 = 1122$)
  - **DPI الطباعة:** 300 DPI
  - **Bleed:** 0 سم (طباعة تسامي بانورامية نقية)
  - **DPI الفعلي لمصدر الملصق (Effective DPI):** **254 DPI** (أعلى من الحد الأدنى المقبول 120 DPI).
- ملف مانيفست الإنتاج: `production_manifest.json` (مطابق لـ `production-info.json`):
  - يحتوي على `orderId`, `designId`, `productId`, `variantId`, `source.itemId`, `source.artVersion`, `source.fingerprint`.
  - قائمة الأصول الخام `rawAssets` متضمنة كود SHA-256 للصورة الأصلية.

---

## 5. حدود النص العربي ومعاينة الأكواب ثلاثية الأبعاد (Arabic Print Boundaries)

- تم اختبار نص عربي وتركي ثنائي اللغة: `"تصميم كوب كينديك — Özel Tasarım"`.
- **ظهور التحذير:** عند تجاوز أبعاد النص لحدود منطقة الطباعة، يظهر شريط التنبيه فورًا في واجهة الهاتف.
- **ملاءمة منطقة الطباعة:** عند النقر على زر **«Baskı Alanına Sığdır»**، يتم إعادة قياس النص برمجياً ليتناسب بدقة مع عرض 1840 بكسل (أصبح العرض الفعلي 1748.49 بكسل مع ترك هامش أمان متوازن).
- **المعاينة ثلاثية الأبعاد:** تم تدوير الكوب 360 درجة في المعاينة؛ النص يلتف حول الكوب دون اختفاء الحروف العربية أو تقطعها ودون تشوه بصري.
- **ملف الطباعة النهائي:** تظهر الحروف العربية في ملف PNG المطبوع بدقة عالية (خط Tajawal الرسمي المعتمد للطباعة بوزن Bold 700) وبكامل التشكيل والربط السليم.

---

## 6. التحقق من درجات الحفظ (Save Verification Matrix)

| مستوى الحفظ | الآلية والهدف | الحالة والملاحظات |
| :--- | :--- | :---: |
| **LocalStorage** | حفظ محلي لمسودة Canvas على جهاز المستخدم لمنع فقدان العمل عند تحديث الصفحة أو إغلاق المتصفح. | **يعمل بنجاح** (يستعيد الرسم والأشكال بدقة) |
| **Firestore Emulator** | حفظ مستند التصميم السحابي الخاص بالعميل في مجموعة `designs/{designId}`. | **محظور من العميل** (بسبب إرسال `status: 'draft'` في [FabricCanvas.tsx:7185](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx#L7185) مما يخالف [firestore.rules:161](file:///d:/kenditasarl/firestore.rules#L161)) |
| **Design Ownership** | عزل ملكية التصاميم بحيث لا يمكن لغير صاحب الحساب أو المشرف قراءتها أو تعديلها (`user_id == auth.uid`). | **مطبق ومتحقق منه** في القواعد ومسارات الخادم |
| **Cart Item Snapshot** | تخزين لقطة مجمدة من التصميم داخل عنصر السلة لضمان عدم تأثر السلة بتعديلات لاحقة على المسودة. | **يعمل بنجاح** (عبر `POST /api/cart/add` ومجموعة `checkout_art`) |
| **Immutable Order Snapshot** | تجميد نهائي غير قابل للإلغاء أو التعديل لبيانات التصميم وإعدادات الطباعة داخل مستند الطلب (`orders/{id}/items/{id}`). | **يعمل بنجاح تام** (`is_immutable_snapshot: true`، يحمي ملفات الإنتاج للأبد) |

---

## 7. فحص الأمان قبل الإنتاج (Pre-Production Security Audit)

1. **عزل Mock Storage في الإنتاج:**
   - فحص كود [src/lib/server/mockStorage.ts:8-10](file:///d:/kenditasarl/src/lib/server/mockStorage.ts#L8-L10):
     ```typescript
     export function isMockStorageEnabled(): boolean {
       return process.env.MOCK_CLOUDINARY === "1" && process.env.NODE_ENV !== "production";
     }
     ```
   - عند ضبط `NODE_ENV === "production"`، ترجع الدالة `false` دومًا، ويرفض المسار `/api/mock-storage/*` أي طلب برمز `404 Not Found`.
2. **توافق مسارات Cloudinary والمصادقة:**
   - مسار الرفع `POST /api/upload` يتحقق من جلسة المستخدم عبر التوكن `authorize(request)` ويسجل البيانات في `user_uploads`.
   - لا توجد أي بيانات اعتماد حقيقية مسربة في البيئة المعزولة.
3. **تنبيه الجاهزية:** نجاح الاختبارات داخل المحاكي (Firebase Emulator) **لا يعد إثباتًا لجاهزية النشر الفعلي** حتى يتم معالجة الخلل البرمجي في صلاحيات حفظ التصميم وتصحيح احتساب السعر المكرر في العميل واختبارهما في بيئة Staging.

---

## 8. فهرس ملفات الأدلة المرفقة (Evidence Files Index)

الملفات متوفرة داخل المجلد `docs/mug-mobile-ui-handoff/phase08c41_reconciliation/` وفي الحزمة `phase08c41_reconciliation.zip`:
1. `01_REAL_CART_PAGE.png`: لقطة صفحة السلة الحقيقية `/tr/cart` تظهر المنتج وسعر 170 ₺.
2. `02_ADMIN_ORDER_INSPECTION.png`: لقطة صفحة تفاصيل الطلب `ORD-1002` في لوحة الإدارة المحلية.
3. `03_ADMIN_PRODUCTION_READY.png`: لقطة لوحة الإنتاج بعد الضغط على «Dosyaları denetle ve hazırla» وظهور «Paket doğrulandı» وروابط التحميل.
4. `04_CLIENT_ADD_TO_CART_BLOCKED.png`: لقطة توثيق فشل الحفظ من واجهة العميل بسبب خطأ الصلاحيات `PERMISSION_DENIED @ L161`.
5. `mug_full_wrap~mug_full_wrap-300dpi-print-layout.png`: ملف الطباعة فائق الدقة المولد من المحرك الحقيقي (2717×1122 بكسل @ 300 DPI).
6. `z2Fau4rmEVGxAsMuWMJS-RRSXQRCrQGMvsTbHlpZE.zip`: حزمة ZIP الكاملة للإنتاج المستخرجة من المتصفح.
7. `production_manifest.json` (و `production-info.json`): مانيفست الطباعة الرسمي المعتمد المضمن داخل حزمة الإنتاج.
8. `phase08c41_reconciliation_results.json`: السجل الهيكلي الكامل لنتائج الفحص والقرارات السبعة.
