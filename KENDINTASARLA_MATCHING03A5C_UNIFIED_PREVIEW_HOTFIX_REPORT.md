# تقرير MATCHING-03A5C: إصلاح دقة المعاينة الموحدة (Unified Preview Hotfix)

الطلب المرجعي: `cZGUe8cPSyzdTUNTfOry` (`ORD-1093`) — فُحص بالقراءة فقط.

> **تنبيه صريح:** تعذّر الاتصال بمتصفح Chrome (`DevToolsActivePort` غير موجود) في محاولتين (المرحلة السابقة وهذه المرحلة). لذلك **لم تُلتقط لقطات شاشة ولم يُجرَ تحقق بصري فعلي**. الإصلاح مبني على تحليل الكود وبيانات الطلب الحقيقي، ويحتاج إلى تأكيد بصري من المالك (القائمة في القسم 6).

## 1. السبب الجذري لكل مشكلة

### أ. المعاينة الكبيرة تُظهر المنتج فقط (مؤكد من الكود والبيانات)
- بيانات القطع السبع الحقيقية: `preview_image_url = null` و`preview_images = {}`، و`blank_image_url` موجود، والتصميم محفوظ في `canvas_json`.
- في `orders/[id]/page.tsx` كانت بطاقات الأسطح تُبنى من `activeFaces`، ويكون `previewUrl` فيها `designData.preview_image_url || item.imageUrl`. وعند غياب الصورة المحفوظة يصبح `item.imageUrl` هو صورة المنتج الفارغ (`blank_image_url`). فتُعرض صورة المنتج الفارغ كأنها معاينة.
- نافذة التكبير (Lightbox) كانت تعرض `<img src={url}>` فقط، وفي مسار `OrderPiecePreview variant="faces"` كان الـ payload `url: baseSrc` أي `blank_image_url` وحده. أي لا يوجد أي تركيب للتصميم في النافذة الكبيرة.

### ب. تشوه الملصقات في المصغرات (سبب مرجّح، غير مؤكد بصرياً)
- ملصقات هذا الطلب ملفات SVG من Illustrator (`714×714`)، وفي `canvas_json` حفظت كعنصر `image` بأبعاد `150×150` مع `scaleX/scaleY`.
- محرك الإنتاج (`production-renderer.ts`) ومعاينة المتجر (`BundlePieceThumbnail.tsx`) يستدعيان `prepareFabricArtwork` لمعالجة سلوك Chrome مع SVG ذي viewBox فقط عند رسم Fabric 5 (مستطيل المصدر يُحل على منفذ الرسم). أما `OrderPiecePreview.tsx` في الأدمن فلم يكن يستدعيه، وهذا هو الفرق الوحيد الموثق بين محرك الأدمن ومحرك المتجر/الإنتاج. لم أتمكن من إعادة إنتاج التشوه بصرياً.
- ما استبعدته بالفحص: أبعاد صور المنتج الفارغة (`1000×1000` للتيشيرت والقبعة و`1024×1024` للكفر) تطابق `coordinates.frame` المحفوظ (`FULL_MOCKUP_NATIVE`) تماماً، فلا يوجد تمدد ناتج عن اختلاف النسب. جميع العناصر `originX: center` و`angle: 0`.

### ج. اختلاف المعاينات
- عدم وجود مسار واحد: المصغرات من `OrderPiecePreview` (بدقة 360)، وبطاقات الأسطح من صور ثابتة، والمعاينة الكبيرة صورة ثابتة. أُوحّدت الآن (القسم 2).

## 2. آلية التوحيد
- كل المعاينات تمر عبر `FaceCompositeBox` في [`OrderPiecePreview.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/OrderPiecePreview.tsx): بيانات من `canvas_json` + `blank_image_url` + `production_snapshot` (قناع الكفرات) المحفوظة بالطلب، بإطار واحد (`face.width × face.height`) وبتحويل viewport واحد. الاختلاف بين المصغرة والكبيرة هو دقة الرسم فقط (`targetSize`: 360 مقابل 1400).
- تمت إضافة `prepareFabricArtwork` (نفس المعالجة المستخدمة في الإنتاج والمتجر) وفحص الحبر (`ARTWORK_EMPTY`) بالإضافة إلى فحص اكتمال العناصر الموجود (`INCOMPLETE_OBJECTS`)، فلا تظهر معاينة «مكتملة» وهي فارغة.
- مفتاح التخزين المؤقت يشمل الآن حجم الرسم وعداد إعادة المحاولة بالإضافة إلى معرف القطعة والسطح والعناصر.
- مكوّن جديد `OrderPiecePreviewModal` للمعاينة الكبيرة: تركيب التصميم فوق المنتج، تكبير/تصغير/إعادة ضبط، تبويبات للأسطح، بيانات القطعة (المستلم، المنتج، اللون، المقاس أو موديل الهاتف، موضع الطباعة)، مؤشر تحميل، رسالة فشل صريحة مع «إعادة المحاولة» (ولا يُعرض المنتج الفارغ كمعاينة مكتملة)، إغلاق بـ Esc. جميع النصوص بالعربية.
- فتح النافذة: النقر على أي مصغرة (`enableLargePreview`) في صفحة الطلب ومركز الإنتاج، والنقر على بطاقة السطح.
- معاينة ملف الطباعة (Checkerboard) ومعاينة المنتج النهائي بقيتا منفصلتين ولم يُغيَّر محرك PNG/ZIP.
- القطع منخفضة الدقة (`NEEDS_QUALITY_REVIEW`) لا تؤثر في المعاينة؛ منطق الجودة وREVIEW_ONLY وميزة التواصل مع العميل لم تُمس.
- الطلبات القديمة التي تحتوي `preview_image_url` أو `preview_images` محفوظة تبقى على الصور المحفوظة كما هي.

## 3. الملفات المعدلة
- [`OrderPiecePreview.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/OrderPiecePreview.tsx)
- [`orders/[id]/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx) (استخدام المعاينة المركبة بدل الصورة الفارغة عند وجود `canvas_json` بلا صور معاينة محفوظة، وربط النافذة الجديدة)
- [`ProductionFileGenerator.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx) (تفعيل التكبير من المصغرة)
- جديد: [`matching03a5cPreview.test.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/matching03a5cPreview.test.ts) — اختبار عقود الكود (source-contract)؛ لا يختبر الرسم الفعلي لأنه يحتاج Canvas متصفح.

لم يُعدَّل: الطلب أو Snapshot، المخزون والأسعار، حدود DPI، Firebase Rules، Cloudinary، محرك الإنتاج، ميزة مراجعة الجودة والتواصل. لم تُرسل أي رسالة لعميل.

## 4. نتائج القطع السبع (تحليل بيانات حقيقية، وليس تحققاً بصرياً)
| القطعة | الإطار | عنصر التصميم (مركز، تحجيم) | مصدر القاعدة |
|---|---|---|---|
| تيشيرت الأب / الأم (`full_front`) | 1000×1000 | SVG، (500,395)، scale 1.40 | blank 1000×1000 |
| قبعة الأب / الطفل (`hat_front_crown`) | 1000×1000 | SVG، (500,492.5)، scale 1.059 | blank 1000×1000 |
| كفر الأم / الطفل (`phone_full_back`) | 1024×1024 | SVG، (511.8,508.9)، scale 1.741، قناع من `phone_case_snapshot` | blank 1024×1024 |
| تيشيرت الطفل (`full_front`) | 1000×1000 | PNG 474×636، (500,395)، scale 0.330 | blank 1000×1000 |

كل قطعة تُعرض من `canvas_json` الخاص بها (مفتاح التخزين المؤقت يتضمن معرف القطعة)، فلا ينتقل تصميم من قطعة إلى أخرى.

## 5. نتائج الاختبارات (نتائج هذا التشغيل)
- `ADMIN_TSC=0`، `STORE_TSC=0`.
- Admin: `matching03a5cPreview` (6 فحوص فرعية) ✔، `matching03a5bProductionCenter` 6/6 ✔، `phoneCaseProduction` 5/5 ✔، `phoneCaseAdmin` 6/6 ✔، `phoneCaseGeometry` 5/5 ✔، `phoneCaseV2Scale` 4/4 ✔، `printAreaEditor` ✔.
- Store: `matching03a5-bundle-checkout` 8/8 ✔، `matching03a4-hotfix-needs-review` 1/1 ✔، `matching03a4-multi-product-cart` 8/8 ✔.
- لا توجد ملفات `.tmp-*` متبقية في مسارات الاختبار.
- التنزيل (PNG/ZIP) لم يُعدَّل كوده؛ وتغطيه اختبارات `matching03a5bProductionCenter`.

## 6. المتبقي / مطلوب من المالك (تحقق بصري)
افتح `http://localhost:3001/orders/cZGUe8cPSyzdTUNTfOry` وتحقق من:
1. ظهور الملصق غير مشوه في مصغرات القطع السبع، وعلى موضعه نفسه في مركز الإنتاج.
2. عند النقر على أي مصغرة أو بطاقة سطح تفتح نافذة كبيرة تُظهر المنتج مع التصميم، والتكبير وإعادة الضبط يعملان.
3. تيشيرت الطفل (الأزرق منخفض الدقة) يظهر تصميمه رغم حالة NEEDS_QUALITY_REVIEW.
4. قناع الكفرين (الكاميرا والحواف).
إن بقي تشوه بعد ذلك فالسبب يكون في تحميل SVG نفسه، وسأحتاج لقطة شاشة لتحديده. كما أن فحص عدم التشوه لم يُجرَ على طلبات فردية قديمة فعلياً (اعتُمد على بقاء مسار الصور المحفوظة دون تغيير).
