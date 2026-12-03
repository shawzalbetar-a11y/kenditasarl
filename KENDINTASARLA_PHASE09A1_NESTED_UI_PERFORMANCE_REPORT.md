# KENDİN TASARLA — Phase 09A.1

تاريخ الاختبار: 22 نوفمبر 2026، Europe/Istanbul. **النتيجة العامة: PARTIAL — إصلاح المشكلات الأساسية مثبت محليًا، والقبول الشامل غير مُعلن.** لم يحدث نشر أو Git Push أو اتصال بـ Firebase الإنتاج.

## النتيجة والإصلاحات

- تأكيد كميات الأكواب والتيشيرتات أصبح ظاهرًا وقابلًا للنقر. نجحت 30 حالة كمية عبر 6 أنواع × 5 أحجام، وحالتا معرض إضافيتان: **32/32**.
- نافذة التصاميم والملصقات أصبحت فوق درج الرسومات، وتمنع النقر على الخلفية. Escape يغلق المعرض وحده ويعيد التركيز إلى مشغله.
- تذييل تأكيد مناطق الطباعة كان مخفيًا خلف نفس شريط الهاتف؛ أُصلح أيضًا. نافذتا التحقق ومعاينة الملابس تستعملان نفس طبقة الحوار.
- تحريك/تدوير النص كان يستبدل نافذة التحكم بنافذة النص نتيجة selection:updated؛ أصبح المعالج يحتفظ بالنافذة المفتوحة.
- أضيف مؤشر انتقال فوري ورابط أصلي بلا تحميل FabricCanvas على صفحة المنتج. لم أستطع إعادة إنتاج الحاجة إلى نقرتين في البناء الأساسي المحلي: **3/3 نقرات أولى نجحت قبل الإصلاح أيضًا**؛ العيب المثبت هنا هو غياب التغذية الراجعة وانتظار تحميل المسار.
- أُزيلت قراءات منتج ومتغيرات غير ضرورية عندما تكون صورة الواجهة موجودة ضمن بيانات محمّلة. صفحة المنتج تُتاح قبل اكتمال التوصيات، وجلب صور التوصيات صار متوازيًا.

## حدود البيئة والدليل

كانت محاكيات Firebase متوقفة ومخزونها فارغًا: [الجرد الأصلي](docs/phase09a1/original-local-inventory.json). الاختبارات استخدمت منتجات جديدة فقط بأسماء phase09a1-* مأخوذة من إعدادات الفئات الموجودة، لا منتجات عملاء فعلية. الأنواع: mugs، tshirts، hoodies، hats، phone_cases، generic. استخدمت صورًا محلية هندسية لا صور كتالوج حقيقية؛ لذلك لا تُعد النتائج اختبارًا لتفاصيل خامة المنتج أو الطباعة الفعلية.

المتجر الأساسي على localhost:3101، النهائي على localhost:3102، وDevelopment على localhost:3100؛ Firestore 18080 وAuth 19099، project demo-kenditasarla-rules. هويات Firebase مزيفة ومحددة صراحة في المشغل. بقي .env.local كما هو. طلبات المتصفح الخارجية محظورة، ومنها خطوط Google؛ قياسات الخطوط والصور الخارجية ليست قياسات إنتاج واقعية.

حالة العمل الأصلية كانت تحتوي تعديلات كثيرة سابقة. خط الأساس محفوظ من الملفات عند بدء المهمة، وليس git HEAD. [البصمات](docs/phase09a1/before-hashes.json) و[تدقيق التغييرات](docs/phase09a1/integrity.json) يفصلان تغييرات هذه المهمة عن العمل السابق.

## تشخيص تأكيد الكميات

1. الزر الأصلي هو handleConfirm داخل MultiVariantMatrixModal.tsx، ويستدعي onApplyMatrix ثم onClose. زر الإضافة المباشرة يستعمل handleDirectAdd والـ callback الأصلي في FabricCanvas. لم يُنشأ منطق أعمال خاص بالهاتف.
2. يفتح من زر الطبقات/الكميات في شريط Desktop، ومن mobileNavMatrixBtn أو ملخص الطلب بالهاتف؛ شرط عرض النافذة هو isMatrixModalOpen. لا يوجد شرط يخفي زر التأكيد على الهاتف.
3. قبل الإصلاح: النافذة z-index:100، وشريط التنقل/الطلب الثابت z-index:110. الزر داخل DOM وداخل حدود الشاشة لكن elementFromPoint يلتقط شريط الطلب؛ النقر الفعلي محجوب. مثال 375×812 موثق بالصورة. التذييل لا يستخدم shrink-0 ولا safe-area.
4. بعد الإصلاح: StudioDialog يستخدم createPortal إلى body وdialog.showModal في طبقة المتصفح العليا، فلا يعتمد على زيادة أرقام z-index. بقية الصفحة inert، وTab/Shift+Tab يدوران داخل الحوار؛ Escape للنافذة الأعلى فقط، مع استعادة التركيز وقفل تمرير مرجعي.
5. الارتفاع يتبع visualViewport.height/offsetTop، والجسم قابل للتمرير، والتذييل ثابت داخل flex مع shrink-0 وsafe-area-inset-bottom. تقليص viewport إلى 360×380 أثبت وصول الزر؛ هذا **بديل اختباري للوحة المفاتيح** وليس شهادة جهاز فعلي.
6. جرى منع تكرار أزرار اللون عند ورود متغيرات متعددة بنفس اللون. لم تُغيّر حسابات السعر أو المخزون. اختبار تعدد الألوان والمقاسات ومفتاح المزامنة وإعادة فتح النافذة نجح في AR/TR/EN: **6/6**.
7. رسم مدفوع: سعر الوحدة 170، ثلاثة عناصر 510، وبعد ثلاثة تأكيدات متكررة بقي 510. الإضافة المباشرة تحفظ التغيير إلى أربعة عناصر قبل متابعة التدفق. [تفاصيل السعر](docs/phase09a1/price-navigation/results.json).

## تشخيص المعرض والخيارات المتداخلة

Graphics Drawer يستخدم backdrop:105 وdrawer:110 بينما AssetGalleryModal كان عند 100 في نفس شجرة المحرر. السبب ترتيب الطبقات، لا فقدان بيانات المعرض. الحوار الأصلي يحل كذلك الحصر داخل stacking contexts المحتملة الناتجة عن transform/overflow. المعرض يعرض نوعي print وsticker عبر نفس المكوّن؛ لا توجد نافذتان مستقلتان بمنطق إضافة مختلف.

نجح الاختيار بالنقر دون force، وظهر مسار أدوات العنصر على Canvas. أُثبتت العودة إلى درج الرسومات بـ Escape. المصدر يحتفظ بالتصميم ودرج الأصل؛ اختيار العنصر يغلقهما حسب السلوك الحالي. لا توجد معالجة جديدة لزر Back الخاص بالمتصفح؛ الاختبار أثبت Escape وأزرار الإغلاق/الرجوع داخل الواجهة فقط.

| Product type | Parent / nested control | Source component | Desktop / mobile | Actual problem and root cause | Fix / test result |
|---|---|---|---|---|---|
| All six | Quantities → sizes, colors, steppers, apply | MultiVariantMatrixModal | Same callbacks | Mobile bar covered footer at z:110 | Shared top-layer dialog; 30/30 functional cases PASS |
| Mug + apparel | Quantities → add color, sync, reopen | MultiVariantMatrixModal | Same matrix | Duplicate color buttons from repeated variants | Deduped unused colors; 6 localized cases PASS |
| Mug | Graphics → full print gallery | AssetGalleryModal / MobileMugGraphicsDrawer | Same asset callback | Child at 100 below parent at 110 | Actual print inserted, Escape returns; PASS |
| Mug | Graphics → sticker / paid asset | Same | Same callback | Same stacking problem | Actual selection and fee multiplication verified; PASS |
| Non-mug | Placement → tabs, areas, confirmation | GarmentPlacementGuide | Shared guide | Confirmation behind phone bars | Shared dialog, safe-area footer; exercised on 5 families |
| Mug | Text → input, fonts, format, color, effects, done | MobileMugTextDrawer / TextTools | Separate presentation | Existing text editor functional | State changes recorded; fonts externally blocked; PARTIAL typography |
| Mug | Controls → nudge, center, rotate, flip, scale | MobileMugControlsDrawer / FabricCanvas | Existing business callbacks | Selection callback changed controls tab to text | One-line selection-state fix; actual transforms PASS |
| Mug | Layers → reorder, lock, hide, delete | MobileMugLayersDrawer / LayerPanel | Shared Canvas semantics | No confirmed source defect after selector correction | State assertions and undo/redo PASS |
| Mug | Preview → angle/mode, return | Mug3DPreviewModal / Mug3DStage | Existing shared preview | No preview rewrite | Preview opened and returned; complete physical fidelity suite not rerun |
| Non-mug | Cart → validation → confirmation | ValidationModal / FabricCanvas | Shared callbacks | Background phone cart remained clickable during validation; preview layer below bars | Shared dialog; all five confirmation buttons hit-tested and clicked into auth |
| All | Auth → Google/phone/OTP | AuthModal | Existing | Requires separate authenticated fixture journey | No external provider invoked; BLOCKED full journey |
| Mug | Upload → device file → local preview/retry/delete | MobileMugUploadDrawer | Existing upload pipeline | Production mocks intentionally disabled | Local preview and failure protection checked; durable upload BLOCKED |
| All | Crop / image filters | ImageTools / FabricCanvas | ImageTools is imported but not rendered by current FabricCanvas JSX | No active standalone crop UI in either surface; export crop is internal | Not invented as a new mobile feature; source-only PARTIAL |
| All | Product CTA → studio | DesignStudioLink / loading.tsx | Native localized Link | Missing pending indication, secondary loading waterfall | Single click + busy state verified; PASS |

### الجرد الكامل والأفعال المسجلة

[جدول جميع قوالب التحكم المتداخلة: 427 صفًا / 29 مكوّنًا](docs/phase09a1/nested-control-inventory.md) و[JSON مع الشروط والمعالجات والأسطر](docs/phase09a1/nested-control-inventory.json). يشتمل كل صف على الحقول المطلوبة. الجرد مستخرج من JSX القابل للوصول من المكونات المرسومة؛ عناصر map تظهر كقالب مصدر، لا كادعاء اختبار جميع قيمها. **وجود عنصر بالمصدر ليس PASS.**

المصفوفة التالية تسرد الاختبارات الفرعية المنفذة فعليًا. النص الكامل للحالة قبل/بعد محفوظ في [نتائج الأدوات](docs/phase09a1/nested-complete/results.json). اختبار fit لم يغيّر شيئًا لأن العنصر كان ملائمًا أصلًا؛ لم يُرقّ تلقائيًا إلى PASS.

| Product | Parent | Nested action | Result | Evidence meaning |
|---|---|---|---|---|
| Mug | Text | text-content | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | font-picker | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | text-format-tab | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-font-size-increase | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-font-size-decrease | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-bold | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-italic | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-underline | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-align-right | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-align-center | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-align-left | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | text-color | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | text-effects-tab | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-stroke-toggle | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | mobile-text-shadow-toggle | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | text-done | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Text | text-duplicate | PASS | Actual click plus resulting state or visibility recorded |
| Mug | controls-open | controls-open | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-nudge-up | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-nudge-left | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-nudge-right | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-nudge-down | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-center-h | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-center-v | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-fit-btn | PARTIAL | No state change; target was already fitted/positioned, not treated as PASS |
| Mug | Controls | mobile-controls-snap-left | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-snap-center | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-snap-right | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-fill-panorama | PASS | Actual click plus resulting state or visibility recorded |
| Mug | controls-transform-tab | controls-transform-tab | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-rotate-cw-15 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-rotate-ccw-15 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-rotate-cw-90 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-rotate-ccw-90 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-flip-h | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-flip-v | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-scale-up | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-scale-down | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-duplicate | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-lock | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Controls | mobile-controls-lock | PASS | Actual click plus resulting state or visibility recorded |
| Mug | guides | guides | PASS | Actual click plus resulting state or visibility recorded |
| Mug | quality | quality | PASS | Actual click plus resulting state or visibility recorded |
| Mug | close-controls | close-controls | PASS | Actual click plus resulting state or visibility recorded |
| Mug | layers-open | layers-open | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-lock-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-lock-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-vis-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-vis-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-down-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-up-1 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | Layers | mobile-layer-delete-0 | PASS | Actual click plus resulting state or visibility recorded |
| Mug | layers-close | layers-close | PASS | Actual click plus resulting state or visibility recorded |
| Mug | mobile-mug-undo-btn | mobile-mug-undo-btn | PASS | Actual click plus resulting state or visibility recorded |
| Mug | mobile-mug-redo-btn | mobile-mug-redo-btn | PASS | Actual click plus resulting state or visibility recorded |
| Mug | placements | placements | PASS | Actual click plus resulting state or visibility recorded |
| Mug | preview | preview | PASS | Actual click plus resulting state or visibility recorded |
| Mug | upload-options | upload-options | PARTIAL | Local preview exists; production mock upload correctly fails closed |
| Mug | remove-failed-upload | remove-failed-upload | PASS | Actual click plus resulting state or visibility recorded |
| Mug | cart-confirmation | cart-confirmation | PARTIAL | Empty/changed face after mode tests; no authenticated cart assertion |

## القياسات قبل/بعد وDevelopment

ثلاث جلسات متصفح جديدة لكل مسار، على الجهاز المحلي دون محاكاة بطء الشبكة. المقياس هو زمن الوصول إلى علامة محتوى محددة لكل صفحة، وليس Lighthouse TTI أو قياس تفاعل ميداني. السلة وCheckout لجلسة زائر فارغة. بعض أعمال QA/build تزامنت مع عينات أولية؛ الفروق الصغيرة تُعد اتجاهية ولا تثبت تحسنًا إحصائيًا.

| Page | Before ms | After ms | Dev ms | JS KiB before → after | Firebase HTTP requests | React root commits |
|---|---:|---:|---:|---:|---:|---:|
| Home | 303 | 317 | 237 | 295.1 → 295.1 | 0 → 0 | 4 → 4 |
| Catalog | 298 | 326 | 268 | 297.8 → 297.8 | 0 → 0 | 4 → 4 |
| Product | 433 | 340 | 1073 | 305.9 → 306.3 | 9 → 9 | 14 → 11 |
| Mug editor | 990 | 1027 | 1753 | 573.6 → 574.2 | 9 → 9 | 13 → 15 |
| Product selector | 450 | 326 | 1150 | 323.7 → 323.8 | 6 → 3 | 5 → 7 |
| Cart (guest) | 237 | 257 | 243 | 309.3 → 309.4 | 0 → 0 | 7 → 7 |
| Checkout (guest) | 275 | 229 | 234 | 313.2 → 313.3 | 0 → 0 | 9 → 8 |

![مقارنة السرعة المحلية](docs/phase09a1/performance-before-after.png)

تفاصيل navigation timing وFCP وحجم JavaScript والموارد وlong tasks لكل عينة: [قبل](docs/phase09a1/before-performance/results.json)، [بعد](docs/phase09a1/final-performance/results.json)، [Development](docs/phase09a1/development-performance/results.json)، [الملخص](docs/phase09a1/performance-summary.json). عدادات React هنا root commits وليست إعادة رسم كل مكوّن. عُطلت هذه الأداة في Development بعد ثبوت تعارضها مع hydration؛ لذلك القيمة هناك غير متاحة، وليست صفرًا. اللقطات التشخيصية القديمة لا تُعد عيبًا مثبتًا في التطبيق.

قراءات منتقي المنتج انخفضت من query عام + قراءة المنتج + قراءة المتغيرات إلى query عام فقط للصورة المتوفرة؛ عدد طلبات HTTP من 6 إلى 3. لا cache جديد ولا تغيير في التحقق التجاري. لم يتحسن حجم JS؛ أضاف الإصلاح مقدارًا صغيرًا. لم تثبت حاجة لإعادة كتابة FabricCanvas.

زمن نقرة المنتج إلى تغير URL، وسيط العينات: 78 → 63 ms؛ حتى Canvas: 912 → 890 ms. مؤشر التحميل مثبت أيضًا باختبار تأخير RSC اصطناعي 400ms منفصل عن قياسات السرعة.

## لقطات قبل وبعد

| الإصلاح | قبل | بعد |
|---|---|---|
| تأكيد كميات الكوب | [لقطة](docs/phase09a1/before/quantity-mugs-375.png) | [لقطة](docs/phase09a1/after-final/quantity-mugs-375.png) |
| تأكيد كميات التيشيرت | [لقطة](docs/phase09a1/before/quantity-tshirts-375.png) | [لقطة](docs/phase09a1/after-final/quantity-tshirts-375.png) |
| معرض التصاميم فوق الرسومات | [لقطة](docs/phase09a1/before-gallery/gallery-print.png) | [لقطة](docs/phase09a1/after-final/gallery-print.png) |
| معرض الملصقات فوق الرسومات | [لقطة](docs/phase09a1/before-gallery/gallery-sticker.png) | [لقطة](docs/phase09a1/after-final/gallery-sticker.png) |
| استجابة زر صمم بنفسك | [لقطة](docs/phase09a1/price-navigation/before-product-click-feedback.png) | [لقطة](docs/phase09a1/price-navigation/after-product-click-feedback.png) |
| سرعة الصفحات | [بيانات ولقطات قبل](docs/phase09a1/before-performance/results.json) | [الرسم المقارن](docs/phase09a1/performance-before-after.png) |
| تأكيد مناطق الطباعة | [لقطة](docs/phase09a1/before-parity-refined/tshirts-mobileNavPlacementBtn.png) | [لقطة](docs/phase09a1/after-parity-complete/tshirts-mobileNavPlacementBtn.png) |

بقية أحجام الشاشة والأنواع موجودة في after-final وbefore؛ لقطات Desktop في [نتائج Desktop](docs/phase09a1/desktop/results.json).

## بوابات القبول

| Gate | Status | Evidence / limits |
|---|---|---|
| MOBILE_MUG_QUANTITY_CONFIRMATION | PASS | Five viewport sizes; click/hit tests and reopen persistence, AR/TR/EN multicolor tests, constrained viewport. [Evidence](docs/phase09a1/after-final/results.json) |
| MOBILE_TSHIRT_QUANTITY_CONFIRMATION | PASS | Five viewport sizes; sizes and colors retained, focus loop, same desktop handler. [Evidence](docs/phase09a1/after-final/results.json) |
| NESTED_MODAL_STACKING | PASS | Native top-layer gallery above graphics; Escape returns to parent, placement footer reachable, validation blocks background; non-mug confirmation clicked. [Evidence](docs/phase09a1/after-final/results.json) |
| GRAPHICS_GALLERY_ACCESSIBILITY | PASS | Actual print asset selected after hit-testing and added to visible Canvas action flow. [Evidence](docs/phase09a1/after-final/results.json) |
| STICKER_GALLERY_ACCESSIBILITY | PASS | Actual sticker selected; paid asset fee remains 170 × 3 = 510 after repeated confirms. [Evidence](docs/phase09a1/after-final/results.json) |
| MOBILE_NESTED_CONTROLS_PARITY | PARTIAL | 427 source control templates inventoried; 57/60 extended mug observations pass. Full authenticated upload/order flow, every policy permutation and native-device keyboard remain unverified. [Evidence](docs/phase09a1/nested-complete/results.json) |
| PRODUCT_DESIGN_BUTTON_SINGLE_CLICK | PASS | 3/3 real first-click navigations; immediate feedback verified with controlled 400 ms route delay; correct product ID. Baseline also navigated on one click locally. [Evidence](docs/phase09a1/final-performance/results.json) |
| SITE_PERFORMANCE_IMPROVEMENT | PARTIAL | Proven selector read reduction and faster product/selector medians; other pages mixed, no site-wide or field performance claim. [Evidence](docs/phase09a1/performance-summary.json) |
| DESKTOP_NON_REGRESSION | PARTIAL | Six product quantity flows pass at 1440×900; representative gallery/preview comparison attached. Full desktop feature suite was not exhaustive. [Evidence](docs/phase09a1/after-final/results.json) |
| MUG_RC1_NON_REGRESSION | PARTIAL | Archived RC1 checksums and 330 handoff files match; three coordinate/snapshot tests pass. No RC1 restore/order/print-pixel suite was rerun. [Evidence](docs/phase09a1/rc1-archive-hashes.json) |

## سلامة RC1 والعقود والتحقق

- TypeScript --noEmit نجح. البناء الإنتاجي المعزول نجح: [سجل البناء](docs/phase09a1/final-build.log).
- اختبارات production/phase4a الثلاثة للإحداثيات، serialization، حفظ mug wrap وتجميد snapshot نجحت: [السجل](docs/phase09a1/production-contract-tests.log). اختبار PNG/ZIP الكامل لم يُشغّل كي لا يكتب على أدلة سابقة، ولا أزعم تكافؤ بكسلات الطباعة.
- بصمات أرشيفي RC1 تطابق البصمات المنشورة في التقرير السابق: store c32206a7…87d55aeb، admin 09aef7c3…b881009؛ [القيم الكاملة](docs/phase09a1/rc1-archive-hashes.json). لم تُستخرج أو تعدل النسخة المرجعية.
- 330 ملفًا ضمن handoff لم تتغير. قواعد Firebase و.env.local لم تتغير. ملفات التسعير وcheckout/checkoutArt وfaceCoordinates وخطة إنتاج Admin لم تتغير في هذه المهمة.
- اللغات الثلاث متطابقة المفاتيح. أُضيفت 20 ترجمة لكل لغة؛ صفر حذف مفاتيح، وصفر تغيير نص سابق أو placeholder.
- سجّل build محاولات كتابة مرفوضة من مساري seed الموجودين سابقًا أثناء جمع الصفحات في المحاكي. لم تُعدّل القواعد لتجاوزها؛ هذه ملاحظة قائمة خارج نطاق إصلاح الواجهة.

## ملفات التنفيذ وإعادة التشغيل

التغييرات الوظيفية محصورة في StudioDialog، MultiVariantMatrixModal، AssetGalleryModal، GarmentPlacementGuide، ValidationModal، غلاف المعاينة ومعالج تحديد النص في FabricCanvas، DesignStudioLink وloading.tsx، صفحة المنتج، ProductSelector، products.ts والرسائل. الباقي أدوات اختبار وتقارير، وخيار distDir مشروط بالمتغير PHASE09A1_DIST_DIR لعزل build المحلي.

1. شغّل محاكيات المشروع demo-kenditasarla-rules وفق firebase.json.
2. شغّل tests/firestore/node_modules/.bin/tsx scripts/phase09a1-seed.mts لإنشاء بيانات الاختبار المحلية؛ لا تستخدمه مع إنتاج.
3. node scripts/phase09a1-runtime.mjs build final ثم node scripts/phase09a1-runtime.mjs start final.
4. شغّل phase09a1-browser.mjs مع QA_ONLY=ui أو performance، ثم accessibility/nested/parity/desktop/price-navigation عند الحاجة. اختبارات before تتطلب البناء الأساسي المحفوظ محليًا؛ لا يمكن إعادة إنشائه من المصدر المعدل وحده دون snapshot بداية المهمة.

توقفت المهمة عند هذا التقرير دون نشر. **المتبقي لقبول شامل:** اختبار منتجات حقيقية بنسخة بيانات محلية معتمدة، رحلة عميل مسجل ورفع دائم وسلة/Checkout، كل إعداد سياسة منتج، أجهزة iOS/Android فعلية، واستعادة RC1 منفصلة مع مقارنة ملفات الطباعة.

فحص Desktop الإضافي نجح 4/4 قبل/بعد في المعرض والمعاينة للكوب والتيشيرت. ملفات تنفيذ FabricCanvas نفسها لم تُحمّل في صفحة المنتج في أي من الحالات الأربع؛ وجود chunks مشتركة في قائمة dependencies لا يعني تحميل المحرر. تأكيد مناطق الطباعة نُقر فعليًا وأغلق الحوار في 5/5 أنواع. أُوقفت خوادم الاختبار المحلية والمحاكيات بعد حفظ الأدلة، وأُزيلت تعديلات tsconfig التي ولّدتها أدوات البناء تلقائيًا.
