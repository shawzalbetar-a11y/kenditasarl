# Kendin Tasarla — Phase 08A.5: Mobile Landscape Canvas Usability Fix Report

- **التاريخ:** 2026-11-18
- **النطاق:** معالجة مشكلة انكماش مساحة Canvas إلى `22×22px` (و`0×0px` على `667×375` و`mug-001`) وتداخل شريط التنقل الجانبي للكمبيوتر مع تخطيط الهاتف عند التدوير للوضع الأفقي (Landscape)، دون إعادة بناء `FabricCanvas.tsx` أو تعديل الإحداثيات الأصلية أو التسعير أو `production_snapshot`.
- **البيئة المعزولة للاختبار:**
  - Store: `http://localhost:3000` (`D:\kenditasarl`)
  - Admin: `http://localhost:3001` (`D:\kenditasarl\kenditasarl-admin` — لم يُعدَّل)
  - Firebase Emulator: `demo-kenditasarla-rules` (Firestore `127.0.0.1:18080`, Auth `127.0.0.1:19099`, `MOCK_CLOUDINARY=1`)
- **القرار النهائي:** **`PASS`**

---

## 1. السبب الجذري لانكماش Canvas في الوضع الأفقي

كشف الفحص الفعلي لقياسات DOM قبل الإصلاح (`phase08a5_before_metrics.json`) عن 4 أسباب متراكمة أدت إلى سحق الـ Canvas إلى `22×22px` على `812×375` و`0×0px` على `667×375` و`mug-001`:

1. **تعارض نقاط التحول بين `Header.tsx` (`md: 768px`) و`FabricCanvas.tsx` (`lg: 1024px`):**
   - في العرض `768–1023px` (مثل `812×375`, `844×390`, `915×412`) كان [`Header.tsx`](file:///D:/kenditasarl/src/components/layout/Header.tsx) يعرض شريط التنقل الجانبي للكمبيوتر (`hidden md:flex`, بعرض `76px` وارتفاع `440px` متجاوزًا ارتفاع الشاشة `375px`) في الوقت نفسه الذي يعرض فيه [`FabricCanvas.tsx`](file:///D:/kenditasarl/src/components/editor/FabricCanvas.tsx) أشرطة الهاتف السفلية (`lg:hidden`)، مما تسبب في تداخل مباشر فوق زر `Grafikler` وشريط السلة وإضافة `md:ps-16` (`64px`) غير متسقة.
2. **تراكم 6–7 أشرطة عمودية ثابتة فوق شاشة ارتفاعها `375px` فقط:**
   - توزيع الاستهلاك العمودي الفعلي قبل الإصلاح (`812×375` / `667×375`):
     - `header.fixed` (في `667×375` فقط بسبب `mainPadTop: 48px`): **`48px`**
     - شريط التحكم العلوي (`Top Canvas Controls`): **`53px`**
     - شريط مواضع الطباعة الفرعي (`Placements Sub-Bar`): **`47px`**
     - شريط تلميحات الخامة (`#typewriterHintBanner`): **`35px` (+`8px` حشوة = `43px`)**
     - شريط التكبير والأوجه السفلي (`canvas-bottom-controls`): **`60px`**
     - شريط التنقل السفلي للهاتف (`mobile-bottom-nav`): **`56px`**
     - شريط السعر والإضافة للسلة (`mobile-sticky-order-bar`): **`56px`**
     - **المجموع المستهلك قبل الـ Canvas:** **`315px` إلى `363px` + حواف وحشوات (`~16–38px`)** ← يتبقى **`22px`** على `812×375` و**`0px`** على `667×375` و**`0px`** على `mug-001`!
3. **تشوّه نسبة الأبعاد داخل `updateStageDimensions()` (`FabricCanvas.tsx`):**
   - عند هبوط ارتفاع الحاوية دون `40px` كانت الدالة تخرج مبكرًا (`if (rect.height < 40) return;`)، وعند هبوطه بين `40–80px` (مثل `844×390` و`915×412` و`hat-001`) كانت تفرض `Math.max(80, ...)` للعرض ثم يقصّ `maxHeight: '100%'` الارتفاع وحده، مما أنتج نسبًا مشوهة (`80×37px`, `80×59px`, `80×30px`) لمنتجات مربعة `1:1`.
4. **تداخل `z-index` بين أشرطة الهاتف (`z-[110]`) والنوافذ المنبثقة (`z-[100]`):**
   - في الوضع الأفقي كان شريط السلة السفلي وشريط الأدوات يظهران فوق `GarmentPlacementGuide` (`z-[100]`) ويحجبان زر التأكيد السفلي.

---

## 2. الملفات المعدّلة في Phase 08A.5

| الملف | ملخص التعديل الجراحي |
| :--- | :--- |
| [`D:/kenditasarl/src/components/layout/Header.tsx`](file:///D:/kenditasarl/src/components/layout/Header.tsx) | تعديل فرع `if (isDesignStudio)` فقط لتوحيد نقطة التحول من `md:` إلى `lg:` (`hidden lg:flex` لـ Desktop Rail و`lg:hidden studio-mobile-header` لشريط الهاتف وقائمته) دون أي مساس ببقية صفحات الموقع. |
| [`D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx`](file:///D:/kenditasarl/src/app/%5Blocale%5D/design-studio/%5B%5B...productId%5D%5D/page.tsx) | توحيد `lg:ps-16` و`@media (min-width: 1024px)`، وإضافة وضع متجاوب مخصص للشاشات الأفقية القصيرة `@media (orientation: landscape) and (max-height: 500px) and (max-width: 1023.98px)` يدعم `LTR`/`RTL` و`safe-area-inset-*`. |
| [`D:/kenditasarl/src/components/editor/FabricCanvas.tsx`](file:///D:/kenditasarl/src/components/editor/FabricCanvas.tsx) | إصلاح حساب Fit-to-Viewport النسبي الموحّد في `updateStageDimensions()` لمنع تشوّه الأبعاد، حفظ الزوم اليدوي (`zoomLevel`) عند التدوير مع إعادة توسيط `panOffset`، تجميع الشريطين العلويين في `studio-top-bars-container`، ضبط `>= 44×44px` لكل أزرار اللمس دون `1024px`، إضافة زر الحفظ (`mobile-save-design-btn`) بجانب `Sepete Ekle`، إصلاح تسلسل `z-index` (`75`/`78`/`80` تحت `100` للنوافذ المنبثقة)، وتمرير `focus({ preventScroll: true })` عند إغلاق الدرج. |
| [`D:/kenditasarl/src/components/editor/MugStudioControls.tsx`](file:///D:/kenditasarl/src/components/editor/MugStudioControls.tsx) | إضافة أصناف `studio-mug-controls-bar` و`studio-mug-quick-bar` وضبط أزرار أوضاع الكوب ومعاينة 3D على `min-h-[44px] lg:min-h-[36px]` للحفاظ على معيار اللمس في الوضع الأفقي. |

> **نطاق محافظ عليه:** لم يُعدَّل [`kenditasarl-admin`](file:///D:/kenditasarl/kenditasarl-admin)، ولم يُمس التسعير أو Checkout أو `production_snapshot` أو `.env.local` أو Cloudinary أو إعدادات Firebase الإنتاجية.

---

## 3. التصميم المتجاوب الجديد للوضع الأفقي القصير (`orientation: landscape` و`max-height: 500px` و`max-width: 1023.98px`)

- **إزالة التعارض في `768–1023px`:** اختفاء `Desktop Header Rail` تمامًا تحت `1024px` داخل الاستوديو، مع إبقاء الهيدر العام للموقع في باقي الصفحات سليمًا (`homePageCheck812x375: hasHeader=true, horizontalOverflow=false`).
- **شريط أدوات جانبي عمودي (`64px` عرض):** يتحول `mobile-bottom-nav` إلى شريط جانبي ثابت على محور البداية المنطقي (`inset-inline-start`: يسار في LTR ويمين في RTL) يضم الأزرار الستة (`Grafikler`, `Yükle`, `Metin`, `Yerleşim`, `Beden`, `Katmanlar`) بحد أدنى `44×44px` لكل زر، محرّرًا `56px` من الارتفاع.
- **دمج الشريط العلوي في صف واحد (`46–48px`):** يضم `Önizleme`, `Undo`, `Redo`, `Sınırlar`, `Hizalama`, شارة موضع الطباعة المختصرة، وزر `Baskı Alanı Rehberi` / `+ Alan Ekle` في صف واحد قابل للتمرير الأفقي عند الحاجة، محرّرًا `~54px`.
- **إخفاء الشريط الزخرفي المؤقت (`#typewriterHintBanner`) ودمج الهيدر العلوي للهاتف:** يحرر `48px + 43px = 91px` إضافية للكانفاس.
- **شريط سفلي مدمج (`50px`) يراعي `safe-area-insets`:** يعرض السعر الإجمالي وزر `Tasarımı Kaydet` (`>= 44×44px`) وزر `Sepete Ekle` (`>= 44×44px`) بوضوح دون تكرار (`visibleAddToCartCount = 1`).
- **درج جانبي (`360px` عرض بكامل ارتفاع الاستوديو `325px`):** عند فتح `Grafikler` أو `Katmanlar` في الوضع الأفقي، يفتح الدرج بجانب الشريط الجانبي بينما يبقى المنتج ظاهرًا بوضوح على النصف الآخر من الشاشة.
- **التمرير المرن عند الحاجة (`overflow-y: auto` على `.studio-canvas-scroll-container`):** يمنع سحق الكانفاس عند فتح أشرطة إضافية (مثل الكوب البانورامي + شريط تحرير العنصر) دون إخراج المنتج من الشاشة.

---

## 4. قياسات Canvas قبل وبعد الإصلاح لكل شاشة (`tshirt-001`, `tr`)

| الشاشة (Viewport) | أبعاد Canvas قبل الإصلاح | أبعاد Canvas بعد الإصلاح | نسبة الأبعاد بعد | تداخل Header Rail | أقل هدف لمس (Mobile) | تجاوز أفقي |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`812×375` (Landscape)** | `22×22 px` | **`213×213 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`667×375` (Landscape)** | `0×0 px` *(مخفي)* | **`213×213 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`844×390` (Landscape)** | `80×37 px` *(مشوه)* | **`227×227 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`915×412` (Landscape)** | `80×59 px` *(مشوه)* | **`250×250 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`375×812` (Portrait)** | `321×321 px` | **`321×321 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`430×932` (Portrait)** | `376×376 px` | **`376×376 px`** | `1.000` | لا (`false`) | `44 px` | لا |
| **`1280×800` (Desktop)** | `389×389 px` | **`389×389 px`** | `1.000` | لا (`false`) | `30 px` *(Desktop)* | لا |
| **`1440×900` (Desktop)** | `489×489 px` | **`489×489 px`** | `1.000` | لا (`false`) | `30 px` *(Desktop)* | لا |

- **تحقق الهدف (`>= 180×180px` للتيشيرت على `812×375`):** تم تجاوز الهدف فعليًا في جميع شاشات Landscape الأربع (`213×213` حتى `250×250px`) بظهور المنتج كاملًا دون قصّ وبنسبة أبعاد `1:1` دقيقة.
- **اللقطات الموثقة (قبل وبعد):**
  - قبل: `p08a5-before-812x375-tshirt.png`, `p08a5-before-667x375-tshirt.png`, `p08a5-before-844x390-tshirt.png`, `p08a5-before-915x412-tshirt.png`, `p08a5-before-812x375-mug.png`.
  - بعد: `p08a5-after-812x375-tshirt.png`, `p08a5-after-667x375-tshirt.png`, `p08a5-after-844x390-tshirt.png`, `p08a5-after-915x412-tshirt.png`, `p08a5-after-375x812-tshirt.png`, `p08a5-after-812x375-mug.png`, `p08a5-after-812x375-ar-rtl.png`, `p08a5-after-812x375-drawer.png`.

---

## 5. نتائج الاختبارات للمنتجات الأربعة على `812×375` (`tr`)

| المنتج | قبل الإصلاح | بعد الإصلاح | نسبة الأبعاد | ملاحظات التحقق | النتيجة |
| :--- | :---: | :---: | :---: | :--- | :---: |
| **`tshirt-001`** | `22×22 px` | **`213×213 px`** | `1.000` | تفاعلي بالكامل (`>= 180×180px`)، سحب، Undo/Redo، تدوير، Reload | **PASS** |
| **`hoodie-001`** | `33×22 px` | **`319×213 px`** | `1.498` | مطابق تمامًا لنسبة صورة الكابوشون الطبيعية (`3:2`) دون قصّ | **PASS** |
| **`mug-001` (360° Panorama)** | `0×0 px` *(مخفي)* | **`280×116 px`** | `2.414` | مطابق بدقة لنسبة الورقة البانورامية `1840×760` (`2.421`)، مع زر `3D` ومبدّل `Panoramik Şerit / 360° Kupa Önizleme` نشطين بالكامل | **PASS** |
| **`hat-001`** | `80×30 px` *(مشوه)* | **`213×213 px`** | `1.000` | مطابق لنسبة القبعة `1:1` دون تشوّه | **PASS** |

---

## 6. نتائج التوافق متعدد اللغات و`RTL` (`812×375`)

| اللغة | `dir` | أبعاد Canvas | موضع الشريط الجانبي (`mobile-bottom-nav`) | تداخل أو تجاوز أفقي | أقل هدف لمس | النتيجة |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **التركية (`tr`)** | `ltr` | `213×213 px` | يسار (`x=0, w=64, h=325`) | لا (`false`) | `44 px` | **PASS** |
| **العربية (`ar`)** | `rtl` | `213×213 px` | يمين (`x=748..812, w=64, h=325`) | لا (`false`) | `44 px` | **PASS** |
| **الإنجليزية (`en`)** | `ltr` | `213×213 px` | يسار (`x=0, w=64, h=325`) | لا (`false`) | `44 px` | **PASS** |

- جميع العناصر (`معاينة`, `Undo/Redo`, `الحدود`, `محاذاة`, `دليل المواضع المعتمدة`, `الواجهة الأمامية/الجهة الخلفية`, `حفظ التصميم`, `أضف إلى السلة`) معكوسة بصورة طبيعية 100% في `RTL` (`p08a5-after-812x375-ar-rtl.png`) بدون أي تداخل مع الـ Canvas.

---

## 7. نتائج التفاعل باللمس والماوس والتدوير والتركيز والتمرير (`812×375`, `tshirt-001`)

- **فتح مواضع الطباعة (`GarmentPlacementGuide`) واختيار `Tam Ön Baskı`:** نجح بالكامل؛ النافذة المنبثقة (`z-[100]`) فوق أشرطة الهاتف (`z-[80]`).
- **فتح وإغلاق درج `Grafikler` واستعادة التركيز والتمرير:** فتح الدرج بأبعاد `360×325px` بجانب الشريط الجانبي (`x=64`)، أُضيف ملصق `Anadolu Kartalı (+35 ₺)`، وعند الإغلاق عاد التركيز مباشرةً إلى `mobileNavStickersBtn` وبقي `windowScrollY = 0` و`canvasScrollTop = 0`.
- **إضافة نص (`#mobileNavTextBtn`) وتنسيقه:** نجح بالكامل (`afterAddCount = 2`).
- **التحديد والتحريك بالسحب الفعلي على الـ Canvas:** تم نقر وسحب الملصق فعليًا؛ تغيّرت الإحداثيات الأصلية من `(400, 381)` إلى **`(484.1, 475.5)`** (`movedObj = true`).
- **Undo / Redo:** أعاد `Undo` الملصق إلى `(400, 381)`، وأعاد `Redo` الملصق إلى `(484.1, 475.5)` بدقة.
- **القفل وفك القفل (`Katmanlar` ← `Toggle lock`):** تم تفعيل القفل (`lockMovementX = true`) وفكّه (`lockMovementX = false`) مع حفظ الحالة (`lockToggleWorked = true`).
- **مبدّل الأوجه (`Ön Yüz` ↔ `Arka Yüz`):** عمل بسلاسة دون فقد عناصر الوجه الأمامي.
- **حفظ الزوم اليدوي والإحداثيات والسعر عبر التدوير (`812×375` ← `375×812` ← `812×375`):**
  - الزوم اليدوي: **`125%` ← `125%` ← `125%`**.
  - الإحداثيات الأصلية (`left`, `top`, `scaleX`, `scaleY`): **متطابقة 100%** (`coordsIdenticalPortrait = true`, `coordsIdenticalBackLandscape = true`).
  - السعر الإجمالي: **`310 ₺`** (`250` أساسي + `25` `Tam Ön Baskı` + `35` `Anadolu Kartalı`) ثابت في كل الاتجاهات.
- **إعادة التحميل (`Reload`) في الوضع الأفقي:** احتفظ التصميم بجميع العناصر (`afterReloadCount = 2`) و`clipPath` لكل عنصر (`afterReloadAllHaveClipPath = true`) وبـ **`13,592` بكسل غير شفاف** مرئي على `lower-canvas`.

---

## 8. نتائج اختبارات عدم التراجع (Regression)

| الحزمة / الاختبار | النتيجة | التفاصيل |
| :--- | :---: | :--- |
| **Phase 08A.5 Acceptance (Chrome/Playwright)** | **PASS (`14/14`)** | جميع الشاشات الـ 8 والمنتجات الـ 4 واللغات الـ 3 وتدفق التفاعل الكامل |
| **Phase 08A.5 `productionPlan` & Pricing** | **PASS (`1/1`)** | `EXIT=0` |
| **Phase 08A.1 (`MAIN` + `13-15` + `Production Plan`)** | **PASS** | `EXIT=0` لجميع السكربتات الثلاثة |
| **Phase 08A.2 (`MAIN` + `ImageTools & 6 Print Zones`)** | **PASS** | `EXIT=0` |
| **Phase 08A.3 (`Desktop & Mobile UX`)** | **PASS (`20/20`)** | `EXIT=0` |
| **Phase 08A.4 (`Localization & Branding` + `Unit`)** | **PASS (`14/14` + `3/3`)** | `EXIT=0` |
| **Pricing Engine Unit (`src/lib/pricing.test.ts`)** | **PASS (`15/15`)** | `EXIT=0` |
| **Phase 07A (`asset_library_integration.test.mts`)** | **PASS (`10/10`)** | `EXIT=0` |
| **Phase 03B + 04A + 04B (`checkout.test.mts`)** | **PASS (`14/14`)** | `EXIT=0` |
| **Phase 05A (`print-template.test.mts`)** | **PASS (`7/7`)** | `EXIT=0` |
| **Phase 05B (`versioned-pricing.test.mts`)** | **PASS (`12/12`)** | `EXIT=0` |
| **Baseline: `tests/firestore/cloudinary.test.mts`** | **5/7 PASS — 2 FAIL (موروث سابقًا)** | نفس الفشلين الموروثين المعروفين قبل هذه المرحلة دون أي تغيير (`fixture-cloud` مقابل `fixture-default` في اختبار رفع العميل، و`400 !== 200` في اختبار إدارة الحسابات القديمة). لم تُعدل إعدادات أو ملفات Cloudinary وفق قيود المرحلة. |

---

## 9. توافق `productionPlan` مع المسودة المُنشأة في الوضع الأفقي

تم تمرير المسودة الفعلية المحفوظة من جلسة `812×375` (`interactiveFlow.savedDraftSnapshot`) مباشرةً إلى `productionPlan(item)` في [`kenditasarl-admin/src/lib/production-plan.ts`](file:///D:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts) ومحرك التسعير `calculateCustomProductPrice`:
- `productionPlanPass`: **`true`**
- `outputKey`: **`front~full_front`**
- الأبعاد ونقطة الأصل: **`284×378`**, `origin: { x: 258, y: 192 }`
- العناصر المحفوظة داخل خطة الإنتاج: **`2`** (`sticker-eagle` بإصدار `v2` وسعر `35 ₺` وإحداثي `left = 484.1` بعد السحب في Landscape، زائد عنصر النص `Metniniz`).
- السعر المحسوب في محرك التسعير: **`310 ₺`** (متطابق تمامًا مع شريط السلة في المتصفح).

---

## 10. نتائج TypeScript

| المشروع | الأمر | كود الخروج | النتيجة |
| :--- | :--- | :---: | :---: |
| Store (`D:\kenditasarl`) | `npx tsc --noEmit` | `0` | **0 أخطاء** |
| Admin (`D:\kenditasarl\kenditasarl-admin`) | `npx tsc --noEmit` | `0` | **0 أخطاء** |

---

## 11. المشكلات المتبقية والملاحظات

1. **فشلا `tests/firestore/cloudinary.test.mts` الموروثان (خارج نطاق المرحلة):** معروفان مسبقًا وموثقان أعلاه؛ لم تُلمس ملفات أو مفاتيح Cloudinary.
2. **الكوب البانورامي (`mug-001`) على ارتفاع `375px`:** حقّق الكوب البانورامي مقاس **`280×116 px`** (`ratio = 2.414` متطابق مع النسبة الطبيعية `1840:760`) وظاهرًا بالكامل داخل الإطار دون قصّ، مع إتاحة التمرير الرأسي التلقائي في `.studio-canvas-scroll-container` إذا فُتح شريط تعديل العنصر فوقه. في الشاشات الأفقية الأطول قليلًا (`844×390` و`915×412`) تتوسع مساحة الكوب تلقائيًا بصورة نسبية.
3. **إخفاء شريط تصفح الموقع العلوي (`studio-mobile-header`) في الوضع الأفقي القصير (`<= 500px` ارتفاعًا):** مقصود لتحرير `48px` للكانفاس داخل استوديو التصميم فقط، ويعود تلقائيًا فور التدوير للوضع العمودي أو في أي صفحة أخرى من الموقع.

---

## 12. القرار النهائي

- **الحكم:** **`PASS`**
- جميع معايير القبول الـ 15 والاختبارات الإضافية الـ 6 متحققة عمليًا بقياسات DOM ولقطات شاشة موثقة عبر الشاشات الـ 8 والمنتجات الـ 4 واللغات الـ 3 دون أي تراجع في `08A.1`–`08A.4` أو الخادم أو التسعير أو `productionPlan`.
- تم التوقف عند هذه النقطة دون تنفيذ `git push` أو نشر أو بدء اختبار القبول النهائي.
