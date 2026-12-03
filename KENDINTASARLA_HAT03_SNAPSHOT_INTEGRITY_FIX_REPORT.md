# KENDINTASARLA — HAT-03 HOTFIX Report: Production Snapshot Integrity & Missing Coordinate References

## 1. الملخص التنفيذي

تم التحقق ميدانيًا من قاعدة بيانات Firestore الحقيقية (`kanditasarl`) ومن شيفرة المتجر ولوحة التحكم لكشف سبب ظهور الخطأ:

```text
NEEDS_REVIEW — مرجع الإحداثيات لهذا الوجه مفقود من Snapshot.
Mirror: NULL | Safe: 0mm | OutBleed: 0mm
```

على الوجه الأمامي (`front`) والجانب الأيسر (`left_shoulder`) في الطلب الحقيقي **`ORD-1086`** لمنتج **Baseball Cap** (`81b769e8-e80e-427b-90ad-66835d2dfb30`).

تبيّن بالبرهان القاطع من بيانات الطلب ومستند التصميم المرجعي `KdwmIat1GK8oNNTT3Ks7` أن المعايرة الجديدة في Admin وصلت كاملة إلى `production_snapshot.customization_config` و`production_snapshot.printAreas` (`safeMarginMm: 3`, `outputBleedMm: 0`, `bleed: 0`, `mirrorMode: "NONE"`, `mirrorByMethod: { DTF: "NONE", Sublimation: "NONE" }`)، ولكن **السبب الجذري المزدوج** تمثل في:
1. سقوط كائن `coordinates` (`coordinates: null`) للوجهين (`front` و`left_shoulder`) داخل Design Studio (`FabricCanvas.tsx`) قبل حفظ مستند التصميم في Firestore، نتيجة تسمّم `canvasFrames` بقيمة `null` أو مسودة `localStorage` قديمة/فارغة مع غياب إعادة مزامنة الإحداثيات عبر الأوجه غير النشطة عند تغيير الإعدادات أو الإرسال.
2. تساهل بوابة Checkout (`src/lib/server/checkoutArt.ts`) عند غياب `content.coordinates` أو عدم تطابقه، مما سمح بتمرير الطلب وإنشاء `ORD-1086` مع `coordinateFaces` جزئي يضم `back` و`right_shoulder` فقط.
3. اعتماد `diagnoseProductionItem` و`ProductionFileGenerator` في Admin على `coordinateFaces[face].referenceFace` فقط دون فحص `printAreas`/`customization_config`، مما أظهر `Safe: 0mm` و`OutBleed: 0mm` و`Mirror: NULL` بصورة مضللة رغم وجود المعايرة الحقيقية في `printAreas`.

---

## 2. فحص الطلب الحقيقي `ORD-1086` ومقارنته مع `ORD-1083` والمنتج الحالي (قراءة فقط من Firebase `kanditasarl`)

| البند | `ORD-1083` (الطلب السابق) | `ORD-1086` (الطلب الجديد) | المنتج الحالي `Baseball Cap` |
|---|---|---|---|
| **Order ID / Item ID** | `0HSb2kKh5T0eK71tfI7m` / `IDnbydobFlLBy6S0mial` | `y4epWjjvVwcB5mEvuXNh` / `6b1g3KpgDxL99VJEtPBe` | — |
| **Product ID** | `81b769e8-e80e-427b-90ad-66835d2dfb30` | `81b769e8-e80e-427b-90ad-66835d2dfb30` | `81b769e8-e80e-427b-90ad-66835d2dfb30` |
| **Variant / Color / Size** | `#ffffff_Standard` (`#ffffff`, `Standard`, qty `1`) | `#ffffff_Standard` (`#ffffff`, `Standard`, qty `1`) | — |
| **Design ID** | `90KMNdt0d0BaaEpoPVPC` | `KdwmIat1GK8oNNTT3Ks7` | — |
| **Print Method / Mode** | `Sublimation` / `standard` | `Sublimation` / `standard` | `default: Sublimation` (`customer_choice`, `[DTF, Sublimation]`) |
| **`selected_placement_ids`** | `hat_front_crown`, `hat_back_arch`, `hat_right_side`, `hat_left_side` | `hat_front_crown`, `hat_back_arch`, `hat_right_side`, `hat_left_side` | معتمدة جميعها في `allowedPlacements` |
| **`config` Digest (`SHA-256`)** | `f3cd6d8359a02ed9bcf9e50077050cfb7c4b87e7702ccb108eecfad657b643f4` | `b528d48bc4424062b09b975909ae44a726b073cf5529b5480112599c67c03fe7` (مطابق للمنتج 100%) | `b528d48bc4424062b09b975909ae44a726b073cf5529b5480112599c67c03fe7` |
| **`coordinateFaces` في Snapshot** | الأوجه الـ 4 كاملة (`mirror: null`, `bleed: 3`) | **وجهان فقط:** `back`, `right_shoulder` (**فقدان `front` و`left_shoulder`**) | — |
| **`coordinates` في `canvas_json`** | موجودة في الأوجه الـ 4 | `back` و`right_shoulder` صالحة؛ **`front: null` و`left_shoulder: null`** (ومثلها تمامًا في مستند `designs/KdwmIat1GK8oNNTT3Ks7`) | — |
| **الامتثال للمعايرة الجديدة** | معايرة قديمة (`front: 458×306`, `bleed: 3`, `mirror: null`) | `printAreas` و`calibratedPlacements` محدّثة بالكامل (`Safe: 3mm`, `OutBleed: 0mm`, `mirrorMode: NONE`) | `front: 454×227 @ (273,379) 11×5.5cm`, `back: 320×120`, `right_shoulder: 322×125`, `left_shoulder: 325×137`, `300 DPI` |

> لم يتم تعديل `ORD-1086` أو `ORD-1083` أو مستند المنتج أو أسعار/مخزون Firebase نهائيًا.

---

## 3. السبب الجذري الدقيق لكل عطل

### أولًا: سبب اختفاء `coordinates` من `front` و`left_shoulder` قبل الوصول إلى الطلب (`FabricCanvas.tsx` + `faceCoordinates.ts`)
1. **تسمّم `canvasFrames` بقيمة `null` (`FabricCanvas.tsx:89-92`):**
   عند تحميل JSON لا يحتوي على `coordinates` (مثل مسودة `localStorage` فارغة أو قديمة أو وجه زاره العميل سابقًا)، كانت `restoreFrame(canvas, json)` تخزن `canvasFrames.set(canvas, null)`. وبسبب شرط `if (loaded !== undefined && canonicalJson(loaded) !== canonicalJson(frame)) return null` في `editorFrame()`, كان تمرير `loaded = null` (`!== undefined`) يجبر `serializeEditorFace()` على إرجاع `coordinates = undefined` (`null` في Firestore) لكل ما يرسمه العميل لاحقًا على ذلك الوجه!
2. **بقاء مسودات `localStorage` القديمة للمنتجات غير ذات القوالب المرقّمة (`FabricCanvas.tsx:3979+`):**
   المنتجات المحدّثة في Admin مثل `Baseball Cap` لا تعتمد `print_template_revision`، وبالتالي عند فتح العميل للمحرر مع وجود مسودة قديمة من جلسة سابقة في `localStorage`، كانت تستعاد بإطارات منتهية الصلاحية (`templateRevision` قديم أو `null`)، ما يعطّل توليد `coordinates` للوجه `front` أو أي وجه محفوظ بالمسودة.
3. **غياب مزامنة الإحداثيات للأوجه غير النشطة عند التقديم (`executeAction`):**
   كان `executeAction` يعيد تسلسل `activeFace` فقط عند الضغط على الحفظ أو الإضافة للسلة، بينما تبقى الأوجه الأخرى في `facesData.current` بدون تحديث إذا تغير `selectedPrintMethod` أو `selected_placement_ids`، أو إذا تغيرت أبعاد الكانفاس لحظة تحميل الصورة الطبيعية (`mockupNaturalSize`).

### ثانياً: سبب مرور `ORD-1086` عبر Checkout بدون `coordinateFaces` مكتمل (`src/lib/server/checkoutArt.ts`)
في `checkoutArt.ts` (السطور `739-831`):
- كانت كافة فحوصات المعايرة (`hasV2Calibration`, `aspect_ratio_locked`, `mirror_decision_required`) محصورة داخل `if (content.coordinates)`، لذا عند وصول `front` و`left_shoulder` بقيمة `coordinates: null` تخطت البوابة الفحص كليًا وأنشأت الطلب بدون `coordinateFaces.front` و`coordinateFaces.left_shoulder`!
- وحتى مع وجود `content.coordinates` غير متطابق في `digest`, كانت البوابة تحذف المرجع بصمت بدلاً من رفض الطلب للمنتجات المعايرة.

### ثالثاً: سبب ظهور `Mirror: NULL | Safe: 0mm | OutBleed: 0mm` في Admin (`production-labels.ts` & `ProductionFileGenerator.tsx`)
في `kenditasarl-admin/src/lib/production-labels.ts`:
- كانت قراءة `area` تعتمد على `c?.referenceFace`؛ وعندما يكون `c` (`coordinateFaces[face]`) مفقودًا تصبح `area = null`، فتنهار قيم العرض في اللوحة إلى `safeMarginMm = 0` و`outputBleedMm = 0` و`Mirror: NULL` حتى مع وجودها صحيحة داخل `production_snapshot.printAreas` و`customization_config.faces`!

---

## 4. الإصلاحات المنفذة (المتجر + Checkout + Admin)

### 1. المتجر وDesign Studio
- **`src/lib/printPlacementConfig.ts`** و**`kenditasarl-admin/src/lib/printPlacementConfig.ts`**:
  - توحيد خريطة ربط أوجه القبعات بمواضع الطباعة (`HAT_FACE_TO_PLACEMENT`, `getHatPlacementForFace`, `getHatFaceForPlacement`) في مصدر موحد بين المشروعين (`front -> hat_front_crown`, `back -> hat_back_arch`, `right_shoulder -> hat_right_side`, `left_shoulder -> hat_left_side`) مع الإبقاء على المفاتيح الداخلية المتوافقة مع الطلبات السابقة.
  - توحيد `supportedMethods: ['DTF', 'Sublimation']` لمواضع `hat_left_side`, `hat_right_side`, `hat_back_arch` في نسخة Admin لتطابق المتجر.
- **`kenditasarl-admin/src/lib/customizationConfig.ts`**:
  - استبدال القائمة المكررة بالمرجع الموحد `HAT_FACE_TO_PLACEMENT` داخل `syncHatAllowedPlacements`.
- **`src/app/[locale]/design-studio/[[...productId]]/page.tsx`**:
  - استخدام `getHatPlacementForFace` الموحد بدلاً من الدالة المحلية المكررة.
- **`src/components/editor/FabricCanvas.tsx`**:
  - إصلاح `restoreFrame`: عدم تسميم `canvasFrames` بـ `null` عند تحميل وجه فارغ (`countUserObjectsInFaceJson === 0`)، وحذف Provenance عند `clearDraft` وبعد إتمام الإضافة للسلة.
  - تحديث `canvasFrames` فورًا في `buildSerializedFaceJson` عند نجاح توليد `coordinates`، وإعادة التسلسل عند تغير أبعاد الموكاب في `sizeChanged`.
  - تنقية مسودات `localStorage` القديمة تلقائيًا عند تغير `coordinateRevision` للمنتجات المعايرة مع إشعار المستخدم (`AR/TR/EN`).
  - إضافة تتبع `outdatedDesignKeysRef` للأوجه المحملة من تصاميم قديمة قبل إعادة المعايرة حتى لا يتم تزوير ترقيتها صامتًا.
  - تحديث جميع الأوجه غير الفارغة في `executeAction` عند الحفظ/الإضافة للسلة لمزامنة تغييرات `printMethod` و`placements` للأوجه ذات المراجعة الحالية، والمنع الصريح قبل السلة إذا افتقد أي وجه مصمم مرجع `coordinates` صالح مطابق للـ `coordinateRevision`.

### 2. بوابة Checkout والتحقق الخادمي
- **`src/lib/server/checkoutArt.ts`**:
  - فرض وجود `content.coordinates` على أي وجه قابل للطباعة (`objects.length > 0`) للمنتجات ذات المعايرة `v2` (`hasV2Calibration`) أو القوالب المرقّمة (`template`) برفض صريح `NEEDS_REVIEW 409` (`checkName: "missing_face_coordinates"`) قبل إنشاء الطلب.
  - فرض تطابق `digest(content.coordinates) === digest(trusted)` برفض صريح `NEEDS_REVIEW 409` (`checkName: "coordinates_digest_mismatch"`) لأي مرجع قديم أو متعارض في طريقة الطباعة أو المواضع.
  - استخدام `effectiveConfigForFace` عند مطابقة `image_geometries` الخاصة بلون الموكاب لضمان تطابق الحساب بين Design Studio وCheckout.
  - الإبقاء على تخطي الأوجه الفارغة (`if (!objects.length) continue`) دون إجبار أي ملفات طباعة فارغة لأوجه المعاينة فقط.

### 3. تشخيص Admin والاسترداد الآمن للطلبات المتأثرة (`ORD-1086`)
- **`kenditasarl-admin/src/lib/production-labels.ts`**:
  - استخراج `area` من `cfg.faces` / `snap.printAreas` عبر مطابقة canonical للوجه حتى عند غياب `coordinateFaces[face]`.
  - التمييز الدقيق بين القيم الصفرية الصريحة (`0mm`) والقيم غير المعرّفة (`safeMarginUnset`, `outputBleedUnset`, `expectedMirror`).
  - توسيع رسائل `NEEDS_REVIEW` للتمييز الواضح بين: فقدان المرجع مع بقاء `printAreas` (حالة `ORD-1086`)، تعارض مفتاح الوجه، وجود إحداثيات بالكانفاس غير معتمدة في `coordinateFaces`، نقص المعايرة، عدم تحديد `mirror`، والطلبات القديمة (`legacy`).
  - بناء `recoveryPreview.proposedCoordinates` حتميًا من اللقطة الثابتة للطلب مع حساب `artworkClipPx`.
- **`kenditasarl-admin/src/components/ProductionFileGenerator.tsx`** و**`kenditasarl-admin/messages/{ar,en,tr}.json`**:
  - عرض القيم الفعلية لـ `Safe`, `OutBleed`, و`Mirror` (أو `"غير محدد" / "Unset" / "Tanımsız"` بدلاً من `0mm`/`NULL` المضللة).
  - جلب حالة المراجعات المسجلة في `/api/production/coordinate-review` وإظهار واجهة اعتماد صريحة لكل وجه (`approveReview`) تتطلب موافقة الأدمن وملاحظته الهندسية وتسجّل إيصال مراجعة موثّق في `production_coordinate_reviews` مربوط ببصمة السطر `itemFingerprint` دون أي تعديل على `production_snapshot` الأصلي للطلب.
- **`kenditasarl-admin/src/lib/production-job.ts`**:
  - إضافة معامل اختياري `reviewOverride?: ReviewBundle` (مع بقاء التحقق التشفيري من `order`, `line`, `fingerprint`, و`refs` لكل وجه مراجَع) لتوحيد عمل الواجهة والاختبارات الآلية في المتصفح.

---

## 5. نتائج التحقق والاختبارات بعد آخر تعديل

تم تشغيل جميع الفحوصات التالية بعد آخر تعديل واجتازت بنسبة **100% (خروج 0)**:

1. **فحص صياغة الكانفاس والأنواع:**
   - `npm run check:canvas`: نجاح (`AST & JSX parse clean`, `TypeScript compilation passed`).
   - `npx tsc --noEmit` (المتجر `D:\kenditasarl`): نجاح دون أخطاء.
   - `npx tsc --noEmit` (لوحة التحكم `kenditasarl-admin`): نجاح دون أخطاء.
2. **فحص `ORD-1086` الحقيقي (قراءة فقط من Firebase عبر `diagnoseProductionItem` و`reviewReceipt` بالذاكرة):**
   - تم التحقق من تشخيص الأوجه الأربعة على بيانات `ORD-1086` الفعلية: `back` و`right_shoulder` في حالة `READY` (`Safe: 3mm, OutBleed: 0mm, Mirror: NONE`)، و`front` (`454×227px`, `11×5.5cm`) و`left_shoulder` (`325×137px`, `7.97×3.36cm`) في حالة `NEEDS_REVIEW` مع تشخيص السبب بدقة واقتراح الإحداثيات (`artworkClipPx: 0`)، وتم تمرير خطة الإنتاج للأوجه الأربعة في الذاكرة عبر إيصال مراجعة معتمد دون المساس بقاعدة البيانات.
3. **اختبارات الإنتاج الشاملة (`tsx --test`):**
   - `tests/production/hat03-snapshot-integrity.mts` + `hat03-recovery.mts` + `hat03-verification.mts` + `phase4a.mts` + `phase4-compatibility.mts`:
     **14 / 14 اختبارًا ناجحًا (`pass 14, fail 0`)**، بما يشمل:
     - إثبات فشل Checkout قبل إنشاء الطلب عند فقدان `coordinates` (`missing_face_coordinates`) أو قدم المعايرة أو اختلاف `printMethod` (`coordinates_digest_mismatch`).
     - تجاهل الأوجه الفارغة/للمعاينة فقط دون إجبار ملفات طباعة فارغة.
     - التشغيل الفعلي داخل **Chromium (`buildPackage`)** للقطة Checkout كاملة من 4 أوجه وكذلك لنسخة `ORD-1086` بعد المراجعة المعتمدة، وإنتاج 4 ملفات PNG شفافة + `production-info.json` داخل ZIP بدقة `300 DPI` و`safeMarginMm: 3` و`outputBleedMm: 0` و`mirror: NONE`.
4. **اختبارات عدم التراجع والتكامل:**
   - `src/lib/hat02CartValidation.test.ts`: اجتياز جميع تركيبات القبعة الـ 15 + 7 حالات رفض سلبية (`409 NEEDS_REVIEW`).
   - `src/lib/hat02Integration.test.ts`: اجتياز تسعير 4 أوجه + تطابق القواميس الـ 3 (`684` مفتاحًا) + القيود والعزل.
   - `kenditasarl-admin/src/lib/printAreaEditor.test.ts`: اجتياز `5 / 5`.
   - `src/lib/coordinateMapping.test.ts` (`10 / 10`), `src/lib/pricing.test.ts` (`15 / 15`), `src/lib/studioFaceIsolation.test.ts` (`6 / 6`).
