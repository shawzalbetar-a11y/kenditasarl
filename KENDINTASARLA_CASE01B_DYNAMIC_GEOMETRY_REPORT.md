# تقرير تنفيذ المرحلة CASE-01B: محرر الهندسة البصري الديناميكي للطباعة (`KENDINTASARLA_CASE01B_DYNAMIC_GEOMETRY_REPORT.md`)

---

## الملخص التنفيذي ونطاق التنفيذ

استكمالاً لمرحلة **CASE-01** (`KENDINTASARLA_CASE01_ADMIN_IMPLEMENTATION_REPORT.md`)، تم تطوير **CASE-01B: Visual Dynamic Print Geometry Editor** داخل لوحة الإدارة (`D:\kenditasarl\kenditasarl-admin`) فقط، دون إنشاء عقد بيانات موازٍ ودون تعديل أي جزء من Store (`FabricCanvas.tsx`, `src/*`), Checkout, Production Renderer، قواعد Firestore Rules، أو بيانات Firebase وCloudinary الحية.

يتيح النظام الآن لصاحب المشروع رفع صور **`Ready`** و**`Blank`** فقط لكل متغير غلاف هاتف، ثم تحديد **الحدود الخارجية القابلة للطباعة** و**المناطق المستثناة (الكاميرا والحساسات والحواف)** بصرياً فوق صورة `Blank` من داخل Admin، مع توليد مسار SVG مركب وآمن وحفظه في العقد الحالي `PhoneCasePrintMask`، وتوفير معاينة فورية للقص (**Preview Clipping**) دون رفع أي ملفات `Print Mask` إضافية أو قص صورة `Blank` أو تعديل `Ready`.

---

## 1. الأدوات البصرية التي تم تنفيذها

تمت ترقية [PhoneCaseMaskEditor.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx) ودمجه مع كلٍ من [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) و[PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx):

1. **الشكل الخارجي القابل للطباعة (`outerShape`) باللون الأخضر (`#22c55e`):**
   - التبديل الفوري بين 5 أشكال:
     - **مستطيل** (`rectangle`)
     - **مستطيل بزوايا دائرية** (`rounded_rectangle` مع شريط تحكم `cornerRadiusPx`)
     - **دائرة** (`circle` مع قفل تساوي العرض والارتفاع)
     - **شكل بيضاوي** (`ellipse`)
     - **مضلع بنقاط قابلة للتحريك والإضافة** (`polygon` مع زر `+ نقطة مضلع` ومقابض النقاط الخضراء)
   - سحب الشكل بالكامل لتحريكه وتغيير أبعاده عبر **8 مقابض تحكم** (`nw, n, ne, e, se, s, sw, w`).
2. **أدوات المناطق المستثناة (`exclusions[]`) باللون الأحمر (`#ef4444`):**
   - أزرار إضافة سريعة: **Add Camera Exclusion** و**Add Exclusion Zone**.
   - دعم 5 أشكال هندسية لكل استثناء: **Rectangle** (`rect`), **Rounded Rectangle** (`rounded_rect` مع شريط تحكم `borderRadiusPx`), **Circle** (`circle`), **Ellipse** (`ellipse`), و**Polygon** (`polygon` مع تحريك النقاط وإضافة نقاط جديدة).
   - دعم كامل لكل الإجراءات البصرية دون أي إدخال يدوي لمسارات SVG أو JSON:
     - التحديد بالنقر المباشر على الشكل أو من القائمة، السحب للتحريك، تغيير الحجم من مقابض التحكم الثمانية، تعديل استدارة الزوايا، تحريك نقاط المضلع، **نسخ المنطقة** (`Copy`)، **حذف المنطقة** (`Delete` أو مفتاح `Delete` من لوحة المفاتيح)، و**التراجع عن التعديلات** (`Undo` / `Ctrl+Z` حتى 40 خطوة).
3. **لوحة القياسات الحية والمعاينة وتكبير الشاشة:**
   - عرض الأبعاد الرقمية (`Outer W×H px @ X,Y` و`Native W×H`) والأبعاد الفيزيائية (`cm`) ونسبة التفاوت الهندسي (`Ratio Δ %`) مباشرةً فوق لوحة الرسم.
   - أزرار تكبير وتصغير المعاينة (`50%` إلى `250%`) باستخدام تحويل DOMMatrix (`svg.getScreenCTM().inverse()`) بحيث لا تتغير إحداثيات الإنتاج المحفوظة ولا تتأثر `maskRevision` بتكبير المعاينة أو تغيير حجم النافذة.
4. **معاينة القص النهائي (`Preview Clipping / اختبار القص`):**
   - زر تجريبي داخل Admin فقط (لا يُحفظ في المنتج ولا في Firebase) يرسم تصميماً تجريبياً ملوّناً يغطي كامل منطقة الطباعة ومقصوصاً عبر `<clipPath clipRule="nonzero">` لإثبات إخفاء الأجزاء الواقعة فوق الكاميرا والمناطق المستثناة.
5. **الدمج المباشر في `PrintAreaEditorModal.tsx`:**
   - عرض الحدود الخضراء والاستثناءات الحمراء مباشرةً كطبقة SVG حية فوق لوحة المعايرة.
   - إضافة زر **"تعديل الهندسة والكاميرا"** داخل شريط أدوات المعايرة عند التعامل مع `phone_case` ومزامنة تغيير الحدود الخارجية (`updatedOuterPrintRect`) مع الحفاظ على قفل النسبة الهندسية والأبعاد الفيزيائية.

---

## 2. الملفات المنشأة والمعدلة

### الملفات الجديدة:
- [phoneCaseGeometry.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseGeometry.ts) — محرك الهندسة البصرية التحليلية، تحويلات أنظمة الإحداثيات، الطرح المنطقي لمضلعات الاستثناء `Outer \ Union(Exclusions)`، تسلسل العقد للمرحلة `CASE-02`، والاكتشاف التلقائي المحلي اختيارياً.
- [phoneCaseGeometry.test.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseGeometry.test.ts) — بطارية الاختبارات الآلية لمتطلبات `CASE-01B`.

### الملفات المعدلة (في Admin فقط):
- [phoneCase.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCase.ts) — توسيع عقد `PhoneCasePrintMask` و`PhoneCaseMaskExclusion` وإضافة `checkPhoneCaseGeometryReuseCompatibility` و`detectPhoneCaseVariantConflicts`.
- [phoneCaseValidation.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseValidation.ts) — ربط كشف تعارض `(modelId + hex)` مع اختلاف نوع الكفر أو الخامة داخل `validatePhoneCaseReadiness`.
- [PhoneCaseMaskEditor.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseMaskEditor.tsx) — التطوير الكامل لمحرر الهندسة والقص البصري التفاعلي.
- [PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) — دمج العرض البصري وفتح `PhoneCaseMaskEditor` ومزامنة `saveCalibration` مع إخفاء زر النسخ الأعمى (`handleSyncToAllColorsOfFace`) لكفرات الهواتف وتصحيح تمرير `usesV2Calibration`.
- [PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx) — إضافة إعادة استخدام الهندسة المتوافقة، تنبيه تعارضات المتغيرات، ومزامنة معايرة الحدود الخارجية عند الحفظ مع الإبقاء على `PNG Mask` اختيارياً بالكامل.
- [new/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx) و[edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx) — تمرير `phoneCaseMeta` و`onSavePhoneCaseMask` إلى `PrintAreaEditorModal` وفرض حارس `detectPhoneCaseVariantConflicts` قبل الحفظ.

---

## 3. شكل عقد البيانات النهائي (`PhoneCasePrintMask`)

تم توسيع عقد `PhoneCasePrintMask` القائم بدون إنشاء عقد موازٍ، مع الاحتفاظ بدعم `rectangle` و`png_alpha_mask` الاختياري:

```ts
export type PhoneCaseOuterShape =
  | "rectangle"
  | "rounded_rectangle"
  | "circle"
  | "ellipse"
  | "polygon";

export interface PhoneCaseMaskExclusion {
  id: string;
  label: string;
  kind: "camera_cutout" | "rounded_corner" | "sensor_cutout" | "other";
  shape: "rect" | "rounded_rect" | "circle" | "ellipse" | "polygon" | "path";
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadiusPx?: number;
  points?: Array<{ x: number; y: number }>;
  svgPathData?: string;
}

export interface PhoneCasePrintMask {
  id: string;
  modelId: string;
  variantId?: string;
  kind: "rectangle" | "png_alpha_mask" | "svg_path";
  outerShape?: PhoneCaseOuterShape;
  outerPolygonPoints?: Array<{ x: number; y: number }>;
  geometrySource?: "visual_dynamic" | "png_alpha_mask" | "legacy_rectangle";
  maskSemantic: "alpha_opaque_printable" | "geometric_cutout";
  coordinateSpace: "FULL_MOCKUP_NATIVE" | "PRINT_AREA_LOCAL";
  nativeWidth: number;
  nativeHeight: number;
  outerPrintableRect: {
    left: number;
    top: number;
    width: number;
    height: number;
    cornerRadiusPx?: number;
  };
  exclusions: PhoneCaseMaskExclusion[];
  maskImageUrl?: string;       // اختياري فقط عند استخدام PNG صناعي
  svgOutlinePath?: string;     // يتم توليده آلياً من الطرح المنطقي بدون تدخل يدوي
  maskRevision: string;        // يتحدث حتمياً عند تعديل الأشكال أو الاستثناءات
  productionEngineSupported: boolean; // false لأي هندسة استثناءات/غير مستطيلة حتى CASE-04
  notes?: string;
}
```

### نظام الإحداثيات والتحويلات:
- يدعم العقد فضاءي الإحداثيات الرسميين: `FULL_MOCKUP_NATIVE` (بوحدة بكسل صورة Blank الأصلية) و`PRINT_AREA_LOCAL` (نسبي من نقطة أصل مستطيل الطباعة `PrintRect`).
- تتولى دوال [phoneCaseGeometry.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseGeometry.ts) (`toNativeRect`, `fromNativeRect`, `convertMaskBetweenSpaces`, `pointToNormalizedInPrintRect`, `normalizedToNativePoint`) التحويل بدقة عشرية (`roundGeo` بمقدار منزلتين للإحداثيات بالبكسل و6 منازل للإحداثيات النسبية `0..1`) بدون فقدان دقة هندسية وبدون استخدام إحداثيات الشاشة.

---

## 4. طريقة توليد SVG أو القناع برمجياً (`Outer \ Union(Exclusions)`)

1. تحويل الشكل الخارجي وكل شكل استثناء عبر `shapeToPolygon()` إلى مضلعات مغلقة عالية الدقة (مثال: `48` ضلعاً للدائرة والبيضاوي، و`8` نقاط لكل ركن في المستطيل الدائري الزوايا).
2. تنفيذ خوارزمية الطرح الهندسي المستوي `buildBooleanSubtractedSvgPath(outerPoly, exclusionPolys)` في [phoneCaseGeometry.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseGeometry.ts):
   - إيجاد تقاطعات كافة أضلاع المضلع الخارجي ومضلعات الاستثناءات وتقسيم الأضلاع عند كل تقاطع.
   - اختبار كل قطعة جزئية عبر نقطة داخلية دقيقة على جانبي العمودي: تُحتفظ فقط بالقطع التي تفصل بين `inPrintable === true` (`inOuter && !anyExclusion`) و`inPrintable === false`.
   - توجيه الحدود الناتجة بحيث تكون الحدود الخارجية باتجاه CW والفتحات المدمجة باتجاه CCW في نظام SVG (+Y للأسفل).
   - **منع عودة ظهور المناطق المتداخلة:** لأن الأجزاء الداخلية الواقعة ضمن تقاطع استثناءين ($E_1 \cap E_2$) تفشل شرط الفصل (`leftInside === false` و`rightInside === false`)، يتم حذفها تماماً قبل توليد الحلقات النهائية. وبالتالي ينتج مسار مركب نظيف خالٍ من التداخل (`M ... L ... Z`) يعمل بتطابق تام تحت قاعدتي `nonzero` و`evenodd` ولا يُعيد إظهار أي جزء داخل تقاطع استثناءين أو خارج الحدود.
3. التمرير عبر `isSafeSvgPathData()` وتوليد `maskRevision` تلقائياً داخل `compileMaskGeometry()`.

---

## 5. طريقة حفظ المناطق المستثناة ومعالجة تعارض المتغيرات

### حفظ وإعادة تحميل الاستثناءات:
- تُحفظ `outerShape`, `outerPolygonPoints`, `exclusions[]`, `svgOutlinePath`, `coordinateSpace`, `maskRevision`, و`geometrySource` داخل `productData.phone_case_meta.masks` و`productData.customization_config.phone_case_meta.masks` عبر `/api/order-operations`.
- يرتبط كل متغير داخل `products/{id}/variants/{variantId}` بمعرف `printMaskId` و`calibrationRevision`.
- يعقم `sanitizeForFirestore` المصفوفات والكائنات المتداخلة بأمان دون إسقاط `exclusions[]` أو `points[]` أو تغيير بنيتها.
- عند إعادة فتح المنتج في [edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx)، تُعاد كل الأشكال والمستثنيات والمحاور إلى نفس مواضعها مع نفس `maskRevision`.

### استراتيجية معرفات المتغيرات والتعارض (Task 8):
- يعتمد المفتاح الحالي على `makePhoneCaseVariantKey(modelId, hex)`.
- عند محاولة إضافة أو حفظ متغيرين داخل المنتج نفسه يملكان نفس `(modelId + hex)` — حتى لو اختلف `caseType` أو `material` — ترفضها دالة `detectPhoneCaseVariantConflicts` في كل من:
  - واجهة الإضافة وتنبيه الجدول في `PhoneCaseConfigPanel.tsx`.
  - مدقق الجاهزية `validatePhoneCaseReadiness`.
  - بوابة الحفظ في `products/new` و`products/[id]/edit`.
- **الاستراتيجية المستقبلية المقترحة عند الحاجة لدعم خامتين لنفس الموديل واللون في منتج واحد:** ترقية المفتاح في مرحلة لاحقة إلى `makePhoneCaseVariantKey(modelId, caseType, material, hex)` مع Migration مخصص للمتغيرات والصور القديمة، أما حالياً فالحل المعتمد هو إنشاء منتج مستقل لكل نوع/خامة أو اختيار لون مختلف مع بقاء المعرفات الحالية كما هي بدون Migration.

---

## 6. طريقة إعادة استخدام الهندسة المتوافقة

في [PhoneCaseConfigPanel.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PhoneCaseConfigPanel.tsx) و`checkPhoneCaseGeometryReuseCompatibility` في [phoneCase.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCase.ts):
- عند نسخ الهندسة من متغير مصدر إلى متغير هدف، يُشترط تطابق **كل العناصر الخمسة**:
  1. نفس `modelId`
  2. نفس `caseType`
  3. نفس `material`
  4. نفس سطح الطباعة (`front`)
  5. تطابق الأبعاد الفيزيائية بالسنتيمتر (`Math.abs(physicalW1 - physicalW2) <= 0.05` و`<= 0.05` للطول)
- إذا فشل أي شرط، يُرفض النسخ فوراً مع عرض السبب الدقيق بالعربية.
- إذا تطابقت الشروط:
  - عند تطابق `nativeWidth × nativeHeight` وموضع `PrintRect` في صورتي `Blank` (فرق $\le 2\text{ px}$): تُعاد تعبئة الهندسة كاملة بمتغير الهدف (`canCopyPrintRect: true`).
  - عند اختلاف أبعاد أو تأطير صورة `Blank` لدى الهدف (`requiresLocalMaskRemap: true`): تُحوَّل الاستثناءات أولاً إلى `PRINT_AREA_LOCAL` عبر `convertMaskBetweenSpaces` وتُسقط نسبياً فوق `PrintRect` المستقل للهدف **دون نسخ أو استبدال `PrintRect` أو `image_geometries` الخاصة بصورة الهدف**.

---

## 7. حالة الاكتشاف التلقائي (`Auto Detect Geometry`)

- تم تنفيذ الدالة المحلية المجانية `autoDetectCaseGeometryFromImage()` داخل [phoneCaseGeometry.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/phoneCaseGeometry.ts) باستخدام HTML5 `<canvas>` + `ImageData` في المتصفح بدون أي مكتبات خارجية أو خدمات مدفوعة أو رفع صور.
- تحلل الدالة تباين/شفافية الخلفية حول الحواف لتقدير مستطيل الكفر وزواياه الدائرية والبحث في النصف العلوي (42%) عن فتحة/جزيرة الكاميرا.
- **الاقتراح غير ملزم ولا يُعتمد تلقائياً:** يعرض المحرر شريط اقتراح للمراجعة (`"اعتماد المقترح وتعديله"` أو `"إغلاق"`)، وعند تعذر التمييز (مثل كفر أبيض على خلفية بيضاء أو قيود CORS)، تُظهر رسالة لطيفة وتظل أدوات الرسم البصري اليدوي متاحة بالكامل.
- القياسات الفيزيائية بالسنتيمتر (`physicalWidthCm`, `physicalHeightCm`) تبقى من إدخال المعايرة الصريح في Admin ولا تُستنتج آلياً من الصورة.

---

## 8. خطوات إنشاء أول كفر ومعايرته من Admin

1. (مرة واحدة للموديل الجديد): افتح `/settings/phone-models` وأضف الماركة (مثلاً Apple) والموديل (مثلاً iPhone 16 Pro).
2. افتح `/products/new` واختر القسم **أغلفة هواتف (`phone_cases`)**، وأدخل الاسم والسعر الأساسي (`base_price`).
3. في لوحة **متغيرات الكفر**، اختر الماركة والموديل واللون واضغط **إضافة متغير كفر**، وحدد المخزون والسعر المخصص (اختياري).
4. ارفع صورة **`Ready`** وصورة **`Blank`** الخام للمتغير (تحفظ بأبعادها الأصلية دون أي تمديد أو قص).
5. اضغط **معايرة** لفتح `PrintAreaEditorModal`:
   - اضبط مستطيل الطباعة والأبعاد الفيزيائية بالسنتيمتر (`Target DPI >= 150`, `Safe Margin` مثلاً `2 مم`, `Output Bleed = 0 مم`).
   - حدد **انعكاس الطباعة (`Mirror Mode`)** صراحةً (`NONE` أو `OUTPUT_HORIZONTAL`).
6. من داخل نافذة المعايرة اضغط **تعديل الهندسة والكاميرا** (أو من البطاقة: **محرر الهندسة والكاميرا البصري**):
   - اختر الشكل الخارجي (مثل مستطيل بزوايا دائرية أو بيضاوي أو مضلع).
   - اضغط **Add Camera Exclusion** وأي استثناءات إضافية، واسحبها وحجمها فوق موكاب `Blank`.
   - اختبر النتيجة عبر **Preview Clipping / اختبار القص** للتأكد من اختفاء التصميم فوق الكاميرا.
   - اضغط **حفظ الهندسة والقناع** ثم **حفظ التعديلات** في نافذة المعايرة.
7. اترك خيار "تفعيل المنتج في المتجر وإظهاره للعملاء" **مغلقاً** واحفظ المنتج كـ **مسودة (`is_active: false`)**؛ ستعرض مصفوفة الجاهزية `adminConfigured: true` و`studioContractReady: true` و`storePublishReady: false` بانتظار `CASE-02` و`CASE-03`.

---

## 9. نتائج الاختبارات وفحوص عدم التراجع

### أ. فحوص مشروع Admin (`D:\kenditasarl\kenditasarl-admin`):
1. `npx tsc --noEmit`: نجح بكود خروج **`0`** (صفر أخطاء).
2. `..\tests\firestore\node_modules\.bin\tsx.cmd --test src\lib\phoneCaseAdmin.test.ts src\lib\phoneCaseGeometry.test.ts`: نجحت **9 / 9** اختبارات (0 فشل، 0 تخطي)، شملت:
   - إنشاء هندسة واستثناءات بصرية دون رفع أي ملف Mask.
   - بقاء مناطق التقاطع بين استثناءات متعددة متداخلة (`E1 ∩ E2` و`E1 ∩ E2 ∩ E3`) مستثناة بالكامل في مسار `svgOutlinePath` المركب.
   - دعم الأشكال المضلعة، التحويل العكسي `FULL_MOCKUP_NATIVE <-> PRINT_AREA_LOCAL`، وحساب الإحداثيات النسبية `0..1` لعقد CASE-02.
   - إعادة استخدام الهندسة المتوافقة، الإسقاط النسبي `PRINT_AREA_LOCAL` عند اختلاف تأطير `Blank`، ورفض الهندسات غير المتوافقة (اختلاف الموديل / نوع الكفر / الخامة / الأبعاد الفيزيائية).
   - رفض تعارض نفس `(modelId + hex)` بخامتين مختلفتين، وثبات البيانات و`maskRevision` عبر `sanitizeForFirestore`.
3. `..\tests\firestore\node_modules\.bin\tsx.cmd src\lib\printAreaEditor.test.ts`: نجحت **5 / 5** اختبارات لمحرر المعايرة.
4. `npm run build`: نجح بناء Next.js 16.3.0 (Turbopack) وإصدار **25 / 25** مساراً وصفحةً دون أخطاء.

### ب. فحوص عدم التراجع في مشروع Store / Production (`D:\kenditasarl`):
1. `npm run check:canvas`: نجح فحص AST وJSX لـ `FabricCanvas.tsx` وفحص TypeScript الشامل بكود **`0`**.
2. `.\tests\firestore\node_modules\.bin\tsx.cmd --test tests/production/hat03-snapshot-integrity.mts tests/production/hat03-recovery.mts tests/production/hat03-verification.mts tests/production/phase4a.mts`: نجحت **13 / 13** حالة اختبار للقبعات والقمصان والأكواب (0 فشل، 0 تخطي).

*(ملاحظة بخصوص لقطات الشاشة: نظراً لعدم تعديل أي بيانات حية على Firebase في هذه المرحلة وعدم تشغيل خادم ويب محلي ببيانات تجريبية مخالفة للقيود، تم التحقق الكامل برمجياً وبنائياً عبر TypeScript وNext.js Build ومختبرات الوحدات والمحاكاة الهندسية الآلية).*

---

## 10. المتطلبات الدقيقة للمرحلة CASE-02 (تجهيز Design Studio)

عقد البيانات الجاهز للقراءة من قِبل `Design Studio` في `CASE-02` على مستند المنتج ومستند المتغير المختار:

1. **الثوابت المحمية:**
   - `category`: `"phone_cases"` | `productType` / `garmentType`: `"phone_case"`
   - `targetFace` الداخلي: `"front"` (يُعرض للعميل بتسمية **"ظهر الغلاف / Case Back"** عبر `messages/{ar,tr,en}.json`)
   - `allowedPlacements`: `["phone_full_back", "phone_lower_badge"]`
2. **تدفق الاختيار والتحميل في المتجر (`CASE-02`):**
   - إضافة قواعد قراءة عامة لمجموعتي `phone_brands` و`phone_models` في `firestore.rules` (مع تقييد الكتابة على Admin).
   - اختيار العميل: `brandId -> modelId -> variantId / hex` (بحسب `phone_case_meta.selectionMode`: `single_model` أو `multi_model`).
   - قراءة المتغير المختار من `products/{id}/variants/{variantId}`:
     - تحميل صورة `Blank` من `blankImageUrl` (أو مطابقة `variantKey = makePhoneCaseVariantKey(modelId, hex)` داخل `images[]`).
     - تحميل معايرة الموكاب الخاصة بهذه الصورة من `customization_config.image_geometries[blankImage.id]`.
     - تحميل القناع والهندسة من `phone_case_meta.masks[variant.printMaskId]` (مع `fallback` على `masks[variant.id]` ثم `masks[variant.modelId]`).
3. **توليد القص البصري في `FabricCanvas` دون المساس بصورة العميل الأصلية:**
   - استدعاء `serializeDynamicGeometryForStudio(mask, geometry.printArea)` للحصول على `composedSvgPathNormalized` (نطاق `0..1` داخل `PrintRect`) و`clipRule: "nonzero"`, مع `maskRevision` و`calibrationRevision`.
   - تطبيق القص على مستوى Canvas Overlay / Group `clipPath` أثناء معاينة العميل بحيث تختفي الأجزاء الواقعة فوق فتحات الكاميرا والحواف بصرياً، مع **الاحتفاظ بملف/مصدر تصميم العميل الأصلي وإحداثياته النسبية كاملةً** داخل `Canvas JSON` و`Snapshot` مع تسجيل `maskId` و`maskRevision` و`calibrationRevision` لمرحلة السلة (`CASE-03`) والتصدير الفعلي (`CASE-04`).
