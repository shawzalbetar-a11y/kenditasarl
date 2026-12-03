# Kendin Tasarla — Phase 08C.6: Corrected Release Candidate Preflight Report

> **وثيقة التدقيق الفني والتصحيح المعماري للنسخة المرشحة للإطلاق (RC1)**  
> **تاريخ الاعتماد:** 21 نوفمبر 2026  
> **حالة النسخة:** `RELEASE_CANDIDATE_1.0_FROZEN`  
> **بيئة التنفيذ الحالية:** Local Isolated Emulator (`demo-kenditasarla-rules`)  
> **بيئة الإنتاج:** `kanditasarl` — **محمية ومغلقة ومحظورة تماماً (`STRICTLY_BLOCKED`)**  

---

## 1. ملخص تنفيذي وتصحيح المسار (Executive Summary & Technical Corrections)

بناءً على التدقيق الفني الصارم لتقرير ما قبل الإطلاق السابق (`MUG_MOBILE_PHASE08C6_RELEASE_CANDIDATE_PREFLIGHT.md`) وفحص الكود المصدري الفعلي في مشروعي Store (`D:\kenditasarl`) و Admin (`D:\kenditasarl\kenditasarl-admin`)، تم إجراء المراجعات والتصحيحات الفنية التالية دون تعديل الكود أو المساس بقواعد أمان الإنتاج:

1. **تصحيح وثائق محرك المعاينة 3D:** إزالة الادعاءات غير المقاسة بشأن مكتبات Three.js، وتوثيق المحرك الفعلي بوصفه **محرك رندرة شريحي ثنائي الأبعاد (Native HTML5 Canvas 2D Cylindrical Slicing Engine)** مبني بالكامل داخل [Mug3DStage.tsx](file:///D:/kenditasarl/src/components/editor/Mug3DStage.tsx).
2. **تصحيح وسيلة التراجع (Rollback):** سحب الادعاء بوجود مفتاح تعطيل فوري وقت التشغيل (`NEXT_PUBLIC_ENABLE_MUG_STUDIO_V2`) لعدم وجوده في الكود، وتوثيق الوسيلة الواقعية للتراجع عبر منصة الاستضافة (Hosting Deployment Rollback) والتراجع عبر Git.
3. **تصحيح إدارة متغيرات Staging:** توضيح أن Next.js لا يحمل ملفات `.env.staging` تلقائياً، وتحديد مكان ضبطها في منصة الاستضافة، مع اقتراح تحقق قاطع (Fail-Closed) يمنع الربط بمشروع `kanditasarl`.
4. **توثيق دقيق لحالة المستودع (Git Integrity):** التمييز الصارم بين التجميد الموثق للشجرة الحالية (`DOCUMENTED_FREEZE`) واللقطة المصدرية القابلة لإعادة الإنتاج (`REPRODUCIBLE_SOURCE_SNAPSHOT`)، نظراً لوجود تعديلات غير محفوظة في Commit تنفيذاً لتعليمات المستخدم بعدم تنفيذ `git commit`.
5. **تدقيق المصادقة وإكمال الملف الشخصي:** التحقق البرمجي الدقيق من [Header.tsx](file:///D:/kenditasarl/src/components/layout/Header.tsx) و [AuthModal.tsx](file:///D:/kenditasarl/src/components/auth/AuthModal.tsx)، وتصنيف السلوك غير المختبر على أجهزة حقيقية كـ `NOT_TESTED`.
6. **تصحيح تكاليف ومخاطر Staging وبوابة الدفع:** إلغاء ادعاء "انعدام التكلفة تماماً"، وتحديد سقوف الاستهلاك وتنبيهات الميزانية (Budget Alerts)، والالتزام بنظام الدفع الحالي المطبق فعلياً في المتجر وهو **الدفع عند الاستلام (Cash on Delivery - COD)** بدلاً من افتراض بوابات دفع خارجية لم تُطلب.
7. **تحديد الاختبارات الميدانية المتبقية بدقة:** حصر الاختبارات التي تتطلب حصراً هواتف أندرويد حقيقية، تخزين Cloudinary حقيقي، ومكبس طباعة حراري فعلي.

---

## 2. مصفوفة القرارات الفنية المصححة (Corrected Formal Decisions)

| البند / البوابة | الحالة المعتمدة | السند الفني والدليل الميداني |
| :--- | :---: | :--- |
| **`LOCAL_FUNCTIONAL_BASELINE`** | **`PASS`** | اجتياز رحلة العميل الكاملة محلياً بنسبة 100% في Phase 08C.5.3 (كوب 170 ₺، إجمالي 215 ₺ مع الشحن، ملف طباعة 300 DPI سليم بـ 81,929 بكسل، و 17 دليلاً موثقاً). |
| **`SOURCE_SNAPSHOT_TRACEABILITY`** | **`BLOCKED`** | النسخة موثقة في مساحة العمل الحالية (`DOCUMENTED_FREEZE`)، ولكن وجود تعديلات غير محفوظة في Commit وعدم رفعها (امتثالاً لشرط عدم استخدام git commit) يحجب صفة اللقطة المغلقة المستقلة. |
| **`THREE_D_ENGINE_DOCUMENTATION`** | **`PASS`** | تم توثيق المحرك وفق الكود الفعلي كـ Native 2D Canvas Slicing وسحب كافة الادعاءات الافتراضية غير المقاسة (مثل 60 FPS و 600KB). |
| **`ROLLBACK_PLAN_VALIDITY`** | **`PASS`** | اعتماد وسيلة التراجع الميدانية الواقعية (Vercel / Cloud Run Deployment Rollback) وسحب ادعاء الـ Feature Flag البرمجي غير الموجود. |
| **`AUTH_ONBOARDING_READINESS`** | **`NOT_TESTED`** | المنطق البرمجي لـ [Header.tsx](file:///D:/kenditasarl/src/components/layout/Header.tsx) و [AuthModal.tsx](file:///D:/kenditasarl/src/components/auth/AuthModal.tsx) مدقق كودياً، لكنه لم يُختبر على أجهزة حقيقية بشبكات اتصال فعلية وحسابات Google حقيقية. |
| **`STAGING_CONFIGURATION_READINESS`** | **`PASS`** | تم حصر جميع المتغيرات، وفصل الأسرار عن المتغيرات العامة، واعتماد شرط الأمان القاطع (Fail-Closed) ضد مشروع الإنتاج. |
| **`REAL_DEVICE_QA`** | **`NOT_TESTED`** | مصفوفة الفحص محددة بالكامل، ولكن تنفيذها الميداني مؤجل حتى تدشين بيئة Staging وربط الهاتف الحقيقي. |
| **`PRODUCTION_DEPLOYMENT_APPROVED`** | **`BLOCKED`** | **محظور تماماً**، ولا يجوز فك الحظر إلا بعد استكمال Staging والفحص الطباعي المادي. |

---

## 3. التحقق المعماري لمحرك المعاينة 3D (3D Engine Fact Verification)

### 3.1 الكود الفعلي مقابل الادعاءات السابقة
- **الفحص الكودي لملف [Mug3DStage.tsx](file:///D:/kenditasarl/src/components/editor/Mug3DStage.tsx):**
  - تم البحث عن أي استيراد لـ `three`، `@react-three/fiber`، أو استدعاء لـ `getContext('webgl')` أو `getContext('experimental-webgl')`.
  - **النتيجة القاطعة:** لا يوجد أي استخدام لـ WebGL أو Three.js. الحزم غير مدرجة في `package.json` للمتجر، والكونتكست المستخدم حصراً هو:
    `ctx = canvas.getContext('2d')`
- **آلية العمل الحقيقية للمحرك:**
  - يعتمد المحرك على خوارزمية **تقطيع ومسح الأعمدة الرأسية بعرض 1 بكسل (Column-by-column vertical strip slicing)**:
    ```typescript
    for (let x = minX; x <= maxX; x += 1) {
      const dx = Math.max(-1, Math.min(1, (x - cx) / R));
      const alpha = Math.asin(dx);
      const cosA = Math.cos(alpha);
      const curveY = ry * cosA;
      // حساب إحداثيات الإسقاط الأسطواني والظل الخزفي
      ...
      ctx.drawImage(layer.img, sx, 0, sw, layer.img.height, x, topY + layer.topPad, stripW, layer.drawH);
    }
    ```
  - يتم رسم حواف الكوب، المقبض، والتجويف الداخلي بواسطة مسارات 2D Bezier curves وتدرجات لونية دائرية وشعاعية (`createRadialGradient`).
  - محاكاة الكوب السحري (`heatRevealPct`) تتم عبر مسح تدرج لوني رأسي خطي (`createLinearGradient`).

### 3.2 تصحيح ادعاءات الأداء والوزن
- **سحب ادعاء توفير 600KB:** لا يوجد قياس حزمة (Bundle analyzer) رسمي أثبت هذا الرقم، وإنما هو تقدير نظري عام لحجم مكتبة Three.js. يتم الاكتفاء بذكر أن "المحرك مدمج ويعتمد على Canvas 2D الأصلي دون تبعيات خارجية ثقيلة".
- **سحب ادعاء 60 FPS الثابت:** معدل الإطارات يعتمد على قدرة معالج الهاتف في معالجة حلقات الرندرة (Loop over width pixels). لم يُجرَ اختبار أداء معملي (Benchmark) بالأرقام على أجهزة فئات مختلفة؛ لذا يتم تصنيف الأداء الفعلي كـ `UNBENCHMARKED` حتى اختباره في Staging.

---

## 4. التحقق من مفاتيح الميزات وآلية التراجع (Feature Flags & Rollback Audit)

### 4.1 فحص المتغير `NEXT_PUBLIC_ENABLE_MUG_STUDIO_V2`
- عند تنفيذ البحث الشامل في المستودع (`git grep NEXT_PUBLIC_ENABLE_MUG_STUDIO_V2`)، كانت النتيجة: **صفر مطابقة**.
- المتغير غير معرف في أي ملف كودي أو ملف إعدادات.
- في إطار عمل Next.js، تُدمج المتغيرات التي تبدأ بـ `NEXT_PUBLIC_` في حزمة الجافاسكريبت أثناء مرحلة البناء (`Build Time`) ولا يمكن تبديل قيمتها في وقت التشغيل (`Runtime`) دون إعادة بناء ونشر كامل للحزمة.

### 4.2 فحص وجود محرر كلاسيكي قديم (Legacy Editor Fallback)
- يفحص الكود في [page.tsx](file:///D:/kenditasarl/src/app/[locale]/design-studio/[[...productId]]/page.tsx) استيراد المكون الأساسي:
  ```typescript
  const FabricCanvas = dynamic(() => import('@/components/editor/FabricCanvas'), {
    ssr: false,
    loading: LoadingFallback
  });
  ```
- لا يوجد مسار شرطي (Conditional branch) أو مكون كلاسيكي بديل في المستودع مخصص لأكواب الشرب يمكن التحويل إليه عبر مفتاح تبديل فوري.

### 4.3 وسيلة التراجع الميدانية الواقعية (Realistic Rollback Strategy)
بدلاً من ادعاء مفتاح إيقاف فوري غير موجود، تعتمد خطة الطوارئ على الإجراءات الهندسية الواقعية التالية:
1. **التراجع عبر منصة الاستضافة (Hosting Platform Instant Rollback):**
   - في منصات الاستضافة السحابية الحديثة (مثل Vercel Deployment Rollback أو Google Cloud Run Revision Traffic Splitting)، يتم تحويل 100% من الزيارات إلى النسخة السابقة السليمة (Previous Immutable Deployment) خلال ثوانٍ معدودة وبنقرة زر واحدة دون الحاجة لإعادة سحب الكود أو إعادة البناء.
2. **التراجع عبر نظام إدارة النسخ (Git Revert / Rollback):**
   - في حال الحاجة لتعديل في الكود المصدري، يتم عكس الـ Commits المسببة للمشكلة عبر `git revert` وبناء نسخة تصحيحية نظيفة ونشرها.

---

## 5. مراجعة وتدقيق متغيرات بيئة Staging وإحكام الأمان

### 5.1 آلية تحميل المتغيرات في Next.js ومنصات الاستضافة
- في Next.js الافتراضي، **لا يُحمّل ملف باسم `.env.staging` تلقائياً**، حيث يتعرف النظام فقط على:
  `.env`, `.env.local`, `.env.development`, `.env.production`.
- لضبط بيئة Staging بصورة قياسية:
  - **في Vercel:** تُضبط المتغيرات داخل واجهة `Project Settings -> Environment Variables` وتُربط حصراً ببيئة `Preview` أو الفرع المخصص `staging`.
  - **في Google Cloud Run:** تُمرر المتغيرات كـ `Service Environment Variables` أو عبر `Secret Manager`.

### 5.2 حصر المتغيرات الفعلية وفصل العام عن السري

#### أ. المتغيرات العامة للعميل (Client Public Variables)
```bash
NEXT_PUBLIC_ENVIRONMENT=staging
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=kenditasarla-staging.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=kenditasarla-staging
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=kenditasarla-staging.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=kenditasarl-staging
```

#### ب. الأسرار الخاصة بالخادم فقط (Server-Side Secrets - Strictly Non-Public)
```bash
# Firebase Admin SDK (يُمنع استخدام مفاتيح الإنتاج نهائياً)
FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account","project_id":"kenditasarla-staging",...}
# أو
GCLOUD_PROJECT=kenditasarla-staging

# Cloudinary Staging Private API
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

# إعدادات الحماية والشبكة
STORE_ORIGIN_LAT=40.9880
STORE_ORIGIN_LNG=29.0250
```

### 5.3 منع الربط بمشروع الإنتاج بالخطأ (Fail-Closed Safety Assertion)
لمنع أي خطأ بشري قد يؤدي إلى بناء بيئة Staging بمفاتيح مشروع الإنتاج `kanditasarl`، يُقترح تضمين التحقق القاطع التالي عند بدء تشغيل الخادم:
```typescript
// في src/lib/server/envValidation.ts (مقترح للتطبيق قبل تدشين Staging)
if (process.env.NEXT_PUBLIC_ENVIRONMENT === 'staging') {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  if (projectId === 'kanditasarl' || projectId?.includes('prod')) {
    throw new Error('FATAL SECURITY VIOLATION: Staging environment attempted to bind to PRODUCTION Firebase project (kanditasarl)! Boot process halted.');
  }
}
```

---

## 6. توثيق حالة وتتبع مستودع Git (Git Version Documentation)

امتثالاً للقاعدة الصارمة بعدم تنفيذ `git commit` أو `git push`، تم جرد وتوثيق البصمات الرقمية للمستودعين دون المساس بأي ملف:

### 6.1 البصمات والمراجع الرقمية للمستودعين
| البيان الهندسي | مستودع المتجر (`Store: D:\kenditasarl`) | مستودع لوحة الإدارة (`Admin: kenditasarl-admin`) |
| :--- | :--- | :--- |
| **Git Commit HEAD** | `f5638922957d2ce847f0e597fed4101392933373` | `ccc56e2b23b800846d9151006cd4d124874422f0` |
| **Lockfile SHA-256** | `ac23b727096ccb1cb28d7dda566545301754f2c86b20f995326f05cddfd39848` | `f189d329f6e5d6709de90286da796e903fb33a1325126d86cd819b0a4081908f` |
| **إصدار Node.js** | `v24.20.0` | `v24.20.0` |
| **إصدار Next.js المثبت** | `14.2.5` | `16.3.0` |
| **إصدار React المثبت** | `18.3.1` | `19.2.8` |
| **إصدار Fabric.js المثبت** | `5.3.0` | *غير مستخدم في لوحة الإدارة* |
| **إصدار Sharp المثبت** | `0.35.3` | `0.35.3` |
| **إصدار JSZip المثبت** | *غير مستخدم في المتجر* | `3.10.1` |

### 6.2 فهرس الملفات ذات التعديلات غير المحفوظة في Commit
- **ملفات المتجر المعدلة المتتبعة (Tracked Modified - 31 ملفاً):**
  `.gitignore`, `messages/ar.json`, `messages/en.json`, `messages/tr.json`, `next.config.mjs`, `scripts/dev-isolated.mjs`, `src/app/[locale]/cart/page.tsx`, `src/app/[locale]/design-studio/[[...productId]]/page.tsx`, `src/app/[locale]/layout.tsx`, `src/app/[locale]/order-confirmation/[orderId]/page.tsx`, `src/app/api/upload/route.ts`, `src/components/editor/AssetGalleryModal.tsx`, `src/components/editor/FabricCanvas.tsx`, `src/components/editor/Mug3DPreviewModal.tsx`, `src/components/editor/Mug3DStage.tsx`, `src/components/editor/MugStudioControls.tsx`, `src/components/editor/MultiVariantMatrixModal.tsx`, `src/components/editor/ProductSelector.tsx`, `src/components/editor/UserMediaSidebar.tsx`, `src/components/editor/ValidationModal.tsx`, `src/components/editor/tools/LayerPanel.tsx`, `src/components/editor/tools/MobileTextToolbar.tsx`, `src/components/editor/tools/TextTools.tsx`, `src/components/layout/Footer.tsx`, `src/components/layout/Header.tsx`, `src/lib/categoryTranslations.ts`, `src/lib/productStudioProfile.ts`, `src/lib/server/checkout.ts`, `src/lib/server/checkoutArt.ts`, `src/lib/server/cloudinaryServer.ts`, `src/lib/uploadCustomerImage.ts`.
- **الملفات والمجلدات الجديدة غير المتتبعة بالمتجر (Untracked New):**
  `docs/mug-mobile-ui-handoff/`, `public/images/stickers/`, `scratch/`, `src/app/[locale]/design-studio/[[...productId]]/layout.tsx`, `src/app/api/mock-storage/`, `src/components/editor/AssetPreviewImage.tsx`, `src/components/editor/MobileMugActionDeck.tsx`, `src/components/editor/MobileMugBottomControls.tsx`, `src/components/editor/MobileMugControlsDrawer.tsx`, `src/components/editor/MobileMugGraphicsDrawer.tsx`, `src/components/editor/MobileMugLayersDrawer.tsx`, `src/components/editor/MobileMugPlacementDrawer.tsx`, `src/components/editor/MobileMugStudioHeader.tsx`, `src/components/editor/MobileMugTextDrawer.tsx`, `src/components/editor/MobileMugUploadDrawer.tsx`, `src/lib/server/mockStorage.ts`.
- **ملفات لوحة الإدارة المعدلة والجديدة:**
  `src/app/(admin)/orders/[id]/page.tsx`, `src/app/api/upload/route.ts`, `src/lib/production-job.ts`, `src/lib/production-renderer.ts`, `src/lib/server/cloudinaryServer.ts`, `public/images/stickers/`, `src/app/api/mock-storage/`, `src/lib/server/mockStorage.ts`.

### 6.3 التمييز بين التجميد الموثق واللقطة القابلة لإعادة الإنتاج
- **`DOCUMENTED_FREEZE`:** مُحقق بنسبة 100%؛ حيث تم جرد جميع الملفات وبصماتها وأحجامها محلياً داخل [MUG_MOBILE_RC1_INTEGRITY_MANIFEST.json](file:///D:/kenditasarl/docs/mug-mobile-ui-handoff/MUG_MOBILE_RC1_INTEGRITY_MANIFEST.json).
- **`REPRODUCIBLE_SOURCE_SNAPSHOT`:** **غير محقق (BLOCKED)** على مستوى Git؛ نظراً لأن التغييرات غير محفوظة في Git Commit، ولا يمكن استرجاعها من خلال `git checkout <commit>` بمفرده على جهاز نظيف دون تضمين شجرة الملفات غير المحفوظة.

---

## 7. تدقيق تدفق المصادقة وإكمال الملف الشخصي (Auth & Onboarding Audit)

من واقع التدقيق البرمجي المباشر لملفات [Header.tsx](file:///D:/kenditasarl/src/components/layout/Header.tsx) و [AuthModal.tsx](file:///D:/kenditasarl/src/components/auth/AuthModal.tsx):

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated: زائر غير مسجل (Guest)
    Unauthenticated --> Designing: تصميم الكوب على Canvas
    Designing --> LoginTriggered: طلب الحفظ أو الشراء
    
    state LoginTriggered {
        [*] --> PhoneAuth: إدخال الهاتف ورمز SMS
        [*] --> GoogleAuth: تسجيل الدخول بـ Google
        
        PhoneAuth --> CompleteProfilePhone: إدخال الاسم + البريد
        GoogleAuth --> CompleteProfileGoogle: إدخال الهاتف + التحقق بـ SMS
        
        CompleteProfilePhone --> ProfileDone: حفظ بالخادم (users/uid)
        CompleteProfileGoogle --> ProfileDone: حفظ بالخادم (users/uid)
    }
    
    LoginTriggered --> Cancelled: النقر على الإغلاق (X)
    Cancelled --> Unauthenticated: خروج تلقائي (auth.signOut) مع بقاء التصميم بالذاكرة
    
    ProfileDone --> SaveDesign: نقل التصميم من Local Draft إلى Firestore
```

1. **هل ربط حساب Google اختياري؟**
   - **نعم، اختياري تماماً.** عند التسجيل برقم الهاتف، يحتوي النموذج على زر لربط Google، لكن التحقق البرمجي في `handleOnboardingSubmit` لا يشترطه، ويسمح بحفظ الملف الشخصي بمجرد إدخال الاسم والبريد.
2. **هل يمكن إكمال الملف عبر البريد دون Google؟**
   - **نعم.** يتم إدخال البريد وفحصه بالخادم ضد التعارض عبر `/api/auth/check-conflict` وحفظه في وثيقة المستخدم دون أي حاجة لربط Google.
3. **هل رقم الهاتف إلزامي لمستخدمي Google؟**
   - **نعم، إلزامي بصورة قطعية.** يفرض الكود التحقق من `onboardingPhoneLinked` لمستخدمي Google ويرفض الحفظ ما لم يُؤكد الهاتف برمز SMS.
4. **هل إغلاق النافذة يُحدث تسجيل خروج؟**
   - **نعم.** يستدعي الزر `handleCancelOnboarding()` الذي ينفذ `await auth.signOut()` لمنع وجود جلسات معلقة بدون بيانات تعريفية، ويعيد المستخدم إلى حالة الزائر (`Guest`).
5. **هل يتم الحفاظ على مسودة التصميم واستعادتها؟**
   - **نعم.** التصميم يظل حياً في ذاكرة الـ Canvas وفي `localStorage` عبر المفتاح `draft_design_${draftNamespace}`. وعند اكتمال تسجيل الدخول في نفس الصفحة لاحقاً، يتم الحفظ التلقائي دون فقدان العمل.
6. **موقف الاعتماد الفني:**
   - المنطق البرمجي: `VERIFIED`.
   - الاختبار الميداني: `NOT_TESTED` على هواتف حقيقية بمزودات SMS فعلية وبوابات Google OAuth حقيقية.

---

## 8. تدقيق تكاليف ومخاطر بيئة Staging وبوابة الدفع

### 8.1 تصحيح ادعاءات التكلفة وإدارتها واقعياً
لا توجد خدمة سحابية تضمن "انعدام التكلفة تماماً"، ولتجنب أي تكاليف غير محسوبة يجب فرض الضوابط التالية في بيئة Staging:
1. **تنبيهات الميزانية في Google Cloud (GCP Budget Alerts):**
   - إنشاء تنبيه مالي بقيمة تبدأ من **10$ - 25$ شهرياً** على مستوى حساب الفوترة مع إرسال إشعارات فورية عبر البريد عند وصول الاستهلاك إلى 50% و 90% و 100%.
2. **عزل وسقوف استخدام Firebase:**
   - ضبط سقف أقصى لعمليات القراءة والكتابة اليومية في Firestore لمنع حدوث حلقات استدعاء لا نهائية (Infinite polling loops).
   - وضع حد يومي لرسائل التحقق النصية (SMS Daily Quota) في Firebase Auth لحماية الحساب من هجمات استنزاف الرصيد (SMS Toll Fraud).
3. **عزل وسقوف استهلاك Cloudinary:**
   - استخدام حساب تجريبي منفصل تماماً بنظام الحصة المجانية الشهرية (Free Tier - 25 Credits).
   - حصر حجم الصور المرفوعة عبر Upload Preset بسقف أقصى 10MB لكل صورة، مع تفعيل خاصية الرفع الموقّع (Signed Uploads) لتقييد الرفع من المتجر فقط.

### 8.2 منع طلبات ودفع العملاء الحقيقيين وتدقيق نظام الدفع الحالي
- **طريقة الدفع المعتمدة فعلياً في الكود:**
  - فحص ملف [checkout.ts](file:///D:/kenditasarl/src/lib/server/checkout.ts) يُثبت أن المتجر يعتمد نظام **الدفع عند الاستلام فقط (Cash on Delivery - COD)**:
    ```typescript
    payment_method: "cod",
    payment_status: "pending_cod",
    ```
  - **يُمنع منعاً باتاً إضافة أي بوابة دفع بنكية جديدة (مثل Iyzico أو Stripe) في بيئة Staging** طالما لم تكن مفعلة ومطلوبة للتدفق الحالي؛ حيث إن اختبار نظام COD القائم آمن مالياً بنسبة 100% ولا ينطوي على معاملات مالية خارجية.
- **حماية الطلبات ومنع وصول العملاء لـ Staging:**
  - حماية نطاق Staging بكلمة مرور أولية (HTTP Basic Auth) أو قفل الوصول (Deployment Protection) لمنع محركات البحث والمستخدمين العاديين من الوصول للموقع التجريبي.
  - تمييز جميع الطلبات المنشأة في Staging بحقل صريح: `is_staging: true`.
  - تعطيل أي تكامل مع شركات الشحن الحقيقية داخل لوحة إدارة Staging، بحيث لا يتم إرسال أي بوالص شحن حقيقية.

### 8.3 حماية حسابات المختبرين وخطة إيقاف الخدمات (Decommissioning Plan)
- **أرقام الهاتف التجريبية البيضاء (Whitelisted Numbers):**
  - تسجيل أرقام هواتف الفريق كـ Test Phone Numbers داخل Firebase Auth Console مع رمز OTP ثابت (مثل `123456`) لتفادي إرسال رسائل SMS فعلية واستهلاك الرصيد.
- **خطة إيقاف خدمات الاختبار:**
  - عند انتهاء مرحلة القبول الميداني، تُحذف بيانات Staging بالكامل من Firestore، وتُفرغ مجلدات Cloudinary، ويُجمد مشروع Firebase مؤقتاً لتصفير التكاليف.

---

## 9. مصفوفة اختبارات الجودة الميدانية المتبقية (Remaining Real QA Matrix)

بناءً على اعتماد نتائج Phase 08C.5.3 كمرجع محلي كامل، يتم حصر الاختبارات المتبقية التي **تتطلب بيئة واقعية حصراً**:

```mermaid
graph TD
    subgraph Staging_Real_QA ["الاختبارات المشروطة ببيئة واقعية"]
        A["1. هاتف Android حقيقي (Chrome)"] --> A1["فحص حساسية اللمس والإيماءات بالقرص (Pinch Zoom)"]
        A --> A2["فحص رفع الصور المباشر عبر كاميرا الهاتف"]
        A --> A3["فحص تجاوب لوحة المفاتيح الافتراضية (Gboard/Samsung)"]
        
        B["2. تخزين Cloudinary الحقيقي"] --> B1["الرفع الفعلي للصور والتحقق من شهادات HTTPS و CORS"]
        B --> B2["جلب الأصول من لوحة الإدارة دون وسيط Mock محلي"]
        
        C["3. مصادقة Staging السحابية"] --> C1["تسجيل الدخول الحقيقي بحساب Google عبر نافذة المتصفح"]
        C --> C2["استلام رمز SMS الحقيقي على شبكات الاتصال التركية"]
        
        D["4. الفحص الطباعي والمادي"] --> D1["طباعة ملف 300DPI على ورق تسامي (Sublimation)"]
        D --> D2["كبس حراري للكوب (180-200°C لمدة 180 ثانية)"]
        D --> D3["فحص دقة الخط العربي وثبات الألوان ومطابقة المقبض"]
    end
```

---

## 10. الخلاصة ومحددات النشر (Summary & Production Constraints)

1. تم تصحيح وتدقيق كافة الادعاءات التقنية في التقرير وفق الكود المصدري الحقيقي.
2. الكود البرمجي الحالي يعتبر **نسخة مرشحة للإطلاق مكتملة الوظائف محلياً (Local Functional RC1 Baseline)**.
3. بوابة النشر إلى الإنتاج تظل بحالة **محظورة تماماً (`PRODUCTION_DEPLOYMENT_APPROVED = BLOCKED`)**، ولن يتم اتخاذ أي إجراء نشر أو إنشاء بيئات خارجية حتى يصدر التوجيه الإداري للمرحلة التالية.

---

### توقيعات الاعتماد البرمجي
- **التدقيق المعماري وتصحيح الحقائق:** Lead Systems Architect — `VERIFIED_AND_CORRECTED`
- **التتبع المصدري والبيكسلي:** QA Gate Controller — `BASELINE_SECURED`
- **حالة بوابة الإنتاج الحالية:** Production Gatekeeper — **`STRICTLY_BLOCKED`**
