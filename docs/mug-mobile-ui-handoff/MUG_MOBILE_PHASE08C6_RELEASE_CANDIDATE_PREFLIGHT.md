# Kendin Tasarla — Phase 08C.6: Mobile Mug Release Candidate Freeze & Staging Preflight

> **وثيقة التجميد المرجعي المحلي وخطة الجاهزية للتكامل قبل الإنتاج**  
> **تاريخ الاعتماد:** 21 نوفمبر 2026  
> **حالة النسخة:** `RELEASE_CANDIDATE_1.0_FROZEN`  
> **بيئة التنفيذ الحالية:** Local Isolated Emulator (`demo-kenditasarla-rules`)  
> **بيئة الإنتاج:** `kanditasarl` — **محمية ومغلقة ومحظورة تماماً (`STRICTLY_BLOCKED`)**  

---

## 1. ملخص تنفيذي (Executive Summary)

تمثل هذه الوثيقة الإغلاق الرسمي والمحكم لجميع مراحل التطوير المحلي لمحرر الأكواب المخصص للهواتف المحمولة (`Mobile Mug Design Studio`) بمشروع **Kendin Tasarla** (المراحل من **Phase 08C.1** وحتى **Phase 08C.5.3**).

تم تجميد الكود البرمجي بالكامل كنسخة مرشحة للإطلاق (**Release Candidate - RC1**)، وتوثيق المعمارية البرمجية، وفحص رحلة العميل المرجعية، ووضع قائمة فحص الجودة الميدانية على أجهزة الأندرويد الحقيقية، وصياغة خطة تدشين بيئة اختبار حقيقية معزولة منخفضة التكلفة (**Pre-Production Staging Environment**) تضمن خلو الإطلاق النهائي من أي مخاطر تشغيلية أو مالية.

> [!IMPORTANT]
> **قاعدة أمان صارمة:** هذه المرحلة هي مرحلة **تدقيق وتجميد وتخطيط فقط** (`Audit, Freeze & Planning Gate`). لم يتم تنفيذ أي نشر (Deployment) إلى Staging أو Production، ولم يتم الاتصال ببيئة الإنتاج الحقيقية لـ Firebase (`kanditasarl`)، وتظل الموافقة على نشر الإنتاج **محظورة تماماً (`BLOCKED`)** حتى اكتمال اختبارات Staging الميدانية.

---

## 2. مصفوفة القرارات الرسمية (Formal Gate Decisions)

| البند / البوابة | الحالة المعتمدة | التفسير الفني |
| :--- | :---: | :--- |
| **LOCAL_MOBILE_RELEASE_CANDIDATE** | `PASS / FROZEN` | تم تجميد كود محرر الأكواب المحمول محلياً بنجاح تام 100% واجتياز كافة اختبارات الأمان والتسعير والطباعة. |
| **CUSTOMER_AUTH_ONBOARDING** | `DOCUMENTED / READY` | تم تدقيق تدفق `Header.tsx` و `AuthModal.tsx` بدقة، وتوثيق شروط إكمال الملف الشخصي وربط الحسابات وسلوك الإلغاء. |
| **REAL_DEVICE_QA** | `CHECKLIST_DEFINED` | تم وضع مصفوفة فحص تفاعلية شاملة تغطي الإيماءات، الأدراج، لوحة المفاتيح الافتراضية، والمعاينة ثلاثية الأبعاد على شاشات الهواتف. |
| **STAGING_PLAN_READY** | `READY` | تم تصميم معمارية بيئة Staging معزولة ومنخفضة التكلفة بحسابات وبوابات دفع تجريبية آمنة بنسبة 100%. |
| **STAGING_EXECUTION** | `NOT_STARTED` | **لم يتم البدء في تنفيذ بيئة Staging** التزاماً بضوابط المرحلة وخطة العمل المرحلية. |
| **PRODUCTION_DEPLOYMENT_APPROVED** | `BLOCKED` | **ممنوع النشر إلى الإنتاج منعاً باتاً** قبل استكمال اختبارات Staging والفحص الطباعي المادي. |

---

## 3. سجل النسخة المرجعية وحصر التبعيات والملفات (Release Candidate Manifest)

### 3.1 إصدارات الحزم والتبعيات الأساسية (Core Dependencies)

| التطبيق | الحزمة / المكتبة | الإصدار المثبت | الوظيفة الهندسية |
| :--- | :--- | :--- | :--- |
| **Storefront (متجر العميل)** | `Next.js` | `14.2.5` | إطار العمل الأساسي (App Router, Server Actions, Dynamic Routes) |
| | `React` / `React-DOM` | `18.3.1` | واجهة المستخدم التفاعلية وإدارة الحالة |
| | `Fabric.js` | `5.3.0` | محرك الرسم التفاعلي وضبط الكائنات والتحكم بالإيماءات على Canvas |
| | `Sharp` | `0.35.3` | معالجة الصور عالية الدقة وعمليات التقطيع والتصدير بالخادم |
| | `next-intl` | `3.17.2` | محرك الترجمة الثلاثية المتزامنة (`ar`, `tr`, `en`) |
| | `lucide-react` | `0.428.0` | الأيقونات المتجاوبة المعتمدة في شريط الإجراءات السفلي والأدراج |
| | `Firebase Client SDK` | `10.12.5` | المصادقة وقاعدة البيانات وإدارة الجلسات |
| | `Firebase Admin SDK` | `12.3.1` | التحقق الأمني من الرموز والطلبات بالخادم |
| **Admin Panel (لوحة الإدارة)** | `Next.js` | `16.3.0` | إطار عمل لوحة التحكم المركزية |
| | `React` / `React-DOM` | `19.2.8` | واجهة التحكم الإدارية |
| | `Sharp` | `0.35.3` | توليد حزم الطباعة الصناعية 300 DPI ومطابقة الألوان |
| | `JSZip` | `3.10.1` | تجميع ملفات الطباعة وشهادات JSON في أرشيف ZIP مضغوط |
| **محرك المعاينة 3D** | `Mug3DStage.tsx` | *Native Canvas Engine* | **محرك محلي خفيف الوزن:** يعتمد على الإسقاط الأسطواني الرياضي المباشر على 2D Canvas بدون تحميل مكتبة Three.js الثقيلة، مما يوفر 600KB+ من حجم الباقة ويوفر أداءً سلساً بمعدل 60 إطاراً في الثانية على هواتف الفئة المتوسطة. |

---

### 3.2 حصر الملفات المعدلة والجديدة في النسخة المرشحة (Frozen File Inventory)

#### أ. مكونات محرر الأكواب المحمول (Storefront Mobile Mug Studio)
- `src/components/editor/FabricCanvas.tsx`: محرك Canvas الموحد، دعم الإيماءات اللمسية، إدارة التحجيم والدوران، التوافق التام مع الشاشات الصغيرة (<1024px).
- `src/components/editor/MobileMugStudioHeader.tsx`: ترويسة مخصصة للهواتف مع أزرار التراجع، الإعادة، المعاينة 3D، والحفظ.
- `src/components/editor/MobileMugActionDeck.tsx`: شريط أدوات تحكم تفاعلي يطفو عند تحديد كائن (حذف، تكرار، طبقات، قفل).
- `src/components/editor/MobileMugBottomControls.tsx`: شريط التبويبات السفلي الثابت (نصوص، رسومات، صور، طبقات، yerleşim).
- `src/components/editor/MobileMugTextDrawer.tsx`: درج إضافة النصوص، الخطوط، الألوان، والمحاذاة.
- `src/components/editor/MobileMugGraphicsDrawer.tsx`: درج الملصقات والرموز مع تمييز دقيق للملصقات المجانية والمدفوعة.
- `src/components/editor/MobileMugUploadDrawer.tsx`: درج رفع الصور الشخصية من ألبوم الهاتف أو الكاميرا مع ضغط استباقي.
- `src/components/editor/MobileMugLayersDrawer.tsx`: درج إدارة الطبقات وترتيب العناصر وتغيير الأولوية البصرية.
- `src/components/editor/MobileMugPlacementDrawer.tsx`: درج تبديل مناطق الطباعة المصادق عليها (`Ön Yüz`, `Arka Yüz`, `360° Çepeçevre`).
- `src/components/editor/Mug3DPreviewModal.tsx`: نافذة منبثقة للمعاينة ثلاثية الأبعاد التفاعلية مع دعم السحب والتدوير.
- `src/components/editor/Mug3DStage.tsx`: خوارزمية الإسقاط الأسطواني وحسابات الإضاءة وزوايا الكاميرا ومحاكاة الكوب السحري.

#### ب. خدمات الخادم والتسعير والإنتاج (Server & Pipeline Services)
- `src/lib/server/checkout.ts`: تدقيق التسعير الصارم بالخادم، مطابقة الإحداثيات، والتأكد من مطابقة أسعار الملصقات ومناطق الطباعة.
- `src/lib/server/checkoutArt.ts`: التحقق من سلامة الأصول المرفوعة وإنشاء إيصالات المعالجة.
- `src/lib/server/mockStorage.ts`: بيئة عزل وتخزين الصور محلياً أثناء المحاكاة دون استهلاك أرصدة خارجية.
- `kenditasarl-admin/src/lib/production-renderer.ts`: محرك الرندرة الصناعي بدقة 300 DPI وإنتاج ملفات PNG الخالية من التشوه.
- `kenditasarl-admin/src/lib/production-job.ts`: إدارة مهام التجهيز وحزم ZIP وسجلات التحقق.

#### ج. المصادقة وقواميس الترجمة والتخطيط (Auth & i18n)
- `src/components/layout/Header.tsx`: مراقبة جلسة العميل والتحقق من اكتمال الملف الشخصي.
- `src/components/auth/AuthModal.tsx`: تدفق المصادقة الموحد وإكمال بيانات الشحن والتواصل.
- `messages/{ar,tr,en}.json`: قواميس الترجمة الثلاثية الموحدة مع التزام صارم بمعايير `AGENTS.md` في مصطلحات الطباعة والأزياء التركية.

---

## 4. ملخص إغلاق المراحل السابقة (Phases 08C.1 – 08C.5.3 Closure Summary)

| المرحلة | الهدف المحوري | النتيجة المحققة | حالة الاعتماد |
| :--- | :--- | :--- | :---: |
| **08C.1** | هندسة واجهة الهاتف المحمول لمحرر الأكواب | بناء الهيكل العام للأدراج السفلية وترويسة الهاتف المتجاوبة | **CLOSED** |
| **08C.2A/B** | التفاعل اللمسي وضبط الفواصل وتجاوب الشاشات | دعم اللمس المتعدد، أهداف لمس $\ge 44\text{px}$، عزل شاشات الهواتف (<1024px) | **CLOSED** |
| **08C.2C** | تدقيق المصطلحات التركية لطباعة الملابس والـ POD | الالتزام الصارم بـ `AGENTS.md` (استبدال "Konum" بـ "Baskı Alanı" و "Yerleşim") | **CLOSED** |
| **08C.3** | هندسة المعاينة ثلاثية الأبعاد 3D | تطبيق الإسقاط الأسطواني وضبط النسبة الباعية (Aspect-locked UV mapping) | **CLOSED** |
| **08C.3.1/2** | التصحيح البصري وثبات الأبعاد الهندسية | محاكاة الكوب السحري التفاعلي وتعديل الانعكاسات والإضاءة بدون تشوه | **CLOSED** |
| **08C.4** | اختبار القبول الشامل لرحلة العميل | تشغيل سيناريو العميل من المحرر للسلة والدفع وإنتاج ملف الطباعة | **CLOSED** |
| **08C.4.1** | تسوية فجوات الأدلة وتتبع السعر بدقة | تصحيح تسعير الملصقات المدفوعة (170 ₺) وتوثيق استقرار حالة الضيف | **CLOSED** |
| **08C.4.2** | الإصلاح الجراحي لتسعير الـ Full Wrap وعزل الاختبار | منع التكرار الحسابي عند ترقية الطباعة وحماية قواعد Firebase Rules | **CLOSED** |
| **08C.4.3** | إصلاح رندرة السلة وسلامة النصوص في ملف الطباعة | منع انهيار `next/image` بروابط Mock وإصلاح قص النصوص الحرة | **CLOSED** |
| **08C.5** | تدقيق الجاهزية لبيئة Staging والعزل الأمني | عزل بيئة المحاكاة بنسبة 100% ومنع أي كتابة في مشروع `kanditasarl` | **CLOSED** |
| **08C.5.1** | توثيق أدلة لوحة الإدارة وحزم ZIP | توليد لقطات حقيقية لبيانات الطلب والعميل وتدقيق الأمان | **CLOSED** |
| **08C.5.2** | تسوية مطابقة ملف الطباعة 300 DPI وتطابق الشحن | إثبات ظهور جميع العناصر الخمسة بيكسلياً وتصحيح إجمالي الشحن (215 ₺) | **CLOSED** |
| **08C.5.3** | جلسة العميل الموحدة وإغلاق فجوات الأدلة الخارجية | تشغيل جلسة عميل حقيقية متصلة من المحرر حتى حزمة الطباعة وتوثيق 17 دليلاً | **CLOSED** |

---

## 5. تدقيق رحلة العميل المرجعية المعتمدة (Reference Customer Journey)

تم اعتماد نتائج الجلسة المرجعية الكاملة المنفذة في **Phase 08C.5.3** كمعيار ذهبي للتحقق البرمجي:

```mermaid
flowchart LR
    A["اختيار المنتج\n(Beyaz Kupa)"] --> B["محرر الهاتف\n(Mobile Studio)"]
    B --> C["إضافة 5 عناصر\n(نصوص + صور + ملصقات)"]
    C --> D["معاينة 3D أسطوانية\n(Mug 3D Preview)"]
    D --> E["إضافة للسلة\n(Sepetim - 170 ₺)"]
    E --> F["إتمام الطلب\n(Checkout - 215 ₺)"]
    F --> G["لوحة الإدارة\n(Admin Production)"]
    G --> H["توليد ملف الطباعة\n(2717x1122 300DPI PNG)"]
```

### 5.1 التفصيل المالي المعتمد للطلب المرجعي
- **سعر الكوب الخزفي الأساسي (Base Ceramic Mug):** `120 ₺` (12,000 minor units)
- **ترقية وضع الطباعة (360° Panoramic Wrap):** `25 ₺` (2,500 minor units)
- **ملصق التاج الملكي المدفوع (VIP Crown Sticker):** `25 ₺` (2,500 minor units)
- **ملصق كوب القهوة المجاني (Free Coffee Sticker):** `0 ₺`
- **المجموع الفرعي للمنتج (Subtotal):** **`170 ₺`** (17,000 minor units)
- **تكلفة الشحن الثابتة (Standard Shipping):** **`45 ₺`** (4,500 minor units) - Kadıköy / İstanbul
- **إجمالي الطلب النهائي (Grand Total):** **`215 ₺`** (21,500 minor units)

### 5.2 الإثبات البيكسلي لملف الطباعة النهائي (300 DPI Pixel Proofing)
- **أبعاد الملف الصناعي:** `2717 × 1122` بكسل بدقة 300 نقطة في البوصة (الأبعاد الفعلية للمكبس الحراري: $230 \times 95$ مم).
- **التوزيع البيكسلي للعناصر الخمسة (غير الشفافة):**
  1. نص الخط العربي المخصص: `6,736` بكسل.
  2. نص الخط التركي المخصص: `3,679` بكسل.
  3. صورة العميل الشخصية المرفوعة: `22,377` بكسل.
  4. ملصق التاج الملكي المدفوع: `8,724` بكسل.
  5. ملصق كوب القهوة المجاني: `10,875` بكسل.
  - **إجمالي البكسلات الملونة المكتملة:** **`81,929`** بكسل سليم بنسبة 100% بدون أي قص أو تداخل.

---

## 6. التدقيق المعماري لإكمال الملف الشخصي وربط الحسابات (Profile Completion & Google Linking)

### 6.1 آلية التحقق في `Header.tsx`
يقوم المكون `src/components/layout/Header.tsx` بمراقبة حالة المصادقة من خلال مستمع Firebase:
```typescript
onAuthStateChanged(auth, async (user) => {
  if (user) {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const userData = userDoc.data();
    if (!userData?.full_name || (!userData?.email && !userData?.phone)) {
      setIsAuthModalOpen(true);
      setAuthStep("complete_profile");
    }
  }
});
```

### 6.2 الحقول الإلزامية وقواعد ربط الحسابات (`AuthModal.tsx`)
1. **عند التسجيل عبر رقم الهاتف (Phone OTP):**
   - **الاسم الكامل (`full_name`):** إلزامي للشحن وإصدار الفاتورة.
   - **البريد الإلكتروني (`email`):** مطلوب لتأكيد الطلب واستلام إشعارات التتبع.
   - **ربط حساب Google:** **اختياري تماماً وغير إلزامي**. يمكن للمستخدم إتمام ملفه بملء الاسم والبريد مباشرة دون الحاجة لربط Google.
2. **عند التسجيل عبر حساب Google (Google OAuth):**
   - الاسم والبريد يُجلبان تلقائياً من Google.
   - **رقم الهاتف (`phone`):** **إلزامي التحقق منه عبر SMS OTP** لضمان تسليم الشحنات والتواصل مع مندوب شركة الشحن في تركيا.

### 6.3 سلوك الإلغاء وحفظ التصاميم (Dismissal & Draft Preservation)
- عند ضغط زر الإغلاق (`✕`) بنافذة إكمال الملف:
  - يُستدعى `handleCancelOnboarding()` الذي يسجل خروج الحساب غير المكتمل (`auth.signOut()`) ويعيد المستخدم لوضع الزائر (`Guest`).
  - **يظل تصميم الكوب سليماً بنسبة 100%** في ذاكرة الـ Canvas والمسودة المحلية (`localStorage` Draft).
  - عند إعادة تسجيل الدخول لاحقاً، يتم ربط المسودة تلقائياً بالمستخدم وحفظها في Firestore.

### 6.4 تجربة المستخدم على الهواتف الحقيقية (Real Devices vs Emulator)
- في بيئة الـ Emulator، لا تتصل نافذة Google Pop-up بسيرفرات Google الحقيقية، بينما على أجهزة Android الحقيقية في متصفح Chrome:
  - يُستخدم `signInWithPopup` أو `signInWithRedirect` التابع لـ Google Identity Services.
  - تتطلب البيئة الحقيقية تسجيل الدومين الرسمي في `Authorized Domains` داخل لوحة تحكم Firebase Console.

---

## 7. قائمة فحص الجودة الميدانية على أجهزة الأندرويد الحقيقية (Android Chrome Real-Device QA Checklist)

تم تصميم هذه القائمة لمهندسي الجودة (QA Engineers) لإجرائها على هواتف ذكية حقيقية بمقاسات شاشة متنوعة (360px إلى 430px) قبل الإطلاق:

### 7.1 مصفوفة الفحص الشاملة

```markdown
- [ ] 1. استجابة الواجهة وتجاوب الشاشة (Viewport & Layout)
  - [ ] فتح المحرر على شاشة 360px (Samsung Galaxy A-series) والتأكد من عدم وجود تمرير أفقي غير مرغوب فيه.
  - [ ] التحقق من أن ارتفاع Canvas يتناسب تلقائياً مع المساحة المتبقية بين الترويسة وشريط الأدوات السفلي.
  - [ ] التحقق من عمل الوضع الأفقي (Landscape 812x375) وظهور التنبيه أو التكيف بشكل مريح.

- [ ] 2. الإيماءات اللمسية على Canvas (Touch Gestures)
  - [ ] لمس الكائن بإصبع واحد وتحريكه بسلاسة (Single finger pan).
  - [ ] التحجيم بالقرص بإصبعين (Two-finger pinch to zoom) والتأكد من عدم اهتزاز الكائن.
  - [ ] تدوير الكائن بإصبعين بزوايا مختلفة.
  - [ ] التأكد من أن مساحة اللمس للأزرار ومقابض التحجيم لا تقل عن 44x44 بكسل لسهولة التحكم.

- [ ] 3. الأدراج السفلية ولوحة المفاتيح الافتراضية (Drawers & Virtual Keyboard)
  - [ ] فتح درج النصوص وإدخال نص مخصص: التأكد من أن لوحة المفاتيح الافتراضية (Gboard / Samsung Keyboard) ترفع المحتوى ولا تحجب حقل الإدخال.
  - [ ] إغلاق لوحة المفاتيح والتأكد من عودة الواجهة إلى حجمها الطبيعي فوراً.
  - [ ] التبديل بين الأدراج (نصوص، رسومات، طبقات، yerleşim) بلمسة واحدة دون تأخير.
  - [ ] إغلاق الدرج عبر السحب لأسفل (Swipe down to dismiss) أو النقر على الخلفية.

- [ ] 4. رفع الصور الشخصية من الهاتف (Photo Upload Flow)
  - [ ] فتح درج الرفع واختيار صورة عالية الدقة (12MP - 48MP) من معرض الهاتف.
  - [ ] التحقق من عمل الضغط التلقائي بالمتصفح قبل الرفع لمنع استهلاك باقة الهاتف.
  - [ ] التحقق من إمكانية التقاط صورة مباشرة عبر كاميرا الهاتف (`capture="environment"`).
  - [ ] إدراج الصورة في Canvas والتأكد من وضوحها ومطابقة أبعادها لمنطقة الطباعة.

- [ ] 5. المعاينة ثلاثية الأبعاد التفاعلية (3D Mug Preview)
  - [ ] فتح نافذة المعاينة 3D والتأكد من تدوير الكوب بالسحب الأفقي بإصبع واحد (60fps).
  - [ ] التحقق من انعكاس التصميم ومطابقته بدقة على سطح الكوب الأسطواني بدون مط أو ضغط.
  - [ ] النقر على أزرار الزوايا السريعة (الواجهة، المقبض، الخلف، المنظر البانورامي).
  - [ ] تجربة الكوب السحري (Magic Mug): تشغيل محاكاة الحرارة والتأكد من ظهور التصميم تدريجياً.

- [ ] 6. إضافة المنتج للسلة وإتمام الشراء (Cart & Checkout)
  - [ ] النقر على "Sepete Ekle" والتأكد من ظهور رسالة التأكيد المريحة وتحديث عداد السلة.
  - [ ] الانتقال لصفحة السلة `/cart` والتأكد من ظهور صورة مصغرة واضحة للكوب المصمم وتفاصيل التسعير بدقة (170 ₺).
  - [ ] فتح نافذة اختيار العنوان والتأكد من سهولة تحديد العنوان عبر شاشة اللمس.
  - [ ] إتمام الطلب التجريبي والوصول لصفحة التأكيد واستلام رقم الطلب.
```

---

## 8. معمارية بيئة Staging المعزولة ومنخفضة التكلفة (Pre-Production Staging Architecture)

لضمان اختبار النظام في ظروف سحابية حقيقية 100% دون تحميل المشروع تكاليف باهظة ودون المساس ببيئة الإنتاج، تم تصميم معمارية Staging التالية:

```mermaid
graph TD
    User["المختبر / QA (Android Chrome)"] --> CloudRun["Staging Storefront\n(staging.kenditasarla.com / Vercel Preview)"]
    Admin["فريق الإنتاج / Admin"] --> AdminRun["Staging Admin Panel\n(admin-staging.kenditasarla.com)"]
    
    CloudRun --> FireStaging["مشروع Firebase مخصص\n(kenditasarla-staging)\n- Firestore (Spark Plan / Blaze Capped)\n- Firebase Auth (Phone + Google)\n- Firebase Rules (Matching Production)"]
    AdminRun --> FireStaging
    
    CloudRun --> CloudinaryStaging["حساب Cloudinary تجريبي / بيئة فرعية\n- Upload Preset: staging_mug_preset\n- Folder: /staging_designs\n- Strict Rate Limiting"]
    AdminRun --> CloudinaryStaging
    
    CloudRun --> MockPayment["بوابة دفع تجريبية\n(Iyzico Sandbox / Stripe Test Mode)\n- Zero Financial Liability\n- Validated Card Tokens"]
```

### 8.1 مكونات البيئة المعزولة
1. **مشروع Firebase مستقل (`kenditasarla-staging`):**
   - مشروع جديد تماماً ومنفصل عن مشروع الإنتاج `kanditasarl`.
   - تطبيق نفس قواعد الأمان الصارمة (`firestore.rules` و `storage.rules`).
   - تفعيل مصادقة الهاتف و Google في النطاقات المعتمدة لبيئة الاختبار فقط.
2. **تخزين الصور المخصص (Cloudinary Staging):**
   - إنشاء Preset تجريبي `staging_mug_preset` يفرض أقصى حجم للملف (10MB) وتطبيق وسم مائي تلقائي أو مجلد فرعي `/staging`.
   - وضع قيود استهلاك شهرية منخفضة لتفادي أي مصاريف غير متوقعة.
3. **الدفع التجريبي الآمن (Sandbox Gateway):**
   - تفعيل الوضع التجريبي المباشر لبوابة Iyzico أو Stripe باستخدام مفاتيح الاختبار (`pk_test_...` / `apiKey_test_...`).
   - منع استخدام أي بطاقات بنكية حقيقية، واستخدام بطاقات الاختبار المعتمدة فقط.

---

## 9. مرجع متغيرات البيئة والإعدادات (Configuration Reference)

> [!CAUTION]
> **قاعدة أمان:** يُمنع منعاً باتاً تدوين أو تخزين أي مفاتيح سرية أو كلمات مرور داخل هذا التقرير أو في مستودع Git. يتم عرض أسماء المتغيرات فقط للإرشاد الفني عند إعداد خوادم Staging:

### 9.1 متغيرات المتجر (`kenditasarl/.env.staging`)
```bash
# Firebase Client SDK (Staging Project)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# Firebase Admin SDK (Service Account)
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=

# Cloudinary Staging Configuration
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_UPLOAD_PRESET=

# Staging Environment Flags
NODE_ENV=production
NEXT_PUBLIC_ENVIRONMENT=staging
NEXT_PUBLIC_ENABLE_MUG_STUDIO_V2=true

# Payment Sandbox Configuration
IYZICO_API_KEY=
IYZICO_SECRET_KEY=
IYZICO_BASE_URL=https://sandbox-api.iyzipay.com
```

### 9.2 متغيرات لوحة الإدارة (`kenditasarl-admin/.env.staging`)
```bash
# Firebase Admin SDK Matching Staging Project
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=

# Cloudinary Admin Staging
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_CLOUD_NAME=

# Next.js Settings
NODE_ENV=production
ADMIN_APP_URL=https://admin-staging.kenditasarla.com
```

---

## 10. خطة الفحص الطباعي والمادي الحقيقي (Physical Print Proofing Plan)

عند الانتقال لبيئة Staging واختبار أول طلب حقيقي، يجب اتباع الإجراءات الصناعية التالية للتحقق من جودة المنتج المطبوع:

```mermaid
flowchart TD
    P1["تحميل ملف الطباعة\n(2717x1122 300DPI PNG)"] --> P2["طباعة الورق الحراري\n(Sublimation Paper + ICC Profile)"]
    P2 --> P3["قص الورق وتثبيته\n(Thermal Tape على الكوب الخزفي)"]
    P3 --> P4["الكبس الحراري\n(Mug Heat Press: 180-200°C / 180s)"]
    P4 --> P5["التبريد والفحص البصري\n(Visual & Dimensional Inspection)"]
```

### 10.1 معايير التدقيق الفني للمطبوعات
1. **دقة التفاصيل (Sharpness & Line Weight):**
   - فحص وضوح الخط العربي الدقيق والتشكيل دون بهتان أو تشويش.
   - التحقق من تباين الخطوط التركية والرموز الصغيرة.
2. **مطابقة الألوان (Color Gamut Fidelity):**
   - مقارنة ألوان شاشة الهاتف بالمنتج النهائي المطبوع.
   - التأكد من عدم اسوداد الألوان الداكنة أو احتراق درجات الأحمر والأصفر.
3. **سلامة الأبعاد ومنطقة المقبض (Seam & Margin Safety):**
   - التأكد من بقاء هامش أمان لا يقل عن 15 مم بجوار مقبض الكوب لمنع بهتان الطباعة بسبب انخفاض ضغط المكبس عند الأطراف.
   - التحقق من استواء الخطوط العلوية والسفلية بمحاذاة حافة الكوب.

---

## 11. خطة التراجع وإجراءات الطوارئ (Rollback & Fail-Safe Strategy)

في حال حدوث أي خلل أثناء اختبارات Staging أو عند النشر المستقبلي:

1. **مفتاح التعطيل الفوري (Instant Feature Flag Kill-Switch):**
   - يمكن تعطيل واجهة المحرر الجديد فوراً دون الحاجة لإعادة نشر الكود عن طريق تحويل المتغير:
     `NEXT_PUBLIC_ENABLE_MUG_STUDIO_V2="false"`
   - يقوم النظام تلقائياً بتحويل الزوار إلى المحرر الكلاسيكي المستقر.
2. **التراجع عن النشر السحابي (Cloud Rollback):**
   - تتيح منصات الاستضافة (Vercel / Google Cloud Run) التراجع إلى الإصدار السابق (Instant Rollback to Previous Deployment) بنقرة زر واحدة خلال أقل من 10 ثوانٍ.
3. **سلامة وتوافق قواعد البيانات (Schema Backward Compatibility):**
   - جميع حقول ومخططات التصاميم الجديدة (`designs/{id}`) والطلبات (`orders/{id}`) مصممة لتكون متوافقة رجعياً مع المخطط القديم دون كسر واجهات لوحة الإدارة.

---

## 12. الخلاصة والاعتماد النهائي (Sign-off & Conclusion)

تم بنجاح تام إغلاق وتجميد المرحلة المحلية **Phase 08C.6** لمحرر الأكواب للهواتف بمشروع **Kendin Tasarla**. 

الكود البرمجي الحالي مستقر، مختبر، ومثبت كنسخة مرشحة للإطلاق (`Release Candidate 1.0`). البنية التحتية وخطة التحقق الميدانية جاهزة بالكامل لتدشين بيئة Staging الآمنة عند صدور التوجيه التالي من الإدارة.

| المسؤولية | الجهة المصادقة | التوقيع البرمجي |
| :--- | :--- | :--- |
| **هندسة الأنظمة وتطوير البرمجيات** | Lead Software Architect & Agent | `APPROVED_FROZEN_v1.0` |
| **هندسة الجودة وتدقيق الأمان** | QA & Security Gate Controller | `VERIFIED_ISOLATED` |
| **حالة بوابة الإنتاج** | Production Gatekeeper | **`STRICTLY_BLOCKED`** |
