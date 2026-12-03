# KENDİN TASARLA — MATCHING-03A4
# تقرير دمج المجموعات متعددة المنتجات مع السلة الحقيقية (Multi-Product Group Cart Integration)

**الحالة النهائية: PASS (اجتازت جميع الاختبارات البرمجية واختبارات الخادم المعزولة وTypeScript)**

---

## 1. نتيجة التحقق المتبقي من MATCHING-03A3

تم التحقق من كامل وظائف `MATCHING-03A2` و`MATCHING-03A3.1` و`MATCHING-03A3.2` و`MATCHING-03A3.3` و`MATCHING-03A3.3-FIX` بعد دمج التعديلات:

- فحص `npx tsc --noEmit`: نجح بالكامل دون أي أخطاء (Exit 0).
- جميع اختبارات `03A2` و`03A3` (الهندسة، معمارية القطع، استقلالية التصميم، منتقي المنتجات، إعادة التعيين، ومزامنة القطعة النشطة): نجحت بنسبة 100% دون أي إخفاق.
- معالجة مشكلة مقاس القبعات `Standard` التي ظهرت أثناء الاختبار اليدوي:
  - تم تحديد السبب الجذري في دالة `chooseProduct` في `src/lib/matchingStudio.ts`: عند انتقال المستخدم من منتج متعدد المقاسات (مثل تيشيرت بمقاس `L`) إلى منتج ذي مقاس وحيد (مثل قبعة بمقاس `Standard`)، كانت الدالة تعيد `""` إذا لم يكن `L` موجودًا في `sizes`، أو تترك `variantDocId` فارغًا إذا كان مخزون `Standard` يساوي `0` فتظهر رسالة `sizeUnavailable` بدلًا من `stockChanged`.
  - تم إصلاح `chooseProduct` لاختيار المقاس الوحيد تلقائيًا عندما يكون `eligible.length === 1`، وإصلاح `src/app/api/matching-collections/route.ts` و`src/lib/server/checkout.ts` (`resolveSku`) للتعامل مع المتغيرات أحادية المقاس التي تستخدم `stock` مع `sizes` فارغة.

---

## 2. البنية النهائية لبيانات المجموعة في السلة

تم الحفاظ على عقود المشروع الفعلية دون إنشاء حقول مكررة أو تخزين المجموعة كاملة في مستند واحد كبير:

- **مستندات المسودة (`matching_bundle_drafts/{bundleId}` و`items/{memberId}`):**
  - يحتفظ كل فرد بوثيقته في `items/{memberId}` ومعه مصفوفة `pieces` المستقلة (أو الحقول القديمة للتوافق مع المسودات السابقة).
  - تم حفظ `pieceCount` إلى جانب `itemCount` في مستند المسودة.
- **مستندات التصاميم (`designs/bundle_{bundleId}_{itemId}`):**
  - لكل قطعة تصميمها المستقل، مع الاحتفاظ بالمعرف `bundle_{bundleId}_{memberId}` للمسودات القديمة أحادية المنتج، و`bundle_{bundleId}_{pieceId}` للمسودات متعددة القطع.
  - تتضمن الحقول: `member_id`، `piece_id`، `role_id`، `role_label`، `recipient_name`، `personalization_mode`، `personalized_values` / `colors` / `weights`، `blank_image_url`، و`production_snapshot.matching_recipient` متضمنًا `memberId` و`pieceId`.
- **عناصر السلة (`cart_items/{cartItemId}`):**
  - كل قطعة تتحول إلى سطر سلة مستقل ومعزول (`bundle_id`, `bundle_item_id`, `bundle_member_id`, `bundle_member_name`, `bundle_role_id`, `bundle_title`, `bundle_template_id`, `bundle_personalization_mode`, `bundle_member_index`, `bundle_piece_index`, `blank_image_url`, `design_id`, `canvas_json`, `production_snapshot`, `selected_placement_ids`, ومراجع كفرات الهواتف `phone_case_snapshot` و`print_mask_id` و`calibration_revision`).
  - تستمر مستندات `checkout_art/{cartItemId}` في تأمين لقطة الإنتاج غير القابلة للتعديل لكل قطعة على حدة ضمن حدود حجم مستند Firestore.

---

## 3. آلية استقلال كل قطعة

1. **هوية مستقلة:** كل قطعة تمتلك `piece.id` ثابتًا، ومعرف `bundle_item_id` فريدًا، ووثيقة تصميم `designs/bundle_{bundleId}_{itemId}` مستقلة.
2. **عدم دمج القطع المتطابقة ظاهريًا:** قطعتان من نفس المنتج واللون والمقاس (سواء لنفس الفرد أو لأفراد مختلفين) لا يتم دمجهما مطلقًا، وتحتفظ كل منهما بتصميمها الفعلي وإحداثياتها وسعرها المستقل.
3. **التصميم النهائي الفعلي:** يستخدم المسار `src/app/api/matching-bundles/[id]/add-to-cart/route.ts` الدالة `pieceFinalArt(masterObjects, piece)` التي تجمع `pieceArt` مع `applyPieceTransform` لكل قطعة (مشترك، نص شخصي، أو تصميم مستقل مع التحويلات الخاصة بها)، وتُمرّر لقطة التصميم الفعلية إلى `projectStudioArt` و`deriveMatchingDesign`.
4. **عرض مجمّع في السلة:** تقوم الدالة النقية `groupCartItems` في `src/lib/matchingCart.ts` بتجميع سطور السلة حسب `bundle_id` ثم حسب `bundle_member_id` مع الحفاظ على ترتيب الأفراد والقطع، دون المساس بالمنتجات الفردية المستقلة (`standalone`).

---

## 4. آلية التحقق من المخزون والأسعار

- **على الخادم في `add-to-cart/route.ts`:**
  1. التحقق من أهلية القالب والأدوار والسياسة ومواضع الطباعة لكل قطعة عبر `validateMatchingRoles` و`expandMemberPieces` و`permitsPersonalization`.
  2. التحقق من صلاحية المتغير والمقاس والأهلية الديموغرافية لكل قطعة.
  3. احتساب إجمالي الطلب لكل SKU داخل المجموعة عبر `aggregateMatchingQuantities` والتحقق من `matchingVariantStock(...) >= demand` قبل أي كتابة، مع تقديم فحص `OUT_OF_STOCK` قبل `PRICE_CHANGED` لعرض السبب الأدق للمستخدم.
  4. التحقق من مطابقة `offerKey` عبر `matchingOfferKey` لضمان عدم تغير السعر التجاري.
  5. التحقق من مراجع المعايرة والهندسة (`revision`, `geometryKey`, `geometryFamily`, `missingDtfMirror`) والحدود الطباعية (`projectStudioArt`).
  6. احتساب الأسعار من الخادم عبر `checkoutRequest(..., 'add')` داخل `src/lib/server/checkout.ts` باستخدام `priceCustom` ومحرك التسعير المعتمد، مع فحص المخزون المجمع داخل معاملة `add()` عبر خريطة `requested` على `item.sku`.
- **رسائل الخطأ الدقيقة:** عند فشل أي قطعة، يعيد الخادم `BundlePieceError` متضمنًا `memberId` و`memberLabel` و`pieceId` و`productId` و`productTitle` و`size`، وتقوم دالة `translateError` في `useWorkspace.ts` بعرض اسم الفرد واسم المنتج وسبب المشكلة بوضوح.
- **حماية السياسات في السلة:** دوال `canRemoveBundlePiece` و`canChangeBundlePieceQuantity` و`getCartSkuDemand` في `src/lib/matchingCart.ts` تمنع حذف قطعة تخالف الدور الإلزامي أو تعديل الكمية بما يخالف `minQuantity`/`maxQuantity` أو يتجاوز المخزون المجمع لنفس الـ SKU عبر كامل السلة.
- **عدم خصم المخزون مبكرًا:** لا يتم أي خصم على `variants` عند الإضافة إلى السلة.

---

## 5. آلية منع الإضافة الجزئية والمتكررة

1. **منع الإضافة الجزئية (Atomicity):**
   - يتم التحقق من **جميع** أفراد المجموعة و**جميع** قطعهم واشتقاق تصاميمها في الذاكرة قبل كتابة أي سطر إلى السلة.
   - إذا فشلت قطعة واحدة، لا تُكتب التصاميم ولا تُضاف بقية القطع، وتُعاد حالة المسودة من `converting` إلى `draft`.
   - تمرر جميع سطور المجموعة في استدعاء معاملي واحد `db.runTransaction` داخل `checkoutRequest(..., 'add')`، فإذا فشل أي سطر يرتد التعديل كاملًا.
2. **منع التكرار (Idempotency):**
   - تستخدم المسودة حالة القفل `status: 'converting'` داخل معاملة Firestore مع `lastIdempotencyKey` و`lastPayloadHash`.
   - إعادة الإرسال بنفس `Idempotency-Key` ونفس محتوى الطلب بعد نجاح الإضافة تعيد `{ idempotentReplay: true }` دون مضاعفة السطور في السلة.
   - المحاولات المتزامنة أثناء التحويل تُرفض بـ `409 CONVERSION_IN_PROGRESS`.

---

## 6. الملفات المعدلة والمنشأة

| الملف | التعديل |
|---|---|
| `src/lib/matchingStudio.ts` | إضافة `pieceFinalArt`, `pieceToMemberView`, `expandMemberPieces`, `memberPermitsPersonalization`، تحديث `reconcilePolicy`، وإصلاح `chooseProduct` لمقاس `Standard` |
| `src/lib/matchingCollections.ts` | تحديث `validateMatchingRoles` و`aggregateMatchingQuantities` لدعم تعدد القطع لكل فرد مع التوافق العكسي الكامل |
| `src/app/api/matching-collections/route.ts` | تحسين استخراج `sizes` للمنتجات أحادية المقاس ذات `stock` |
| `src/app/api/matching-bundles/studio/route.ts` | التحقق من جميع قطع كل فرد وحفظ `pieceCount` |
| `src/app/api/matching-bundles/[id]/add-to-cart/route.ts` | توسيع القطع، تطبيق `pieceFinalArt`، حفظ بيانات الفرد والقطعة، التحقق الذري، ومعالجة الأخطاء المحددة بالقطعة والفرد |
| `src/lib/server/checkout.ts` | دعم `resolveSku` للمقاس الموحد، تمرير حقول المجموعة والفرد والقطعة و`blank_image_url`، وإضافة حارس `MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY` المؤقت لحين 03A5 |
| `src/components/matching/useWorkspace.ts` | تحميل كتالوج ومراقبة كل القطع، وترجمة أخطاء القطع مع اسم الفرد والمنتج |
| `src/components/matching/MatchingStudio.tsx` | إزالة المنع المؤقت للسلة، تفعيل `pieceFinalArt`، وتحديد تفاصيل القطعة في قائمة أخطاء المراجعة |
| `src/components/matching/ProductPicker.tsx` | تحسين رسالة نفاد المخزون مقابل عدم توفر الخيار للمقاس الموحد |
| `src/lib/matchingCart.ts` *(جديد)* | منطق تجميع السلة حسب المجموعة والفرد، حساب الطلب المجمع للـ SKU، وحراس الأدوار والكميات |
| `src/components/cart/MatchingCartGroup.tsx` *(جديد)* | واجهة عرض المجموعة المجمعة حسب الفرد داخل السلة مع معاينة التصميم الحي وأزرار الكمية والحذف |
| `src/app/[locale]/cart/page.tsx` | دمج عرض المجموعات مع المنتجات الفردية العادية، حذف المجموعة كاملة، تفعيل حارس إتمام الطلب متعدد القطع لحين 03A5، وعرض `oneSize` |
| `src/app/[locale]/checkout/page.tsx` | عرض رسالة واضحة عند `MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY` |
| `messages/{ar,tr,en}.json` | إضافة مفاتيح `Cart` و`Checkout` و`MatchingStudio` بتطابق 100% ودون مخالفة مصطلحات `AGENTS.md` |
| `tests/production/matching03a4-multi-product-cart.mts` *(جديد)* | حزمة اختبارات شاملة لمسار 03A4 |

---

## 7. نتائج TypeScript والاختبارات

جميع الأوامر التالية نُفذت بعد آخر تعديل واجتازت بنسبة 100% (Exit 0):

1. `npx tsc --noEmit` → **PASS (0 errors)**
2. `npx tsx --test tests/production/matching03a4-multi-product-cart.mts tests/production/matching03a3-member-products.mts tests/production/matching03a3-piece-artwork.mts tests/production/matching03a3-product-navigator.mts tests/production/matching03a3-fix-active-piece.mts tests/production/matching03a2-geometry.mts tests/production/matching01.mts tests/production/matching02b.mts tests/production/matching03a.mts`:
   - **88 اختبارًا / 28 جناحًا: 88 PASS, 0 FAIL**
   - شملت اختبارات `03A4`:
     - اختيار `Standard` التلقائي للقبعات وإبلاغ `stockChanged` عند نفاد المخزون.
     - 3 أفراد بـ 7 منتجات (أب: تيشيرت + قبعة + كفر هاتف؛ أم: تيشيرت + كفر هاتف؛ طفل: تيشيرت + قبعة)، تصاميم مستقلة، نصوص شخصية مختلفة، هندسة كفر الهاتف V2، عدم خصم المخزون، التجميع في السلة، وحراس الأدوار، وإعادة الإرسال (Idempotent Replay)، ومنع checkout للمجموعة متعددة القطع لحين 03A5.
     - عدم دمج منتجين متطابقين بنفس الـ SKU بتصميمين مستقلين + رفض تجاوز المخزون المجمع دون إضافة جزئية.
     - فشل القطعة النافدة مع إرجاع `memberLabel` و`pieceId` و`OUT_OF_STOCK`، ورفض تغير السعر (`PRICE_CHANGED`) والسياسة (`DESIGN_POLICY`) والتحويل المتزامن (`CONVERSION_IN_PROGRESS`).
     - التوافق العكسي مع المسودات القديمة أحادية المنتج واجتيازها لـ `quote` و`confirm`.
     - استمرار عمل السلة الفردية وإتمام الطلب العادي، وحساب طلب الـ SKU المجمع، وتطابق مفاتيح الترجمة `ar/tr/en` وخلو التركية من كلمة `Konum`.
3. `npx tsx tests/production/matching01-server.mts` → **PASS (Exit 0 — 21/21 check)**
4. `npx tsx --test src/lib/hat02CartValidation.test.ts src/lib/phoneCaseCheckout.test.ts` → **PASS (2/2 suites, 0 FAIL)**

---

## 8. صور واجهة السلة

لم تتوفر صور متصفح آلية جديدة في هذه الجلسة بسبب استنفاد حصة الوكيل الفرعي للمتصفح (`RESOURCE_EXHAUSTED` على `browser` subagent)، ويُوصى بمراجعة العرض المرئي عبر قائمة الاختبار اليدوي أدناه.

---

## 9. الاختبارات التي لم تُنفذ وأسبابها

- **اختبارات المتصفح الآلية (`matching02b2.mts` ولقطات الشاشة الحية للسلة):** لم تُنفذ في هذه الجلسة لأن الوكيل الفرعي للمتصفح متوقف بسبب نفاد حصته (`code 429 RESOURCE_EXHAUSTED`) ولم يُشغّل متصفح تفاعلي على Firebase الحقيقي في هذه الجلسة.
- **`next build`:** لم يُشغّل لتجنب التداخل مع مجلد `.next` أثناء عمل بيئة التطوير وللتركيز على اختبارات الخادم والتكامل و`tsc --noEmit`.

---

## 10. قائمة اختبار يدوي للمستخدم

1. افتح `/ar/matching-collections/design-studio` (وأعد التجربة على `/tr/` و`/en/`):
   - أنشئ مجموعة من 3 أفراد: الأب (تيشيرت + قبعة + كفر هاتف)، الأم (تيشيرت + كفر هاتف)، الطفل (تيشيرت + قبعة).
   - تأكد من أن القبعة تختار «مقاس موحد» تلقائيًا دون خطأ عدم توفر المقاس.
   - خصّص تصميمًا مستقلًا لقطعة ونصًا شخصيًا لقطعة أخرى، وأبقِ قطعة على التصميم المشترك.
   - افتح «مراجعة المجموعة» واضغط «إضافة إلى السلة».
2. في صفحة السلة (`/cart`):
   - تأكد من ظهور المجموعة في بطاقة واحدة بعنوان المجموعة وإجماليها، مع أقسام مستقلة لكل من (الأب، الأم، الطفل) وكل قطعة تحت فردها بصورتها وتصميمها ومواصفاتها وسعرها.
   - جرّب تحديث الصفحة (`F5`) وتأكد من بقاء التجميع كما هو.
   - جرّب تعديل الكمية وحذف قطعة فرعية مع بقاء الفرد وبقية قطعه، ثم جرّب «حذف المجموعة بالكامل».
   - تحقق من ظهور تنبيه منع إتمام الطلب للمجموعات متعددة القطع لحين `MATCHING-03A5`.
   - أضف منتجًا فرديًا عاديًا إلى السلة وتأكد من عمل السلة الفردية وإتمام الطلب بشكل طبيعي، وكذلك جرب فحص العرض على شاشة الهاتف المحمول (`390px`).

---

## 11. مدى جاهزية الانتقال إلى MATCHING-03A5

النظام **جاهز للانتقال إلى MATCHING-03A5** (تغطية Checkout وOrder Confirmation وAdmin Orders للمجموعات متعددة المنتجات):
- البيانات في `cart_items` و`designs` و`checkout_art` تحمل بالفعل جميع معرفات الهوية والعرض (`bundle_id`, `bundle_item_id`, `bundle_member_id`, `bundle_member_name`, `bundle_role_id`, `role_label`, `bundle_title`, `bundle_personalization_mode`, `bundle_member_index`, `bundle_piece_index`, `blank_image_url`) و`summary` في `checkout.ts` يحملها أيضًا.
- ما يتبقى في `MATCHING-03A5`:
  1. إزالة الحارس المؤقت `MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY` في `src/lib/server/checkout.ts` (`prepare()`) وفي `src/app/[locale]/cart/page.tsx`.
  2. تجميع عرض العناصر حسب المجموعة والفرد في `src/app/[locale]/checkout/page.tsx` و`order-confirmation` وإدارة الطلبات في `kenditasarl-admin`.
  3. مراجعة احتساب الشحن والتسعير المجمع وتقسيم لقطات الطلبات متعددة القطع عند تأكيد الطلب (`confirm()`).
