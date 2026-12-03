# التقرير النهائي — MATCHING-03A4-HOTFIX-NEEDS-REVIEW
## إصلاح خطأ `NEEDS_REVIEW` (409 Conflict) عند إضافة المجموعات متعددة المنتجات إلى السلة

> **ملاحظة الاعتماد:** نجحت جميع اختبارات API الفعلية المعزولة، وفحص المحاكاة للقراءة فقط على المسودة الحية ذات القطع الـ 7 (`TOTAL PASSED: 7/7`)، وجميع اختبارات الانحدار وفحص TypeScript؛ ويبقى إعلان **PASS النهائي للتجربة الحية** معلقاً حتى تأكيد المالك نجاح إضافة المجموعة إلى السلة يدوياً في المتصفح الحي وفق القسم 7.

---

## 1. الشرط البرمجي الدقيق الذي تسبب في `NEEDS_REVIEW`

عند إعادة إنتاج الخطأ بالقراءة فقط على المسودة الحية الفعلية (`50914d76-3c10-44ed-8ddb-7f569e57c227` — 3 أفراد و7 قطع)، اجتازت قطعتا القبعات (`81b769e8-...`) وقطعتا كفر الهاتف (`c593db2e-...`) دالة `artwork()` بنجاح تام، بينما فشلت **القطع الثلاث للتيشيرت (`KK8nOfDgL9KTChh1M1bM`)** في السطور `868-883` من [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L868-L883):

```ts
if (hasV2Calibration) {
  check(
    !(typeof area.outputBleedMm === "number" && area.outputBleedMm > 0) &&
      !(typeof area.bleed === "number" && area.bleed > 0) &&
      !(typeof area.bleedMm === "number" && area.bleedMm > 0),
    "NEEDS_REVIEW",
    409,
    {
      checkName: "output_bleed_unsupported",
      productId: "KK8nOfDgL9KTChh1M1bM",
      variantId: "AJPCcM5ekSiBS7QmXG57",
      faceId: "front",
      expected: 0,
      received: 3,
      reason: "External outputBleedMm > 0 is not supported for direct print release",
    },
  );
}
```

---

## 2. السبب الجذري المثبت

1. **تعارض عقد `bleed` بين لوحة الأدمن ومعايرة المتجر للتيشيرت:**
   - في لوحة الأدمن ([PrintAreaEditorModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx#L315-L334) و[edit/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx#L641))، يقتصر علم المعايرة الحديثة (`usesV2Calibration`) على القبعات وكفرات الهواتف (`isHat || isPhoneCase`) حيث تُكتب الحقول `outputBleedMm: 0` و`bleed: 0` و`safeMarginMm`.
   - أما منتجات الملابس (`tshirts`) فتحتفظ في قاعدة البيانات الحية بحقل **`bleed: 3`** (دون `outputBleedMm` ودون `safeMarginMm`)، مع وجود حقول المعايرة `mirrorMode: "NONE"` و`mirrorByMethod: { DTF: "NONE", Sublimation: "NONE" }`.
   - في [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L821-L826)، تَعتبر الدالة `artwork()` أي منتج يملك `mirrorMode` أو `mirrorByMethod` أنه يحمل `hasV2Calibration = true`، ثم في السطر `870` ترفض أي قيمة موجبة في الحقل التراثي `area.bleed` (`3`) كما لو كانت `outputBleedMm > 0`!
   - وبما أن معايرة الملابس `KK8nOfDgL9KTChh1M1bM` تُسجَّل في الاستوديو على أنها صالحة تماماً، تفتَح الواجهة زر السلة ثم يرفض الخادم السطر عند استدعاء `checkoutRequest(..., 'add')`.

2. **السبب الثانوي لظهور رسالة عامة غير واضحة في الواجهة:**
   - كانت `CheckoutError` في [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L44-L67) لا تحفظ تفاصيل `diag` (`checkName`).
   - لم تكن حلقة `add()` في [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts#L821-L880) تسند فهرس السطر الفاشل `e.line`، ولم يربط مسار [add-to-cart/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts#L346-L369) الفشل بالعضو/القطعة المتأثرة (`memberId`, `pieceId`, `productTitle`).
   - لم يكن في [useWorkspace.ts](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts#L160-L220) أي معالجة لكود `NEEDS_REVIEW`، فكان يتحول تلقائياً إلى الرسالة العامة `t("error")` («تعذّر إكمال العملية. أعد المحاولة.»).

---

## 3. الإصلاح المنفذ والملفات المعدّلة

| الملف | التعديل المنفذ |
|---|---|
| [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L44-L67) | تمرير وحفظ `diag?: CheckDiagnostic` داخل `CheckoutError`. |
| [checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L868-L892) | حصر فرض `bleed === 0` / `bleedMm === 0` في `enforcesLegacyBleedZero` على القبعات وكفرات الهواتف أو المنتجات التي تستخدم حقول V2 (`outputBleedMm !== undefined` أو `safeMarginMm !== undefined`)، مع **بقاء منع `outputBleedMm > 0` صريحاً على جميع المنتجات** وبقاء جميع فحوصات الإحداثيات والانعكاس ونسبة العرض (`aspect_ratio_locked` و`coordinates_digest_mismatch`) مفعّلة بالكامل. |
| [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts#L823-L880) و[:1482-1491](file:///d:/kenditasarl/src/lib/server/checkout.ts#L1482-L1491) | إسناد `e.line` برقم السطر الفاشل داخل `add()` وإرجاع `checkName` ضمن استجابة الخطأ JSON من `checkoutRequest()`. |
| [add-to-cart/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts#L346-L369) | ربط `result.line` بالعنصر الفاشل في `prepared` وإرجاع `checkName`, `memberId`, `memberLabel`, `pieceId`, `productId`, `productTitle`, `size` بوضوح إلى العميل. |
| [useWorkspace.ts](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts#L134-L222) | تمييز `NEEDS_REVIEW` بناءً على `checkName` (`calibrationChanged` / `badCalibration` / `bounds` / `needsReview`) وتخزين `errorCode` لإظهار إجراء الاستعادة المناسب دون تحويل 409 لرسالة عامة. |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L1009-L1020) و[:2005-2025](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx#L2005-L2025) | إضافة زر «تحديث وإعادة المراجعة» (`recheckReview`) داخل شريط الخطأ الحالي وفي نافذة المراجعة عند أخطاء `NEEDS_REVIEW` / `TEMPLATE_STALE` / `PRICE_CHANGED` إلى جانب زر الانتقال للقطعة المتأثرة، مع الحفاظ على جميع التصاميم والتخصيصات دون إعادة تصميم الواجهة. |
| [ar.json](file:///d:/kenditasarl/messages/ar.json) / [tr.json](file:///d:/kenditasarl/messages/tr.json) / [en.json](file:///d:/kenditasarl/messages/en.json) | إضافة المفاتيح `needsReview` و`recheckReview` باللغات الثلاث (1075/1075 مفتاحاً متطابقاً دون `"Konum"` في التركية). |
| [matching03a4-hotfix-needs-review.mts](file:///d:/kenditasarl/tests/production/matching03a4-hotfix-needs-review.mts) | حزمة اختبارات API الفعلية لجميع الحالات الـ 11 الإلزامية. |

---

## 4. نتائج اختبارات API الفعلية والتحقق من المسودة الحية

### أ. محاكاة القراءة فقط على المسودة الحية (`50914d76-3c10-44ed-8ddb-7f569e57c227`)
- تم تشغيل فحص غير كاتب (`ZERO writes`) على القطع السبع المحفوظة فعلياً في Firestore للمالك (3 تيشيرتات + قبعتان + كفرَا هاتف).
- **النتيجة:** **`TOTAL PASSED: 7/7`** (جميع القطع السبع عبرت `matchingProductContext` و`projectStudioArt` و`deriveMatchingDesign` و`resolveSku` و`artwork()` و`priceCustom()` بنجاح).

### ب. نتائج اختبارات API الفعلية ([matching03a4-hotfix-needs-review.mts](file:///d:/kenditasarl/tests/production/matching03a4-hotfix-needs-review.mts))
1. **مجموعة بفرد واحد ومنتج واحد (تيشيرت ببيانات `bleed: 3 + mirrorMode: "NONE"`):** **PASS** (تم الحفظ والإضافة للسلة `200 OK` بعد أن كانت تفشل بـ `NEEDS_REVIEW 409`).
2. **فرد واحد بمنتجين مستقلين (تيشيرت + قبعة + نص شخصي):** **PASS** (`200 OK`, عنصران في السلة).
3. **ثلاثة أفراد وسبعة منتجات (الأب 2، الأم 2، الطفل 3):** **PASS** (`200 OK`, 7 عناصر في السلة).
4. **مجموعة مختلطة من التيشيرت والقبعة وكفر الهاتف:** **PASS**.
5. **التصميم المشترك والمستقل والنص الشخصي:** **PASS**.
6. **مسودة قديمة أحادية المنتج ومسودة حديثة متعددة المنتجات:** **PASS**.
7. **إعادة اعتماد المجموعة بعد تغير حقيقي في السياسة (`DESIGN_POLICY` → `reconcilePolicy` → حفظ → سلة):** **PASS**.
8. **منع الإضافة عندما تكون المراجعة غير صالحة فعلاً (`outputBleedMm: 2` على تيشيرت أو `bleed: 3` على قبعة):** **PASS** (`409 NEEDS_REVIEW` مع إرجاع `checkName: "output_bleed_unsupported"`, `memberId`, `pieceId`, `productId`, `line`).
9. **تطابق سعر المراجعة مع السعر المحسوب على الخادم لكل القطع الـ 7:** **PASS** (تطابق 1:1).
10. **عدم إضافة جزء من المجموعة عند فشل إحدى القطع واستعادة حالة `"draft"`:** **PASS** (0 عناصر مكتوبة في `cart_items`).
11. **منع التكرار عند إعادة المحاولة (`Idempotency-Key`):** **PASS** (`idempotentReplay: true` وبقاء العدد 7).

---

## 5. نتائج الاختبارات السابقة والانحدار وTypeScript

| الفحص | النتيجة |
|---|---|
| [matching03a4-hotfix-needs-review.mts](file:///d:/kenditasarl/tests/production/matching03a4-hotfix-needs-review.mts) | **PASS** |
| [matching03a4-final-fix.mts](file:///d:/kenditasarl/tests/production/matching03a4-final-fix.mts) | **PASS** |
| [matching03a4-multi-product-cart.mts](file:///d:/kenditasarl/tests/production/matching03a4-multi-product-cart.mts) | **PASS (7/7)** |
| [matching01-server.mts](file:///d:/kenditasarl/tests/production/matching01-server.mts) | **PASS (21/21)** |
| [matching03a2-geometry.mts](file:///d:/kenditasarl/tests/production/matching03a2-geometry.mts) | **PASS (16/16)** |
| `matching03a3-*` (`fix-active-piece`, `member-products`, `piece-artwork`, `product-navigator`) | **PASS (58/58 عبر 4 حزم)** |
| [hat02CartValidation.test.ts](file:///d:/kenditasarl/src/lib/hat02CartValidation.test.ts) | **PASS (15 + 7 حالات)** |
| [phoneCaseCheckout.test.ts](file:///d:/kenditasarl/src/lib/phoneCaseCheckout.test.ts) | **PASS** |
| `npx tsc --noEmit` | **PASS (0 أخطاء)** |
| تطابق `messages/{ar,tr,en}.json` | **PASS (1075/1075 مفتاحاً، 0 فروقات)** |
| بقاء حاجز Checkout [checkout.ts#L1016](file:///d:/kenditasarl/src/lib/server/checkout.ts#L1016) (`MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY`) | **مؤكد ومُختبر (409 في `quote`)** |

---

## 6. خطوات الاختبار اليدوي للمالك

1. افتح مسودتك الحالية ذات الـ 7 منتجات في المتصفح على الاستوديو الحقيقي (الحساب المسجّل).
2. اضغط **مراجعة المجموعة** وتأكد من أن المعاينات والأسعار تظهر بانتظام وأن زر **إضافة المجموعة إلى السلة** متاح.
3. اضغط **إضافة المجموعة إلى السلة**:
   - المتوقع نجاح طلب `POST /api/matching-bundles/[id]/add-to-cart` بحالة `200 OK`، والانتقال تلقائياً إلى `/cart` مع عرض جميع المنتجات الـ 7 مجمّعة حسب الأفراد الثلاثة.
4. (اختياري) إذا ظهر لأي مسودة أخرى خطأ `409` حقيقي (مثل تغير معايرة أو مخزون)، تحقق من ظهور اسم الفرد والمنتج وزر «تحديث وإعادة المراجعة» / «إعداد القطعة».

---

## 7. أي مشكلة لم تُحل بعد / قيود البناء والتشغيل

- **خادم التطوير النشط (`.next`):** لم يتم تشغيل `npm run build` على المجلد `.next` لوجود خادمَي تطوير نشطين حالياً (`next dev -H 0.0.0.0` PID `12864` و`kenditasarl-admin` PID `15636`) التزاماً بقيود المهمة.
- **التجربة الحية على السلة:** متروكة لتأكيد المالك اليدوي في المتصفح الحي؛ عند نجاحها يمكن الانتقال إلى المرحلة التالية **MATCHING-03A5** لإتمام مسار الدفع (Checkout).
