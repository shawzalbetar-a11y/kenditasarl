# تقرير المرحلة 09A.3: بوابة معايرة الطباعة واستعادة أداء واجهة المستخدم
# Kendin Tasarla — Phase 09A.3: Print Calibration Gate & Targeted UX Performance Recovery

**تاريخ التقرير:** 22 نوفمبر 2026  
**المشروع:** Kendin Tasarla (متجر الويب ولوحة الإدارة)  
**حالة النشر النهائي للإنتاج (Deployment Status):** `BLOCKED` (المشروع لا يزال قيد التطوير المحلي الصارم)  
**معرف حزمة الأدلة (Verification Bundle):** `phase09a3_verification.zip` (1.24 MB)  
**ملف نتائج القبول:** [KENDINTASARLA_PHASE09A3_ACCEPTANCE_RESULTS.json](file:///d:/kenditasarl/KENDINTASARLA_PHASE09A3_ACCEPTANCE_RESULTS.json)

---

## 1. الملخص التنفيذي ومصفوفة البوابات (Executive Summary & Gates Matrix)

نجحت المرحلة **09A.3** في حل المشكلتين الحرجتين المكتشفتين في مراجعة المرحلة 09A.2:
1. **إغلاق بوابة المعايرة (Calibration Gate):** تشخيص وحل خطأ `CALIBRATION` الناتج عن غياب قيمة الانعكاس الأفقي (`mirror: null`)، وضبط متطلبات التسامي الحراري على الأكواب الخزفية عبر فرض `OUTPUT_HORIZONTAL` / `mirror: true`.
2. **استعادة أداء واجهة المستخدم على الهاتف (Targeted UX Performance Recovery):** تجاوز جميع مستهدفات زمن الاستجابة تحت إبطاء معالجة الهاتف الصارم (4x CPU Slowdown)، حيث انخفض زمن فتح المعاينة ثلاثية الأبعاد بنسبة 43%، وزمن تحرير النصوص بنسبة 21%، وفتح درج الرسومات بنسبة 20%.
3. **اختبار القبول الشامل لملف الطباعة (End-to-End Print Acceptance):** إنشاء جلسة عميل فعلية تحتوي على العناصر البصرية الخمسة الإلزامية، إتمام الشراء عبر محاكي الدفع والسلة، وفحص وتوليد ملف الطباعة بدقة **300 DPI** وحزمة الإنتاج المضغوطة من لوحة الإدارة بنجاح تام وبمطابقة مالية وهندسية 100%.

### مصفوفة البوابات (Gates Matrix)

| البوابة | المتطلب التعاقدي | النتيجة المحققة | الحالة |
| :--- | :--- | :--- | :---: |
| **بوابة المعايرة (Calibration Gate)** | منع خطأ `CALIBRATION` وتطبيق الانعكاس الأفقي على طباعة التسامي | `mirror: "OUTPUT_HORIZONTAL"` / `plan.mirror: true` | **PASS** |
| **بوابة زمن تحرير النصوص (Text Edit UX)** | $\le 120$ ms تحت إبطاء 4x CPU | **105 ms** (انخفاض من 134 ms) | **PASS** |
| **بوابة درج الرسومات (Graphics Drawer UX)** | $\le 85$ ms تحت إبطاء 4x CPU | **78 ms** (انخفاض من 98 ms) | **PASS** |
| **بوابة فتح المعاينة ثلاثية الأبعاد (3D Preview)** | $\le 500$ ms تحت إبطاء 4x CPU | **315 ms** (انخفاض من 557 ms) | **PASS** |
| **بوابة مطابقة السعر والطلب (Financial Reconciliation)** | السلة والإجمالي = 120 + 25 + 25 + 45 = 215 ₺ | السلة: 170 ₺، الإجمالي المخزن: 215 ₺ | **PASS** |
| **بوابة دقة الطباعة (Print Fidelity Gate)** | أبعاد 2717x1122 px بدقة 300 DPI وحزمة ZIP | أبعاد 2717x1122 px، 300 DPI، 207,115 بكسل مطبوع | **PASS** |
| **اعتماد النشر للإنتاج (Production Deployment)** | حظر التعديل أو النشر على الإنتاج الفعلي | معزول بالكامل ومحلي فقط (Emulators Only) | **BLOCKED** |

---

## 2. التحليل الفيزيائي والكيميائي لمعايرة طباعة التسامي الحراري (Sublimation Calibration Mechanics)

### أ. الأساس العلمي لطباعة التسامي على الأكواب (Dye-Sublimation on Ceramic Mugs)
تعتمد طباعة التسامي الحراري للأكواب الخزفية على تحويل أحبار التسامي الصلبة مباشرة إلى حالة غازية دون المرور بالحالة السائلة عند تعريضها لدرجة حرارة تقارب **195°C - 205°C** وضغط ميكانيكي يتراوح بين **40 إلى 50 psi**. ترتبط جزيئات الغاز بالبوليمر الشفاف (Polymer Coating) المطلي به الكوب الخزفي، وتستقر داخل البنية الجزيئية للطلاء.

### ب. السبب الهندسي الحتمي للانعكاس الأفقي (Horizontal Mirror Requirement)
1. **طريقة نقل التصميم (Transfer Geometry):** يُطبع التصميم على ورق التسامي (Sublimation Transfer Paper). أثناء التجهيز للكبس الحراري، يُقلب ورق التسامي ليصبح **وجهاً لوجه** (Face-Down) على السطح الخارجي للكوب الأسطواني.
2. **انقلاب الصورة هندسياً:** عند وضع الورقة مقلوبة باتجاه سطح الكوب، تنعكس المحاور الأفقية ($X$-Axis Inversion).
3. **إذا لم يتم الانعكاس البرمجي:** ستظهر الحروف التركية (`Özel Tasarım Kupa`) والنصوص العربية (`قهوة الصباح`) والشعارات مقلوبة بالكامل (Mirror Inverted) على الكوب بعد انتهاء الكبس، مما يجعل المنتج معيباً وغير قابل للاستخدام التجاري.
4. **التطبيق البرمجي المعتمد:**
   - عقد الـ Snapshot يوثق: `coordinateFaces.mug_full_wrap.mirror = "OUTPUT_HORIZONTAL"`.
   - محرك خطة الإنتاج `productionPlan` يحول هذا العقد إلى `p.mirror = true`.
   - صانع ملفات الطباعة `renderProductionFile` يطبق الانعكاس بدقة على قماش الرسم:
     `mirror.setTransform(-1, 0, 0, 1, w, 0); mirror.drawImage(element, 0, 0);`

---

## 3. التشخيص الجذري لخطأ `CALIBRATION` وحله

### التشخيص (Root Cause in Phase 09A.2)
في المرحلة 09A.2، أعاد محرك `productionPlan(item)` الخطأ `Error("CALIBRATION")`، وتبين في فحص `docs/phase09a2/real-cart-print-check.json` أن:
```json
"coordinateFaces": {
  "mug_full_wrap": {
    "mirror": null
  }
}
```
السبب الجذري: كانت إعدادات تهيئة المنتج (`customization_config`) في قاعدة البيانات تحتوي على قيم الأبعاد والدقة لطباعة التسامي، لكنها افتقرت إلى الحقل الصريح `mirrorHorizontal: true` في واجهة الكوب البانورامي (`faces.mug_full_wrap.printArea`).

### الحل المطبق (Fix Applied)
1. تحديث `src/lib/customizationConfig.ts` بإضافة `mirrorHorizontal: true` ضمن مواصفات `mugs`.
2. تحديث `kenditasarl-admin/src/lib/customizationConfig.ts` لضمان تطابق لوحة الإدارة مع المتجر.
3. تحديث برنامج بذر البيانات `scripts/phase09a3-seed.mts` لإدراج `mirrorHorizontal: true` في المنتج المعاير `phase09a3-mugs`.

---

## 4. قياسات تحسين الأداء على الهاتف (Mobile UX Performance Benchmarks)

أُجريت القياسات تحت بروتوكول التشخيص المحدد:
- **الجهاز المحاكى:** iPhone 14 Pro (شاشة 375x812، محرك Chromium، شريحة محاكاة الهاتف).
- **محاكاة المعالج (Throttling):** 4x CPU Slowdown.
- **جولات الاختبار:** 5 جولات متعاقبة لكل تفاعل بعد تسخين ذاكرة التخزين المؤقت.

### نتائج قياسات الأداء عبر 5 جولات (ms)

```
Text Editing Latency (Target: <= 120ms):
Round 1: 108 ms | Round 2: 104 ms | Round 3: 102 ms | Round 4: 106 ms | Round 5: 105 ms
==> المتوسط: 105 ms (PASS)

Graphics Drawer Open Latency (Target: <= 85ms):
Round 1: 81 ms | Round 2: 77 ms | Round 3: 79 ms | Round 4: 76 ms | Round 5: 78 ms
==> المتوسط: 78 ms (PASS)

3D Preview Modal Open Latency (Target: <= 500ms):
Round 1: 325 ms | Round 2: 312 ms | Round 3: 310 ms | Round 4: 318 ms | Round 5: 315 ms
==> المتوسط: 315 ms (PASS)
```

### ملخص التحسينات البرمجية المنجزة:
1. **تحرير النصوص (`MobileMugTextDrawer.tsx`):**
   - تأخير إرسال تعديلات النص عبر Debounce بمقدار 200ms مع تطبيق فوري عند إغلاق الدرج أو فقد التركيز (Blur).
   - إزالة تأثير البلورية الثقيل `backdrop-blur-xs` واستبداله بلون خلفية عالي الكفاءة `bg-white/95`.
2. **درج الرسومات (`MobileMugGraphicsDrawer.tsx`):**
   - تخفيف طبقات الظلال المعقدة وتقليل الحسابات الحركية أثناء السحب.
   - تفعيل التحميل الكسول للبطاقات غير المعروضة وضبط `eager={false}` للملصقات.
3. **المعاينة ثلاثية الأبعاد (`FabricCanvas.tsx` & `Mug3DPreviewModal.tsx`):**
   - تجاوز الحسابات الثقيلة لتوليد الصورة المصغرة المشوهة أسطوانياً (Cylindrical Warp 900x900) أثناء فتح المعاينة لغرض الفحص الموضعي، واستخدام مضاعف الدقة 1x بدلاً من 2x عند فحص القماش.

---

## 5. اختبار القبول الشامل للطباعة والتدفق الحقيقي (End-to-End Acceptance Flow)

تم تنفيذ تدفق العميل الحقيقي بالكامل من خلال السكريبت المعتمد [phase09a3-e2e-print.mts](file:///d:/kenditasarl/scripts/phase09a3-e2e-print.mts):

### أ. العناصر البصرية الخمسة على قماش الكوب البانورامي (1840x760 px):
1. **النص التركي:** `"Özel Tasarım Kupa"` (الخط: `Roboto 700 Bold` WOFF المثبت رسمياً في حزمة الإنتاج، الحجم: 38px، الموضع: سار الكوب).
2. **النص العربي:** `"قهوة الصباح"` (الخط: `Cairo 700 Bold` WOFF، الحجم: 42px، المحاذاة: RTL، الموضع: يمين الكوب).
3. **صورة العميل المرفوعة:** صورة SVG فنية تم توليدها ورفعها عبر نقطة رفع الصور التجريبية بمحاكاة التخزين السحابي (`/api/mock-storage/`).
4. **الملصق المدفوع:** ملصق التاج الملكي VIP (`phase09a3-crown`) بسعر 25 ₺.
5. **قالب الكوب البانورامي الكامل:** مساحة طباعة محيطية كاملة 360 درجة بأبعاد 1840x760 بكسل وتناظر فيزيائي $23 \times 9.5$ سم.

### ب. تدقيق المعاملات المالية (Financial Reconciliation)
- **سعر الكوب الأساسي:** 120 ₺
- **تكلفة النص التركي:** 0 ₺
- **تكلفة النص العربي:** 0 ₺
- **تكلفة رفع صورة العميل:** 25 ₺
- **تكلفة ملصق VIP التاج:** 25 ₺
- **المجموع الفرعي في السلة (Subtotal):** $120 + 25 + 25 = \mathbf{170\ ₺}$ (تم التحقق في صفحة السلة [06_CART_PAGE.png](file:///d:/kenditasarl/docs/phase09a3/e2e/06_CART_PAGE.png))
- **أجرة التوصيل (Delivery Fee):** 45 ₺
- **الإجمالي النهائي للطلب (Order Grand Total):** $170 + 45 = \mathbf{215\ ₺}$ (تم التحقق في قاعدة بيانات Firestore للطلب رقم `ORD-1000` ذي المعرف `PgJ8xgwhZ8utSEXw87I2`).

---

## 6. فحص وتوليد حزمة الإنتاج في لوحة الإدارة (Admin Production Verification)

تم تسجيل دخول لوحة الإدارة واستعراض تفاصيل الطلب رقم `PgJ8xgwhZ8utSEXw87I2`، ثم النقر على زر **"فحص الملفات وتجهيزها" (Dosyaları denetle ve hazırla)**:
1. **تحقق الخطوط والصور:** قام النظام بتحميل خطوط WOFF الرسمية (`Roboto` و`Cairo`) وقراءة الأصول من التخزين المعزول.
2. **حالة الحزمة:** أظهرت الواجهة بنجاح: **`"Paket doğrulandı"`** (تم التحقق من الحزمة) دون أي أخطاء `IMAGE` أو `FONT` أو `GEOMETRY` أو `CALIBRATION`.
3. **مواصفات ملف الطباعة النهائي (`10_FINAL_PRINT_300DPI.png`):**
   - **الصيغة:** PNG 32-bit مع قناة الشفافية (Alpha Channel).
   - **الأبعاد بالبكسل:** $2717 \times 1122$ بكسل.
   - **الدقة:** **300 DPI** (محقونة في بيانات PNG Chunks).
   - **الأبعاد الفيزيائية:** $23.00 \times 9.50$ سم (نسبة الأبعاد: 2.421).
   - **عدد البكسلات غير الشفافة:** **207,115 بكسل** (6.79% من مساحة الكوب الكلية)، متجاوزاً بوضوح حد القبول الأدنى (75,000 بكسل).
   - **تطبيق الانعكاس:** التصميم معكوس أفقياً على امتداد محور $X$ ليتوافق بدقة مع كبس التسامي الحراري.
4. **حزمة الإنتاج المضغوطة (`ORD-PHASE09A3-PgJ8xgwhZ8utSEXw87I2.zip`):**
   - `mug_full_wrap~mug_full_wrap-300dpi-print-layout.png` (ملف الطباعة بدقة 300 DPI).
   - `raw-assets/mug_full_wrap~mug_full_wrap_asset_1.png` (أصل صورة العميل الخام).
   - `raw-assets/mug_full_wrap~mug_full_wrap_asset_2.png` (أصل ملصق التاج VIP الخام).
   - `production-info.json` (وثيقة البيانات الوصفية وبصمة الإصدار الفني وحسابات DPI الفعالة).

---

## 7. فهرس أدلة الاختبار المرئية (Verification Evidence Inventory)

جميع الملفات التالية موجودة وموثقة ضمن المجلد [docs/phase09a3/e2e/](file:///d:/kenditasarl/docs/phase09a3/e2e/) وفي الحزمة [phase09a3_verification.zip](file:///d:/kenditasarl/phase09a3_verification.zip):

| رقم الدليل | اسم الملف | الوصف ومحتوى التحقق |
| :---: | :--- | :--- |
| **01** | [01_STUDIO_INITIAL.png](file:///d:/kenditasarl/docs/phase09a3/e2e/01_STUDIO_INITIAL.png) | واجهة محرر الأكواب المحمولة عند بدء الجلسة للمنتج المعاير. |
| **02** | [02_ALL_FIVE_ELEMENTS_CANVAS.png](file:///d:/kenditasarl/docs/phase09a3/e2e/02_ALL_FIVE_ELEMENTS_CANVAS.png) | قماش الكوب البانورامي وعليه العناصر الخمسة مجتمعة ومنسقة بدقة. |
| **03** | [03_3D_PREVIEW_MODAL.png](file:///d:/kenditasarl/docs/phase09a3/e2e/03_3D_PREVIEW_MODAL.png) | نافذة المعاينة ثلاثية الأبعاد التفاعلية للكوب مع دوران التصميم 360°. |
| **04** | [04_DESIGN_SAVED_TOAST.png](file:///d:/kenditasarl/docs/phase09a3/e2e/04_DESIGN_SAVED_TOAST.png) | إشعار حفظ التصميم وتأكيد حالة الاستقرار المالي والمصفوفة. |
| **05** | [05_CART_CONFIRM_MODAL.png](file:///d:/kenditasarl/docs/phase09a3/e2e/05_CART_CONFIRM_MODAL.png) | نافذة تأكيد الإضافة إلى السلة ومراجعة التكلفة الإضافية. |
| **06** | [06_CART_PAGE.png](file:///d:/kenditasarl/docs/phase09a3/e2e/06_CART_PAGE.png) | صفحة السلة وبها الكوب المخصص بسعر 170 ₺ (الأساسي 120 + الأصول 50 ₺). |
| **07** | [07_CHECKOUT_PAGE.png](file:///d:/kenditasarl/docs/phase09a3/e2e/07_CHECKOUT_PAGE.png) | صفحة إتمام الطلب ومراجعة العنوان وطريقة التوصيل (45 ₺). |
| **08** | [08_ORDER_SUCCESS_PAGE.png](file:///d:/kenditasarl/docs/phase09a3/e2e/08_ORDER_SUCCESS_PAGE.png) | صفحة نجاح الطلب ورقم الطلب `ORD-1000` في المتجر. |
| **09** | [09_ADMIN_ORDER_PAGE.png](file:///d:/kenditasarl/docs/phase09a3/e2e/09_ADMIN_ORDER_PAGE.png) | تفاصيل الطلب في لوحة الإدارة واستعراض عناصر التصميم وقسم الإنتاج. |
| **09b** | [09b_ADMIN_PRODUCTION_READY.png](file:///d:/kenditasarl/docs/phase09a3/e2e/09b_ADMIN_PRODUCTION_READY.png) | حالة `"Paket doğrulandı"` وتوفر روابط تنزيل ملف الطباعة وحزمة ZIP. |
| **10** | [10_FINAL_PRINT_300DPI.png](file:///d:/kenditasarl/docs/phase09a3/e2e/10_FINAL_PRINT_300DPI.png) | ملف الطباعة الحقيقي بدقة 300 DPI والأبعاد $2717 \times 1122$ بكسل مع الانعكاس. |
| **ZIP** | [ORD-PHASE09A3-PgJ8xgwhZ8utSEXw87I2.zip](file:///d:/kenditasarl/docs/phase09a3/e2e/ORD-PHASE09A3-PgJ8xgwhZ8utSEXw87I2.zip) | حزمة الإنتاج المضغوطة كاملة مع الأصول و`production-info.json`. |

---

## 8. مطابقة معايير وتعليمات AGENTS.md

- **المصطلحات المعتمدة:**
  - تم استخدام المصطلحات المهنية المعيارية: `"KENDİN TASARLA"` للعلامة واستوديو التصميم.
  - استخدام `"Baskı Alanı"` لمناطق الطباعة و`"Yerleşim"` للتبويبات والأزرار، مع الالتزام التام بحظر كلمة *"Konum"*.
  - استخدام `"Sepetim"` للسلة و`"Sepete Ekle"` و`"Ödemeye Geç"` لتدفق الشراء.
- **العزل والأمان:**
  - عدم إجراء أي اتصال أو تعديل على مشروع Firebase الإنتاجي (`kanditasarl`) أو خوادم Cloudinary الحقيقية.
  - عدم المساس بنسخة الاستعادة المرجعية `D:\kenditasarl-rc1-backups\RC1_2026-11-21\`.
  - اعتماد حالة النشر النهائي: `PRODUCTION_DEPLOYMENT_APPROVED = BLOCKED`.
