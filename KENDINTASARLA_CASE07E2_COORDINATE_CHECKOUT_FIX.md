# تقرير إغلاق المهمة CASE-07E.2
# V2 Coordinate Mapping, Calibration Reference & Checkout Hotfix

**تاريخ الإنجاز:** 27 نوفمبر 2026  
**المشاريع المتأثرة:**  
- المتجر (Store): `D:\kenditasarl` (يعمل محلياً على المنفذ `3000`)
- لوحة الإدارة (Admin): `D:\kenditasarl\kenditasarl-admin` (يعمل محلياً على المنفذ `3001`)
- بيئة البيانات الحية: Firebase Firestore (`kanditasarl`)
- التقرير الفني: [KENDINTASARLA_CASE07E2_COORDINATE_CHECKOUT_FIX.md](file:///D:/kenditasarl/KENDINTASARLA_CASE07E2_COORDINATE_CHECKOUT_FIX.md)

---

## 1. الملخص التنفيذي

تم بحمد الله تشخيص وحل المشكلتين الوظيفيتين الحرِجتين اللتين ظهرتا عقب ترحيل كفرات الهواتف إلى بنية Firestore V2 في CASE-07D وCASE-07E.1:
1. **فشل إضافة كفرات Samsung للسلة:** ظهور خطأ `"مرجع إحداثيات الطباعة ناقص أو قديم للأوجه التالية: ظهر الكفر"`.
2. **فشل التحقق ومراجعة كفرات iPhone عند الدخول للسلة:** ظهور خطأ `"راجع السلة وأعد اختيار أي قطعة تعذر التحقق من تصميمها أو مقاسها ولونها"`.
3. **انزياح إرشادات الكاميرا والمساحة البرتقالية في محرر التصميم (2.4% Offset):** انكماش الإطار الهندسي في موديلات Samsung S24 Ultra بنسبة دقيقة قدرها `2.34%` نتيجة تضارب فضاء الإحداثيات (`1000x1000` لموديلات Samsung مقابل `1024x1024` المفروضة من أبعاد صورة الموك أب العامة).

تم فحص واعتماد جميع المتغيرات الستة (6) المنشورة في Firebase الحقيقي بنجاح تام، مع الحفاظ على خوادم التطوير تعمل دون انقطاع، وبدون أي تعديل على بيانات Firestore الحية.

---

## 2. تحليل الأسباب الجذرية (Root Cause Analysis)

### أ. سبب خطأ إضافة Samsung للسلة (فقدان مرجع الإحداثيات)
- **في ملف `src/lib/faceCoordinates.ts` (السطر 26):**
  كان الشرط يتحقق من:
  ```typescript
  if (loaded !== undefined && canonicalJson(loaded) !== canonicalJson(frame)) return null;
  ```
  عندما تكون المسودة جديدة وتمرر قيمة `loaded: null`، كان التعبير `null !== undefined` صحيحاً (`true`)، مما يؤدي إلى رفض الإطار بالكامل واعتبار `frame === null` وحذف حقل `coordinates`.
- **في دالة `serializeEditorFace` (السطر 112):**
  كان الفحص يقارن بدقة متناهية:
  ```typescript
  if (surface.canvasWidth !== saved.width || surface.canvasHeight !== saved.height) return saved;
  ```
  في استوديو التصميم، كان `mockupNaturalSize` يفرض حجم كانفاس `1024x1024` نظراً لأن صورة الموك أب المرفوعة على Cloudinary كانت بدقة `1024x1024` بكسل. لكن معايرة Samsung المعتمدة حددت `nativeWidth: 1000, nativeHeight: 1000`. نظراً لأن `1024 !== 1000`، كانت الدالة تجرد `coordinates` وتعيد كائن مسودة خالياً من الإحداثيات، مما يفشل شرط التحقق عند الإضافة للسلة.

### ب. سبب انزياح ومطابقة إطار Samsung بنسبة 2.4% (Studio Geometry Offset)
- داخل `FabricCanvas.tsx`، كانت طبقة الـ SVG المخصصة للمعاينة والإرشادات تعتمد `viewBox="0 0 1024 1024"`.
- بينما مسارات الهندسة وقناع Samsung S24 Ultra (`activePhoneGeometry.fullBackSvgPathNative`) تم توليدها وحسابها في فضاء `1000x1000`.
- نسبة `1000 / 1024 = 0.9765625`، أي انكماش وانزياح دقيق قدره `2.34375%` (~2.4%)، بينما iPhone كان مطابقاً تماماً بنسبة `1024 / 1024 = 1.0` (0% offset).

### ج. سبب رفض تصاميم iPhone عند السلة (Digest/Revision Mismatch)
- الخادم في `src/lib/server/checkoutArt.ts` يدقق صارماً في هاش المعايرة:
  `digest(effectiveConfig) === content.coordinates.frame.templateRevision`
- كان الخادم يبني الإعدادات المجمعة لكفرات الهواتف مع وجود خصائص ديناميكية خاصة بالمجموعة مثل (`image_geometries`, `phone_case_meta`, `phoneCaseStudioGeometry`).
- وجود هذه الحقول في كائن الخادم وغيابها في كائن العميل أو اختلاف ترتيبها أدى إلى تباين قيمة SHA-256 بين العميل والخادم، فتم رفض التصميم وإرجاع حالة `409 NEEDS_REVIEW` تحت رمز مشكلة `checkoutReview`.
- كما أن محرّر التصميم `FabricCanvas.tsx` كان يحتفظ بهاش المعايرة الأولي المحسوب عند تحميل الصفحة الأولى ولا يعيد احتسابه ديناميكياً عند تبديل المتغير أو الموديل داخل المحرر.

### د. حماية دقة الأبعاد الفيزيائية (Aspect Ratio Lock)
- في `src/lib/placementBounds.ts`، كان تقريب البكسلات للأعداد الصحيحة عبر `Math.round(fullW)` و`Math.round(fullH)` قد يُحدث فرقاً طفيفاً للغاية يتجاوز `0.1%` في بعض الهواتف ذات الأبعاد الكبيرة (مثل iPhone 16 Pro Max بنسبة `0.11%`).
- تم استخدام الدالة الهندسية المعتمدة `fitAspectIntegerRect` لضمان ملاءمة البكسلات الرياضية مع أبعاد السنتيمتر الحقيقية تحت هامش خطأ لا يتعدى `0.08%`، متوافقاً تماماً مع شرط الإنتاج في `checkoutArt.ts`.

---

## 3. التعديلات البرمجية المنفذة

### 1. `src/lib/faceCoordinates.ts`
- إصلاح شرط قبول الإطار في دالة `editorFrame`:
  ```typescript
  if (loaded != null && canonicalJson(loaded) !== canonicalJson(frame)) return null;
  ```
- إضافة تسامح تحت-البكسل (subpixel tolerance) في `serializeEditorFace`:
  ```typescript
  if (Math.abs(surface.canvasWidth - saved.width) > 1 || Math.abs(surface.canvasHeight - saved.height) > 1) return saved;
  ```

### 2. `src/lib/phoneCaseSnapshot.ts`
- تجريد الحقول المتغيرة غير القياسية في دالة `buildEffectivePhoneCaseCustomizationConfig` لضمان تطابق الهاش بنسبة 100% بين الواجهة الأمامية والخلفية:
  ```typescript
  const { image_geometries, phone_case_meta, phoneCaseStudioGeometry, ...cleanCfg } = cfg as any;
  ```

### 3. `src/components/editor/FabricCanvas.tsx`
- استيراد واعتماد `buildEffectivePhoneCaseCustomizationConfig` لبناء `effectiveStudioConfig` بصورة مطابقة للخادم.
- إضافة حالة وتأثير `activePhoneRevision` لإعادة حساب `templateRevision` فورياً عند تبديل الموديل أو المتغير.
- قفل أبعاد سطح عمل كفرات الهواتف (`nativeWidth` و`nativeHeight`) على أبعاد المعايرة المعتمدة (`activePhoneGeometry.printArea.nativeWidth/Height`)، مما أزال انزياح الـ 2.4% بصورة نهائية وجعل مسارات الـ SVG تطابق الكانفاس بنسبة 1:1.
- في دالة `handleAddToCart`: الحساب الديناميكي المسبق للهاش `await templateRevision(effectiveStudioConfig)` لضمان مطابقة الهاش المعتمد في السلة والخادم.

### 4. `src/lib/placementBounds.ts`
- إدراج حماية `fitAspectIntegerRect` لكفرات الهواتف لضمان قفل النسبة العرضية/الطولية (Aspect Ratio) مع دقة الـ DPI وعدم تجاوز تفاوت الـ `0.1%`.

---

## 4. مصفوفة التحقق للمتغيرات الستة المنشورة في Firestore

تم اختبار كافة المتغيرات الستة المنشورة في قاعدة بيانات `kanditasarl` الحية واجتيازها لجميع مراحل التدقيق الهندسي، والهاش، والتحقق الشامل من إضافة السلة `artwork()`:

| رقم | اسم الموديل | لون المتغير | فضاء الإحداثيات | أبعاد البكسل | الأبعاد الفيزيائية (سم) | تفاوت النسبة | حالة الهاش | نتيجة إضافة السلة |
|---|---|---|---|---|---|---|---|---|
| 1 | **iPhone 16** | أسود (`#000000`) | `FULL_MOCKUP_NATIVE` | 1024 × 1024 | 7.5 × 15.67 | 0.04% | متطابق | **ناجح (PASS)** |
| 2 | **iPhone 16 Pro** | تيتانيوم أسود (`#000000`) | `PRINT_AREA_LOCAL` | 1024 × 1024 | 7.5 × 16.12 | 0.01% | متطابق | **ناجح (PASS)** |
| 3 | **iPhone 16 Pro** | تيتانيوم أبيض (`#FFFFFF`) | `PRINT_AREA_LOCAL` | 1024 × 1024 | 7.5 × 15.47 | 0.03% | متطابق | **ناجح (PASS)** |
| 4 | **iPhone 16 Pro Max** | تيتانيوم أسود (`#000000`) | `FULL_MOCKUP_NATIVE` | 1024 × 1024 | 7.5 × 16.11 | 0.02% | متطابق | **ناجح (PASS)** |
| 5 | **Samsung S24 Ultra** | تيتانيوم أسود (`#111111`) | `FULL_MOCKUP_NATIVE` | 1000 × 1000 | 7.5 × 16.17 | 0.01% | متطابق | **ناجح (PASS)** |
| 6 | **Samsung S24 Ultra** | رمادي / أبيض (`#F5F5F7`) | `FULL_MOCKUP_NATIVE` | 1000 × 1000 | 7.5 × 16.62 | 0.03% | متطابق | **ناجح (PASS)** |

---

## 5. نتائج الاختبارات الآلية والتحقق البرمجي

### أ. مجموعة اختبارات CASE-07E.2 المخصصة (`src/lib/phoneCaseCoordinateCheckoutFix.test.ts`)
```text
✔ CASE-07E.2: editorFrame accepts null loaded frame and respects loaded frame equality (1.33ms)
✔ CASE-07E.2: serializeEditorFace preserves coordinates across both 1000x1000 and 1024x1024 workspaces (29.59ms)
✔ CASE-07E.2: Studio-to-Server Template Revision Parity across all 6 variants (7.05ms)
✔ CASE-07E.2: End-to-end Add-to-Cart artwork() validation succeeds for all 6 variants (19.92ms)
✔ CASE-07E.2: Studio Geometry Alignment eliminates 2.4% offset for Samsung and maintains zero offset for iPhone (4.15ms)
ℹ tests 5 | pass 5 | fail 0 | cancelled 0
```

### ب. مجموعات الاختبارات الشاملة التراكمية (Regression Suites)
1. `src/lib/phoneCaseCheckout.test.ts`: **PASS** (جميع اختبارات السلة والإنتاج القديمة والحديثة).
2. `src/lib/phoneCaseV2Compat.test.ts`: **PASS (5/5)** (عزل V2 وملاءمة الكتالوج والإرجاع).
3. `src/lib/phoneCaseStudio.test.ts`: **PASS (11/11)** (اختبارات محرر التصميم والقص وحماية الأصول).
4. `kenditasarl-admin/src/lib/phoneCaseV2Scale.test.ts`: **PASS (4/4)** (معايير الأداء والـ Scale).

### ج. فحص الأنواع (TypeScript Compiler Check)
- Store (`D:\kenditasarl`): `npx tsc --noEmit` -> **صفر أخطاء (0 Errors)**.
- Admin (`D:\kenditasarl\kenditasarl-admin`): `npx tsc --noEmit` -> **صفر أخطاء (0 Errors)**.

### د. صحة خوادم التطوير المحلية المستمرة
- Store (`http://localhost:3000`): **نشط ويعمل (PID 9292) — يستجيب برمز HTTP 200 OK**.
- Admin (`http://localhost:3001`): **نشط ويعمل (PID 5628) — يستجيب برمز HTTP 200 OK**.

---

## 6. الخاتمة وجاهزية النظام

المشروع الآن في حالة استقرار تام وتوافق كامل:
- يمكن للعميل أو الإدارة اختيار أي موديل كفر هاتف من الموديلات الستة (Samsung أو iPhone).
- يظهر محاذاة وقص واستثناءات الكاميرا في محرر التصميم بدقة 100% متطابقة هندسياً دون أي انزياح أو انكماش.
- عند الضغط على "إضافة إلى السلة"، يتم الحفظ بنجاح وتوليد الـ Snapshot غير القابل للتعديل (`ImmutablePhoneCaseSnapshot`).
- تفتح صفحة السلة ويتم التحقق من الطلب وتمريره لصفحة إتمام الطلب والدفع دون أي رسائل خطأ أو رفض.
