# تقرير HAT-02 Hotfix — إصلاح اختيار مواضع الطباعة وتسميات أوجه القبعات

- **المشاريع:** المتجر (`D:\kenditasarl`) مع الحفاظ الكامل على اتصال Firebase الحقيقي (`kanditasarl`) وCloudinary وإعدادات Admin الحالية (`D:\kenditasarl\kenditasarl-admin`).
- **المنتج المختبر فعلياً:** **Baseball Cap** الحقيقي (`81b769e8-e80e-427b-90ad-66835d2dfb30`).

---

## 1. الأسباب الجذرية المكتشفة في الكود الفعلي

1. **السبب الجذري لاختفاء بعض مواضع الطباعة (تبويبات فارغة):**
   - في وثيقة **Baseball Cap** الحقيقية في Firestore كانت جميع الوجوه الأربعة (`front`, `back`, `right_shoulder`, `left_shoulder`) مفعّلة (`enabled: true`) ولها صور `Blank` ومعايرات في `faces` و`calibratedPlacements` و`image_geometries`، بينما بقيت مصفوفة `allowedPlacements` على قيمة الإصدار الأول `["hat_front_crown"]`، كما كانت `supportedMethods` للخلف والجانبين في `printPlacementConfig.ts` مقيدة بـ `['DTF']` فقط رغم استخدام `Sublimation` على الخلف والجانبين.
   - كان كل من [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) و[GarmentPlacementGuide.tsx](file:///d:/kenditasarl/src/components/editor/GarmentPlacementGuide.tsx) يفلتر المواضع بصرامة عبر `allowedPlacements` فقط، ما جعل تبويبات الخلف والجانبين فارغة، كما تسبب تزامن `useEffect` على `activeFace` داخل الدليل في ارتداد التبويب عند الضغط على **"جميع المواضع"**.

2. **السبب الجذري لظهور تسميات الأكتاف/التيشيرت:**
   - احتوى [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) على قوائم نصية ثابتة غير مكيّفة للقبعات في ملخص الأوجه الأخرى `otherFacesSummary` وشارات المواضع في لوحة الإدارة الجانبية (حيث كانت ترسل `'الكتف الأيمن'` و`'الكتف الأيسر'`، بل كانت تفحص `targetFace === 'right'` فقط فتسقط `'right_shoulder'` أيضاً إلى `'الكتف الأيسر'`), إضافةً إلى أيقونة `<Shirt />` في نافذة تأكيد الموضع ودليل المواضع.

3. **السبب الجذري للانتقال غير المطلوب إلى الوضع الحر (`Free Mode`):**
   - بسبب خلو `availablePlacementsForActiveFace` على الخلف والجانبين (`length === 0`)، كان `ensurePlacementSelected` في [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx) يعيد `true` صامتاً، ثم يتجاوز `prepareAndAddObject` شرط الموضع المعتمد ويدرج العنصر مباشرةً تحت `originMode = 'free'` و`createdInMode = 'free'` دون فتح نافذة اختيار الموضع!

---

## 2. الملفات المعدلة

- [printPlacementConfig.ts](file:///d:/kenditasarl/src/lib/printPlacementConfig.ts):
  - دعم `['DTF', 'Sublimation']` لمواضع القبعة الأربعة مع توسيع `isFaceMatching` (`right_side` / `left_side`).
  - إضافة `getLocalizedFaceLabel` بتسميات القبعات المطلوبة (`الأمام / الخلف / الجانب الأيمن / الجانب الأيسر` وبالتركية `Ön Yüz / Arka Yüz / Sağ Yan / Sol Yan` وبالإنجليزية `Front / Back / Right Side / Left Side`) دون تغيير المعرفات الداخلية أو تسميات الملابس.
  - إضافة `resolveProductPlacements` (يربط بين تفعيل الوجه في Admin، توفر صورة `Blank` للون، وجود معايرة صالحة، وطريقة الطباعة) و`resolvePlacementDisplayDimensions` لقراءة الأبعاد الفعلية المحفوظة في Admin (`11×5.5`، `8×3`، `8.01×3.11`، `7.97×3.36 cm`).
- [GarmentPlacementGuide.tsx](file:///d:/kenditasarl/src/components/editor/GarmentPlacementGuide.tsx):
  - تبويبات القبعات: **جميع المواضع | الأمام | الخلف | اليمين | اليسار** (تُخفى التبويبات غير المتاحة تلقائياً)، وعدّادات مطابقة، ومعاينة صورة الـ `Blank` الحقيقية للقبعة، وإزالة أيقونات التيشيرت.
- [FabricCanvas.tsx](file:///d:/kenditasarl/src/components/editor/FabricCanvas.tsx):
  - استخدام `resolveProductPlacements` و`getLocalizedFaceLabel` و`resolvePlacementDisplayDimensions` في الشريط العلوي، اللوحة الجانبية، شريط الأوجه، ونافذة اختيار الموضع (`🧢`).
  - منع السقوط التلقائي في الوضع الحر عند `availablePlacementsForActiveFace.length === 0` داخل `ensurePlacementSelected` و`prepareAndAddObject` و`addText`.
  - منع التكرار عند التأكيد (`isConfirmingPlacementRef`) وإلغاء الإدراج كلياً عند الإغلاق أو `Escape`.
  - إظهار شارة التنبيه على الوجه الحالي غير المحدد حتى لو كانت هناك مواضع مختارة في وجه آخر، ومنع تداخل شريط التكبير مع شريط تبديل الأوجه الأربعة.
- [hat02Integration.test.ts](file:///d:/kenditasarl/src/lib/hat02Integration.test.ts): إضافة اختبارات للوجوه الـ4 للقبعات، التسميات الثلاثية، وحراسة الوضع الحر.

---

## 3. نتائج الاختبار الوظيفي على منتج Baseball Cap الحقيقي (Desktop + Mobile)

تم التحقق عبر المتصفح الحقيقي (Chromium / Playwright) على `http://localhost:3000` أمام قاعدة البيانات الحقيقية:

| الاتجاه | التسمية (AR / TR / EN) | دليل المواضع والأبعاد الفعلية | حراسة الموضع وإلغاء/تأكيد الإدراج | الاحتفاظ بالتصميم ومنع الوضع الحر |
|---|---|---|---|---|
| `front` | الأمام / Ön Yüz / Front | `واجهة القبعة الأمامية` (`11×5.5 cm`) ✅ | تأكيد إضافة ملصق عبر الموضع المعتمد ✅ | محفوظ بعد التبديل دون `Free Mode` ✅ |
| `back` | الخلف / Arka Yüz / Back | `الخلف (القوس فوق المشبك)` (`8×3 cm`) ✅ | فتح نافذة اختيار الموضع عند إضافة **نص** وتأكيده ✅ | مستقل عن الأمام ومحفوظ ✅ |
| `right_shoulder` | الجانب الأيمن / Sağ Yan / Right Side | `الجانب الأيمن للقبعة` (`8.01×3.11 cm`) ✅ | فتح النافذة عند اختيار **ملصق**، الإلغاء لم يضف شيئاً، والتأكيد أضافه مرة واحدة (Desktop & Mobile) ✅ | محفوظ وتسمية `الكتف` مختفية كلياً ✅ |
| `left_shoulder` | الجانب الأيسر / Sol Yan / Left Side | `الجانب الأيسر للقبعة` (`7.97×3.36 cm`) ✅ | فتح النافذة عند **رفع صورة**، الإلغاء لم يضف شيئاً، والتأكيد مرّر الاختيار ✅ | مستقل ومحفوظ دون `Free Mode` ✅ |

### الأدلة البصرية الملتقطة
- [desktop_guide_hat_tabs.png](file:///d:/kenditasarl/docs/hat02-hotfix/desktop_guide_hat_tabs.png)
- [desktop_right_shoulder_placement_modal.png](file:///d:/kenditasarl/docs/hat02-hotfix/desktop_right_shoulder_placement_modal.png)
- [desktop_4faces_top_bar.png](file:///d:/kenditasarl/docs/hat02-hotfix/desktop_4faces_top_bar.png)
- [mobile_hat_4faces.png](file:///d:/kenditasarl/docs/hat02-hotfix/mobile_hat_4faces.png)

---

## 4. نتائج الفحوصات بعد آخر تعديل وقيود الاختبار

- `npx tsc --noEmit`: نجح (Exit Code `0`).
- `npm run check:canvas`: نجح (`AST & JSX` + TypeScript سليم).
- اختبارات الوحدات والتكامل: `pricing.test.ts` (`15/15`)، `hat02Integration.test.ts`، `studioFaceIsolation.test.ts` (`6/6`)، `crossProjectIntegration.test.ts` (`22/22`) — نجحت جميعها بالكامل.
- **ملاحظة الجلسة المصادق عليها:** اختبار E2E للمتصفح جرى كجلسة زائر بدون تسجيل دخول عميل، لذلك لم يُنفّذ حفظ فعلي لحساب العميل أو `/api/cart/add` أو رفع ملف حقيقي إلى Cloudinary من المتصفح الآلي في هذا الاختبار (حيث رُفض رفع ملف الاختبار التجريبي دون جلسة موثقة، بينما تَمَّ التحقق التام من بوابة الصلاحيات و`/account/designs` في مرحلة HAT-02 السابقة).
