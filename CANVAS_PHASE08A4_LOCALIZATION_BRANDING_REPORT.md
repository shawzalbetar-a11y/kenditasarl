# Kendin Tasarla — Phase 08A.4: Localization, Branding & Visual Metadata Report

- **التاريخ:** 2026-11-17
- **النطاق:** إغلاق الأخطاء المتبقية من تدقيق محرر «صمّم بنفسك» (`B-10`, `B-16`, `B-18`, `B-19`, `B-22`) دون إعادة بناء المعمارية أو المساس بالوظائف المستقرة أو التسعير أو `production_snapshot` أو بيئة الإنتاج.
- **البيئة المعزولة للاختبار:**
  - Store: `http://localhost:3000` (`D:\kenditasarl`)
  - Admin: `http://localhost:3001` (`D:\kenditasarl\kenditasarl-admin` — لم يُعدَّل)
  - Firebase Emulator: `demo-kenditasarla-rules` (Firestore `127.0.0.1:18080`, Auth `127.0.0.1:19099`, `MOCK_CLOUDINARY=1`)
- **الحكم النهائي:** **`PASS`**

---

## 1. ملخص حالة الأخطاء الخمسة المستهدفة

| رقم الخطأ | الوصف المختصر | الحالة النهائية | ملخص الإصلاح والدليل |
| :--- | :--- | :---: | :--- |
| **B-10** | أخطاء `next-intl` (`MISSING_MESSAGE`)، مفتاح `Editor.startDesigning` مفقود، واستدعاءات `{ fallback: ... }` غير مدعومة في `next-intl v3` | **FIXED / PASS** | إضافة `Editor.startDesigning` و`Editor.invalidFileType` إلى `tr`/`ar`/`en`، وإزالة جميع استدعاءات `{ fallback: ... }` الـ **44** في ملفات المحرر واستبدالها بفحص `t.has(...)` / `tNav.has(...)`. سجل المتصفح: **`0` أخطاء `MISSING_MESSAGE` / `IntlError`**. |
| **B-16** | شارة `SVG` تظهر عشوائيًا على جميع الملصقات (بما فيها ملفات `PNG`) | **FIXED / PASS** | إنشاء دالة `detectAssetFileFormat(asset)` في `AssetPreviewImage.tsx` تفحص `mimeType`/`contentType`/`format`/`extension` ثم امتداد المسار/Data URI وتُعيد `null` عند عدم اليقين. ربط الشارة في `AssetGalleryModal.tsx` بشرط `detectAssetFileFormat(asset) === 'SVG'` فقط. |
| **B-18** | أخطاء `404` لملفات الشعار والأيقونة (`/favicon.svg`, `/images/logo-192.png`, `/images/apple-touch-icon.png`) وعدم اتساق `alt` | **FIXED / PASS** | نسخ الأصول الرسمية الموجودة فعليًا في `kenditasarl-admin/public/` (`favicon.ico` و`images/logo-192.png` — شعار `KT` الدائري البرتقالي الرسمي دون ابتكار شعار جديد) إلى `D:\kenditasarl\public\`، وتحديث `Header.tsx` و`Footer.tsx` و`order-confirmation` و`[locale]/layout.tsx` مع توحيد `alt="Kendin Tasarla"`. النتيجة: **`0` أخطاء 404** وجميع الأصول `HTTP 200` + `image/*`. |
| **B-19** | `metadata` ثابتة ومختلطة اللغات (`<title>` و`<meta name="description">`) لا تتبع اللغة النشطة ولا اسم المنتج في الاستوديو | **FIXED / PASS** | تحويل `src/app/[locale]/layout.tsx` إلى `generateMetadata` ديناميكية متعددة اللغات عبر `Metadata` namespace، وإنشاء `src/app/[locale]/design-studio/[[...productId]]/layout.tsx` مع `generateMetadata` تقرأ اسم المنتج المترجم من Firestore (عند وجود `productId`) وتعرض عنوان الاستوديو حسب `tr`/`ar`/`en` بدون أي خلط لغوي أو تعارض Hydration. |
| **B-22** | تسرب الإنجليزية والعربية والتركية في المحرر (`Badges`/`Typography` في TR، `Temel Hoodie Fiyatı:`، `KDV` في AR، خطوط وألوان عربية ثابتة في `MobileTextToolbar.tsx`، `konumlandırabilir` في `messages/tr.json`) | **FIXED / PASS** | تحديث `categoryTranslations.ts` (إضافة القواميس وإصلاح أولوية fallback التركي)، وتصحيح `productStudioProfile.ts` إلى `Temel Kapüşonlu Fiyatı:`، وإزالة `KDV` من الواجهة العربية في `FabricCanvas.tsx`، وتوطين أوصاف الخطوط الـ 26 وشارات الألوان الـ 11 وعناوين أزرار الحجم في `MobileTextToolbar.tsx` عبر `tr`/`ar`/`en` مع إبقاء أسماء الخطوط التقنية (`Cairo`, `Montserrat`, `Bebas Neue`...) ثابتة، وتصحيح `konumlandırabilir` إلى `yerleştirebilir` في `messages/tr.json`. |

---

## 2. الملفات المعدّلة والمضافة في Phase 08A.4

### ملفات جديدة مضافة
1. [`D:/kenditasarl/public/favicon.ico`](file:///D:/kenditasarl/public/favicon.ico) — منسوخ من الأصل الرسمي الموجود في [`kenditasarl-admin/public/favicon.ico`](file:///D:/kenditasarl/kenditasarl-admin/public/favicon.ico) (`766 bytes`).
2. [`D:/kenditasarl/public/images/logo-192.png`](file:///D:/kenditasarl/public/images/logo-192.png) — منسوخ من الأصل الرسمي الموجود في [`kenditasarl-admin/public/images/logo-192.png`](file:///D:/kenditasarl/kenditasarl-admin/public/images/logo-192.png) (`49,066 bytes`, `192×192 PNG`).
3. [`D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/layout.tsx`](file:///D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/layout.tsx) — `generateMetadata` متعددة اللغات لصفحة اختيار المنتج وصفحة المنتج داخل استوديو التصميم.

### ملفات معدّلة
1. [`D:/kenditasarl/messages/tr.json`](file:///D:/kenditasarl/messages/tr.json) — إضافة `Editor.startDesigning`, `Editor.invalidFileType`, قسم `Metadata`، وتصحيح `Editor.freeModeDisclaimerSubtitle` (`yerleştirebilir`).
2. [`D:/kenditasarl/messages/ar.json`](file:///D:/kenditasarl/messages/ar.json) — إضافة `Editor.startDesigning`, `Editor.invalidFileType`, وقسم `Metadata` بنفس المفاتيح والمتغيرات.
3. [`D:/kenditasarl/messages/en.json`](file:///D:/kenditasarl/messages/en.json) — إضافة `Editor.startDesigning`, `Editor.invalidFileType`, وقسم `Metadata` بنفس المفاتيح والمتغيرات.
4. [`D:/kenditasarl/src/app/[locale]/layout.tsx`](file:///D:/kenditasarl/src/app/[locale]/layout.tsx) — تحويل `metadata` إلى `generateMetadata`، وإزالة الروابط المكسورة (`/favicon.svg`, `/images/apple-touch-icon.png`) والاعتماد على `/favicon.ico` و`/images/logo-192.png` و`/images/logo.png`.
5. [`D:/kenditasarl/src/components/layout/Header.tsx`](file:///D:/kenditasarl/src/components/layout/Header.tsx) — استبدال `/favicon.svg` بـ `/images/logo-192.png` وتوحيد `alt="Kendin Tasarla"`.
6. [`D:/kenditasarl/src/components/layout/Footer.tsx`](file:///D:/kenditasarl/src/components/layout/Footer.tsx) — استبدال `/favicon.svg` بـ `/images/logo-192.png` وتوحيد `alt="Kendin Tasarla"`.
7. [`D:/kenditasarl/src/app/[locale]/order-confirmation/[orderId]/page.tsx`](file:///D:/kenditasarl/src/app/[locale]/order-confirmation/[orderId]/page.tsx) — استبدال `/favicon.svg` بـ `/images/logo-192.png` وتوحيد `alt="Kendin Tasarla"`.
8. [`D:/kenditasarl/src/components/editor/AssetPreviewImage.tsx`](file:///D:/kenditasarl/src/components/editor/AssetPreviewImage.tsx) — إضافة وتصدير `detectAssetFileFormat(asset)`.
9. [`D:/kenditasarl/src/components/editor/AssetGalleryModal.tsx`](file:///D:/kenditasarl/src/components/editor/AssetGalleryModal.tsx) — توسيع نوع `GalleryAsset` بحقول نوع الملف وعرض شارة `SVG` (`data-testid="asset-svg-badge"`) فقط عند `detectAssetFileFormat(asset) === 'SVG'`.
10. [`D:/kenditasarl/src/components/editor/ProductSelector.tsx`](file:///D:/kenditasarl/src/components/editor/ProductSelector.tsx) — إزالة `{ fallback: ... }` واستخدام `tNav.has(labelKey)` + `t('startDesigning')`.
11. [`D:/kenditasarl/src/components/editor/UserMediaSidebar.tsx`](file:///D:/kenditasarl/src/components/editor/UserMediaSidebar.tsx) — إزالة `{ fallback: ... }` واستخدام `t.has(key)`.
12. [`D:/kenditasarl/src/components/editor/ValidationModal.tsx`](file:///D:/kenditasarl/src/components/editor/ValidationModal.tsx) — تنظيف 5 استدعاءات `{ fallback: ... }`.
13. [`D:/kenditasarl/src/components/editor/MultiVariantMatrixModal.tsx`](file:///D:/kenditasarl/src/components/editor/MultiVariantMatrixModal.tsx) — تنظيف 7 استدعاءات `{ fallback: ... }`.
14. [`D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx`](file:///D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx) — تنظيف استدعاءي `{ fallback: ... }`.
15. [`D:/kenditasarl/src/components/editor/FabricCanvas.tsx`](file:///D:/kenditasarl/src/components/editor/FabricCanvas.tsx) — تنظيف 24 استدعاء `{ fallback: ... }`، استخدام `t.has(face) ? t(face) : face`، وإزالة كلمة `KDV` من النص العربي (`شامل ضريبة القيمة المضافة`).
16. [`D:/kenditasarl/src/lib/categoryTranslations.ts`](file:///D:/kenditasarl/src/lib/categoryTranslations.ts) — إضافة ترجمات `Badges`, `Typography`, `Stickers`, `Logos`, `Icons`, `Vintage`, `Minimal`، والمطابقة عبر جميع الحقول، وإصلاح أولوية التركية حتى لا يغلب `name_en` على `rawName` التركي.
17. [`D:/kenditasarl/src/lib/productStudioProfile.ts`](file:///D:/kenditasarl/src/lib/productStudioProfile.ts) — تعديل `'Temel Hoodie Fiyatı:'` إلى `'Temel Kapüşonlu Fiyatı:'`.
18. [`D:/kenditasarl/src/components/editor/tools/MobileTextToolbar.tsx`](file:///D:/kenditasarl/src/components/editor/tools/MobileTextToolbar.tsx) — توطين جميع أوصاف الخطوط الـ 26 وشارات الألوان الـ 11 وعناوين أزرار التكبير/التصغير في `tr`/`ar`/`en`.

> **ملحوظة نطاق:** مشروع الأدمن [`D:/kenditasarl/kenditasarl-admin`](file:///D:/kenditasarl/kenditasarl-admin) لم يُعدَّل بأي ملف، ولم تُمس ملفات `.env.local` أو Cloudinary أو Checkout/Pricing أو `production_snapshot`.

---

## 3. جدول مفاتيح i18n الجديدة والمصلّحة (تطابق 100% — 652 / 652 / 652 مفتاحًا)

| المفتاح | التركية (`tr.json`) | العربية (`ar.json`) | الإنجليزية (`en.json`) | الحالة |
| :--- | :--- | :--- | :--- | :--- |
| `Editor.startDesigning` | `Tasarlamaya Başla` | `ابدأ التصميم` | `Start Designing` | مضاف جديد (B-10) |
| `Editor.invalidFileType` | `Desteklenmeyen dosya türü. Lütfen PNG, JPG, SVG veya WEBP yükleyin.` | `نوع الملف غير مدعوم. يرجى رفع PNG أو JPG أو SVG أو WEBP.` | `Unsupported file type. Please upload PNG, JPG, SVG, or WEBP.` | مضاف جديد (B-10) |
| `Editor.freeModeDisclaimerSubtitle` | `...dilediğiniz gibi yerleştirebilir ve boyutlandırabilirsiniz.` | *(دون تغيير — سليم)* | *(دون تغيير — سليم)* | تصحيح مصطلح (`konumlandırabilir` ← `yerleştirebilir`) وفق `AGENTS.md` |
| `Metadata.siteTitleDefault` | `Kendin Tasarla \| Kendi Ürününü Tasarla` | `Kendin Tasarla \| صمّم منتجك بنفسك` | `Kendin Tasarla \| Custom Print Design Studio` | مضاف جديد (B-19) |
| `Metadata.siteDescription` | `Tişört, kapüşonlu, kupa ve şapkaları yüksek kaliteli DTF ve süblimasyon baskıyla kendin tasarla.` | `صمّم بنفسك أروع التيشيرتات والهوديز والأكواب والقبعات بجودة طباعة عالية الدقة DTF والسبليميشن.` | `Design custom t-shirts, hoodies, mugs, and caps with high-resolution DTF and sublimation printing.` | مضاف جديد (B-19) |
| `Metadata.studioTitle` | `Tasarım Stüdyosu \| Kendin Tasarla` | `استوديو التصميم \| Kendin Tasarla` | `Design Studio \| Kendin Tasarla` | مضاف جديد (B-19) |
| `Metadata.studioDescription` | `Kendin Tasarla tasarım stüdyosunda tişört, kapüşonlu, kupa ve şapkanı anında kişiselleştir.` | `خصّص التيشيرتات والهوديز والأكواب والقبعات مباشرة داخل استوديو التصميم في Kendin Tasarla.` | `Customize t-shirts, hoodies, mugs, and caps live in the Kendin Tasarla Design Studio.` | مضاف جديد (B-19) |
| `Metadata.studioProductDescription` | `{product} ürününü Kendin Tasarla tasarım stüdyosunda metin, görsel ve grafiklerle özelleştir.` | `صمّم {product} بإضافة النصوص والصور والملصقات مباشرة في استوديو التصميم من Kendin Tasarla.` | `Customize {product} with text, images, and graphics in the Kendin Tasarla Design Studio.` | مضاف جديد (B-19) |

- **نتيجة فحص التطابق الآلي (`phase08a4_acceptance_results.json`):** `tr = 652`, `ar = 652`, `en = 652`, `identical = true`.
- **نتيجة تدقيق `{ fallback: ... }` في ملفات المحرر (`audit-editor-i18n.mjs`):** `TOTAL_EDITOR_FALLBACK_CALLS = 0`, `ALL_MISSING_KEYS_IN_EDITOR = []`.

---

## 4. نتائج الفحص متعدد اللغات (`TR` / `AR` / `EN`)

| المجال المفحوص | التركية (`tr`) | العربية (`ar` / RTL) | الإنجليزية (`en`) | النتيجة |
| :--- | :--- | :--- | :--- | :---: |
| فئات مكتبة الأصول (`studio-asset-toolbox`) | `Tümü`, `Hayvanlar`, `Rozetler`, `Tipografi ve Yazılar` (صفر تسرب لـ `Badges`/`Typography`) | `الكل`, `حيوانات`, `شارات`, `عبارات وخطوط` | `All`, `Animals`, `Badges`, `Typography` | **PASS** |
| تسمية سعر الكابوشون (`hoodie-001`) | `Temel Kapüşonlu Fiyatı:` (صفر `Temel Hoodie Fiyatı:`) | — | — | **PASS** |
| ضريبة القيمة المضافة في ملخص السعر | `KDV Dahildir` | `شامل ضريبة القيمة المضافة` (صفر `KDV`) | خالٍ من `KDV` | **PASS** |
| شريط أدوات النص على الهاتف (`MobileTextToolbar`) | `Cairo (Modern Kufi)`, `Bebas Neue (Büyük Harf)`, `Montserrat (Modern)`, `Roboto (Dengeli)` / ألوان: `Siyah`, `Beyaz`, `Turuncu`, `Kırmızı`, `Mavi` / أزرار: `Yazı boyutunu küçült` و`Yazı boyutunu büyüt` (صفر نص عربي متسرّب) | `Cairo (كوفي حديث)`, `Bebas Neue (كابيتال بارز)`, `Montserrat (مودرن عالمي)`, `Roboto (نظيف ومتوازن)` / ألوان: `أسود`, `أبيض`, `برتقالي`, `أحمر`, `أزرق` / أزرار: `تصغير` و`تكبير` | `Cairo (Modern Kufi)`, `Bebas Neue (All-Caps Bold)`, `Montserrat (Modern Sans)`, `Roboto (Clean Balanced)` / ألوان: `Black`, `White`, `Orange`, `Red`, `Blue` / أزرار: `Decrease font size` و`Increase font size` | **PASS** |
| صفحة اختيار المنتج (`/[locale]/design-studio`) | لا يوجد مفتاح خام `Editor.startDesigning` | لا يوجد مفتاح خام `Editor.startDesigning` + `dir="rtl"` | لا يوجد مفتاح خام `Editor.startDesigning` | **PASS** |
| التزام `AGENTS.md` | استخدام `KENDİN TASARLA` / `Kendin Tasarla` و`Baskı Alanı` / `Yerleşim` وعدم استخدام `Konum` لموضع الطباعة | مطابق | مطابق | **PASS** |

---

## 5. نتائج التحقق من الشعار والأيقونة (`B-18`)

### فحص HTTP مباشر للأصول الرسمية
| المسار | كود الحالة | `Content-Type` | الحجم | صورة حقيقية (وليست HTML) |
| :--- | :---: | :--- | :---: | :---: |
| `/favicon.ico` | `200` | `image/x-icon` | `766 B` | نعم |
| `/images/logo-192.png` | `200` | `image/png` | `49,066 B` | نعم |
| `/images/logo.png` | `200` | `image/png` | `2,572,853 B` | نعم |

### فحص التحميل الفعلي في المتصفح (Desktop + Mobile عبر `tr`/`ar`/`en`)
- أخطاء شبكة `4xx`/`5xx` لأي رابط يحتوي `favicon` أو `logo` أو `icon`: **`0` أخطاء (`logo404s = []`)**.
- جميع عناصر `img[src*="logo"]` في الهيدر والشريط الجانبي والفوتر: `complete === true`, `naturalWidth === 192`, `alt === "Kendin Tasarla"`.
- لم يتم ابتكار أو رسم أي شعار جديد؛ تم اعتماد أصول العلامة الرسمية الموجودة مسبقًا في `kenditasarl-admin/public/`.

---

## 6. التحقق من Metadata متعددة اللغات (`B-19`)

| المسار | `<title>` الفعلي المُتحقق منه | `<meta name="description">` الفعلي المُتحقق منه |
| :--- | :--- | :--- |
| `/tr` (SSR) | `Kendin Tasarla \| Kendi Ürününü Tasarla` | `Tişört, kapüşonlu, kupa ve şapkaları yüksek kaliteli DTF ve süblimasyon baskıyla kendin tasarla.` |
| `/ar` (SSR) | `Kendin Tasarla \| صمّم منتجك بنفسك` | `صمّم بنفسك أروع التيشيرتات والهوديز والأكواب والقبعات بجودة طباعة عالية الدقة DTF والسبليميشن.` |
| `/en` (SSR) | `Kendin Tasarla \| Custom Print Design Studio` | `Design custom t-shirts, hoodies, mugs, and caps with high-resolution DTF and sublimation printing.` |
| `/tr/design-studio` | `Tasarım Stüdyosu \| Kendin Tasarla` | `Kendin Tasarla tasarım stüdyosunda tişört, kapüşonlu, kupa ve şapkanı anında kişiselleştir.` |
| `/ar/design-studio` | `استوديو التصميم \| Kendin Tasarla` | `خصّص التيشيرتات والهوديز والأكواب والقبعات مباشرة داخل استوديو التصميم في Kendin Tasarla.` |
| `/en/design-studio` | `Design Studio \| Kendin Tasarla` | `Customize t-shirts, hoodies, mugs, and caps live in the Kendin Tasarla Design Studio.` |
| `/tr/design-studio/tshirt-001` | `Klasik Pamuklu Tişört - Tasarım Stüdyosu \| Kendin Tasarla` | `Klasik Pamuklu Tişört ürününü Kendin Tasarla tasarım stüdyosunda metin, görsel ve grafiklerle özelleştir.` |
| `/tr/design-studio/hoodie-001` | `Oversize Kanguru Cepli Kapüşonlu - Tasarım Stüdyosu \| Kendin Tasarla` | *(ديناميكي باسم الكابوشون)* |
| `/ar/design-studio/tshirt-001` | `تيشيرت قطني كلاسيكي - استوديو التصميم \| Kendin Tasarla` | `صمّم تيشيرت قطني كلاسيكي بإضافة النصوص والصور والملصقات مباشرة في استوديو التصميم من Kendin Tasarla.` |
| `/en/design-studio/tshirt-001` | `Classic Cotton T-Shirt - Design Studio \| Kendin Tasarla` | `Customize Classic Cotton T-Shirt with text, images, and graphics in the Kendin Tasarla Design Studio.` |

- صفر نص عربي داخل عناوين/أوصاف `tr` أو `en`، وصفر عناوين مختلطة أو متعارضة مع Hydration.

---

## 7. نتائج شارات أنواع ملفات الملصقات (`B-16`)

### اختبار المتصفح الفعلي داخل `AssetGalleryModal` (مع ملصقات مؤقتة حُذفت فور انتهاء الاختبار)
| الملصق | النوع الحقيقي / البيانات الوصفية | حالة المعاينة | ظهور شارة `SVG` | شارة السعر | النتيجة |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `Sevimli Kedi` | `PNG` (`.png`) | `loaded` | **لا (`false`)** | `Ücretsiz` | **PASS** |
| `Mutlu Köpek` | `PNG` (`.png`) | `loaded` | **لا (`false`)** | `Ücretsiz` | **PASS** |
| `Anadolu Kartalı` | `PNG` (`.png`) | `loaded` | **لا (`false`)** | `+35 ₺` | **PASS** |
| `Kırmızı Kalp` | `PNG` (`.png`) | `loaded` | **لا (`false`)** | `+15 ₺` | **PASS** |
| `Fotoğraf Örnek` | `JPG` (`mimeType: image/jpeg`) | `loaded` | **لا (`false`)** | `Ücretsiz` | **PASS** |
| `Vektör Yıldız` | `SVG` (`mimeType: image/svg+xml`, `data:image/svg+xml`) | `loaded` | **نعم (`true`)** | `Ücretsiz` | **PASS** |
| `Bilinmeyen Tür` | غير معروف (رابط بلا امتداد ولا `mimeType`) | `error` (أيقونة احتياطية نظيفة) | **لا (`false`)** | `Ücretsiz` | **PASS** |

- اختبارات الوحدة لـ `detectAssetFileFormat` (`phase08a4-unit-checks.mts`): **3/3 PASS** (تغطي `image/svg+xml`, `contentType`, `format: 'svg'`, `extension: '.svg'`, `.svg?v=2`, `data:image/svg+xml`, `PNG`, `JPG`/`JPEG`, `WEBP`, والروابط المجهولة ← `null`).

---

## 8. فحص Desktop وMobile وRTL

- **Desktop `1440×900` (`tr`, `ar`, `en`):**
  - `horizontalOverflow: false` في اللغات الثلاث.
  - محاذاة `ar` (`dir="rtl"`) معكوسة بسلاسة دون تداخل بين الشريط الجانبي والكانفاس والملخص المالي.
  - لقطات موثقة: `p08a4-after-01-selector-tr.png`, `p08a4-after-02-desktop-tr-tshirt.png`, `p08a4-after-03-desktop-ar-rtl.png`, `p08a4-after-04-gallery-badges.png`.
- **Mobile `375×812` (`tr`, `ar`) و`430×932` (`en`):**
  - `horizontalOverflow: false`, `canvasFitsHorizontally: true`, `headerLogoLoaded: true`.
  - اختبار تفاعلي كامل على `375×812` (`tr`): اختيار `Sol Göğüs Logosu` + إضافة نص + التحقق من `MobileTextToolbar` + إضافة ملصق مدفوع (`+35 ₺`) ← تم حفظ عنصرين في المسودة (`savedObjectsCount = 2`) وتحديث الشريط السفلي إلى **`285 ₺`** (`250 + 35`).
  - لقطات موثقة: `p08a4-after-05-mobile375-tr-texttoolbar.png`, `p08a4-after-06-mobile375-ar-rtl-texttoolbar.png`.

---

## 9. نتائج اختبارات عدم التراجع (Regression) والأخطاء الموروثة في Cloudinary

| الحزمة / الاختبار | النتيجة | التفاصيل الدقيقة |
| :--- | :---: | :--- |
| **Phase 08A.4 Acceptance (Chrome/Playwright)** | **PASS (`14/14`)** | جميع معايير القبول الـ 15 محققة (عبر 14 تحققًا مجمعًا + 3 اختبارات وحدة) |
| **Phase 08A.4 Unit (`detectAssetFileFormat` & `categoryTranslations`)** | **PASS (`3/3`)** | تغطية كاملة لـ B-16 وB-22 |
| **Phase 08A.1 (`MAIN` + `13-15` + `Production Plan`)** | **PASS** | `EXIT=0` لجميع السكربتات الثلاثة (حماية Reload، حظر `src` الفارغ، استرجاع المسودات القديمة، `285 ₺`) |
| **Phase 08A.2 (`MAIN` + `ImageTools & 6 Print Zones`)** | **PASS** | `EXIT=0` (منطقة طباعة الكوب `mug_full_wrap`، التوسيط، Undo/Redo، الطبقات المقفلة، التوافق مع 6 مناطق طباعة) |
| **Phase 08A.3 (`Desktop & Mobile UX`)** | **PASS (`20/20`)** | `EXIT=0` (لوحة `Tasarımlarım`، شريط Mobile/Mug، توحيد النقاط الفاصلة، `375×812` و`430×932`) |
| **Pricing Engine Unit (`src/lib/pricing.test.ts`)** | **PASS (`15/15`)** | `EXIT=0` — محرك التسعير لم يتأثر |
| **Phase 07A (`tests/firestore/asset_library_integration.test.mts`)** | **PASS (`10/10`)** | `EXIT=0` — مكتبة الأصول وقواعد الأمان سليمة |
| **Phase 03B + 04A + 04B (`tests/firestore/checkout.test.mts`)** | **PASS (`14/14`)** | `EXIT=0` — Checkout و`production_snapshot` وProduction Renderer سليمة 100% |
| **Phase 05A (`tests/firestore/print-template.test.mts`)** | **PASS (`7/7`)** | `EXIT=0` — بما فيها فحص تطابق قواميس الترجمة بين البناءات |
| **Phase 05B (`tests/firestore/versioned-pricing.test.mts`)** | **PASS (`12/12`)** | `EXIT=0` — تسعير الإصدارات وShadow Quote سليم 100% |
| **Baseline: `tests/firestore/cloudinary.test.mts`** | **5/7 PASS — 2 FAIL (موروث سابقًا)** | فشلان موروثان معروفان قبل Phase 08A.4 وغير مرتبطين بتغييرات هذه المرحلة (لم تُمس إعدادات أو ملفات Cloudinary وفق قيود النطاق):<br>1. `guest and signed-in shopper upload artwork and preview; JSON data URL remains compatible`: `actual: 'fixture-cloud'` مقابل `expected: 'fixture-default'`.<br>2. `server account administration preserves legacy accounts, switches atomically and never returns secrets`: `400 !== 200`. |

---

## 10. نتائج فحص TypeScript

| المشروع | الأمر | كود الخروج | الأخطاء |
| :--- | :--- | :---: | :---: |
| Store (`D:\kenditasarl`) | `npx tsc --noEmit` | `0` | **0 أخطاء** |
| Admin (`D:\kenditasarl\kenditasarl-admin`) | `npx tsc --noEmit` | `0` | **0 أخطاء** |

---

## 11. ملاحظات وتوصيات الوضع الأفقي للهاتف (`Landscape 812×375`) — بدون إعادة تصميم

تم رصد الصفحة فعليًا على مقاس `812×375` (`p08a4-after-07-landscape-812x375.png`) دون المساس بالتخطيط الحالي التزامًا بنطاق المرحلة:

### الملاحظات المرصودة بالقياس
- `horizontalOverflow`: **`false`** (لا يوجد تمرير أفقي مكسور).
- المساحة المتبقية الفعلية للكانفاس (`canvas.upper-canvas`): **`22×22 px`** فقط (`top: 160`, `left: 419`)!
- سبب الانكماش الشديد في الارتفاع:
  1. ارتفاع الشاشة الكلي `375px` فقط، بينما يستهلك الشريط العلوي للأدوات (`~52px`) + شريط `Baskı Alanı` (`~48px`) + شريط تلميح `MALZEME` (`~44px`) + أزرار التكبير والوجه بالأسفل + شريط التنقل السفلي للهاتف (`56px`) + شريط `Sepete Ekle` الثابت (`56px`) أكثر من `340px` عموديًا.
  2. عند عرض `812px` (بين `md: 768px` و`lg: 1024px`) يظهر الشريط الجانبي العمودي للـ Header (`~68px` يسار الشاشة) مع الأشرطة السفلية للهاتف في الوقت نفسه، مما يغطي الجزء الأيسر من زر `Grafikler` ومن نص السعر في شريط `Sepete Ekle`.

### توصيات قابلة للتنفيذ في مرحلة UX لاحقة مخصصة
1. **إضافة استعلام ارتفاع (`@media (max-height: 500px) and (orientation: landscape)`):**
   - دمج شريط التنقل السفلي وشريط `Sepete Ekle` في شريط جانبي مدمج واحد (`right` في LTR / `left` في RTL) أو طيّهما في شريط سفلي واحد بارتفاع `44px`.
   - إخفاء شريط تلميح `MALZEME` (`#typewriterHintBanner`) تلقائيًا في الوضع الأفقي منخفض الارتفاع لتوفير ~`48px` للكانفاس.
2. **توحيد نقطة التحول لـ Desktop Rail في `Header.tsx` إلى `lg:` (`1024px`):**
   - منع ظهور الشريط العمودي للـ Header عند عرض `768px–1023px` عندما تكون واجهة الهاتف (`lg:hidden`) مفعّلة في الاستوديو، مما يمنع أي تداخل على اليسار/اليمين.
3. **ضمان حد أدنى لارتفاع الكانفاس:**
   - إعطاء حاوية الكانفاس `min-height: 220px` في الوضع الأفقي القصير مع إتاحة تمرير رأسي سلس للحاوية عند الحاجة.

---

## 12. القرار النهائي

- **حالة Phase 08A.4:** **`PASS`**
- جميع الأخطاء المستهدفة (`B-10`, `B-16`, `B-18`, `B-19`, `B-22`) أُصلحت وتحققت عمليًا عبر Chrome/Playwright واختبارات الوحدة وSSR Metadata وفحص HTTP 200.
- جميع مراحل المحرر السابقة (`08A.1`, `08A.2`, `08A.3`) ومكتبة الأصول (`07A`) ونظام Checkout وProduction Renderer (`03B/04A/04B`) وقوالب الطباعة (`05A`) والتسعير (`05B` + `pricing.test.ts`) وTypeScript في المتجر والأدمن تعمل بنجاح كامل دون أي تراجع، مع توثيق الفشلين الموروثين في `cloudinary.test.mts` بشفافية كاملة.
- لم يتم تنفيذ أي `git push` أو نشر أو تعديل على الإنتاج أو Cloudinary أو `.env.local`، وتمت إعادة تعبئة بيانات المحاكي المحلي بنظافة.
