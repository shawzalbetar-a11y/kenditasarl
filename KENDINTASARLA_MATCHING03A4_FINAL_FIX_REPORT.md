# التقرير النهائي — MATCHING-03A4-FINAL-FIX
## إصلاح التحقق من القطع واستكمال جاهزية إضافة المجموعات إلى السلة

> **الحالة النهائية:** اكتمل التنفيذ والتحقق المعزول والانحدار وفحص TypeScript وتطابق الترجمات (`MULTI-PIECE CART READY`)، وبانتظار التجربة اليدوية النهائية للمالك في المتصفح الحي.

---

## 1. السبب الجذري الذي تم إصلاحه

بناءً على التقرير التشخيصي [KENDINTASARLA_MATCHING03A4_DIAGNOSTIC_REPORT.md](file:///d:/kenditasarl/KENDINTASARLA_MATCHING03A4_DIAGNOSTIC_REPORT.md)، كانت الأسباب الجذرية الفعلية لتعطل زر «إضافة المجموعة إلى السلة» وظهور رسالة `MatchingStudio.incomplete` العامة هي:

1. **فرض `personalization: { mode: "shared" }` عند إضافة منتج جديد:**
   كانت `confirmAddProduct()` و`newPiece()` تثبتان الوضع على `"shared"` بصرف النظر عن وضع القالب (`individual`) أو عدم وجود طبقات مشتركة (`s.layers === []`). وبالتالي في الوضع المستقل، تبدأ القطعة الجديدة بلا تصميم (`pieceFinalArt([], piece) === []`) فترجع `validate()` الكود `"incomplete"` بسبب `!r.art.length`.
2. **نقطة عمياء تشخيصية وإخفاء القطع الناقصة داخل `resolvePieceRow` والمراجعة:**
   - لم تكن `resolvePieceRow` تُبلغ في `status` عن نقص التصميم (`needsArtwork`) أو نقص السعر (`priceUnavailable`) أو نقص طراز الهاتف (`choosePhoneModel`) أو المقاس (`chooseSize`).
   - كانت `MatchingStudio.tsx:246` تفحص `if (pieceToUse && pieceToUse.productId)`، ما أدى لسقوط القطعة الحديثة الفارغة داخل `pieces[]` إلى فرع `else` التراثي وإخفاء النقص.
   - كانت شارة «جاهزة» تظهر في قائمة الأفراد ومُتنقل المنتجات رغم نقص التصميم أو السعر، ولم تظهر نافذة المراجعة قائمة أخطاء تفصيلية إلا لحقول `r.issue` فقط.
3. **تكرار معرّفات القطع عند نسخ فرد متعدد المنتجات:**
   كانت `add(id, copy)` تستنسخ العضو دون توليد `pieceId` جديد لكل قطعة أو تحديث `memberId` أو عزل المراجع القابلة للتعديل، ما كان يؤدي لرفض الخادم للمسودة (`INVALID_DRAFT` / `INCOMPLETE_BUNDLE`).
4. **اختلال قراءة مواضع الطباعة والتسعير لبعض الحالات:**
   - تجاوز `resolvePieceRow` و`reviewArt` لفلترة `memberSelection` / `targetsFor`.
   - عدم تمرير `assignedPlacementId` عند حساب سعر المراجعة عبر `calculateCustomProductPrice` مقارنةً بالخادم (`deriveMatchingDesign`).
   - عدم تزامن `setIndividual` في `restorePersonal` و`fixLayer`، وعدم اشتراط `size` و`placementId` في زر تأكيد إضافة منتج.

---

## 2. الملفات المعدّلة وأسباب تعديلها

| الملف | أسباب التعديل |
|---|---|
| [matchingStudio.ts](file:///d:/kenditasarl/src/lib/matchingStudio.ts) | تحديث `newPiece` لقبول الوضع المبدئي؛ إضافة `defaultNewPiecePersonalization`, `duplicateMember`, `hasDuplicatePieceIds`, `roleMemberCount`؛ توحيد `canAdd`/`canRemove` مع الخادم؛ توحيد `safeNameBox` في `pieceArt` مع `memberSourceArt`؛ إضافة `evaluatePieceReadiness` و`resolvePieceDiagnostics` لتشخيص كل قطعة بـ `memberId + pieceId`. |
| [MatchingStudio.tsx](file:///d:/kenditasarl/src/components/matching/MatchingStudio.tsx) | توحيد `resolvePieceRow` و`reviewArt` عبر `evaluatePieceReadiness` و`memberSelection` دون سقوط تراثي للقطع الحديثة؛ إصلاح `confirmAddProduct` وزر تأكيد الإضافة لاشتراط `size` و`placementId`؛ استخدام `duplicateMember` في `add(id, copy)`؛ إصلاح `roleCount` و`restorePersonal` و`fixLayer` و`validate()`؛ تمرير `assignedPlacementId` لتوحيد تسعير المراجعة مع السلة والخادم؛ تتبع فشل تصيير كل قطعة (`failedKeys`)؛ عرض قائمة مشكلات واضحة وقابلة للنقر للانتقال المباشر للقطعة وفتح لوحة الإعداد/التصميم/المعايرة/التخصيص المناسبة مع ملخص بجوار زر الإضافة للسلة. |
| [useWorkspace.ts](file:///d:/kenditasarl/src/components/matching/useWorkspace.ts) | التحقق من عدم تكرار `pieceId` عبر `hasDuplicatePieceIds` قبل الحفظ على الخادم مع ربط كود الخطأ `DUPLICATE_PIECE_ID`. |
| [ar.json](file:///d:/kenditasarl/messages/ar.json) / [tr.json](file:///d:/kenditasarl/messages/tr.json) / [en.json](file:///d:/kenditasarl/messages/en.json) | إضافة المفاتيح الـ 8 الجديدة (`needsArtwork`, `priceUnavailable`, `choosePhoneModel`, `chooseSize`, `fixDesign`, `fixPiece`, `reviewIssuesSummary`, `duplicatePiece`) مع تطابق 100% في جميع المفاتيح البالغ عددها `1073` ومراعاة مصطلحات التركية المعتمدة في `AGENTS.md`. |
| [matching03a4-final-fix.mts](file:///d:/kenditasarl/tests/production/matching03a4-final-fix.mts) | حزمة اختبارات تكامل ووحدة شاملة للسيناريوهات الـ 24 باستخدام بيانات الكتالوج الحقيقية وFirestore معزول. |

---

## 3. حالة جميع الأخطاء الواردة في التقرير التشخيصي

| المشكلة في التقرير التشخيصي | الحالة بعد الإصلاح |
|---|---|
| `confirmAddProduct()` و`newPiece()` تفرضان `mode: "shared"` | **مُصلَح** عبر `defaultNewPiecePersonalization` (يدعم الوضع المستقل والمشترك دون نسخ صامت أو قبول تصميم فارغ). |
| النقطة العمياء في `status` والمراجعة لـ `!r.art.length` و`!r.price` | **مُصلَح** عبر `evaluatePieceReadiness` و`resolvePieceDiagnostics` وبطاقات المشكلات التفاعلية + ملخص زر السلة. |
| السقوط التراثي في `resolvePieceRow` عند `productId === ""` | **مُصلَح** (`if (pieceToUse)` دائماً دون رجوع لحقول العضو التراثية). |
| السقوط التراثي للمقاس في `validate()` (`r.piece?.size || r.m.size`) | **مُصلَح** (`r.piece ? r.piece.size : r.m.size`). |
| تجاوز `resolvePieceRow` و`reviewArt` لـ `memberSelection` | **مُصلَح** — كافة المسارات (التحرير/المعاينة/المراجعة/متنقل المنتجات) تعتمد الآن `memberSelection` و`targetsFor`. |
| تكرار `piece.id` و`memberId` ومشاركة المراجع عند نسخ العضو | **مُصلَح** عبر `duplicateMember` و`hasDuplicatePieceIds`. |
| عدم اتساق `roleCount` / `canAdd` / `canRemove` مع الخادم | **مُصلَح** عبر `roleMemberCount` المطابق لـ `validateMatchingRoles`. |
| عدم مزامنة `setIndividual` في `restorePersonal` و`fixLayer` | **مُصلَح** (`setIndividual(prevPers.mode !== "shared")` و`setIndividual(mode !== "shared")`). |
| تباين `safeNameBox` في `pieceArt` مقارنةً بـ `memberSourceArt` | **مُصلَح** في `src/lib/matchingStudio.ts`. |
| قبول نافذة إضافة منتج عند غياب `size` أو `placementId` | **مُصلَح** في شرط تعطيل زر تأكيد الإضافة وفي `confirmAddProduct`. |

---

## 4. نتيجة فحص التسعير (Review vs Server Cart)

تم فحص محرك التسعير [src/lib/pricing.ts](file:///d:/kenditasarl/src/lib/pricing.ts) ومسار التسعير على الخادم [src/lib/server/checkoutArt.ts](file:///d:/kenditasarl/src/lib/server/checkoutArt.ts#L1034-L1066) باستخدام بيانات الكتالوج الحقيقية وإعدادات `DEFAULT_PRICING_CONFIG`:

1. **لماذا كانت تكلفة التخصيص (`totalExtra`) تساوي `0.00 TRY` في بعض القبعات وكفرات الهواتف؟**
   - لأن سياسة التسعير المعتمدة في `DEFAULT_PRICING_CONFIG` (`include_first_placement_free: true`, `hat_front_crown: 0`, `phone_full_back: 0`, `phone_lower_badge: 0`, `mug_front: 0`, `left_chest: 0`, `center_chest: 0`, `extra_text_price: 0`, `custom_upload_image_price: 0`) تجعل **أول موضع أمامي قياسي مشمولاً في السعر الأساسي للمنتج (`0.00 TRY`)**، بينما تفرض رسوماً على الترقيات المدفوعة مثل `full_front` (25 TRY) أو `mug_full_wrap` (25 TRY) أو الوجه الخلفي (35 TRY) أو الجوانب/الأكمام (20 TRY) أو الملصقات ذات `assetPrice > 0`. فهي نتيجة سياسة تسعير صحيحة وليست فقداناً للتصميم.
2. **الثغرة الحقيقية المكتشفة والمُصلَحة في التسعير:**
   - في `resolvePieceRow`، لم تكن `facesData[face].objects` تحتوي على `assignedPlacementId` كما يفعل الخادم في [deriveMatchingDesign](file:///d:/kenditasarl/src/lib/server/matchingProducts.ts#L117). إذا أضاف المستخدم أكثر من طبقة في التصميم الواحد للتيشيرت، كان محرك التسعير يحسبها `unassignedCount` ويضيف موضعاً إضافياً بـ 20 TRY في المراجعة بينما لا يضيفها الخادم في السلة!
   - بعد تمرير `assignedPlacementId: pricePlacement` لكل طبقة داخل `resolvePieceRow`، أثبت الاختبار تطابق `totalPrice` في المراجعة مع `unit_price` في السلة على الخادم **100% (1:1)** للتيشيرت متعدد الطبقات والقبعة وكفر الهاتف.

---

## 5. نتائج الاختبارات الفعلية والانحدار

تم تشغيل جميع الاختبارات في بيئة معزولة على بيانات الكتالوج الحقيقية (`scratch/matching01/live-catalog.json` + `scratch/case07e3/live.json`) دون أي تعديل على بيانات الإنتاج:

| الحزمة / الاختبار | النطاق المغطى | النتيجة |
|---|---|---|
| [matching03a4-final-fix.mts](file:///d:/kenditasarl/tests/production/matching03a4-final-fix.mts) | جميع السيناريوهات الإلزامية الـ 24: (فرد+منتج، فرد+منتجين مستقلين، 3 أفراد+7 منتجات، مشترك، مستقل، إضافة منتج في الوضع المستقل، قطعة فارغة، نص شخصي دون مشترك، نسخ عضو متعدد المنتجات واستقلال النسخة، قطعة حديثة بلا منتج/بلا مقاس، سعر غير متاح، مخزون SKU غير كافٍ وكافٍ، مسودة قديمة وحديثة، مجموعة مختلطة تيشيرت+قبعة+كفر، تطابق المحرر/المعاينة/المراجعة والتسعير، حفظ واستعادة المسودة، رسائل الخطأ والتوجيه، منع التكرار، بقاء حاجز Checkout 03A5) | **PASS** (الجميع) |
| [matching03a4-multi-product-cart.mts](file:///d:/kenditasarl/tests/production/matching03a4-multi-product-cart.mts) | تكامل السلة متعددة المنتجات وتوحيد SKU ومقاس القبعة الموحد وسيناريو المالك (الأب 2 + الأم 2 + الطفل 3 = 7) | **PASS (7/7)** |
| [matching01-server.mts](file:///d:/kenditasarl/tests/production/matching01-server.mts) | اختبارات الخادم والكتالوج والمزود والتفويض والمسودات والنصوص الشخصية | **PASS (21/21)** |
| [matching03a2-geometry.mts](file:///d:/kenditasarl/tests/production/matching03a2-geometry.mts) | مقارنة هندسة الطباعة بين الاستوديو الفردي والمجموعات (16 حالة) | **PASS (16/16)** |
| `matching03a3-*` (`fix-active-piece`, `member-products`, `piece-artwork`, `product-navigator`) | بنية تعدد المنتجات للعضو، استقلالية التصميم، متنقل المنتجات وإعادة التعيين | **PASS (58/58 حالة عبر 4 حزم)** |
| [hat02CartValidation.test.ts](file:///d:/kenditasarl/src/lib/hat02CartValidation.test.ts) | تحقق السلة للقبعة متعددة الأوجه (15 توليفة + 7 حالات رفض) | **PASS** |
| [phoneCaseCheckout.test.ts](file:///d:/kenditasarl/src/lib/phoneCaseCheckout.test.ts) | تحقق كفر الهاتف والـ Snapshot والـ Checkout | **PASS** |
| تطابق الترجمات (`messages/{ar,tr,en}.json`) | تساوي المفاتيح ووجود جميع أكواد الأخطاء في اللغات الثلاث | **PASS (1073/1073 مفتاح، 0 فروقات)** |

---

## 6. نتيجة TypeScript والبناء

- **`npx tsc --noEmit`:** نجح بخروج سليم (**0 أخطاء**).
- **`npm run check:canvas`:** نجح بالكامل (**0 أخطاء AST/JSX/TS**).
- **البناء (`npm run build`):** لم يتم تشغيل `npm run build` على المجلد `.next` التزاماً بقاعدة البند 11 («لا تشغّل البناء داخل مجلد `.next` نفسه بالتزامن مع خادم التطوير»)، حيث تبيّن عند الفحص أن خادم التطوير `next dev -H 0.0.0.0` (PID `15604`) يعمل حالياً في الخلفية على `.next`. يُنصح بإجراء بناء إنتاجي نظيف في نافذة مستقلة بعد إيقاف خادم التطوير عند الاستعداد للنشر.

---

## 7. حالة توافق المسودات القديمة والحديثة

- **المسودات التراثية (`pieces: undefined`):** محفوظة التوافق بالكامل عبر `memberPieces`, `expandMemberPieces`, وفرع العضو التراثي في `evaluatePieceReadiness` / `resolvePieceRow` / `add-to-cart` / `checkout`.
- **المسودات الحديثة (`members[].pieces[]`):** تُدار فيها كل قطعة بشكل مستقل ومباشر دون أي تسرب أو سقوط لحقول العضو التراثية عند نقص المنتج أو المقاس أو السعر أو التصميم.

---

## 8. حالة دعم السلة للمنتجات المتعددة

السلة والواجهة والخادم جميعها تدعم تعدد المنتجات بشكل حقيقي ومتكامل:
- حفظ `members[].pieces[]` في Firestore عبر [studio/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/studio/route.ts).
- توسعة كل قطعة واستخراج تصميمها الفعلي وإنشاء مستند تصميم مستقل وإضافتها ذرياً عبر [add-to-cart/route.ts](file:///d:/kenditasarl/src/app/api/matching-bundles/[id]/add-to-cart/route.ts) مع `Idempotency-Key` ومنع الإضافة الجزئية وتجميع المخزون المشترك وعرضها مجمعة حسب الفرد في [MatchingCartGroup.tsx](file:///d:/kenditasarl/src/components/cart/MatchingCartGroup.tsx).

---

## 9. تأكيد بقاء حاجز Checkout الخاص بالمرحلة التالية (03A5)

تم التأكد بالبرهان البرمجي والاختبار الفعلي (السيناريو 24) من بقاء الحاجز المؤقت **`MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY`** سليماً في [checkout.ts](file:///d:/kenditasarl/src/lib/server/checkout.ts#L1016)، حيث يعيد حالة `409` عند محاولة التسعير/التحضير للدفع (`quote` / `prepare`) لمجموعة متعددة القطع لنفس الفرد، ولن يُزال إلا في المرحلة `MATCHING-03A5`.

---

## 10. قائمة اختبار يدوي قصيرة للمالك على المتجر الحقيقي

1. أنشئ مجموعة من 3 أفراد (الأب 2 منتجات، الأم 2 منتجات، الطفل 3 منتجات = 7 قطع) مع خلط بين تيشيرت وقبعة وكفر هاتف.
2. أضف منتجاً جديداً في الوضع المستقل وتأكد أنه يبدأ بـ «أضف تصميماً لهذه القطعة» ولا يظهر كـ «جاهزة» ولا يسمح بالسلة حتى يُضاف له تصميم.
3. افتح «مراجعة المجموعة» مع وجود قطعة ناقصة (تصميم فارغ أو مقاس غير محدد أو موديل غير مختار): تأكد من ظهور اسم الفرد + المنتج + سبب المشكلة + زر الانتقال المباشر، واضغط الزر للتأكد من فتح القطعة الصحيحة دون فقدان تصاميم القطع الأخرى.
4. انسخ فرداً متعدد المنتجات، وعدّل لون/تصميم قطعة في النسخة، وتأكد أن الأصل لم يتأثر.
5. أكمل كل القطع واضغط «إضافة المجموعة إلى السلة»: تأكد من نجاح الإضافة وظهور الـ 7 منتجات مجمّعة تحت الأفراد الثلاثة في صفحة `/cart`، مع توقع ظهور رسالة الإرجاء لـ `03A5` فقط عند الضغط على إتمام الطلب (Checkout).

---

## 11. أي اختبار لم يُنفّذ أو ملاحظات متبقية

- **اختبار المتصفح الحي على المتجر الحقيقي والكتابة في Firestore الحقيقي:** تُرك متعمداً للمالك وفق قيود البند 11 («اترك تجربة إضافة المجموعة إلى السلة الحقيقية للمالك يدوياً»).
- **`npm run build` إلى `.next`:** مؤجل حتى إيقاف خادم التطوير النشط `next dev` (PID `15604`) لتجنب تعارض `.next`.
