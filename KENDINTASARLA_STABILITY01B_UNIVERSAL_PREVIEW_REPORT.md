# KENDİN TASARLA — تقرير مرحلة STABILITY-01B
## إصلاح وتوحيد المعاينات متعددة الأوجه والتركيب البانورامي (`Universal Multi-Face Preview & Panoramic Composition Fix`)

- **المشاريع:**
  - Store: `D:\kenditasarl` (الفرع `main` — HEAD `f8b02bc`، مع الحفاظ الكامل على تعديلات `STABILITY-01A` غير المحفوظة في Git)
  - Admin: `D:\kenditasarl\kenditasarl-admin` (الفرع `main` — HEAD `d0ffdcc`)
- **التاريخ:** 2026-12-06
- **الحالة النهائية للمرحلة:** **PASS** (جاهز لاختبار المالك اليدوي قبل أي Commit أو Push أو Deploy)

---

## 1. الملخص التنفيذي

تم إنجاز مرحلة **STABILITY-01B** بالكامل لإصلاح وتوحيد نظام معاينات المنتجات متعددة الأوجه والتركيب البانورامي عبر **الاستوديو الفردي، استوديو المجموعات، السلة، نافذة المعاينة المكبرة (Lightbox)، صفحة إتمام الطلب (Checkout)، صفحة تأكيد الطلب (Order Confirmation)، ولوحة الإدارة (`OrderPiecePreview.tsx`)**، مع الحفاظ التام على جميع إصلاحات `STABILITY-01A` و`MATCHING-STABLE-02` دون أي تعديل على بيانات Firebase الحقيقية أو قواعد الأمان أو الأسعار أو المخزون.

### أبرز الإنجازات المؤكدة بالاختبار الفعلي ولقطات الشاشة:
1. **إنهاء تكرار صورة الأمام وتراكب الملصقات بالكامل:** كل جهة في التيشيرت (أمام/خلف/كتف)، القبعة (4 جهات)، والكوب (أمام/مقابل) أصبحت تُرسم على **قالبها الفارغ الحقيقي الخاص بها فقط** مع **تصميمها الخاص فقط**.
2. **إصلاح معاينة الكوب البانورامي (`mug_full_wrap`):** أصبحت المعاينة تُركّب التصميم على مجسم كوب ثلاثي الأبعاد (`1:1`) في الاستوديو والسلة والـ Lightbox وCheckout وAdmin، مع إبقاء ورقة الإنتاج المسطحة (`1840×760`) محصورة لملفات الطباعة فقط.
3. **ترقية واجهة التنقل بين الأوجه:** استبدال الأرقام المجردة (`1/2`، `2/2`) بعناوين مترجمة واضحة في AR/TR/EN مثل `الواجهة الأمامية — 1/3`، `الجهة الخلفية — 2/3`، `الجانب الأيمن — 3/4`، `Ön Yüz 1/4`، `Sağ Yan — 3/4` مع أزرار السابق/التالي وعلامات تبويب للأوجه داخل الـ Lightbox بدعم كامل لـ RTL/LTR والجوال (`390px`).
4. **معالجة آمنة لغياب صورة أي جهة:** في حال غياب قالب لجهة غير أمامية، تظهر رسالة مترجمة واضحة (`صورة هذه الجهة غير متوفرة`) دون استعارة صورة الأمام أبداً.
5. **تحقيق سبب اختفاء رسالة خطأ الكتف الأيمن ومعالجته:** تم كشف سببين متكاملين (انظر القسم 7) ورفع `z-index` لتنبيهات الاستوديو إلى `z-[250]` مع بقاء التحقق الصارم `aspect_ratio_locked` مفعّلاً بالكامل.

---

## 2. تشخيص الأسباب الجذرية (Root Cause Analysis)

| # | المشكلة الظاهرة للمستخدم | السبب الجذري المثبت من الكود |
|---|---|---|
| 1 | تكرار صورة الوجه الأمامي عند التبديل بين `1/2` و`2/2` وتراكب ملصق الخلف فوق ملصق الأمام في التيشيرتات والقبعات والأكواب | أ) في `src/lib/server/checkout.ts` كان `blank_images` يُحفظ فقط لقطع المجموعات (`if (input.bundle_id)`) ولا يُبنى أبداً لمنتجات الاستوديو الفردي.<br>ب) في `BundlePieceThumbnailBrowser.tsx` عند غياب `blank_images[faceKey]` كان المكوّن يعود إلى `item.imageUrl \|\| staticPreviewSrc` (وهي صورة الوجه الأمامي المُركّبة مسبقاً مع ملصق الأمام!) ثم يرسم `overlayUrl` للخلف فوقها مباشرة!<br>ج) نفس المشكلة كانت موجودة في `OrderPiecePreview.tsx` (لوحة الإدارة) داخل `OrderPiecePreviewModal`.<br>د) مفاتيح `canvas_json` القادمة من الاستوديو الفردي قد تحمل بادئة اللون مثل `#000000:::back` بينما خريطة `blank_images` تستخدم `back`. |
| 2 | ظهور الكوب البانورامي (`mug_full_wrap`) كورقة مسطحة `1840×760` بدلاً من ظهوره على الكوب | أ) في `FabricCanvas.tsx` (حلقة رفع المعاينات في `executeAction`) كان الشرط `faceName === activeFace` يُقيّم إلى `false` لأن `faceName` هو `mug_full_wrap` بينما `activeFace` هو `front`، فيتجاوز `exportDesignData()` ويسقط إلى `generateFaceMockupPreview`.<br>ب) في `generateFaceMockupPreview` كان يتم الاعتماد على حالة الاستوديو الخارجية `isPanoramicFace` بدلاً من فحص الجهة المستهدفة (`faceName === 'mug_full_wrap' \|\| parsed?.mugPanoramaSheet`) ولم يكن يستدعي `renderMugWrapThumbnailDataUrl`.<br>ج) في `BundlePieceThumbnailBrowser.tsx` لم يكن هناك تحويل لـ `mug_full_wrap` عبر `renderMugWrapThumbnailDataUrl`، فكان يُعرض الشيت المسطح مباشرة بنسبة `1840/760`. |
| 3 | عدم تغير اتجاه مقبض الكوب بين الأمام والجهة المقابلة + اختلاف لون `colorHex: "#fa0000"` عن لون المتغير الوحيد `#ffffff` | في منتج الكوب الحقيقي `6eZKK1wiiYGt4ftFTRjj` توجد 3 صور فارغة (`front`، `back`، `other`) تحمل `colorHex: "#fa0000"` بينما المتغير الوحيد لونه `#ffffff`. بدون `blank_images` وبدون مطابقة مرنة للمنتجات أحادية اللون لنفس الجهة حصراً، كان العرض يسقط لصورة الأمام الثابتة فقط. |
| 4 | السقوط الصامت إلى صورة الأمام عند غياب صورة جهة أخرى | في `FabricCanvas.tsx` (`getFaceMockupForColor`) كانت الدالة تعيد `productFaces['front']` في النهاية لأي جهة، وتستبدل الكتف الأيمن بالأيسر؛ وفي `BundlePieceThumbnailBrowser.tsx` و`OrderPiecePreview.tsx` كان يتم استعارة `blank_image_url` / `preview_image_url` الأمامية للخلف. |
| 5 | صعوبة فهم `1/2` و`2/2` دون اسم الجهة أو أزرار تنقل واضحة في الـ Lightbox | الشارة كانت تعرض الرقم فقط، كما كانت العناصر الفردية في Checkout وOrder Confirmation لا تمرر `showFaceSwitcher` و`enableLightbox` بصورة موحدة. |
| 6 | عدم ظهور رسالة خطأ الكتف الأيمن في الاختبار اليدوي للمالك | سببان:<br>1) **تغطية الـ Toast:** كان شريط التنبيه (`toastNotification`) في `FabricCanvas.tsx` بمستوى `z-50` (نفس مستوى النافبار ونافذة المعاينة الكاملة التي تليه في DOM) وبمدة 5.5 ثوانٍ.<br>2) **تحديث بيانات Firestore من قِبل المالك:** أظهر الفحص القرائي لمنتج `KK8nOfDgL9KTChh1M1bM` اليوم (`updated_at: 2026-12-06T07:26:40Z`) أن `right_sleeve` أصبح معايره حالياً `10×10cm` مقابل `100×100px` (نسبة فرق `0.00%` — معايرة سليمة مقبولة الآن!). |

---

## 3. الملفات المعدّلة والجديدة في STABILITY-01B

### مستودع المتجر (`D:\kenditasarl`)
| الملف | نوع التعديل | ملخص التغيير |
|---|---|---|
| [src/lib/printPlacementConfig.ts](file:///d:/kenditasarl/src/lib/printPlacementConfig.ts) | تعديل | تحسين `getLocalizedFaceLabel` (دعم إزالة بادئة `color:::` + `mug_full_wrap` + `other` بـ AR/TR/EN وفق `AGENTS.md`) + إضافة `resolveBlankImageUrlForFace` الصارمة لكل جهة دون استعارة الأمام للخلف أبداً. |
| [src/lib/bundlePreview.ts](file:///d:/kenditasarl/src/lib/bundlePreview.ts) | تعديل | إضافة `stripFaceColorPrefix`، `isMugPanoramaFace`، `resolveItemProductFamily`، `extractMugMetaFromItem`، `resolveItemFaceBlankUrl`، `resolveItemFacePreviewUrl` + ترتيب الأوجه المعياري ودعم `mugPanoramaSheet`. |
| [src/lib/server/checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts) | تعديل | بناء وحفظ `blank_images` لكل وجه مصمَّم لجميع منتجات الاستوديو الفردي والمجموعات، وتمرير `product_family` و`garment_type` و`mug_meta` و`preview_images` و`blank_images` في `item` و`summary` مع حماية `saved.art_version` للبنود المحفوظة مسبقاً. |
| [src/components/editor/FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) | تعديل | إزالة السقوط إلى `front` في `getFaceMockupForColor`؛ اكتشاف البانوراما من الجهة المستهدفة في `generateFaceMockupPreview` وتوليد معاينة الكوب ثلاثي الأبعاد عبر `renderMugWrapThumbnailDataUrl`؛ إصلاح مطابقة `mug_full_wrap` في `executeAction` وحفظ `blank_images` على مستند التصميم؛ رفع شريط التنبيهات إلى `z-[250]` مع `role="alert"` و`data-testid="studio-toast"` ومدة `8000ms` لأخطاء التحقق. |
| [src/components/matching/BundlePieceThumbnailBrowser.tsx](file:///d:/kenditasarl/src/components/matching/BundlePieceThumbnailBrowser.tsx) | تعديل | منع تركيب `overlayUrl` فوق صورة مُركّبة مسبقاً؛ عرض الكوب البانورامي كمجسم 3D (`1:1`) دائماً؛ عرض حالة لطيفة مترجمة عند غياب صورة الجهة دون استعارة الأمام؛ شارات وتبويبات وأسهم تنقل مترجمة (`اسم الجهة — 1/2`) في المصغّر والـ Lightbox بدعم لوحة المفاتيح وRTL/LTR والجوال. |
| [src/app/[locale]/cart/page.tsx](file:///d:/kenditasarl/src/app/[locale]/cart/page.tsx) | تعديل | قراءة مساعدة (Read-Only في الذاكرة فقط دون أي كتابة في Firestore) لملء `blank_images` و`product_family` و`mug_meta` للعناصر الموجودة مسبقاً في السلة. |
| [src/app/[locale]/checkout/page.tsx](file:///d:/kenditasarl/src/app/[locale]/checkout/page.tsx) | تعديل | توحيد `showFaceSwitcher` و`enableLightbox` للمنتجات الفردية في صفحة إتمام الطلب. |
| [src/app/[locale]/order-confirmation/[orderId]/page.tsx](file:///d:/kenditasarl/src/app/[locale]/order-confirmation/[orderId]/page.tsx) | تعديل | توحيد `showFaceSwitcher` و`enableLightbox` لقطع المجموعات والمنتجات الفردية المخصصة في صفحة تأكيد وتفاصيل الطلب. |
| [messages/ar.json](file:///d:/kenditasarl/messages/ar.json) / [messages/en.json](file:///d:/kenditasarl/messages/en.json) / [messages/tr.json](file:///d:/kenditasarl/messages/tr.json) | تعديل | إضافة 4 مفاتيح متطابقة 100% (`1142/1142/1142`) داخل قسم `Cart`: `previewFaceImageMissing`، `previousFace`، `nextFace`، `switchFace` مع الالتزام الصارم بمصطلحات `AGENTS.md` التركية. |
| [tests/production/stability01b-universal-preview.mts](file:///d:/kenditasarl/tests/production/stability01b-universal-preview.mts) | جديد | اختبار آلي شامل (11 حالة) على منتجات Firestore الحقيقية (قراءة فقط). |
| [tests/production/stability01b-browser-preview.mts](file:///d:/kenditasarl/tests/production/stability01b-browser-preview.mts) + [stability01b-browser-entry.jsx](file:///d:/kenditasarl/tests/production/stability01b-browser-entry.jsx) | جديد | اختبار بصري فعلي على متصفح Chrome الحقيقي بصور Cloudinary الحقيقية وحفظ 17 لقطة شاشة موثّقة. |

### مستودع لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`)
| الملف | نوع التعديل | ملخص التغيير |
|---|---|---|
| [kenditasarl-admin/src/components/OrderPiecePreview.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/OrderPiecePreview.tsx) | تعديل | مطابقة صارمة لكل وجه (`resolveAdminFaceBlankSrc` / `resolveAdminFacePreviewSrc` مع دعم إزالة بادئة اللون)؛ منع تركيب `overlayUrl` فوق صور مُركّبة مسبقاً أو استعارة صورة الأمام للخلف؛ دعم معاينة الكوب البانورامي المُركّبة (`1:1`)؛ عرض `اسم الجهة — رقم/إجمالي` في نافذة المعاينة الكبيرة وتبويبات الأوجه. |

---

## 4. توثيق التوحيد عبر جميع المسارات

| المسار / الشاشة | مصدر القالب الفارغ | عزل تصميم كل وجه | معاينة الكوب البانورامي | تبديل الأوجه والـ Lightbox | الحالة |
|---|---|---|---|---|---|
| الاستوديو الفردي (`FabricCanvas.tsx`) | `getFaceMockupForColor` (مطابقة دقيقة لكل وجه، بلا استعارة للأمام) | كل وجه يُرسم من `facesData` الخاص به | `renderMugWrapThumbnailDataUrl` (كوب 3D `1:1`) | اسم الجهة + مؤشر + شريط مصغّرات | **PASS** |
| استوديو المجموعات | `matching_blank_images` + `blank_images` | معزول لكل قطعة ووجه | 3D كوب (غير مسطح) | موحّد عبر `BundlePieceThumbnail` | **PASS** |
| السلة (`cart/page.tsx`) | `item.blank_images[face]` + تعبئة قرائية للعناصر القديمة | `overlayUrl` فوق القالب الفارغ فقط | مجسم 3D `1:1` تلقائياً من `canvas_json` | شارة `اسم الجهة 1/N` + Lightbox بأسهم وتبويبات | **PASS** |
| إتمام الطلب (`checkout/page.tsx`) | `summary.blank_images` + `summary.preview_images` | نفس مكوّن `BundlePieceThumbnail` | مجسم 3D `1:1` | مفعّل للمجموعات والفردي (`showFaceSwitcher enableLightbox`) | **PASS** |
| تأكيد الطلب وطلبات العميل (`order-confirmation/[orderId]`) | `order.items[].blank_images` | نفس مكوّن `BundlePieceThumbnail` | مجسم 3D `1:1` | مفعّل للمجموعات والفردي (`showFaceSwitcher enableLightbox`) | **PASS** |
| لوحة الإدارة (`OrderPiecePreview.tsx`) | `resolveAdminFaceBlankSrc` (دون استعارة الأمام للخلف) | `FaceCompositeBox` بدون تراكب مزدوج | `precompositedSrc` (`1:1`) | تبويبات `اسم الجهة — رقم/إجمالي` + تكبير حتى 400% | **PASS** |

---

## 5. نتائج الاختبارات الآلية والفعلية على المتصفح

### أ) الاختبار الآلي على منتجات Firestore الحقيقية (`stability01b-universal-preview.mts`) — **11/11 PASS**
1. التيشيرت `KK8nOfDgL9KTChh1M1bM`: يحل 3 روابط قوالب فارغة متميزة (`front`, `back`, `right_shoulder`) ويعيد `""` عند غياب `left_shoulder`.
2. القبعة `81b769e8-e80e-427b-90ad-66835d2dfb30`: يحل 4 روابط قوالب فارغة متميزة (`front`, `back`, `right_shoulder`, `left_shoulder`).
3. الكوب `6eZKK1wiiYGt4ftFTRjj`: يحل 3 روابط قوالب فارغة متميزة (`front`, `back`, `other`) عبر المطابقة الآمنة للمنتج أحادي المتغير، ويعيد `""` لـ `mug_full_wrap`.
4. دوال `resolveItemFaceBlankUrl` و`resolveItemFacePreviewUrl`: لا تستعير صورة الأمام للخلف أو الجوانب أبداً.
5. `parseCanvasJsonFaces` و`isMugPanoramaFace`: ترتيب معياري للأوجه واكتشاف مستقل للبانوراما عن الجهة النشطة.
6. ترجمة أسماء الأوجه في AR / TR / EN: تطابق تام مع `AGENTS.md` (صفر وجود لكلمتي `Konum` أو `Omuz` في التركية).
7. قفل تصميم تيشيرت متعدد الأوجه (`full_front` + `full_back` + `right_sleeve`): **PASS**.
8. قفل تصميم قبعة بأربع جهات: **PASS**.
9. قفل تصميم كوب بوجهين + كوب بانورامي `1840×760`: **PASS**.
10. كفر هاتف V2 `c593db2e-c7db-4f72-8b99-7811b0e0a11c`: رابط القالب الموثّق وقفل `phone_full_back`: **PASS**.
11. معايرة الكتف الأيمن المعطوبة (نسبة فرق `37.31%` — محاكاة للخلل المرجعي): ما يزال `checkoutArt.ts` يرفضها بـ `409` و`checkName: "aspect_ratio_locked"` و`faceId: "right_shoulder"` و`placementId: "right_sleeve"`: **PASS**.

### ب) الاختبارات البصرية الفعلية في متصفح Chrome الحقيقي (`stability01b-browser-preview.mts`) — **9/9 PASS (17 لقطة شاشة)**
| # | السيناريو المختبَر بصرياً في Chrome | النتيجة | لقطات الشاشة المحفوظة |
|---|---|---|---|
| 1 | تيشيرت أسود (أمام + خلف + كتف أيمن): قوالب مختلفة + تصاميم مختلفة + Lightbox | **PASS** | [01-tshirt-front-thumb.png](file:///d:/kenditasarl/docs/stability01b/01-tshirt-front-thumb.png)، [02-tshirt-back-thumb.png](file:///d:/kenditasarl/docs/stability01b/02-tshirt-back-thumb.png)، [03-tshirt-lightbox-back.png](file:///d:/kenditasarl/docs/stability01b/03-tshirt-lightbox-back.png)، [04-tshirt-lightbox-front.png](file:///d:/kenditasarl/docs/stability01b/04-tshirt-lightbox-front.png) |
| 2 | قبعة بيضاء 4 جهات (أمام / خلف / جانب أيمن / جانب أيسر) باللغة العربية | **PASS** | [05-hat-face1-front.png](file:///d:/kenditasarl/docs/stability01b/05-hat-face1-front.png)، [05-hat-face2-back.png](file:///d:/kenditasarl/docs/stability01b/05-hat-face2-back.png)، [05-hat-face3-right_shoulder.png](file:///d:/kenditasarl/docs/stability01b/05-hat-face3-right_shoulder.png)، [05-hat-face4-left_shoulder.png](file:///d:/kenditasarl/docs/stability01b/05-hat-face4-left_shoulder.png) |
| 3 | القبعة باللغة التركية (`Ön Yüz / Arka Yüz / Sağ Yan / Sol Yan` — صفر `Konum`/`Omuz`) | **PASS** | [06-hat-tr-lightbox.png](file:///d:/kenditasarl/docs/stability01b/06-hat-tr-lightbox.png) |
| 4 | كوب وجهين: اتجاه مقبض مختلف فعلياً بين الأمام (مقبض يسار) والمقابل (مقبض يمين) | **PASS** | [07-mug-front.png](file:///d:/kenditasarl/docs/stability01b/07-mug-front.png)، [08-mug-back.png](file:///d:/kenditasarl/docs/stability01b/08-mug-back.png) |
| 5 | كوب بانورامي `mug_full_wrap`: يظهر مركّباً ثلاثي الأبعاد `1:1` على الكوب (وليس شيت `1840×760`) | **PASS** | [09-mug-panorama-3d-lightbox.png](file:///d:/kenditasarl/docs/stability01b/09-mug-panorama-3d-lightbox.png) |
| 6 | كفر هاتف V2 (Samsung Galaxy S24 Ultra): قص دقيق حول الكاميرا والحواف المستديرة | **PASS** | [10-phone-case-v2-lightbox.png](file:///d:/kenditasarl/docs/stability01b/10-phone-case-v2-lightbox.png) |
| 7 | غياب صورة الخلف: رسالة `صورة هذه الجهة غير متوفرة` وعدم استعارة صورة الأمام نهائياً | **PASS** | [11-missing-back-graceful.png](file:///d:/kenditasarl/docs/stability01b/11-missing-back-graceful.png) |
| 8 | نافذة الأدمن `OrderPiecePreviewModal`: قوالب مستقلة لكل وجه + تبويبات `1/3`, `2/3`, `3/3` | **PASS** | [12-admin-modal-tshirt-front.png](file:///d:/kenditasarl/docs/stability01b/12-admin-modal-tshirt-front.png)، [13-admin-modal-tshirt-back.png](file:///d:/kenditasarl/docs/stability01b/13-admin-modal-tshirt-back.png) |
| 9 | عرض الجوال (`390×844`) للـ Lightbox وأزرار التنقل وتبويبات القبعة | **PASS** | [14-mobile-390-hat-lightbox.png](file:///d:/kenditasarl/docs/stability01b/14-mobile-390-hat-lightbox.png) |

---

## 6. اختبارات عدم التراجع (Regression Tests) وفحص البناء والأنواع

| الاختبار / الفحص | النتيجة | الملاحظات |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.json` (المتجر) | **PASS** (`0`) | بدون أخطاء |
| `npx tsc --noEmit -p tsconfig.tests.json` (اختبارات المتجر) | **PASS** (`0`) | بدون أخطاء |
| `npx tsc --noEmit` (الأدمن) | **PASS** (`0`) | بدون أخطاء |
| تطابق مفاتيح الترجمة `messages/{ar,en,tr}.json` | **PASS** | `1142 / 1142 / 1142` (فروق = 0) |
| `tests/production/matching03a5-bundle-checkout.mts` | **PASS** (10/10) | شاملة `MATCHING-04A` و`04A2` |
| `tests/production/matching03a5c2-phone-geometry.mts` | **PASS** (9/9) | تطابق بكسلي لقناع كفر الهاتف |
| `tests/production/matching03a5d-creative-freedom.mts` | **PASS** (7/7) | الحرية الإبداعية واعتماد التصميم |
| `tests/production/matching03a4-final-fix.mts` | **PASS** | سلامة المجموعات متعددة المنتجات |
| `tests/production/matching04a1-preview.mts` (Chrome حقيقي) | **PASS** | `iou > 0.999`، `cameraInk: 0`، `outsideInk: 0` |
| `kenditasarl-admin/src/lib/matching03a5cPreview.test.ts` | **PASS** (8/8) | عقود معاينة الأدمن |
| `kenditasarl-admin/src/lib/matching03a5bProductionCenter.test.ts` + `phoneCaseProduction.test.ts` | **PASS** (11/11) | سلامة مركز الإنتاج وتصدير ZIP |
| `tests/production/stability01a-cart-geometry.mts` | **PARTIAL (بسبب تحديث بيانات منتج حقيقي)** | انظر القسم 7 أدناه: فشل اختبار `center_chest` على `KK8nOfDgL9KTChh1M1bM` لأن المالك عدّل معايرة المنتج الحقيقي اليوم لتضم `full_front` و`full_back` و`right_sleeve` فقط بدون `center_chest` (ولم نعدّل بيانات Firestore). |
| بناء الإنتاج المعزول للمتجر (`PHASE09A1_DIST_DIR=".next-stability01b-check" npm run build`) | **PASS** (`0`) | تم حذف المجلد المؤقت وإعادة `tsconfig.json` |
| بناء الإنتاج للأدمن (`npm run build`) | **PASS** (`0`) | Next.js 16.3.0 Turbopack — 30 مساراً سليماً |

---

## 7. ملاحظة مهمة حول منتج التيشيرت `KK8nOfDgL9KTChh1M1bM` ورسالة خطأ الكتف الأيمن

1. **التحقق من حالة `KK8nOfDgL9KTChh1M1bM` في Firestore اليوم (قراءة فقط):**
   - `updated_at`: `2026-12-06T07:26:40Z`
   - `calibratedPlacements` الحالية:
     - `full_front`: `30×40cm` / `300×400px` (فرق نسبة `0.00%`)
     - `full_back`: `32×42cm` / `320×420px` (فرق نسبة `0.00%`)
     - `right_sleeve`: `10×10cm` / `100×100px` (فرق نسبة `0.00%` — **تم إصلاح معايرة الكتف الأيمن في Firestore من قِبل المالك!**)
   - لذلك عند اختبار `right_sleeve` حالياً على هذا المنتج ستُقبل الإضافة للسلة بشكل طبيعي لأن المعايرة أصبحت سليمة، بينما سيُرفض `center_chest` برسالة `aspect_ratio_locked` لأنه غير مُعايَر ضمن `calibratedPlacements` (بينما `allowedPlacements` غير مقيّد).
2. **ضمان ظهور رسالة الخطأ في واجهة الاستوديو:**
   - تم رفع `z-index` الخاص بتنبيهات الاستوديو (`studio-toast`) إلى `z-[250]` مع `role="alert"` ومدة `8000ms` حتى لا يُحجب خلف النافبار أو نافذة المعاينة، كما تم التحقق آلياً (الاختبار #11) أن أي معايرة معطوبة للكتف الأيمن ما زالت تُرفض بـ `aspect_ratio_locked` + `faceId: "right_shoulder"`.

---

## 8. ملاحظات بيانات المنتجات المؤجلة لمرحلة `PRINT-CALIBRATION-01` (لم يتم المساس بـ Firestore)

1. **الكوب `6eZKK1wiiYGt4ftFTRjj`:**
   - `calibratedPlacements` ما زالت فارغة (`{}`).
   - صور القوالب الثلاث (`front`, `back`, `other`) تحمل `colorHex: "#fa0000"` بينما المتغير الوحيد في `variants` لونه `#ffffff` (الكوب أبيض بمقبض وداخل أصفر). يُنصح بتوحيد وسم اللون وإضافة المعايرة الفيزيائية في `PRINT-CALIBRATION-01`.
2. **التيشيرت `KK8nOfDgL9KTChh1M1bM`:**
   - `allowedPlacements` غير محدد (`undefined`) بينما `calibratedPlacements` يحتوي فقط على `full_front`، `full_back`، `right_sleeve`. يُنصح إما بتقييد `allowedPlacements` على المواضع المُعايرة أو إضافة معايرة لباقي مواضع الصدر في `PRINT-CALIBRATION-01`.

---

## 9. قائمة الاختبار اليدوي للمالك (Manual Verification Checklist)

يُرجى تنفيذ الاختبارات التالية محلياً قبل إعطاء أمر الـ Commit / Push / Deploy:
- [ ] **تيشيرت أمام + خلف:** أضف تصميماً مميزاً للأمام وتصميماً مختلفاً للخلف -> أضف للسلة -> بدّل بين `الواجهة الأمامية 1/2` و`الجهة الخلفية 2/2` في السلة والـ Lightbox وCheckout -> تأكد أن صورة الخلف تظهر ظهر التيشيرت فقط مع تصميم الخلف فقط بدون تراكب.
- [ ] **قبعة 4 جهات:** صمّم الجهات الأربع -> أضف للسلة -> افتح الـ Lightbox وجرّب الأسهم والتبويبات (`الأمام 1/4`، `الخلف 2/4`، `الجانب الأيمن 3/4`، `الجانب الأيسر 4/4`) على الكمبيوتر والجوال.
- [ ] **كوب وجهين:** صمّم `الأمام` و`الجهة المقابلة` -> تحقق من تغيّر اتجاه المقبض بين الوجهين في السلة والـ Lightbox.
- [ ] **كوب بانورامي (`mug_full_wrap`):** أضف تصميماً بانورامياً -> أضف للسلة -> تأكد من ظهوره مركّباً ثلاثي الأبعاد على الكوب في السلة والـ Lightbox وCheckout (وليس كورقة مسطحة).
- [ ] **كفر هاتف V2:** أضف تصميماً كاملاً يتقاطع مع الكاميرا -> تأكد من سلامة القناع وعدم ظهور أي حبر على الكاميرا في السلة والـ Lightbox.
- [ ] **اللغة التركية (`tr`):** افتح السلة باللغة التركية وتحقق من ظهور `Ön Yüz`، `Arka Yüz`، `Sağ Yan`، `Sol Yan`، `Sağ Kol` وعدم وجود كلمة `Konum` أو `Omuz`.
- [ ] **إعادة تحميل السلة (Reload):** أعد تحميل صفحة السلة وتأكد من ثبات المعاينات لجميع الجهات.

---

## 10. حالة Git النهائية (بدون Commit / Push / Deploy)

- **Store (`D:\kenditasarl`) — الفرع `main` (HEAD `f8b02bc`):**
  - جميع تعديلات `STABILITY-01A` محفوظة بالكامل كما هي.
  - تعديلات `STABILITY-01B` موجودة محلياً فقط بدون Commit أو Push أو Deploy.
- **Admin (`D:\kenditasarl\kenditasarl-admin`) — الفرع `main` (HEAD `d0ffdcc`):**
  - ملف واحد معدّل فقط: `src/components/OrderPiecePreview.tsx` (محلياً فقط بدون Commit أو Push أو Deploy).
- **لم يتم تنفيذ أي `git commit` أو `git push` أو نشر على Vercel أو تعديل على Firestore/Cloudinary.**
