# Kendin Tasarla — تقرير تنفيذ المرحلة Phase 08A.3: Desktop & Mobile Canvas UX Fixes

- **التاريخ:** 2026-11-17
- **المرحلة:** `Phase 08A.3 — Desktop & Mobile Canvas UX Fixes`
- **المراجع:** `CANVAS_EDITOR_BUG_AUDIT.md`, `CANVAS_PHASE08A1_CORE_FIX_REPORT.md`, `CANVAS_PHASE08A2_STATE_PRINT_AREAS_FIX_REPORT.md`, `AGENTS.md`
- **البيئة:** البيئة المحلية المعزولة (`Store :3000`, `Admin :3001`, `Auth Emulator :19099`, `Firestore Emulator :18080`, `demo-kenditasarla-rules`, `MOCK_CLOUDINARY=1`)
- **القرار النهائي:** **PASS**

---

## 1. حالة كل خطأ في نطاق Phase 08A.3

| رمز الخطأ | الأولوية | الوصف | الحالة | إثبات التحقق الفعلي (Chrome / Playwright) |
|---|---|---|---|---|
| **B-05** | **P1** | لوحة `Tasarımlarım` (`UserMediaSidebar`) مفتوحة افتراضيًا وتغطي 32% من الكانفس وشريط الخامة وشريط العنصر | **FIXED & VERIFIED** | مطوية افتراضيًا (`userMediaPanelInitiallyOpen: false`)، زر التبديل `#userMediaToggleBtn` في شريط التحكم العلوي خارج الكانفس؛ عند الفتح تثبّت اللوحة كعنصر Flex شقيق (`variant="docked"`) فيتقلص الكانفس (`489px → 278px`) وشريط `MALZEME` (`481..783`) دون أي تداخل (`overlapsCanvasWhenOpen: false`, `overlapsHintWhenOpen: false`) مع حفظ الحالة في `localStorage` (`studio_user_media_collapsed`) بعد `Reload`. |
| **B-08** | **P1** | تكبير Canvas الافتراضي `150%` على الجوال يقص المنتج (`500px` على `375px`، `x: -62`) | **FIXED & VERIFIED** | تطبيق `Fit to Viewport` حقيقي (`zoomLevel = 1` / `100%`) محسوب من أبعاد المساحة المتاحة وأبعاد المنتج الفعلية: على `375px` يظهر `tshirt-001` (`321×321`, `left: 27, right: 348`), `hoodie-001` (`321×213`), `hat-001` (`321×321`), و`mug-001` البانورامي (`321×132`, `fitScale: 0.1745`) بالكامل دون أي قص أفقي؛ الزوم اليدوي (`100% → 125% → 100%`) لا يُعاد ضبطه بتحديثات React غير المرتبطة، وتدوير الشاشة (`375×812 → 812×375 → 375×812`) يعيد الاحتواء مع الحفاظ التام على إحداثيات Fabric (`left: 480, top: 252, scaleX: 0.1577`). |
| **B-14** | **P1** | درج `Grafikler` على الجوال يعرض مربعات ملصقات بيضاء، يدفع شريط التنقل السفلي خارج الشاشة، ولا يُغلق بـ `Escape` | **FIXED & VERIFIED** | إنشاء `AssetPreviewImage.tsx` مع `loading="eager"` و`resolveAssetPreviewUrl` (حماية الأصول المدفوعة وعدم عرض صور عالية الدقة غير مصرح بها + حالة تحميل وحالة خطأ 404 مؤكدة). تحميل فعلي لـ `4/4` ملصقات (`512×512`, `status: "loaded"`)؛ الدرج بارتفاع ديناميكي (`dvh` + `env(safe-area-inset-bottom)`) فوق شريط التنقل (`drawerRect.bottom: 700 <= bottomNavRect.top: 700`) وبقاء شريط التنقل السفلي ظاهرًا (`700..756`) وشريط الطلب (`756..812`)؛ إغلاق بـ `Escape` مع إعادة التركيز إلى `#mobileNavStickersBtn`. |
| **B-17** | **P2** | تكرار أزرار `Undo/Redo` وأزرار `3D`، ووصف معاينة الملابس المسطحة بأنها `3D` | **FIXED & VERIFIED** | مدخل واحد فقط لكل وظيفة: `visibleUndoCount: 1`, `visibleRedoCount: 1`, `visiblePreviewButtons: ["Önizleme"]` (وفي العربية `"معاينة"` والإنجليزية `"Preview"` بأيقونة `<Eye />` بدون أي وصف `"3D"` للملابس والقبعات)، بينما يحتفظ الكوب `mug-001` بزر واحد فقط `"3D Kupa Önizleme"` مع استمرار عمل `Mug3DPreviewModal` و`MugLivePanoramaPanel` بالكامل. |
| **B-20** | **P2** | تداخلات متعددة: قص زر `+` في `TextTools`، تداخل الزوم مع مبدّل الأوجه في العربية RTL ومع شارة `1:1` للقبعة، تغطية Toast لزر `Sepete Ekle`، وتداخل تنبيه منطقة الطباعة على الجوال | **FIXED & VERIFIED** | `TextTools` زر `+` ظاهر بالكامل داخل الشريط الجانبي (`incRect.right: 426 <= sidebarRight: 465`)؛ تحويل شريط الزوم ومبدّل الأوجه وشارة `1:1` إلى تخطيط Flex منظم يمنع أي تداخل في `ar` RTL (`1440×900` و`1280×800`) والقبعة `hat-001` (`zoomOverlapsFace: false`, `zoomOverlapsScale: false`)؛ نقل Toast إلى أسفل الوسط مع بقاء `Sepete Ekle` قابلًا للنقر المباشر (`hitCartDirectly: true`)؛ وعدم تداخل تنبيه `Henüz baskı alanı seçilmedi` مع `Baskı Alanı Rehberi` أو قص `Hizalama` على `375px`. |
| **B-21** | **P2** | تكرار عنوان `Katman Yönetimi` وعرض `"sticker"` / `"textbox"` العام واستخدام `key={idx}` | **FIXED & VERIFIED** | عنوان `Katman Yönetimi` واحد فقط (`katmanYonetimiHeadingCount: 1`)، عرض `assetName` (`"Anadolu Kartalı"`) ومقتطف النص (`"Metniniz"`)، استخدام معرّفات مستقرة (`data-layer-id="text_..."`, `"sticker_..."`) مع `WeakMap` بديل، والحفاظ الكامل على القفل وفك القفل وإعادة الترتيب و`layers:refresh` و`Undo/Redo`. |
| **B-23** | **P2** | أزرار الجوال أصغر من معيار `44×44px` (`21` زرًا صغيرًا في القياس الأساسي) | **FIXED & VERIFIED** | جميع الأزرار التفاعلية الأساسية على الجوال (`17/17` على `375×812` و`17/17` على `430×932`، بما فيها المعاينة، Undo/Redo، دليل المواضع، أزرار الزوم، مبدّل الأوجه، شريط التنقل السفلي، `Sepete Ekle`، وزر إغلاق الدرج `44×44`) تحقق معيار `>= 44×44px` (`failingCount: 0`). |

---

## 2. الملفات والدوال المعدلة

| الملف | التعديلات المنفذة |
|---|---|
| `src/components/editor/AssetPreviewImage.tsx` *(جديد)* | `resolveAssetPreviewUrl` (تفضيل `previewUrl`/`thumbnailUrl`/`watermarkedUrl`، حجب الأصول المدفوعة المحمية بدون معاينة، تطبيق تحويل منخفض الدقة `c_limit,w_240,h_240` لمعاينة أصول Cloudinary المدفوعة)، ومكوّن `AssetPreviewImage` بتحميل `eager` وتحقق فعلي من `naturalWidth > 0` وحالات `loading` و`error` و`protected`. |
| `src/components/editor/UserMediaSidebar.tsx` | طي افتراضي (`isCollapsed = true`) مع احترام `localStorage` (`studio_user_media_collapsed`)، إضافة وضع `variant="docked"` كعنصر Flex شقيق لا يغطي الكانفس أو شريط العنصر أو `MALZEME` في RTL/LTR، واستخدام `AssetPreviewImage` للملصقات الحديثة. |
| `src/components/editor/FabricCanvas.tsx` | 1) حالة `isUserMediaCollapsed` وزر `#userMediaToggleBtn` في شريط التحكم العلوي + دمج `UserMediaSidebar` كـ Flex sibling (B-05). 2) إزالة زوم الجوال الإجباري `150%`، وحساب `updateStageDimensions` من الحشوة الفعلية + التعامل مع `resize`/`orientationchange` مع `userHasManuallyZoomedRef` ومنع إعادة ضبط الزوم اليدوي (B-08). 3) توحيد نقطة انقطاع الهيدر عند `lg` وإخفاء `MugLivePanoramaPanel` المكتبي على الجوال ليظهر بانوراما الكوب بوضوح (B-08/B-17). 4) إزالة تكرار Undo/Redo والمعاينة واعتماد تسمية `Önizleme / معاينة / Preview` للـ 2D (B-17). 5) تحويل شريط الزوم وشارة `1:1` ومبدّل الأوجه إلى تخطيط Flex منظم (`canvas-bottom-controls`)، ونقل Toast إلى أسفل الوسط، وتقييد عرض `typewriterHintBanner`، ومنع تداخل شريط المواضع و`Hizalama` على `375px` (B-20). 6) إصلاح ارتفاع أدراج الجوال بـ `dvh` و`safe-area-inset-bottom` فوق شريط التنقل السفلي الثابت دائمًا (`z-[110]`) مع `Escape` و`closeMobileDrawer` وإعادة التركيز لـ `mobileDrawerTriggerRef` واستخدام `AssetPreviewImage` في `#sidebarStickerGrid` (B-14). 7) إضافة `id` مستقر للنصوص في `addText` وتمرير `hideTitle={true}` إلى `LayerPanel` وتحويل العنوان إلى `<h3>` واحد (B-21). 8) توسيع أهداف اللمس على الجوال إلى `>= 44×44px` (B-23). |
| `src/components/editor/tools/TextTools.tsx` | إضافة `min-w-0 overflow-hidden` لزر اختيار الخط و`shrink-0` لعنصر التحكم بحجم الخط وعرض اسم الخط الأساسي لمنع قص زر `+` (B-20). |
| `src/components/editor/tools/LayerPanel.tsx` | إضافة خاصية `hideTitle`، ودالتي `getStableKey` (مع `WeakMap` بديل) و`getLayerLabel` لعرض `assetName` ومقتطف النص لـ `i-text`/`textbox`/`text`، والاستماع لحدث `text:changed`، وأهداف لمس `44×44px` على الجوال مع الحفاظ الكامل على القفل والترتيب والحذف و`layers:refresh` (B-21/B-23). |
| `src/components/editor/AssetGalleryModal.tsx` | استخدام `AssetPreviewImage`، محاذاة بحث متوافقة مع RTL (`start`/`end`)، وزر إغلاق `44×44px` على الجوال (B-14/B-23). |
| `src/components/editor/MugStudioControls.tsx` | رفع أهداف اللمس على الجوال إلى `min-h-[44px]` وحصر زر `Canlı 3D'yi Gizle` المكتبي على `lg+` مع الإبقاء التام على `Mug3DPreviewModal` ومبدّل `2D / 3D` للجوال (B-17/B-23). |
| `messages/tr.json`, `messages/ar.json`, `messages/en.json` | إضافة 4 مفاتيح موطّنة بتكافؤ 100% (`645 / 645 / 645` مفتاحًا): `imageLoadFailed`, `protectedAssetPreview`, `textLayerFallback`, `stickerLayerFallback`. |

> **الالتزام بالقيود:** لم تُعدَّل أي ملفات في `kenditasarl-admin`، أو منطق Checkout/Pricing، أو `production_snapshot`، أو Cloudinary، أو `.env.local`، أو Firebase الإنتاجي، ولم يُنفّذ أي نشر أو `git push` أو بدء لـ `Phase 08A.4`.

---

## 3. نتائج تحسين واجهة الكمبيوتر (`1440×900` و`1280×800`)

- **فتح أولي نظيف:** `Tasarımlarım` مطوية افتراضيًا (`userMediaPanelInitiallyOpen: false`) والكانفس مفتوح بالكامل (`489×489px` على `1440×900`) بدون أي تجاوز أفقي (`horizontalOverflow: false`).
- **فتح وطي `Tasarımlarım`:** عند الفتح تثبّت اللوحة (`width: 288px`, `left: 799..1087`) بجانب الكانفس (`493..771`, `278×278px`) وشريط `MALZEME` (`481..783`) بصفر تداخل، وتُحفظ الحالة في `localStorage` وتُستعاد بعد `Reload`.
- **إزالة التكرار وتصحيح التسميات:** زر `Undo` واحد، زر `Redo` واحد، وزر معاينة واحد (`Önizleme` في التركية، `معاينة` في العربية، `Preview` في الإنجليزية) للملابس والقبعات، وزر واحد `"3D Kupa Önizleme"` للكوب مع عمل `Mug3DPreviewModal` فعليًا (`mug3DModalOpened: true`).
- **`TextTools` و`Toast` و`LayerPanel`:** زر `+` لحجم الخط ظاهر بالكامل (`left: 398, right: 426 <= sidebarRight: 465`)؛ Toast في أسفل الوسط (`top: 834..876`) لا يغطي `Sepete Ekle` (`top: 71..111`, `hitCartDirectly: true`)؛ و`LayerPanel` بعنوان واحد وأسماء حقيقية (`Metniniz`, `Anadolu Kartalı`) ومعرّفات مستقرة.

---

## 4. نتائج تحسين واجهة الجوال (`375×812` و`430×932` والوضع الأفقي `812×375`)

- **احتواء كامل للمنتجات الأربعة (B-08):**
  - `375×812`: `tshirt-001` (`321×321`, `left: 27, right: 348`)، `hoodie-001` (`321×213`)، `hat-001` (`321×321`)، `mug-001` البانورامي 360° (`321×132`, `fitScale: 0.1745`) — جميعها داخل الشاشة بنسبة `100%` Fit-to-Viewport دون قص أفقي (`horizontalOverflow: false`).
  - `430×932`: `tshirt-001` (`376×376`, `left: 27, right: 403`)، `hoodie-001` (`376×250`)، `hat-001` (`376×376`)، `mug-001` البانورامي (`376×155`, `fitScale: 0.2043`).
  - **الوضع الأفقي (`812×375`):** يعيد احتواء الكانفس (`80×61px`, `left: 390, right: 470`) ثم يعود للوضع العمودي مع تطابق تام لإحداثيات العنصر (`left: 480, top: 252, scaleX: 0.1577`).
- **شريط التحكم العلوي وشريط المواضع على `375px`:** جميع عناصر الشريط العلوي بما فيها `Hizalama` داخل عرض الشاشة (`alignLabelWithinViewport: true`)، وتنبيه `Henüz baskı alanı seçilmedi` لا يتداخل مع `Baskı Alanı Rehberi` (`placementAlertOverlapsGuide: false`).
- **درج `Grafikler`:** ارتفاع ديناميكي (`top: 180..700`, `height: 520px` على `375×812`) فوق شريط التنقل السفلي (`top: 700..756`, `bottomNavVisibleInViewport: true`) وشريط السلة (`top: 756..812`)؛ يُغلق بزر `X` (`44×44px`) أو بالخلفية أو بـ `Escape` مع إعادة التركيز إلى `#mobileNavStickersBtn`.

---

## 5. نتائج اختبار العربية RTL (`ar`)

| المقاس | اتجاه الصفحة | تجاوز أفقي | شريط الزوم (`Zoom Dock`) | مبدّل الأوجه (`Face Switcher`) | شارة `1:1` | تداخل؟ | زر المعاينة |
|---|---|---|---|---|---|---|---|
| **Desktop `1440×900`** | `rtl` | `false` | `left: 754..951, top: 835..877` | `left: 377..603, top: 831..881` | `left: 494..834, top: 799..825` | **لا يوجد (`false`)** | `معاينة` |
| **Laptop `1280×800`** | `rtl` | `false` | `left: 594..791, top: 681..723` | `left: 565..791, top: 731..781` | `left: 414..754, top: 649..675` | **لا يوجد (`false`)** | `معاينة` |

- لوحة `تصاميمي` ومربع البحث في المعرض وأشرطة الأدوات تستجيب للخصائص المنطقية (`start`/`end`, `border-s`, `ps`/`pe`) بتناظر كامل في RTL.

---

## 6. قياسات عرض Canvas وأحجام أزرار اللمس

### أ. مقارنة عرض Canvas على الجوال (قبل ← بعد)

| المقاس والمنتج | قبل الإصلاح (`zoom 150%`) | بعد الإصلاح (`Fit to Viewport`) | الحالة |
|---|---|---|---|
| `375×812` — `tshirt-001` | `x: -62, w: 500px` (مقصوص) | `x: 27..348, w: 321×321px` (`100%`) | **PASS** |
| `375×812` — `mug-001` (360°) | انضغاط ارتفاع الكانفس مع لوحة 3D المكتبية | `x: 27..348, w: 321×132px` (`fitScale: 0.1745`) | **PASS** |
| `430×932` — `tshirt-001` | `x: -76, w: 582px` (مقصوص) | `x: 27..403, w: 376×376px` (`100%`) | **PASS** |
| `430×932` — `mug-001` (360°) | مقصوص أفقيًا | `x: 27..403, w: 376×155px` (`fitScale: 0.2043`) | **PASS** |

### ب. فحص أهداف اللمس على الجوال (`B-23`)

- **قبل الإصلاح:** `21` زرًا أقل من `44×44px` على `375×812` (منها `28×28px`).
- **بعد الإصلاح:** فحص `17` زرًا تفاعليًا أساسيًا على `375×812` و`17` على `430×932` + زر إغلاق الدرج:
  - `mobile-preview-btn`: `86–100 × 44px`
  - `Geri Al` / `Yinele`: `44 × 44px`
  - `Baskı Alanı Rehberi`: `157 × 44px`
  - أزرار الزوم (`+`, `-`, `Hand`, `Reset`): `44 × 44px`
  - مبدّل الأوجه (`Ön Yüz`, `Arka Yüz`): `73–74 × 44px`
  - أزرار شريط التنقل السفلي الستة: `61–70 × 44px`
  - زر `Sepete Ekle` السفلي وزر إغلاق الدرج (`X`): `>= 44 × 44px`
  - **عدد الأزرار المخالفة لمعيار `44×44px`:** **`0` على `375×812` و`0` على `430×932`**.

---

## 7. اختبارات صور الملصقات الفعلية (`B-14`)

- **التحميل الحقيقي على `375×812` و`430×932`:**
  - `Sevimli Kedi`: `complete: true`, `naturalWidth: 512`, `naturalHeight: 512`, `data-img-status="loaded"`
  - `Mutlu Köpek`: `complete: true`, `naturalWidth: 512`, `naturalHeight: 512`, `data-img-status="loaded"`
  - `Anadolu Kartalı` (`+35 ₺`, v2): `complete: true`, `naturalWidth: 512`, `naturalHeight: 512`, `data-img-status="loaded"`
  - `Kırmızı Kalp` (`+15 ₺`, v3): `complete: true`, `naturalWidth: 512`, `naturalHeight: 512`, `data-img-status="loaded"`
- **اختبار حالة الخطأ `404` (اعتراض رابط عبر Playwright `page.route`):** تحول العنصر الفاشل إلى حالة بديلة واضحة `data-img-status="error"` (`ImageOff` + اسم الملصق) بينما بقيت الصور الـ 3 الأخرى محمّلة (`loaded`) دون ظهور مربع أبيض فارغ.
- **حماية الأصول المدفوعة:** `resolveAssetPreviewUrl` يمنع عرض روابط الأصول المدفوعة المحمية بدون معاينة (`data-img-status="protected"`) ويحوّل أصول Cloudinary المدفوعة إلى معاينة منخفضة الدقة `w_240,h_240`.

---

## 8. لقطات الشاشة قبل الإصلاح وبعده

جميع اللقطات محفوظة في مجلد المخرجات `screenshots/`:

| الحالة | قبل الإصلاح (Before) | بعد الإصلاح (After) |
|---|---|---|
| Desktop `1440×900` TR (الافتتاح — B-05, B-17) | `p08a3-before-01-desktop-tr-initial.png` | `p08a3-after-01-desktop-tr-initial.png` |
| Desktop `1440×900` TR (فتح `Tasarımlarım` — B-05) | `p08a3-before-01-desktop-tr-initial.png` | `p08a3-after-02-desktop-tr-usermedia-open.png` |
| Desktop `1440×900` TR (`TextTools` و`LayerPanel` و`Toast` — B-20, B-21) | `p08a3-before-02-desktop-tr-text-layers.png` | `p08a3-after-03-desktop-tr-text-layers.png` |
| Desktop `1440×900` العربية RTL (B-20) | `p08a3-before-03-desktop-ar-rtl.png` | `p08a3-after-04-desktop-ar-rtl.png` |
| Laptop `1280×800` EN | — | `p08a3-after-05-laptop1280-en.png` |
| Desktop `1440×900` القبعة `hat-001` (B-20) | `p08a3-before-04-desktop-hat.png` | `p08a3-after-06-desktop-hat.png` |
| Mobile `375×812` الكوب `mug-001` (B-08) | `p08a3-before-07-mobile375-mug.png` | `p08a3-after-07-mobile375-mug.png` |
| Mobile `375×812` التيشيرت `tshirt-001` (B-08, B-20, B-23) | `p08a3-before-05-mobile375-tshirt.png` | `p08a3-after-08-mobile375-tshirt.png` |
| Mobile `430×932` التيشيرت `tshirt-001` (B-08, B-23) | — | `p08a3-after-09-mobile430-tshirt.png` |
| Mobile `375×812` درج `Grafikler` (B-14) | `p08a3-before-06-mobile375-grafikler.png` | `p08a3-after-10-mobile375-grafikler.png` |

---

## 9. اختبارات Regression

| المجموعة الاختبارية | النتيجة | التفاصيل |
|---|---|---|
| **Phase 08A.3 Browser Acceptance** (`phase08a3-acceptance-tests.mjs`) | **20 / 20 PASS** | جميع اختبارات Desktop, Laptop, Mobile 375/430, Landscape 812×375, TR/AR-RTL/EN والمنتجات الأربعة. |
| **Phase 08A.1 Core & Reload Regression** (`phase08a1-acceptance-tests.mjs`, `scenarios-13-15.mjs`, `production-plan-check.mts`) | **PASS** | تطابق البكسلات بعد Reload، حجب `src: ""`، إعادة محاولة الرفع، `productionPlanPass: true`, `pricingEngineTotal: 285`. |
| **Phase 08A.2 State & Print Areas Regression** (`phase08a2-acceptance-tests.mjs`, `imagetools-and-zones.mts`) | **PASS** | `B-04`, `B-06`, `B-07`, `B-09`, `B-11`, `B-13` + `6/6` مناطق طباعة + `productionPlanWithLockedPass: true`. |
| **Phase 07A Asset Library** (`tests/firestore/asset_library_integration.test.mts`) | **10 / 10 PASS** | — |
| **Checkout 03B + 04A + 04B Production Renderer** (`tests/firestore/checkout.test.mts`) | **14 / 14 PASS** | شاملة ثبات `production_snapshot` وإعادة التصيير المطابق في 04B. |
| **Print Template 05A** (`tests/firestore/print-template.test.mts`) | **7 / 7 PASS** | — |
| **Versioned Pricing 05B** (`tests/firestore/versioned-pricing.test.mts`) | **12 / 12 PASS** | — |
| **Pricing Engine Unit Tests** (`src/lib/pricing.test.ts`) | **PASS** | — |
| **Cloudinary Multi-Account** (`tests/firestore/cloudinary.test.mts`) | **5 / 7 PASS — 2 FAIL (موروث سابق)** | فشل نفس الاختبارين الموروثين دون تغيير أي إعدادات أو ملفات لـ Cloudinary. |

---

## 10. نتائج TypeScript

- **Store (`D:\kenditasarl`):** `npx tsc --noEmit` ← **`EXIT=0`** (صفر أخطاء).
- **Admin (`D:\kenditasarl\kenditasarl-admin`):** `npx tsc --noEmit` ← **`EXIT=0`** (صفر أخطاء).

---

## 11. المشاكل المتبقية (خارج نطاق Phase 08A.3)

1. **اختبارا Cloudinary الموروثان (خارج النطاق):** في `tests/firestore/cloudinary.test.mts` ما زال الاختباران الموروثان يفشلان كما في التقارير السابقة (`guest and signed-in shopper upload artwork and preview` و`server account administration preserves legacy accounts`). لم يُعدَّل أي ملف أو إعداد خاص بـ Cloudinary التزامًا بقيود المرحلة.
2. **أخطاء المرحلة المؤجلة `Phase 08A.4` (خارج النطاق):** ما تزال أخطاء التوطين والشعار/العنوان والشارات المسجلة سابقًا في الخط الأساسي مؤجلة إلى `Phase 08A.4` دون المساس بها هنا:
   - **B-10:** `Editor.startDesigning` في `ProductSelector`.
   - **B-16:** شارة `"SVG"` على ملفات PNG في `AssetGalleryModal`.
   - **B-18:** `404` لملفي الشعار `/favicon.svg` و`/images/logo-192.png` (يظهر ذلك في Console كخط أساسي سابق).
   - **B-19:** `<title>` المختلط اللغات.
   - **B-22:** تسرب بعض التصنيفات الإنجليزية (`Badges`, `Typography`) وتسميات `MobileTextToolbar`.
3. **ملاحظة عارضة في بيانات البذور التجريبية (`hat-001`):** رابط صورة القبعة التجريبي في بيئة المحاكي المحلية (`seed-isolated-store.mjs`) يعيد صورة غير متاحة محليًا (`alt="front view"` في لقطة القبعة)، دون تأثير على قياسات الكانفس أو تخطيط القبعة (`hat_front_crown`).

---

## 12. القرار النهائي

**القرار النهائي لمرحلة `Phase 08A.3`: `PASS`**

تم إصلاح جميع الأخطاء السبعة المستهدفة (**B-05, B-08, B-14, B-17, B-20, B-21, B-23**) والتحقق منها فعليًا عبر متصفح Chrome وPlaywright باجتياز **20 / 20** معيار قبول، وصفر تراجع في جميع اختبارات المراحل السابقة (`08A.1`, `08A.2`, `07A`, `03B`, `04A`, `04B`, `05A`, `05B`) وصفر أخطاء TypeScript في المتجر والأدمن. تم التوقف هنا دون بدء `Phase 08A.4`.
