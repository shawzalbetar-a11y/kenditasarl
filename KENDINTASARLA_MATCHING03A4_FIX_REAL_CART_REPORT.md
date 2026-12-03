# KENDİN TASARLA — MATCHING-03A4-FIX
# تقرير إزالة حاجز السلة التراثي وتفعيل الإضافة الفعلية للمجموعات متعددة المنتجات

**الحالة:** اكتمل الإصلاح واجتازت جميع الاختبارات البرمجية واختبارات التكامل المعزولة وTypeScript (مع بقاء التحقق النهائي داخل المتصفح الحي متروكًا للاختبار اليدوي لعدم توفر حصة وكيل المتصفح).

---

## 1. السبب الجذري لظهور رسالة المنع القديمة

عند الضغط على زر **«مراجعة المجموعة»** (`t("review")`) في رأس الاستوديو لفتح نافذة المراجعة وإرسال المجموعة إلى السلة، كان المعالج `onClick` لا يزال ينفّذ حارس `03A3.3` القديم الذي وضعه Kiro سابقًا، فيتوقف فورًا ويعرض نافذة `alert(...)` المضمنة نصيًا داخل المكوّن (والمحتوية أيضًا على أحرف صينية دخيلة `单品`)، مما يمنع المستخدم أصلًا من الوصول إلى نافذة المراجعة (`panel === "review"`) أو استدعاء `store.save(true)`.

---

## 2. الملف والدالة والشرط المسؤول عنها

- **الملف:** `src/components/matching/MatchingStudio.tsx`
- **الموضع:** معالج `onClick` لزر `t("review")` داخل `<header className={styles.top}>` (الأسطر `932–948` قبل الإصلاح).
- **الشرط القديم الذي تم حذفه:**
  ```tsx
  const hasMultiPieceMember = members.some(m => memberPieces(m).length > 1);
  if (hasMultiPieceMember) {
    const message = ...;
    alert(message);
    return;
  }
  ```
- **ملاحظة إضافية تم إصلاحها في المسار نفسه:**
  - في `MatchingStudio.tsx` (`reviewArt`) كان حساب المعاينة يستخدم `pieceArt(...)` بدل `pieceFinalArt(s.layers, piece)`، فتم توحيده مع `pieceFinalArt` ليعكس التحويلات الخاصة بكل قطعة.
  - في `useWorkspace.ts` (`refresh(force)`): إذا فشل التحقق لإحدى القطع بعد التحديث (`selectionIssue` أو `memberPermitsPersonalization`) كانت الدالة تعيد `false` مع `setError("")` مما يوقف `save(true)` بصمت؛ تم تعديلها لتحديد سبب الخطأ واسم الفرد والمنتج في `error` و`errorTarget` مع زر انتقال مباشر للقطعة داخل الواجهة بدل `window.alert()`.

---

## 3. المسار الفعلي الجديد للإضافة إلى السلة

1. **الضغط على «مراجعة المجموعة» في `MatchingStudio.tsx`:**
   - يفتح نافذة المراجعة (`setPanel("review")`) ويعرض جميع الأفراد وجميع قطعهم مجمّعة حسب الفرد (`memberGroups`) مع تفاصيل المواصفات والأسعار، بالتوازي مع `store.refresh(true)` و`getPricingSettings()`.
2. **الضغط على «أضف إلى السلة» (`t("cart")`) داخل نافذة المراجعة:**
   - يتحقق `validate()` من كافة القطع في `allPieceRows` دون حظر تعدد القطع لكل فرد.
   - يستدعي `store.save(true)` في `useWorkspace.ts`:
     1. ينفّذ `refresh(true)` للتحقق من الأسعار والسياسات والمخزون لكل قطعة.
     2. يحفظ المسودة كاملة (جميع الأفراد وجميع القطع ومعرفاتها `memberId` / `pieceId`) عبر `POST /api/matching-bundles/studio`.
     3. يرسل طلب التحويل الذري إلى `POST /api/matching-bundles/[id]/add-to-cart` مع `Idempotency-Key: s.id`.
3. **على الخادم (`src/app/api/matching-bundles/[id]/add-to-cart/route.ts` و`src/lib/server/checkout.ts`):**
   - يوسّع كل أفراد المجموعة إلى قطعهم عبر `expandMemberPieces`، ويشتق التصميم النهائي لكل قطعة عبر `pieceFinalArt`.
   - يتحقق من السياسة، الأهلية الديموغرافية، المخزون المجمع للـ SKU عبر `aggregateMatchingQuantities`، الأسعار (`offerKey`)، المعايرة والحدود الطباعية (`projectStudioArt`).
   - عند فشل أي قطعة يوقف العملية فورًا دون أي كتابة جزئية، ويعيد `BundlePieceError` متضمنًا `memberId`, `memberLabel`, `pieceId`, `productId`, `productTitle`.
   - عند نجاح الكل يكتب التصاميم المستقلة (`designs/bundle_{bundleId}_{itemId}`) ثم يضيف جميع السطور دفعة واحدة في معاملة Firestore ذرية عبر `checkoutRequest(..., 'add')` مع منع التكرار (`lastIdempotencyKey` + `lastPayloadHash`).
4. **إعادة التوجيه والعرض في السلة:**
   - بعد نجاح الاستجابة فقط ينظف `sessionStorage` وينتقل إلى `/{locale}/cart` حيث تعرض `MatchingCartGroup` المجموعة مجمعة تحت اسم المجموعة ثم أقسام الأفراد وقطعهم المستقلة.

---

## 4. الملفات المعدلة

| الملف | ملخص التعديل |
|---|---|
| `src/components/matching/MatchingStudio.tsx` | إزالة حاجز `hasMultiPieceMember` و`alert(...)` من زر المراجعة، استخدام `pieceFinalArt` في `reviewArt`، وإضافة زر انتقال مباشر للقطعة عند وجود `store.errorTarget` في إشعارات الخطأ |
| `src/components/matching/useWorkspace.ts` | إضافة `errorTarget` لتحديد الفرد والقطعة عند الفشل، وإظهار رسالة خطأ واضحة في `refresh()` و`run()` بدل الصمت أو التنبيهات المنبثقة |
| `messages/{ar,tr,en}.json` | تحديث `MatchingStudio.multiPieceCartBlocked` لتعكس تأجيل إتمام الطلب (`Checkout`) إلى `03A5` وليس المنع من السلة، مع تطابق 100% للغات الثلاث |
| `tests/production/matching03a4-multi-product-cart.mts` | إضافة اختبار قبول للتحقق من خلو `MatchingStudio.tsx` من `alert()` وحاجز `03A3` القديم، وتنفيذ سيناريو المالك الكامل (الأب: 2، الأم: 2، الطفل: 3 = 7 منتجات) من الحفظ حتى السلة وحاجز `Checkout` |

---

## 5. نتائج الاختبارات المنفذة

جميع الأوامر التالية نُفذت بعد آخر تعديل وانتهت بنجاح كامل (`Exit 0`):

1. `npx tsc --noEmit` → **PASS (0 errors)**
2. `npx tsx --test tests/production/matching03a4-multi-product-cart.mts tests/production/matching03a3-member-products.mts tests/production/matching03a3-piece-artwork.mts tests/production/matching03a3-product-navigator.mts tests/production/matching03a3-fix-active-piece.mts tests/production/matching03a2-geometry.mts tests/production/matching01.mts tests/production/matching02b.mts tests/production/matching03a.mts`:
   - **89 اختبارًا / 28 جناحًا: 89 PASS, 0 FAIL**
   - يشمل ذلك اختبار القبول الجديد للسيناريو الفعلي (أب: 2، أم: 2، طفل: 3 = 7 منتجات) والتأكد من تجميعها في السلة (`[["الأب", 2], ["الأم", 2], ["الطفل", 3]]`)، وعدم وجود `alert()` أو `hasMultiPieceMember` أو الأحرف الدخيلة في `MatchingStudio.tsx`.
3. `npx tsx tests/production/matching01-server.mts` → **PASS (21/21 تحقق خادم معزول)**
4. `npx tsx --test src/lib/hat02CartValidation.test.ts src/lib/phoneCaseCheckout.test.ts` → **PASS (2/2 أجنحة اختبار)**

---

## 6. الاختبارات التي لم تُنفذ وأسبابها

- **اختبار المتصفح الحي (E2E Browser Test):** لم يُنفذ آليًا في هذه الجلسة لأن الوكيل الفرعي للمتصفح (`browser`) متوقف بسبب استنفاد حصته (`RESOURCE_EXHAUSTED` 429). لذا فإن التحقق من عدم ظهور نافذة `alert` في المتصفح الحي تم عبر فحص الشيفرة واختبارات التكامل المعزولة، ويُستكمل بالتحقق اليدوي المباشر في الخطوة 8 أدناه.

---

## 7. تأكيد استمرار حاجز Checkout الخاص بالمرحلة القادمة (`03A5`)

تم التحقق وتأكيد بقاء الحاجز الخاص بإتمام الطلب للمجموعات متعددة القطع نشطًا دون تغيير:
- **على الخادم (`src/lib/server/checkout.ts` داخل `prepare()`):** يرفض أي `quote` أو `confirm` يحتوي على مجموعة لديها فرد يمتلك أكثر من قطعة برمز `MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY` (HTTP `409`).
- **في واجهة السلة (`src/app/[locale]/cart/page.tsx`):** يعرض التنبيه `t("multiProductCheckoutPending")` ويعطّل زر إتمام الطلب عند وجود مجموعة متعددة القطع (`hasMultiProductBundle`)، مع بقاء المنتجات الفردية العادية والمجموعات أحادية المنتج لكل فرد قابلة لإتمام الطلب بشكل طبيعي.

---

## 8. خطوات الاختبار اليدوي النهائية

1. افتح الاستوديو على المتصفح (`/ar/matching-collections/design-studio`، وجرّب أيضًا `/tr/` و`/en/`).
2. أنشئ مجموعة من 3 أفراد (الأب: منتجان، الأم: منتجان، الطفل: 3 منتجات = 7 منتجات إجمالًا) بتصاميم مستقلة ونصوص شخصية.
3. اضغط زر **«مراجعة المجموعة»** في الشريط العلوي وتأكد من فتح نافذة المراجعة المجمّعة مباشرة **دون ظهور أي `alert` قديم**.
4. اضغط **«أضف إلى السلة»** وتأكد من الانتقال إلى `/cart` وظهور المنتجات السبعة جميعها مجمّعة تحت الأب والأم والطفل داخل حاوية المجموعة الواحدة.
5. حدّث صفحة السلة وتأكد من بقاء العناصر الـ 7 مجمّعة، وتحقق من ظهور تنبيه تأجيل إتمام الطلب (`03A5`) عند وجود المجموعة متعددة القطع، ومن قدرة المنتجات الفردية على إتمام الطلب عند إزالة المجموعة.
