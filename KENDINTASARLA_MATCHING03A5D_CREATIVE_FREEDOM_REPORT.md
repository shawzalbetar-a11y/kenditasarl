# تقرير مرحلة MATCHING-03A5D: حرية التصميم والاعتماد النهائي للتصاميم

**حالة الإنجاز (تمييز صريح):**
- **الاختبارات البرمجية والخادمية وفحوص البكسل وTypeScript:** **ناجحة بالكامل (`PASS`)** — اجتازت جميع حزم الاختبارات (17 حزمة في المتجر والأدمن، من بينها الحزمة الجديدة `matching03a5d-creative-freedom.mts` بـ 7/7 فحوص) مع `STORE_TSC=0` و`ADMIN_TSC=0` وتطابق 100% لمفاتيح `messages/{ar,tr,en}.json` (`1108` مفاتيح).
- **التحقق البصري الفعلي في المتصفح:** **لم يُنفّذ** — تعذّر الاتصال بمتصفح Chrome الآلي (`DevToolsActivePort` غير موجود: `False`)، وبالتالي لا توجد لقطات شاشة من متصفح حي.
- **القبول النهائي (Final PASS):** **بانتظار الاختبار اليدوي النهائي من المالك** وفق القائمة العملية في القسم 9 أدناه.

---

## 1. أسباب المنع القديمة ومواقعها

كشف الفحص المباشر للكود عن سبعة مواضع كانت تمنع أو تحذر العميل لمجرد تجاوز طرف عنصر لحدود مساحة الطباعة:

1. **الخادم (`src/lib/server/checkoutArt.ts`):** الدالة `fitsPrintZone(clean, zone, family === "phone_case")` كانت ترفض أي عنصر على التيشيرتات والقبعات والأكواب يتجاوز حافة `zone` بأكثر من `0.02px` وتُعيد خطأ `409 NEEDS_REVIEW` باسم `object_fits_print_zone`. كما كانت تفحص كل طبقة على حدة وترفض القطعة حتى لو وُجدت طبقات أخرى صالحة للطباعة.
2. **استوديو المجموعات — المنطق (`src/lib/matchingStudio.ts`):** الدالة `boundaryIssue` كانت تُعيد `"edge"` لأي طبقة يمتد طرفها خارج `rect` على المنتجات غير كفرات الهاتف، وتُعيد `"outside"` لأي طبقة مفردة، فيُوسم المنتج `out_of_bounds` وتظهر بطاقة التحذير المتكررة «يمتد طرف الطبقة خارج إطار التصميم. حدّدها ثم اختر ملاءمة الطبقة» في مراجعة المجموعة (`resolvePieceDiagnostics` و`MatchingStudio.tsx`).
3. **أداة ملء مساحة الطباعة (`src/components/matching/DesignWorkbench.tsx`):** كانت تمنع تشغيل وضع `cover` («ملء مساحة الطباعة») على التيشيرتات والقبعات والأكواب وتُعيد خطأ `coverNeedsMask`.
4. **تحويل المجموعات القديمة وخادم السلة (`src/lib/matchingCollections.ts`، `kenditasarl-admin/src/lib/matchingCollections.ts`، `src/lib/server/matchingProducts.ts`، `src/app/api/matching-bundles/[id]/add-to-cart/route.ts`):** كانت ترفض التكييف بـ `out_of_bounds` / `OUT_OF_BOUNDS` عند امتداد التصميم خارج المستطيل.
5. **استوديو التصميم الفردي (`src/components/editor/FabricCanvas.tsx`):** كان يحوّل إطار التحديد إلى اللون الأحمر عند تجاوز الحدود، ويعرض شريط تنبيه حي `out-of-bounds-live-notice`، ويضيف تحذير `outOfBoundsWarn` في نافذة التحقق قبل السلة، كما كان يستخدم حواف مقوّسة `rx: 16, ry: 16` لقص المناطق المستطيلة خلافاً لملفات الإنتاج المستطيلة.
6. **درج النصوص للأكواب على الهاتف (`src/components/editor/MobileMugTextDrawer.tsx`):** كان يعرض شريط تحذير `mobile-text-boundary-warning` عند امتداد النص خارج المنطقة.
7. **محرك إنتاج الأدمن (`kenditasarl-admin/src/lib/production-renderer.ts`):** كان يفحص كل كائن صورة منفرداً ويرمي `Error("IMAGE")` إذا وقع أحد الكائنات خارج حدود لوحة الطباعة (`bw <= 0 || bh <= 0`) أو خُفي بقناع الكاميرا، حتى عندما تكون اللوحة تحتوي على بكسلات مطبوعة فعلية (`printed === true`) وجميع الصور محمّلة بنجاح (`intact() === true`).

---

## 2. قواعد التحقق التي أزيلت

- إزالة شرط احتواء كامل العنصر داخل `zone` (`object_fits_print_zone`) في الخادم (`checkoutArt.ts`).
- إزالة تحذير/منع `"edge"` وعداد العناصر المتأثرة بتجاوز الحافة فقط في `matchingStudio.ts` و`MatchingStudio.tsx` و`matchingCollections.ts`.
- إزالة منع وضع «ملء مساحة الطباعة» (`coverNeedsMask`) في `DesignWorkbench.tsx` لتعمل الأداة على جميع عائلات المنتجات.
- إزالة إطار التحديد الأحمر، وشريط `out-of-bounds-live-notice`، وتحذير `outOfBoundsWarn` في `FabricCanvas.tsx`، وشريط `mobile-text-boundary-warning` في `MobileMugTextDrawer.tsx`.
- إزالة رفض الطبقة المفردة الواقعة خارج حدود الطباعة عند وجود طبقات أخرى مرئية قابلة للطباعة (سواء في العميل أو الخادم أو `production-renderer.ts`).

---

## 3. قواعد التحقق التي بقيت (والحمايات المضافة)

- **وجود محتوى مرئي قابل للطباعة فعلياً (وليس Bounding Box فقط):**
  - في [`src/lib/printableContent.ts`](file:///d:/kenditasarl/src/lib/printableContent.ts): اختبار تقاطع مضلّع مدوّر حقيقي عبر نظرية المحاور الفاصلة (`SAT`) للتيشيرتات والقبعات والأكواب، وفحص نقاطي فعلي ضد قناع كفر الهاتف (`Outer \ Union(Exclusions) [∩ LowerBadge]`) بحيث يُرفض العنصر الموضوع بالكامل داخل فتحة الكاميرا أو خارج الزوايا المنحنية.
  - في [`ProductPreview.tsx`](file:///d:/kenditasarl/src/components/matching/ProductPreview.tsx) و[`FabricCanvas.tsx`](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx): فحص البكسلات الفعلية (`alpha > 0`) بعد تطبيق القص وقناع الكفر (`Path2D`)، لرفض الصور الشفافة بالكامل أو التصاميم المخفية خلف فتحة الكاميرا برسالة واضحة (`noPrintableContent` / `noVisiblePrintableContent`).
  - في الخادم (`checkoutArt.ts` و`add-to-cart/route.ts`): رفض القطعة التي لا تحتوي أي محتوى مرئي داخل المساحة/القناع المعتمدة برمز `printable_content_required` / `EMPTY_PRINTABLE_AREA`.
- **بقاء كافة الضوابط التجارية والإنتاجية:**
  - سلامة الهندسة (`validateObjectGeometry` و`clipPath` الآمن دون skew/transformMatrix/URLs).
  - سلامة الصور والأصول وحساب `DPI` (`MIN_PRODUCTION_DPI = 120`) ومركز الإنتاج الموحد ونظام مراجعة الجودة و`REVIEW_ONLY` وميزة التواصل مع العميل.
  - المخزون والأسعار وسياسات المجموعات وهندسة كفرات الهواتف من `MATCHING-03A5C.2`.

---

## 4. آلية القص غير الإتلافي (Non-Destructive Clipping)

- **الاحتفاظ بالتحويلات الأصلية:** تبقى `left`, `top`, `width`, `height`, `scaleX`, `scaleY`, `angle` الأصلية للعناصر داخل `canvas_json` ومسودات الاستوديو دون تقليص أو توسيط تلقائي، ما يتيح للعميل إعادة تحريك الصورة وإظهار أجزائها المخفية في أي وقت.
- **توحيد حدود القص بين جميع الطبقات:**
  - **التيشيرتات والقبعات والأكواب:** تُقص غير إتلافياً على المستطيل المعتمد `zone` بدقة (`rx: 0, ry: 0`) في `FabricCanvas.tsx` و`projectStudioArt` و`checkoutArt.ts` و`BundlePieceThumbnail.tsx` و`OrderPiecePreview.tsx` و`production-renderer.ts`.
  - **كفرات الهواتف:** تُزال خاصية `clipPath` المستطيلة من الكائنات في `checkoutArt.ts` و`projectStudioArt`، ويُطبق القناع الهندسي الحقيقي (`Outer \ Union(Exclusions) [∩ LowerBadge]`) عبر `applyPhoneCasePreviewMask` في المتجر و`applyPhoneCaseCanvasMask` في الأدمن والإنتاج (مع استمرار حماية `MATCHING-03A5C.2`).

---

## 5. آلية اعتماد العميل للتصاميم النهائية

- **السلة (`src/app/[locale]/cart/page.tsx` و`MatchingCartGroup.tsx` و`BundlePieceThumbnail.tsx`):**
  - إظهار تنبيه عام واضح للطلبات المحتوية على منتجات مخصصة (دون مربع موافقة لكل منتج).
  - عرض التصميم فوق المنتج للقطع الفردية والمجموعات عبر `BundlePieceThumbnail` مع دعم النقر للتكبير (`enableLightbox`) باستخدام نفس محرك المعاينة.
- **صفحة تأكيد الطلب (`src/app/[locale]/checkout/page.tsx`):**
  - يظهر تنبيه بارز بالنص العربي المطلوب (وترجمتين تركية وإنجليزية متوافقتين مع `AGENTS.md`) مع مربع موافقة غير محدد مسبقاً للطلبات التي تتضمن منتجات مخصصة فقط (`requires_design_approval === true`).
  - لا يظهر ولا يؤثر في شراء المنتجات الجاهزة العادية.
  - يرتبط بمُعرّف بصمة التصميمات والقطع (`design_approval_fingerprint`)؛ وإذا تغيّر أي تصميم أو مقاس أو لون أو كمية، يُلغى التحديد تلقائياً وتُطلب الموافقة مجدداً.
- **التحقق والحفظ في الخادم (`src/lib/server/checkout.ts`):**
  - تحسب `prepare()` بصمة `design_approval_fingerprint` من محتوى `canvas_json` و`production_snapshot` و`selected_placement_ids` و`placement_mode` واللون والمقاس والكمية لكل قطعة مخصصة.
  - ترفض `confirm()` الطلب المخصص بدون موافقة بـ `400 DESIGN_APPROVAL_REQUIRED`، وترفض أي موافقة ببصمة قديمة بـ `409 DESIGN_APPROVAL_STALE`.
  - تحفظ على وثيقة الطلب الجديد فقط حقل `design_approval` (`approved: true`, `approved_at`, `approved_at_iso`, `text_version: "2026-03-01-v1"`, `locale`, `fingerprint`, `approved_item_count`, `approved_designs`) دون المساس بالطلبات السابقة.
- **لوحة الإدارة (`kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx`):**
  - تعرض للطلبات الجديدة المعتمدة بطاقة خضراء **«تم اعتماد التصاميم من العميل»** مع تاريخ ووقت الموافقة وعدد التصاميم وإصدار النص.
  - تعرض للطلبات السابقة المخصصة (مثل `ORD-1093`) بطاقة محايدة واضحة **«حالة اعتماد التصميم: غير مسجّلة (طلب سابق)»** دون الادعاء بموافقة العميل.

---

## 6. الملفات المعدلة والمنشأة

**ملفات جديدة:**
- [`src/lib/printableContent.ts`](file:///d:/kenditasarl/src/lib/printableContent.ts)
- [`tests/production/matching03a5d-creative-freedom.mts`](file:///d:/kenditasarl/tests/production/matching03a5d-creative-freedom.mts)

**ملفات معدّلة في المتجر (`D:\kenditasarl`):**
- [`src/lib/matchingStudio.ts`](file:///d:/kenditasarl/src/lib/matchingStudio.ts)
- [`src/lib/matchingCollections.ts`](file:///d:/kenditasarl/src/lib/matchingCollections.ts)
- [`src/lib/server/checkoutArt.ts`](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts)
- [`src/lib/server/matchingProducts.ts`](file:///d:/kenditasarl/src/lib/server/matchingProducts.ts)
- [`src/lib/server/checkout.ts`](file:///d:/kenditasarl/src/lib/server/checkout.ts)
- [`src/app/api/matching-bundles/[id]/add-to-cart/route.ts`](file:///d:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts)
- [`src/components/matching/DesignWorkbench.tsx`](file:///d:/kenditasarl/src/components/matching/DesignWorkbench.tsx)
- [`src/components/matching/ProductPreview.tsx`](file:///d:/kenditasarl/src/components/matching/ProductPreview.tsx)
- [`src/components/matching/MatchingStudio.tsx`](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx)
- [`src/components/matching/useWorkspace.ts`](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts)
- [`src/components/matching/BundlePieceThumbnail.tsx`](file:///d:/kenditasarl/src/components/matching/BundlePieceThumbnail.tsx)
- [`src/components/editor/FabricCanvas.tsx`](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx)
- [`src/components/editor/MobileMugTextDrawer.tsx`](file:///d:/kenditasarl/src/components/editor/MobileMugTextDrawer.tsx)
- [`src/components/cart/MatchingCartGroup.tsx`](file:///d:/kenditasarl/src/components/cart/MatchingCartGroup.tsx)
- [`src/app/[locale]/cart/page.tsx`](file:///d:/kenditasarl/src/app/[locale]/cart/page.tsx)
- [`src/app/[locale]/checkout/page.tsx`](file:///d:/kenditasarl/src/app/[locale]/checkout/page.tsx)
- [`messages/ar.json`](file:///d:/kenditasarl/messages/ar.json)، [`messages/tr.json`](file:///d:/kenditasarl/messages/tr.json)، [`messages/en.json`](file:///d:/kenditasarl/messages/en.json)
- [`tests/production/matching03a5-bundle-checkout.mts`](file:///d:/kenditasarl/tests/production/matching03a5-bundle-checkout.mts) و[`tests/production/matching03a4-multi-product-cart.mts`](file:///d:/kenditasarl/tests/production/matching03a4-multi-product-cart.mts) (تحديث تمرير موافقة التصميم في طلبات التخصيص مع إبقاء الطلبات غير المخصصة بدون موافقة).

**ملفات معدّلة في الأدمن (`D:\kenditasarl\kenditasarl-admin`):**
- [`kenditasarl-admin/src/lib/matchingCollections.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/matchingCollections.ts)
- [`kenditasarl-admin/src/lib/production-renderer.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-renderer.ts)
- [`kenditasarl-admin/src/components/OrderPiecePreview.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/OrderPiecePreview.tsx)
- [`kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx)

---

## 7. نتائج الاختبارات الفعلية

- **TypeScript:** `STORE_TSC=0` و`ADMIN_TSC=0`.
- **تطابق الترجمات (`ar` / `tr` / `en`):** `1108` مفاتيح متطابقة 100%، دون أي مصطلح تركي محظور (`Konum` / `Kendi Tasarla`).
- **اختبارات المتجر (`10 / 10` حزم PASS):**
  - `tests/production/matching03a5d-creative-freedom.mts`: **7 / 7 PASS** (تغطي السيناريوهات 1–18: التيشيرت، القبعة، الكوب، كفر الهاتف مع الكاميرا، النص المقصوص، الدوران، الطبقة الخارجة مع طبقة مرئية، رفض الفراغ القابل للطباعة بما فيه فتحة الكاميرا وSAT، مجموعة 3 أفراد و7 قطع دون تحذيرات حدود، حفظ واستعادة المسودة دون فقد التحويلات، قبول السلة دون 409، رفض التأكيد دون موافقة 400، إبطال الموافقة عند تغير البصمة 409، حفظ إثبات الموافقة، المنتجات الجاهزة، مقارنة البكسل، واستمرار فحص 76 DPI < 120 DPI).
  - `tests/production/matching03a5c2-phone-geometry.mts`: **9 / 9 PASS**
  - `tests/production/matching03a5-bundle-checkout.mts`: **8 / 8 PASS**
  - `tests/production/matching03a4-hotfix-needs-review.mts`: **1 / 1 PASS**
  - `tests/production/matching03a4-multi-product-cart.mts`: **8 / 8 PASS**
  - `src/lib/phoneCaseCoordinateCheckoutFix.test.ts`: **6 / 6 PASS**
  - `src/lib/phoneCaseStudio.test.ts`: **11 / 11 PASS**
  - `src/lib/phoneCaseCatalogProjection.test.ts`: **4 / 4 PASS**
  - `src/lib/phoneCaseCheckout.test.ts` (عبر `tsx`): **1 / 1 PASS**
  - `src/lib/phoneCaseV2Compat.test.ts` (عبر `tsx`): **5 / 5 PASS**
- **اختبارات الأدمن (`7 / 7` حزم PASS):**
  - `kenditasarl-admin/src/lib/matching03a5cPreview.test.ts`: **8 / 8 PASS**
  - `kenditasarl-admin/src/lib/matching03a5bProductionCenter.test.ts`: **6 / 6 PASS**
  - `kenditasarl-admin/src/lib/phoneCaseProduction.test.ts`: **5 / 5 PASS**
  - `kenditasarl-admin/src/lib/phoneCaseAdmin.test.ts`: **6 / 6 PASS**
  - `kenditasarl-admin/src/lib/phoneCaseGeometry.test.ts`: **5 / 5 PASS**
  - `kenditasarl-admin/src/lib/phoneCaseV2Scale.test.ts`: **4 / 4 PASS**
  - `kenditasarl-admin/src/lib/printAreaEditor.test.ts`: **PASS**
- **سلامة الطلب المرجعي `ORD-1093` (`cZGUe8cPSyzdTUNTfOry`):** فُحص للقراءة فقط — لم يُمس نهائياً (`total: 2684`, `status: "pending"`, `itemCount: 7`, `updatedAt: null`).

---

## 8. نتائج مقارنة المعاينات بالإنتاج

- **مقارنة بكسليّة عبر `sharp` (في `matching03a5d-creative-freedom.mts` — السيناريو 16):**
  - **تيشيرت بعنصر مدوّر كبير (`28°`) يتجاوز الحدود:** تطابق بكسلي `IoU > 0.995` بين المعاينة المقصوصة وملف الإنتاج المقصوص عند توحيد الإطار والمقياس.
  - **كفر هاتف (`iPhone 16` مع قناع الكاميرا والحواف المنحنية):** **0 اختلاف** بين قناع المعاينة في المتجر (`isPointInPhoneCasePreviewMask`) وقناع الإنتاج في الأدمن (`isPixelInPhoneCaseMask`).
- **ملاحظة صريحة:** هذه المقارنة أُجريت برمجياً في Node عبر `sharp`؛ ولم تُجرَ مقارنة بصرية داخل متصفح Chrome حي بسبب غياب `DevToolsActivePort`.

---

## 9. خطوات الاختبار اليدوي النهائي للمالك

1. افتح **استوديو التصميم الفردي** على تيشيرت وقبعة وكوب وكفر هاتف: كبّر ملصقاً ونصاً ودوّرهما ليتجاوزا حدود الطباعة، وتأكد من اختفاء التحذير الأحمر وإمكانية الإضافة للسلة دون حظر، وأن السحب للخارج يعرض الجزء المخفي عند إعادته (قص غير إتلافي).
2. اسحب العنصر الوحيد خارج إطار الطباعة بالكامل (أو بالكامل داخل فتحة الكاميرا في كفر الهاتف): تأكد من ظهور رسالة تمنع إضافة تصميم فارغ غير قابل للطباعة.
3. افتح **استوديو المجموعات** (3 أفراد و7 منتجات): استخدم زر «ملء مساحة الطباعة» على التيشيرت والقبعة وكفر الهاتف، وتأكد في نافذة «مراجعة المجموعة» من اختفاء بطاقات «يمتد طرف الطبقة خارج إطار التصميم» ونجاح الإضافة للسلة.
4. في **السلة**: تأكد من ظهور تنبيه مراجعة التصميمات العام وإمكانية النقر على أي مصغرة لتكبير المعاينة فوق المنتج.
5. في **صفحة تأكيد الطلب (Checkout)**:
   - لطلب مخصص: تأكد من ظهور صندوق **«يرجى مراجعة تصميماتك قبل تأكيد الطلب»** ومربع الموافقة غير المحدد، وأن زر التأكيد معطّل قبل تحديده، ويُعاد تصفيره عند تغيير أي قطعة.
   - لمنتج جاهز غير مخصص: تأكد من عدم ظهور صندوق الموافقة وإمكانية الشراء مباشرة.
6. في **الأدمن**:
   - افتح الطلب السابق [`http://localhost:3001/orders/cZGUe8cPSyzdTUNTfOry`](http://localhost:3001/orders/cZGUe8cPSyzdTUNTfOry): تأكد من ظهور بطاقة «حالة اعتماد التصميم: غير مسجّلة (طلب سابق)» وبقاء مركز الإنتاج ومراجعة الجودة سليمين.
   - بعد إنشاء طلب مخصص جديد يدوياً، تأكد من ظهور **«تم اعتماد التصاميم من العميل»** مع التاريخ والوقت الصحيحين.

---

## 10. مشكلات أو قيود لم تُعالج في هذه الجلسة

- **غياب التحقق البصري الآلي في Chrome:** `DevToolsActivePort` غير متاح في بيئة الجهاز الحالية، لذا لم تُلتقط لقطات شاشة حية؛ يظل التحقق البصري النهائي معتمداً على الخطوات في القسم 9.
- **كشف الصور الشفافة بالكامل على الخادم:** الخادم (`checkoutArt.ts`) يعتمد على هندسة المضلّع المدوّر وقناع الكفر (`Outer \ Exclusions`) ولا يُحمّل/يفك ضغط كل PNG على الخادم أثناء `quote` لتفادي البطء؛ بينما يفحص العميل (`FabricCanvas` و`ProductPreview`) والأدمن (`production-renderer.ts`) البكسلات الشفافة الفعلية (`alpha > 0`).
