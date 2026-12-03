# تقرير HAT-02 HOTFIX: إصلاح رفض السلة متعدد الأوجه (409 NEEDS_REVIEW) للقبعات

- **المشاريع:** المتجر (`D:\kenditasarl`) ولوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`) مع الإبقاء التام على اتصال Firebase الحقيقي (`kanditasarl`) وCloudinary وقواعد الأمان دون تعديل.
- **المنتج الحقيقي المفحوص (قراءة فقط):** **Baseball Cap** (`81b769e8-e80e-427b-90ad-66835d2dfb30`).

---

## 1. شرط التحقق الفعلي الذي تسبب في 409 NEEDS_REVIEW

من فحص الحزمة المترجمة الفعلية في [route.js](file:///d:/kenditasarl/.next/server/app/api/cart/add/route.js) والمصدر في [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts) و[checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts):

- السطر `checkoutArt.ts:39:64` في المخرجات المترجمة يقابل `console.error("[CHECKOUT CHECK FAILED]", code, status, new Error().stack);` داخل دالة `check()` في [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts).
- السطر `checkout.ts:404:64` في الحزمة المترجمة (السطر `529` في المصدر قبل التعديل في [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts)، وتكراره في `prepare()` بالسطر `600`) هو:
  `check(Buffer.byteLength(JSON.stringify(item)) < 450000);`
- **السبب الدقيق:** ملصقات SVG (مثل `3qphvNVUVJo1TH3Jl11G` بحجم ملف خام `31,968` بايت) تتحول عبر `fabric.loadSVGFromURL` إلى `fabric.Group` يضم مئات المسارات، فيبلغ حجم JSON للوجه الواحد ~`159 KB` (`158,908`–`159,123` بايت). وعند تضاعف هروب علامات الاقتباس (`JSON.stringify` للوجه داخل `canvas_json` داخل `item`):
  - **وجه واحد (`9oLCqD4SHUK9eR21gcX6` / `u7fvXQ0RynUwkcl05RkG`):** `199,708` بايت (`< 450,000` -> ينجح `200`).
  - **وجهان بملصق واحد لكل منهما (`Uec44tIMwQqlLqP1uhOQ` أمام+خلف = `393,341` بايت، و`8MnCYYtPzH9EH3mSmbv0` يمين+يسار = `393,582` بايت):** يصلان إلى ~`87%` من حد `450,000` (`200`).
  - **3 أو 4 أوجه أو وجهان بعنصر إضافي/ملصق أكبر (`h9aX61IZgXJTZNmc0w6b` بـ 4 أوجه = `590,850` بايت، رغم أن الحجم الفعلي للمستند في Firestore يبلغ `521,943` بايت فقط مقارنةً بحد Firestore البالغ `1,048,576` بايت):** يتجاوز الحد `450,000` في `JSON.stringify(item)` ويرمي `NEEDS_REVIEW 409` مباشرةً عند `C404:64`.

---

## 2. الفروق المرصودة بين الطلبات الناجحة والفاشلة

- عبر مقارنة وثائق `designs` و`cart_items` الحقيقية في Firestore ومحاكاة `artwork()` و`priceCustom()` و`isItemWithinFirestoreBudget()`:
  - **بيانات القبعة الحقيقية:** الأوجه الأربعة (`front`, `back`, `right_shoulder`, `left_shoulder`) كلها `enabled: true` ومعايرة في `faces` و`calibratedPlacements` و`image_geometries` مع صور `Blank` للون `#ffffff`، و`print_strategy = "customer_choice"` و`allowedPrintMethods = ["DTF", "Sublimation"]`، بينما بقيت `allowedPlacements = ["hat_front_crown"]` من الإصدار الأول.
  - **القيم الفعلية لعناصر السلة والاختبارات:**
    - `selected_placement_ids`: تتطابق مع `placements_by_color["#ffffff"]` ومع الأوجه النشطة (`hat_front_crown`, `hat_back_arch`, `hat_right_side`, `hat_left_side`).
    - `printAreas` و`canvas` dimensions: متطابقة (`1000×1000`، وإحداثيات المعايرة مطابقة للعميل والخادم عبر `placementBounds` و`resolveImagePrintAreaGeometry`).
    - **الفجوة الثانية المكتشفة بين الواجهة والخادم:** في المسار `!template` داخل [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts) لم يكن الخادم يستخدم `resolveProductPlacements()`، لذا لم يكن يرفض موضعاً عُطّل وجهه من Admin ما لم توجد كائنات على ذلك الوجه، كما أن Admin في [edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) و[new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx) لم يكن يزامن `allowedPlacements` عند معايرة وتفعيل وجوه القبعات.

---

## 3. الملفات المعدلة والتغييرات المطبقة

1. **[checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts):**
   - استيراد `resolveProductPlacements` من [printPlacementConfig.ts](file:///d:/kenditasarl/src/lib/printPlacementConfig.ts) لتوحيد قواعد التحقق من المواضع بين Design Studio والخادم للمنتجات القياسية (`!template`) بالاعتماد على بيانات Firestore الموثوقة (تفعيل الوجه، صورة `Blank` للون، المعايرة، وطريقة الطباعة) دون الاعتماد على `allowedPlacements` القديمة للقبعات وحدها مع رفض أي وجه معطّل أو غير معاير.
   - إضافة نوع `CheckDiagnostic` ومعامل `diag` اختياري في `check()` لطباعة تشخيص محلي محدود وآمن (اسم الشرط، `productId`، `variantId`، `faceId`، `placementId`، `expected`، `received`، `reason`) دون أي بيانات اعتماد أو رموز أو PII.
2. **[checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts):**
   - إضافة الدالة المساعدة `isItemWithinFirestoreBudget(item)` واستبدال حد `450000` الضيق في `add()` و`prepare()` بفحص مزدوج يحسب الحجم الخام الفعلي للمستند في Firestore (`< 850000` بايت، مع هامش ~`198 KB` تحت حد `1 MiB`) وحجم JSON (`< 980000` بايت)، ورفع حد الدفعة إلى `4000000` بايت.
   - إزالة طباعة `[ASSET RESOLVER DEBUG]` غير المشروطة وإضافة `CheckDiagnostic` لحالات فشل الأصول وملكية الإيصالات والميزانية.
3. **لوحة الإدارة (`kenditasarl-admin`) — مسار الحفظ المستقبلي فقط (دون ترحيل قواعد البيانات):**
   - إضافة `syncHatAllowedPlacements` في [customizationConfig.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/customizationConfig.ts#L647-L690).
   - استدعاؤها في [edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) و[new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx) عند الحفظ وفي `onSaveAll` بعد المعايرة لتبقى `allowedPlacements` متزامنة تلقائياً مع أوجه القبعة المفعلة والمعايرة مستقبلاً.
4. **ملف الاختبارات الجديد:**
   - [hat02CartValidation.test.ts](file:///d:/kenditasarl/src/lib/hat02CartValidation.test.ts).

---

## 4. التحقق من الحفاظ على شروط الأمان والرفض الصارم

تم التحقق عبر اختبارات سلبية صريحة في [hat02CartValidation.test.ts](file:///d:/kenditasarl/src/lib/hat02CartValidation.test.ts) من بقاء الرفض (`409 NEEDS_REVIEW`) للحالات غير الصالحة:
- وجه/موضع معطّل من Admin (`enabled: false`).
- موضع غير معاير أو بلا صورة `Blank`.
- تلاعب في `production_snapshot.printAreas`.
- تعيين موضع لوجه خاطئ (`hat_front_crown` داخل `right_shoulder`).
- عنصر أو `clipPath` خارج حدود منطقة الطباعة (`fitsPrintZone`).
- معرف موضع غير صالح (`fake_placement`).
- أصل غير مصرح به، طريقة طباعة غير مسموحة، أو عنصر يتجاوز ميزانية Firestore (`>= 850 KB`).

---

## 5. نتائج اختبارات الـ 15 تركيبة والحالات السلبية

- نجحت **جميع التركيبات الـ15 غير الفارغة** لأوجه القبعة الـ4 (`front`, `back`, `right_shoulder`, `left_shoulder`) في كلا السيناريوهين (أصول خفيفة + ملصقات SVG ثقيلة ~145 KB لكل وجه) عبر `artwork()`, `priceCustom()`, و`isItemWithinBudget`:
  - الأوجه المفردة (4)
  - الأزواج بما فيها `Front+Back`, `Right+Left`, `Front+Right`, `Front+Left`, `Back+Right`, `Back+Left` (6)
  - الثلاثيات (4)
  - جميع الأوجه الأربعة معاً (1)
- نجحت جميع حالات الرفض الـ7 السلبية بالإضافة لاختبار مزامنة `syncHatAllowedPlacements`.
- نجحت قراءة واختبار التصاميم الأربعة الحقيقية في Firestore (`3GD6YHtSN5ZupA6zeMnO`, `9oLCqD4SHUK9eR21gcX6`, `ZfO03C5xlSeUHZxGER5K`, `h9aX61IZgXJTZNmc0w6b`) بنجاح `4/4` (بما فيها التصميم ذو الـ4 أوجه `h9aX61IZgXJTZNmc0w6b` بحجم خام `521,943` بايت / JSON `590,893` بايت).

---

## 6. نتائج الفحوصات بعد آخر تعديل

| الفحص | النتيجة |
|---|---|
| `npm run check:canvas` | نجح (Exit `0`) |
| `npx tsc --noEmit` (المتجر) | نجح (Exit `0`) |
| `npx tsc --noEmit` (`kenditasarl-admin`) | نجح (Exit `0`) |
| `src/lib/hat02CartValidation.test.ts` | نجح (`15/15` تركيبة + `7/7` حالات سلبية + مزامنة Admin) |
| `src/lib/pricing.test.ts` | نجح (`15/15`) |
| `src/lib/coordinateMapping.test.ts` | نجح (`10/10`) |
| `src/lib/hat02Integration.test.ts` | نجح بالكامل |
| `src/lib/studioFaceIsolation.test.ts` | نجح (`6/6`) |
| `src/lib/crossProjectIntegration.test.ts` | نجح (`22/22`) |

---

## 7. حدود الاختبار والملاحظة الصريحة

- تم التحقق من جميع قواعد الخادم والتسعير والميزانية والبيانات الحقيقية عبر قراءة فقط لبيانات `Baseball Cap` والتصاميم المحفوظة من Firebase دون أي كتابة إلى `cart_items` أو `orders` أو `products` أو `inventory`، ودون تشغيل تدفق `POST /api/cart/add` الفعلي عبر جلسة عميل مسجل دخول في المتصفح الحي.
- **ملاحظة مهمة للتجربة الحية:** يلزم إعادة تشغيل خادم التطوير (`npm run dev`) إذا كان يعمل بالنسخة المترجمة السابقة في `.next` قبل تجربة الإضافة إلى السلة من المتصفح بحساب العميل.
