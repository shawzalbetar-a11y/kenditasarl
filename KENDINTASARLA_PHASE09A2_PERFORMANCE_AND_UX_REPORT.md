# KENDİN TASARLA — Phase 09A.2

22 نوفمبر 2026 — Europe/Istanbul. **القبول العام PARTIAL**. إصلاحات موضعية وقياسات فعلية، دون نشر أو اتصال بإنتاج Firebase/Cloudinary.

## ما تغيّر

1. المعرض كان يؤخر onSelectAsset بمؤقت ثابت 150ms بعد وصول النقرة. أُزيل هذا الانتظار؛ نفس callback ونفس إدراج العنصر والسعر.
2. لوحة 3D المكتبية كانت مركّبة داخل hidden lg:flex على الهاتف وتستقبل textures رغم عدم ظهورها. أصبحت تُركّب وفق viewport، ولا يُولد PNG حي إلا عند ظهور مستهلكه. فتح المعاينة الكاملة ما زال يولد صورته الأصلية؛ لم يتغير renderer أو export أو محرك Fabric.
3. بدأ استيراد FabricCanvas بالتوازي مع قراءة المنتج داخل مسار Design Studio فقط. البيانات كانت تُقرأ أولًا ثم يبدأ الاستيراد. تحسن ترتيب الطلبات مثبت؛ لا أزعم تحسنًا ثابتًا في زمن التنقل الإجمالي.
4. ظهر خلل استعادة محفوظة أثناء الاختبار: fetchDesign يعمل قبل توفر Canvas ثم لا يعيد تطبيق البيانات. أصبح ينتظر instance ويعتمد عليه في effect. فشل قبل الإصلاح ثم نجح فتح التصميم المحفوظ في جلسة جديدة، وتعديل المصدر لم يغيّر Snapshot السلة.
5. مسارا Seed أصبحا GET غير كاتب (405) وPOST يدويًا محميًا بـ Development + demo project + loopback + محاكيين محليين. force-dynamic يمنع التوليد الساكن لهما. لم تتغير Firestore Rules.

[الفروق الخاصة بهذه المهمة](docs/phase09a2/task-changes.patch)، [جرد الملفات المعدلة والجديدة والبصمات](docs/phase09a2/file-inventory.json). لم تُعد إصلاحات 09A.1، ولم تتغير الرسائل أو الأسعار أو عقود الطلبات والطباعة.

## منهج القياس

Baseline هو حالة المشروع عند بداية 09A.2، بما فيها العمل المجهز مسبقًا في Git؛ ليس HEAD. حفظت بصماته قبل التعديل. استخدم البناءان Next production --profile مع نفس المحاكيات والمنتجات، والمتصفح نفسه. Desktop 1440×900 وMobile 375×812 مع CPU4؛ اختبارات الكميات تشمل أيضًا 430×932 و360×800 و812×375. ثلاث جلسات جديدة لكل سيناريو، دون Build متزامن؛ الجولات تسلسلية.

مراقبة React تستخدم profiling build وactualDuration/commits من fibers؛ FabricCanvas مُعرّف بمِلكيته لنسخة Canvas، وأسماء بقية المكونات قد تكون مصغرة. الأرقام ليست جمعًا صالحًا لتكلفة الشجرة لأن actualDuration شامل الأبناء. ملفات CDP CPU Profile الخام مرفقة. أدوات القياس تضيف كلفة؛ المقارنة متماثلة قبل/بعد، ولا تمثل أرقام الإنتاج غير المراقب حرفيًا. Development لا يحقن DevTools hook لتفادي تعارض hydration المعروف سابقًا؛ عدد rerenders هناك غير متاح.

Navigation start هو صفر PerformanceNavigationTiming، وFCP محفوظ منفصلًا في كل عينة. Canvas mounting يرصد ظهور upper-canvas؛ canvasInstance يرصد instance صالحًا؛ first-successful-text-observed هو **حد أعلى مرصود للجاهزية** بعد نقرة فعلية وإضافة نص. ليس مجرد ظهور الصفحة. بقية الأفعال تُقاس من pointer/input event إلى تحقق الحالة المطلوبة وإطارَي رسم. Drawer يقاس بظهور محتواه؛ Preview بفتح المعاينة، لا اكتمال تحميل كل خامة على جهاز فعلي.

الشبكة البطيئة في اختبار المنتج: latency 150ms وتنزيل 200KB/s ورفع 90KB/s مع CPU4. Warm يعني الانتقال إلى المحرر ثم Back داخل SPA والنقر مجددًا، وليس إعادة تحميل الوثيقة. طلبات المتصفح الخارجية محظورة؛ الكتالوج وصور PNG محلية هندسية. خطوط Google والصور الخارجية لا تمثل اختبار إنتاج واقعي. Development قد يتضمن compilation عند أول زيارة لمسار؛ السجلات تحفظ ذلك.

## أعلى ثلاثة اختناقات مدعومة بالدليل

- **توليد textures وتكاليف PNG على الخيط الرئيسي:** profile الخام وقياس HTMLCanvasElement.toDataURL يثبتان كلفة الترميز. في تشغيل الهاتف المرجعي جرى الترميز حتى في 2D بينما اللوحة مخفية. التعديل يزيل العمل غير المرئي؛ المعاينة والتصدير المطلوبان يحتفظان بكلفتهما. [قبل](docs/phase09a2/before/interactions.json) و[بعد](docs/phase09a2/final/interactions.json)، [تحقق الخامة](docs/phase09a2/texture/results.json).
- **تأخير معرض ثابت:** 150ms قبل callback، إضافة إلى فك الصورة والرسم. قياس image-insertion أدناه يثبت التحسن بعد إزالة الانتظار.
- **تتابع قراءة المنتج ثم تحميل حزمة المحرر:** توقيت resources يظهر انتقال طلب الحزمة إلى ما قبل اكتمال Firestore بعد التعديل. أثره الإجمالي محدود ومتفاوت؛ حجم الحزمة وتهيئة React/Fabric ما زالا كلفة مهمة. لم يُثبت وجود listener leak، ولا مبرر لإعادة كتابة FabricCanvas.

فُحصت hooks والـ event listener cleanup واستعلامات Firebase والـ dynamic imports ومزودو الصفحة. لا تغيير واسع في Header/providers ولا cache جديد. لا أدلة تكفي لادعاء أن fonts أو صور عميل كبيرة هي أكبر سبب في الإنتاج؛ الاختبار استعمل PNG محلية 1800×900 والخطوط المتاحة محليًا.

## استجابة المحرر (ms، وسيط ثلاث عينات)

| الجهاز | المقياس | قبل | نهائي | Development |
|---|---|---:|---:|---:|
| desktop | canvas-ready-first-text | 79 | 95 | 91 |
| desktop | text-edit | 28 | 27 | 31 |
| desktop | first-object-selection | 28 | 30 | 35 |
| desktop | graphics-drawer | 19 | 20 | 25 |
| desktop | image-insertion | 205 | 68 | 84 |
| desktop | preview-open | 209 | 253 | 210 |
| desktop | cart-initiation | 145 | 126 | 131 |
| desktop | canvasMounted | 661 | 700 | 1056 |
| desktop | canvasInstance | 684 | 721 | 1235 |
| desktop | first-successful-text-observed | 1293 | 1297 | 1596 |
| mobile-cpu4 | canvas-ready-first-text | 284 | 234 | 282 |
| mobile-cpu4 | text-edit | 117 | 134 | 143 |
| mobile-cpu4 | first-object-selection | 71 | 69 | 111 |
| mobile-cpu4 | controls-drawer | 67 | 72 | 103 |
| mobile-cpu4 | graphics-drawer | 82 | 98 | 136 |
| mobile-cpu4 | image-insertion | 404 | 208 | 243 |
| mobile-cpu4 | preview-open | 503 | 557 | 604 |
| mobile-cpu4 | cart-initiation | 286 | 294 | 369 |
| mobile-cpu4 | canvasMounted | 1664 | 1594 | 3258 |
| mobile-cpu4 | canvasInstance | 1752 | 1704 | 3454 |
| mobile-cpu4 | first-successful-text-observed | 2449 | 2268 | 4071 |

الحدود الدنيا/العليا، root commits، actualDuration، long tasks، كل PNG encode، navigation/FCP/resources وملفات CPU Profile داخل [قبل](docs/phase09a2/before/interactions.json)، [نهائي](docs/phase09a2/final/interactions.json)، [Development](docs/phase09a2/development/interactions.json). بعض الأفعال بقيت متقاربة أو أبطأ؛ لا تُحوّل كل فروق صغيرة إلى تحسن.

## الصفحات السبع

| المسار | CPU | قبل ms | نهائي ms | Dev ms | JS KiB قبل → بعد | Firebase HTTP قبل → بعد |
|---|---|---:|---:|---:|---:|---:|
| /tr | 1× | 251 | 270 | 321 | 297 → 297 | 0 → 0 |
| /tr/products | 1× | 280 | 329 | 315 | 300 → 300 | 0 → 0 |
| /tr/products/phase09a2-mugs | 1× | 444 | 367 | 1072 | 308 → 308 | 9 → 9 |
| /tr/design-studio/phase09a2-mugs | 1× | 1017 | 1033 | 1559 | 576 → 577 | 9 → 9 |
| /tr/cart | 1× | 246 | 301 | 232 | 312 → 312 | 0 → 0 |
| /tr/checkout | 1× | 248 | 251 | 233 | 315 → 315 | 0 → 0 |
| /tr/design-studio | 1× | 330 | 316 | 638 | 326 → 326 | 3 → 3 |
| /tr | 4× | 804 | 830 | 1841 | 297 → 297 | 0 → 0 |
| /tr/products | 4× | 894 | 926 | 1895 | 300 → 300 | 0 → 0 |
| /tr/products/phase09a2-mugs | 4× | 1516 | 1147 | 2522 | 308 → 308 | 10 → 10 |
| /tr/design-studio/phase09a2-mugs | 4× | 1918 | 1889 | 3598 | 576 → 577 | 9 → 9 |
| /tr/cart | 4× | 663 | 723 | 1683 | 312 → 312 | 0 → 0 |
| /tr/checkout | 4× | 761 | 700 | 1827 | 315 → 315 | 0 → 0 |
| /tr/design-studio | 4× | 1043 | 1028 | 2652 | 326 → 326 | 3 → 3 |

هذه علامات محتوى خاصة بالمسار، وليست TTI. السلة وCheckout هنا زائر فارغ؛ رحلة العميل المسجل موثقة مستقلة. FCP وأعداد الصور والخطوط وlong tasks ونطاق العينات في [ملخص القياس](docs/phase09a2/performance-summary.json). **SITE_WIDE_PERFORMANCE ليس PASS** لأن النتائج مختلطة ومحدودة محليًا.

## نقرة المنتج

| السيناريو | الجلسة | feedback قبل → بعد ms | URL قبل → بعد ms | Canvas قبل → بعد ms | نجاح نهائي |
|---|---|---:|---:|---:|---:|
| desktop-cold | Guest | 4 → 4 | 59 → 57 | 886 → 875 | 2/2 |
| desktop-warm | Guest | 1 → 1 | 13 → 13 | 74 → 74 | 2/2 |
| mobile-slow | Guest | 16 → 14 | 692 → 656 | 3067 → 3041 | 2/2 |
| desktop-cold | Auth Emulator | 3 → 3 | 43 → 45 | 881 → 876 | 2/2 |
| desktop-warm | Auth Emulator | 1 → 1 | 14 → 10 | 75 → 72 | 2/2 |
| mobile-slow | Auth Emulator | 15 → 16 | 652 → 666 | 3041 → 3044 | 2/2 |

النقرة الأولى وصلت وأحدثت aria-busy ثم الانتقال إلى المنتج الصحيح. نجحت الحالات المرجعية أيضًا؛ لم يُعد إنتاج ضرورة النقر المتكرر، ولا يوجد ادعاء بإصلاح سبب جذري غير مثبت. [البيانات النهائية](docs/phase09a2/final/navigation.json).

## الخيارات المتبقية والحفظ والسلة

- **Fit PASS:** كُبّر العنصر عمدًا ونُقل خارج حدود 1840×760 لإعداد الحالة؛ الزر نفسه نُقر عبر UI. تغير bounding box من عرض 2146px وخروج يسار/أعلى إلى عرض 1758px داخل المساحة. [قبل](docs/phase09a2/local-flow/fit-before.png)، [بعد](docs/phase09a2/local-flow/fit-after.png)، [Fabric state](docs/phase09a2/local-flow/results.json).
- **Upload local PASS:** اختيار PNG عبر input العميل، API upload 200 ورابط mock-storage، إضافة إلى Canvas، reload draft ثم حفظ Firestore وفتح designId في جلسة جديدة. [الصورة](docs/phase09a2/local-flow/upload-complete.png)، [استعادة محفوظة](docs/phase09a2/local-flow/cloud-restore.png). Mock Storage يبقى معطلًا في NODE_ENV=production.
- محاولة أولى على المنفذ3200 رُفضت في السلة بـ NEEDS_REVIEW لأن حارس أصول mock يسمح بالمنفذ3000. استُخدم المنفذ المدعوم بدل توسيع الحارس. الرفض موثق في [الدليل الأولي](docs/phase09a2/local-flow-port3200/results.json).
- **Auth/Cart PASS ضمن رحلة الكوب:** حساب Auth Emulator تجريبي؛ تهيئة جلسة SDK عبر تسجيل الدخول المحلي، ثم كل إنشاء التصميم/الحفظ/التأكيد تم بنقرات UI. لم ينشئ Admin SDK عناصر السلة. API cart/add أعاد200، وظهرت السلعة و145₺ في [السلة](docs/phase09a2/local-flow/cart-result.png). القراءة الإدارية استُخدمت للتحقق فقط: [البيانات المحفوظة](docs/phase09a2/local-flow/persistence.json).
- **استعادة محفوظة وإبقاء Snapshot PASS:** [فشل ما قبل الإصلاح](docs/phase09a2/local-flow/cloud-restore-before-fix.json) مقابل [النجاح والتحقق من عدم تغير نسخة السلة بعد تعديل المصدر](docs/phase09a2/local-flow/cloud-restore-and-immutability.json).

## تغطية الأنواع والخيارات عالية الأهمية

الكميات: 32/32 عبر ست فئات وخمسة أحجام ومعرضين. Mug: 56/57 في النص والخط/التنسيق والألوان والتأثيرات والتحويلات والطبقات والتراجع/الإعادة ومناطق الطباعة والمعاينة. حالة Fit القديمة بلا تغير لا تُرقى إلى PASS؛ حلّ محلها اختبار العنصر غير الملائم أعلاه. [الاختبارات المتداخلة](docs/phase09a2/nested/results.json).

| النوع | الإجراءات المنفذة الناجحة | المتبقي/الفشل |
|---|---|---|
| tshirts | 8/8 | كل الإجراءات المنفذة نجحت |
| hoodies | 8/8 | كل الإجراءات المنفذة نجحت |
| hats | 8/8 | كل الإجراءات المنفذة نجحت |
| phone_cases | 8/8 | كل الإجراءات المنفذة نجحت |
| generic | 8/8 | كل الإجراءات المنفذة نجحت |

[تفاصيل كل إجراء](docs/phase09a2/family-controls/results.json). وللأنواع الخمسة الأخرى نُقرت تأكيدات مناطق الطباعة ثم المعاينة/تأكيد السلة إلى مرحلة المصادقة: [الدليل](docs/phase09a2/parity/results.json). تدفقات العميل المسجل لكل نوع وسياسة ليست كلها مكتملة؛ لذلك MOBILE_NESTED_CONTROLS يبقى PARTIAL. لا أدوات Crop/Filters جديدة؛ [Roadmap منفصل](docs/phase09a2/ROADMAP.md).

## الكتابة أثناء Build

أُجري build-before وحده قبل أي seed/اختبار browser متزامن؛ ظهر رفضا Write عند Firestore rules73 و88 أثناء Generating static pages. المصدر GET /api/seed يحاول batch من3 categories و4 products و7 variants و4 legacy media و3 design assets (21 كتابة)، وGET /api/seed-delivery يحاول وثيقة delivery_zones واحدة. GET دون dynamic/Request كان مرشحًا للتقييم الساكن في Next14؛ رفض القواعد أوقف الكتابة ولم يمنع المحاولة. يمكن أن يتكرر السلوك ببناء إنتاجي إذا بقي المصدر على حاله، ويتوقف النجاح الفعلي على صلاحيات البيئة.

بعد التعديل، كلا المسارين force-dynamic، وGET بلا كتابة، وPOST غير متاح في production. [البناء المرجعي](docs/phase09a2/build-before.log)، [البناء النهائي](docs/phase09a2/build-final.log)، [11 تحققًا للحواجز](docs/phase09a2/guard-tests.json). لا تجاوز للقواعد ولا تغيير لها.

## Regression والطباعة وسلامة الملفات

TypeScript نجح: [السجل](docs/phase09a2/typescript.log). البناء النهائي نجح. اختبارات Production Contract الأربعة نجحت، بما فيها Chrome + PNG300dpi + ZIP membership وnested assets والفشل الآمن: [السجل](docs/phase09a2/production-contract-tests.log).

**Print Fidelity غير معتمد:** productionPlan لعنصر السلة الحقيقي الذي أنشأه UI أعاد CALIBRATION؛ fixture يفتقد قرار mirror. لم تُعدل المعايرة أو العقود لتجاوز البوابة. نجاح اختبارات PNG/ZIP الاصطناعية لا يساوي تطابق طباعة كوب فعلي. [الفحص](docs/phase09a2/real-cart-print-check.json).

بصمات RC1 والأدلة السابقة و.env.local والقواعد والرسائل محفوظة في جرد الملفات. بقيت ملفات التسعير/checkout/checkoutArt/faceCoordinates/إنتاج Admin دون تعديل في هذه المرحلة. التغييرات السابقة المجهزة في Git لم تُمس أو تُعاد إلى HEAD.

## بوابات القبول

| Gate | Status | Evidence / limit |
|---|---|---|
| DESIGN_STUDIO_INTERACTION_PERFORMANCE | PARTIAL | Gallery insertion and unnecessary hidden preview work improved; drawer/text/preview latency is mixed. All ten requested measurement stages are separately recorded. [دليل](docs/phase09a2/before/interactions.json) |
| PRODUCT_TO_EDITOR_SINGLE_CLICK | PASS | One click works in 12/12 final cases: cold, actual warm SPA return, slow network+CPU4, guest and authenticated. Baseline also passes; repeated-click root cause was not reproduced. [دليل](docs/phase09a2/before/navigation.json) |
| PRODUCT_PAGE_PERFORMANCE | PARTIAL | Controlled local page measurements provided; no new product-page code change and no claim of durable field improvement. [دليل](docs/phase09a2/performance-summary.json) |
| SITE_WIDE_PERFORMANCE | PARTIAL | Seven routes, desktop/mobile CPU4, three samples and Development comparison. Results are mixed; no site-wide PASS. [دليل](docs/phase09a2/before/pages.json) |
| MOBILE_NESTED_CONTROLS | PARTIAL | 32 quantity/gallery cases, five family flows, targeted text/layer/transform tests, real oversized Fit and saved restore. Actual inventory, every policy combination and every family authenticated journey remain outside proof. [دليل](docs/phase09a2/regression/results.json) |
| IMAGE_UPLOAD_LOCAL_FLOW | PASS | PNG uploaded through UI to development-only Mock Storage; draft reload and saved-design fresh-session restore verified. Not a Cloudinary production test. [دليل](docs/phase09a2/local-flow/results.json) |
| AUTHENTICATED_CART_FLOW | PASS | Auth Emulator fixture session; customer UI saves and confirms cart. API 200, rendered cart and read-only persisted snapshot verified. No Admin SDK cart creation. [دليل](docs/phase09a2/local-flow/results.json) |
| BUILD_SIDE_EFFECT_SAFETY | PASS | Before build alone attempted seed writes; final build has no seed writes. GET is non-mutating 405; POST is local-development/demo/emulator-only and production rejects it. 11 guard checks pass. [دليل](docs/phase09a2/build-before.log) |
| DESKTOP_NON_REGRESSION | PARTIAL | Desktop quantities, Canvas interactions, text, gallery and real texture/preview checked. Full desktop product-policy suite was not exhaustive. [دليل](docs/phase09a2/regression/results.json) |
| MUG_RC1_NON_REGRESSION | PARTIAL | RC1 archives/handoff unchanged; four full production contract tests pass including real PNG/ZIP membership. UI-created cart print plan is blocked by missing fixture mirror calibration, so Print Fidelity is not PASS. [دليل](docs/phase09a2/file-inventory.json) |

## إعادة التشغيل والتسليم

المحاكيات: firebase emulators:start --only auth,firestore --project demo-kenditasarla-rules. ثم phase09a2-seed.mts وphase09a2-account.mjs للبيانات الجديدة فقط. البناء: node scripts/phase09a2-runtime.mjs build final؛ التشغيل: start final على3202. Development: PHASE09A2_DEV_PORT=3000 مع dev after للحفظ/السلة المحلية؛ لا تُشغّل mock في production. أدوات القياس تقبل base URL وlabel وتحفظ نتائجها تحت docs/phase09a2. baseline يحتاج snapshot بداية المهمة أو البناء المحفوظ؛ لا يمكن إعادة إنتاجه من المصدر النهائي وحده.

ZIP الأدلة: KENDINTASARLA_PHASE09A2_EVIDENCE.zip؛ يضم التقرير وJSON والقياسات الخام واللقطات والسجلات والجرد وpatch وأدوات الاختبار، ولا يضم .env.local أو بيانات اعتماد إنتاجية. توقفت المهمة بعد التقرير دون نشر.

![مقارنة زمن التفاعل قبل وبعد على الهاتف](docs/phase09a2/interaction-comparison.png)

أُوقفت خوادم الاختبار والمحاكيات التي شغّلتها المهمة، وأُعيد tsconfig.json مطابقًا لنسخة بداية المرحلة.
