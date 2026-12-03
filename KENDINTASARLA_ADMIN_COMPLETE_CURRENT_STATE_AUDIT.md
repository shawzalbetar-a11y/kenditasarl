# تقرير الفحص التقني والوظيفي الشامل: الحالة الحالية لمشروع لوحة إدارة Kendin Tasarla (`kenditasarl-admin`)

**تاريخ الفحص:** 24 نوفمبر 2026  
**نطاق الفحص:** READ-ONLY AUDIT — تحليل الكود الفعلي ومعمارية التكامل دون أي تعديل على الشيفرة أو الإعدادات أو البيانات  
**المشاريع المفحوصة:**
- **مشروع Admin:** `D:\kenditasarl\kenditasarl-admin`
- **مشروع Store المرتبط:** `D:\kenditasarl`
- **مشروع Firebase المستهدف:** `kanditasarl`

> [!NOTE]
> تم إعداد هذا التقرير بناءً على الفحص المباشر لملفات الشيفرة المصدرية في `kenditasarl-admin` وملفات التكامل ذات الصلة في `kenditasarl`. فيما يخص شاشات Admin المحمية بالمصادقة، لم تتوفر جلسة دخول Admin مصرح بها أثناء هذه المهمة، والتزامًا بتعليمات عدم تجاوز المصادقة، تم الاعتماد في تقييم الشاشات الداخلية على القراءة الكاملة للكود المصدري مع تمييز حالة التحقق التشغيلي (`NOT VERIFIED`) بوضوح في القسم 12 و13.

---

## القسم 1: البنية التقنية للمشروع

### 1.1 إصدارات المكتبات وإطار العمل (`package.json`)
استنادًا إلى [`kenditasarl-admin/package.json`](file:///d:/kenditasarl/kenditasarl-admin/package.json#L1-L37):

| الحزمة / الأداة | الإصدار المثبت | الدور في المشروع |
|---|---|---|
| `next` | `16.3.0` | إطار العمل الرئيسي (App Router + Route Handlers) |
| `react` / `react-dom` | `19.2.8` | مكتبة واجهة المستخدم |
| `firebase` | `^12.17.1` | Firebase Client SDK (Auth, Firestore, Storage) |
| `firebase-admin` | `13.10.0` | Firebase Admin SDK في API Routes الخلفية |
| `fabric` | `^5.3.0` | محرك Canvas لإعادة رسم وتصدير ملفات الطباعة (PNG / 300 DPI) |
| `cloudinary` | `^2.10.0` | رفع وإدارة الوسائط السحابية عبر الخادم |
| `jszip` | `^3.10.1` | تجميع حزم الإنتاج (`ZIP` + `manifest.json` + ملفات الوجه) |
| `sharp` | `^0.35.3` | معالجة الصور في بيئة Node.js |
| `saxes` | `6.0.0` | معالجة XML / SVG أثناء عمليات التصدير أو التحقق |
| `zod` | `4.4.3` | التحقق من العقود والبيانات (`zod` و`zod/v3` في بعض الوحدات) |
| `lucide-react` | `^1.31.0` | الأيقونات |
| `tailwindcss` | `^4` | التنسيق (`@tailwindcss/postcss`) |
| `typescript` | `^5` | التدقيق النوعي |

**أوامر التشغيل (`scripts`):**
- `dev`: `next dev -p 3001`
- `build`: `next build`
- `start`: `next start`
- `lint`: `eslint`

### 1.2 إعدادات Next.js (`next.config.ts`)
ملف [`next.config.ts`](file:///d:/kenditasarl/kenditasarl-admin/next.config.ts#L1-L11) مضبوط حاليًا على تعريف `turbopack: { root: path.resolve(__dirname) }` فقط دون إعدادات `images.remotePatterns` مخصصة (بسبب استخدام وسوم `<img>` مباشرة في معارض الصور ولوحات المعاينة).

### 1.3 بنية المجلدات (`kenditasarl-admin/src`)
يضم المشروع 132 ملفًا تقريبًا بإجمالي ~40,711 سطرًا (خارج `node_modules` و`.next`):
- `src/app/` — صفحات App Router (مجموعة `(admin)` المحمية، و`/login`، و`/`، و10 مسارات API تحت `src/app/api/`).
- `src/components/` — المكونات المشتركة:
  - `src/components/admin/` — مكونات الإدارة المتخصصة (`PrintAreaEditorModal.tsx`, `StructuredImageFacesGrid.tsx`, `PrintTemplateBuilder.tsx`, `TemplateOverlay.tsx`, `GeographicMapEditor.tsx`, `VersionedPricingManager.tsx`, `CoordinatesInspectionModal.tsx`).
  - `src/components/ProductionFileGenerator.tsx` — مولّد حزم الإنتاج ومعالج الجودة.
- `src/lib/` — العقود المنطقية ومحركات الحساب:
  - تهيئة Firebase والمصادقة (`firebase.ts`, `adminMembership.ts`).
  - عقود التخصيص ومناطق الطباعة (`customizationConfig.ts`, `printPlacementConfig.ts`, `printTemplate.ts`, `coordinateMapping.ts`, `garmentNormalizer.ts`, `mugMeta.ts`).
  - عقود التسعير والشحن والمجموعات (`versionedPricing.ts`, `shippingZones.ts`, `matchingCollections.ts`).
  - خط أنابيب الإنتاج (`production-job.ts`, `production-plan.ts`, `production-renderer.ts`, `production-zip.ts`, `production-quality.ts`, `coordinate-review.ts`, `fonts.ts`, `production-fonts.json`, `png-dpi.ts`).
  - رسائل الترجمة المساعدة (`storageMessages.ts`, `templateMessages.ts`, `orderOperations.ts`, `cloudinary-upload.ts`, `image-optimizer.ts`).
- `src/lib/server/` — طبقة الخادم الحساسة (`cloudinaryServer.ts`, `cloudAccounts.ts`, `activeCloudAccount.ts`, `imageUpload.ts`, `mockStorage.ts`, `orderNotifications.ts`, `addressVerification.ts`).
- `messages/` — ملفات الترجمة (`ar.json`, `en.json`, `tr.json` — 245 سطرًا لكل ملف).

### 1.4 مسارات الصفحات (15 مسارًا)
1. `/` — [`src/app/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/page.tsx)
2. `/login` — [`src/app/login/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/login/page.tsx)
3. `/dashboard` — [`src/app/(admin)/dashboard/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/dashboard/page.tsx)
4. `/products` — [`src/app/(admin)/products/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/page.tsx)
5. `/products/new` — [`src/app/(admin)/products/new/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx)
6. `/products/[id]/edit` — [`src/app/(admin)/products/[id]/edit/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx)
7. `/products/[id]/template` — [`src/app/(admin)/products/[id]/template/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/template/page.tsx)
8. `/assets` — [`src/app/(admin)/assets/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/assets/page.tsx)
9. `/orders` — [`src/app/(admin)/orders/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/page.tsx)
10. `/orders/[id]` — [`src/app/(admin)/orders/[id]/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx)
11. `/matching-collections` — [`src/app/(admin)/matching-collections/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/matching-collections/page.tsx)
12. `/settings/pricing` — [`src/app/(admin)/settings/pricing/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/pricing/page.tsx)
13. `/settings/shipping-zones` — [`src/app/(admin)/settings/shipping-zones/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/shipping-zones/page.tsx)
14. `/settings/cloudinary` — [`src/app/(admin)/settings/cloudinary/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/cloudinary/page.tsx)
15. `/designs` (**مسار مخفي غير مدرج في القائمة الجانبية**) — [`src/app/(admin)/designs/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/designs/page.tsx)

### 1.5 Hooks وContexts وإدارة الحالة
- لا يستخدم المشروع مكتبات إدارة حالة عامة (لا Redux ولا Zustand ولا React Context عام مخصص داخل `kenditasarl-admin/src`).
- إدارة الحالة تعتمد بالكامل على **`useState` / `useEffect` / `useMemo` / `useRef`** محليًا داخل كل صفحة أو مكون (مع حفظ الحالة المشتركة في Firestore أو إرسالها عبر API).
- التحقق من الجلسة يتم عبر `onAuthStateChanged` في [`(admin)/layout.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/layout.tsx#L29-L60) و[`page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/page.tsx).

### 1.6 مسارات API Routes (10 مسارات)
| المسار | الطرق | المسؤولية | المصادقة / الحماية |
|---|---|---|---|
| `/api/order-operations` | `POST` | حفظ/تحديث الكتالوج (`catalog`)، تحديث حالة الطلب (`status`)، إشعارات الطلبات | `authorize(req, true, false)` + Transactions |
| `/api/print-templates` | `POST` | قراءة، حفظ مسودة، تحقق، نشر، أرشفة قالب طباعة (`print_template_revisions`) | `authorize` + التحقق من `admins/{uid}` |
| `/api/upload` | `POST` | رفع الملفات إلى Cloudinary أو Mock Storage | `authorize(req, ...)` + `activeCloudAccount` |
| `/api/cloudinary/accounts` | `GET`, `POST` | إدارة حسابات Cloudinary المخزنة في `settings/storage/cloudinary` | `authorize` + Admin role |
| `/api/matching-collections` | `GET`, `POST` | إدارة `matching_collection_templates` (قراءة/حفظ/حذف) | `verifyAdmin` (`admins/{uid}`) |
| `/api/pricing-policies` | `GET`, `POST` | إدارة سياسات التسعير المرقّمة (`pricing_policies/default`) | `authorize` + Admin role |
| `/api/shipping-zones` | `GET`, `POST` | إدارة مناطق التوصيل السريع المرقّمة (`shipping_zone_policies/default`) | `verifyAdmin` (`admins/{uid}`) |
| `/api/production/coordinate-review` | `POST` | تسجيل إيصال مراجعة إحداثيات الطباعة (`reviewReceipt`) | `authorize` + Admin role |
| `/api/mock-storage/[...path]` | `GET` | خدمة الملفات المحلية عند تفعيل `mockStorage` فقط | بيئة المعزول/الاختبار |
| `/api/whatsapp/order-status` | `POST` | نقطة قديمة معطّلة ترجع **HTTP 410 Gone** (تم استبدالها بـ `dispatchOrderEvent`) | معطّلة |

### 1.7 Firebase Client SDK وFirebase Admin SDK
- **Firebase Client SDK ([`src/lib/firebase.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/firebase.ts#L1-L34)):**
  - يهيئ `app`, `auth`, `db`, `storage` باستخدام متغيرات `NEXT_PUBLIC_FIREBASE_*`.
  - يلتزم بعزل المحاكي: يتصل بالمحاكي فقط إذا كان `NEXT_PUBLIC_FIREBASE_PROJECT_ID` يبدأ بـ `demo-` أو عند تفعيل `NEXT_PUBLIC_FIREBASE_EMULATOR === "1"`. حاليًا يعمل ضد المشروع الحقيقي `kanditasarl`.
- **Firebase Admin SDK ([`src/lib/server/cloudinaryServer.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/server/cloudinaryServer.ts#L6-L100)):**
  - تهيئة تطبيق مسمى `"cloudinary-server"`.
  - يدعم أولوية الاعتماد: `FIREBASE_SERVICE_ACCOUNT_KEY` JSON إذا توفر، وإلا `applicationDefault()` (المرتبط بـ `GOOGLE_APPLICATION_CREDENTIALS`).
  - `authorize(request, adminOnly, allowGuest)` يتحقق من `Bearer <ID_TOKEN>` مع `verifyIdToken(rawToken, true)` (التحقق من الإلغاء مفعل دائمًا) ويُرجع `503` عند غياب بيانات اعتماد الخادم (Fail-closed).

### 1.8 Cloudinary ونظام التخزين
- الواجهة الأمامية تستخدم `uploadToCloudinary` في [`src/lib/cloudinary-upload.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/cloudinary-upload.ts) التي ترفق `Authorization: Bearer <idToken>` وترسل الملف إلى `/api/upload`.
- الخادم يقرأ الحساب النشط من Firestore (`settings/storage/cloudinary` أو `settings/storage`) عبر `activeCloudAccount.ts` / `cloudAccounts.ts` ويرفع عبر `cloudinary` SDK، مع وجود مسار احتياطي للبيئة المحلية فقط (`mockStorage.ts`).

### 1.9 نظام الترجمة واللغات
- يملك المشروع ملفات [`messages/ar.json`](file:///d:/kenditasarl/kenditasarl-admin/messages/ar.json)، [`messages/tr.json`](file:///d:/kenditasarl/kenditasarl-admin/messages/tr.json)، و[`messages/en.json`](file:///d:/kenditasarl/kenditasarl-admin/messages/en.json) (245 سطرًا لكل ملف) تغطي أربع مساحات أساسية: `PrintTemplate`, `CloudStorage`, `OrderOps`, `Production`.
- الدوال المساعدة `storageLocale()`, `storageMessages()`, `templateMessages` تستخدم هذه المفاتيح في صفحات مثل `/settings/cloudinary`, `/products/[id]/template`, و`ProductionFileGenerator`.
- **نقطة ضعف:** باقي واجهة Admin الأساسية (`(admin)/layout.tsx`, `dashboard`, `products`, `assets`, `orders`) لا تستخدم `next-intl`؛ بل تحتوي على نصوص عربية مكتوبة مباشرة داخل JSX، بينما تستخدم `settings/shipping-zones` و`matching-collections` و`VersionedPricingManager` نصوصًا تركية مباشرة، وتستخدم `designs/page.tsx` نصوصًا إنجليزية مباشرة.

### 1.10 نظام المصادقة والصلاحيات
- **صفحة الدخول ([`src/app/login/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/login/page.tsx#L10-L36)):** تسجيل دخول بالبريد الإلكتروني وكلمة المرور عبر `signInWithEmailAndPassword` متبوعًا بفحص [`hasAdminMembership(uid)`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/adminMembership.ts#L1-L8) الذي يقرأ `admins/{uid}` عبر `getDocFromServer` ويتحقق من `role === "admin" || role === "superadmin"`.
- **حماية المسارات ([`src/app/(admin)/layout.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/layout.tsx#L29-L60)):** يتحقق من مطابقة `tokenResult.claims.aud === process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID` (لطرد أي جلسة محاكي قديمة) ومن `hasAdminMembership(user.uid)`. عند الفشل يوقع الخروج ويوجه إلى `/login`.
- **حماية الخادم:** جميع API Routes المحمية تتحقق من `ID Token` ومن وثيقة `admins/{uid}` في Firestore عبر Admin SDK، مما يتوافق مع [`firestore.rules`](file:///d:/kenditasarl/firestore.rules#L26-L31).

### 1.11 بنية واجهة المستخدم والتنقل
- التخطيط في `(admin)/layout.tsx:87` يفرض `dir="rtl"` وقائمة جانبية ثابتة بعرض `w-64` تتضمن **8 روابط فقط**:
  1. لوحة القيادة (`/dashboard`)
  2. المنتجات (`/products`)
  3. مكتبة الأصول (`/assets`)
  4. الطلبات (`/orders`)
  5. المجموعات المشتركة (`/matching-collections`)
  6. التسعير والشحن (`/settings/pricing`)
  7. مناطق التوصيل السريع (`/settings/shipping-zones`)
  8. الإعدادات (`/settings/cloudinary`)

---

## القسم 2: جرد شامل لصفحات Admin

### 2.1 الأقسام غير الموجودة كصفحات مستقلة في الكود
بعد فحص كامل مجلد `kenditasarl-admin/src/app`, **الأقسام التالية لا توجد لها صفحات مستقلة في Admin**:
- **التصنيفات (`categories`)**: لا توجد صفحة CRUD للتصنيفات؛ التصنيفات الخمسة (`tshirts`, `hoodies`, `mugs`, `hats`, `phone_cases`) مثبّتة برمجيًا في قائمة `<select>` بصفحتي المنتج.
- **العملاء (`users`) / إدارة المستخدمين / إدارة الصلاحيات (`admins`)**: لا توجد أي صفحة لعرض العملاء أو ترقية المشرفين.
- **المصممون**: لا توجد صفحة أو نظام حسابات مصممين مستقل.
- **المخزون المستقل**: يُدار المخزون حصريًا داخل كل منتج (`products/new` و`products/[id]/edit`) عبر جدول الألوان والمقاسات.
- **الخصومات / الكوبونات**: توجد شرائح خصم الكميات (`quantityTiers`) داخل `VersionedPricingManager`، لكن لا توجد صفحة كوبونات أو أكواد خصم.
- **المدفوعات**: لا توجد صفحة مالية أو تسويات؛ تظهر حالة الدفع وطريقته داخل تفاصيل الطلب فقط (`orders/[id]`).
- **إعدادات الموقع العامة**: لا توجد صفحة لتحرير نصوص الموقع، الشعار، أو روابط التذييل.

### 2.2 الجرد التفصيلي لجميع الصفحات الموجودة (15 صفحة)

| الصفحة | المسار URL | الملف البرمجي | مصدر البيانات | العمليات المتاحة | الارتباط بالمتجر | الحالة والملاحظات |
|---|---|---|---|---|---|---|
| **الجذر** | `/` | `src/app/page.tsx` | Firebase Auth | توجيه تلقائي إلى `/dashboard` أو `/login` | لا | مكتمل؛ التعليق داخل الملف يذكر أي مستخدم مسجل، لكن `(admin)/layout.tsx` يمنع غير الأدمن |
| **تسجيل الدخول** | `/login` | `src/app/login/page.tsx` | Firebase Auth + `admins/{uid}` | دخول بريد/كلمة مرور + فحص `admin`/`superadmin` | مشترك بنفس Firebase Auth | مكتمل؛ تم تأكيد نجاحه من المالك |
| **لوحة القيادة** | `/dashboard` | `src/app/(admin)/dashboard/page.tsx` | `getCountFromServer` لـ `products`, `orders`, `design_assets` | قراءة الإحصائيات فقط | يقرأ نفس المجموعات | **جزئي (PARTIAL):** بطاقات العدد حقيقية، لكن `revenue: 0 // Placeholder` ومخطط المبيعات وأحدث الطلبات نصوص Placeholder ثابتة (أسطر 28، 76-81) |
| **قائمة المنتجات** | `/products` | `src/app/(admin)/products/page.tsx` | `products` (`orderBy("created_at", "desc")`) عبر Client SDK | بحث، انتقال إلى إضافة/تعديل، حذف منتج | نفس `products` المعروضة في المتجر | **معيب جزئيًا (PARTIAL/BROKEN في الحذف):** الحذف يستخدم Client `deleteDoc` مباشرة (سطر 44)؛ هذا يترك `variants`/`media` يتيمة ويفشل كليًا لأي منتج له `print_template_revision` لأن `firestore.rules:51` تمنع حذف وثيقة تحتوي `print_template_revision` |
| **إنشاء منتج** | `/products/new` | `src/app/(admin)/products/new/page.tsx` | Form state + Cloudinary `/api/upload` + `/api/order-operations` | إنشاء منتج + متغيرات + صور Ready/Blank + معايرة طباعة + إعدادات الكوب | ينشئ المستند الذي يقرأه المتجر والاستوديو | **مكتمل للتيشيرت/الهودي/الكوب؛ ناقص للقبعات والكفرات.** يحتوي حقول state بدون UI (`instructionsAr/Tr/En` وغيرها) |
| **تعديل منتج** | `/products/[id]/edit` | `src/app/(admin)/products/[id]/edit/page.tsx` | `products/{id}`, `variants`, `media` + `/api/order-operations` | تعديل كامل + ربط `/products/[id]/template` + حفظ عبر Transaction | يحدّث وثيقة المتجر مباشرة | **مكتمل للتيشيرت/الكوب؛** يحتوي states غير معروضة في الواجهة (`linkedReadyDesigns`, `readyDesignsData`, `templateSearchInput`, `instructionsAr/Tr/En` أسطر 65-88) |
| **محرر قالب الطباعة** | `/products/[id]/template` | `src/app/(admin)/products/[id]/template/page.tsx` | `/api/print-templates` (`PrintTemplateBuilder.tsx`, `TemplateOverlay.tsx`) | قراءة، حفظ مسودة، تحقق، نشر نسخة غير قابلة للتعديل، أرشفة | يحدّث `print_template_revision` المستخدم في Checkout | **منفذ بالكامل برمجيًا (`IMPLEMENTED / NOT VERIFIED`)**؛ صارم جدًا (يرفض `Embroidery`, `UV`, `DTG`, وأي `bleed` أو شكل غير مستطيل) |
| **مكتبة الأصول** | `/assets` | `src/app/(admin)/assets/page.tsx` | `design_assets`, `asset_categories` عبر Client SDK + Cloudinary | رفع جماعي، تعديل السعر/الاسم/النوع، إدارة التصنيفات وترتيبها، حذف | تُقرأ مباشرة في درج الملصقات داخل `Design Studio` | **منفذ بالكامل** (`writeBatch` للترتيب، رفع عبر Cloudinary) |
| **قائمة الطلبات** | `/orders` | `src/app/(admin)/orders/page.tsx` | `orders` (`onSnapshot` مرتب بـ `created_at`) | عرض فوري للطلبات، بحث بالرقم، رابط للتفاصيل | نفس مجموعة الطلبات من Checkout | **جزئي / عدم تطابق حالات:** شارات الحالة تدعم `processing` غير الموجودة في `order-operations`, وتفتقد `ready`, `printing`, `quality_check`, `packed` (أسطر 42-58) |
| **تفاصيل الطلب والإنتاج** | `/orders/[id]` | `src/app/(admin)/orders/[id]/page.tsx` | `orders/{id}`, `order_items`, `users`, `addresses` + `/api/order-operations` | تغيير الحالة (8 حالات) + كود الشحن، عرض الأوجه، فحص الإحداثيات، طباعة ملصق A4، توليد ZIP الإنتاج | يستهلك `production_snapshot` و`canvas_json` من Checkout | **منفذ بكثافة** مع `ProductionFileGenerator` و`CoordinatesInspectionModal` |
| **التصاميم الجاهزة (مخفية)** | `/designs` | `src/app/(admin)/designs/page.tsx` | `designs` (`where("is_template", "==", true)`) | عرض القوالب وإلغاء تفعيلها (`is_template: false`) | المتجر ينشئ `designs` | **مسار مخفي** غير مربوط بالـ Sidebar؛ واجهته بالإنجليزية؛ `orderBy("created_at", "desc")` معلّق لتفادي نقص فهرس Firestore |
| **المجموعات المشتركة** | `/matching-collections` | `src/app/(admin)/matching-collections/page.tsx` | `/api/matching-collections` -> `matching_collection_templates` | إنشاء/تعديل/تفعيل/حذف مجموعات العائلة والأدوار (`allowedProductIds`, `suggestedRoles`) | صفحة `/matching-collections` في المتجر | **منفذ بالكامل** باللغة التركية في Admin |
| **التسعير والشحن** | `/settings/pricing` | `src/app/(admin)/settings/pricing/page.tsx` | تبويب Legacy: `settings/pricing` + `delivery_zones/default_zone` عبر Client SDK؛ تبويب Versioned: `/api/pricing-policies` | ضبط أسعار الأوجه والمواضع الإضافية والشحن، أو إدارة قواعد التسعير المرقّمة | يُقرأ في `pricing.ts` و`checkout.ts` | **جزئي:** التبويب القديم لا يتضمن مواضع القبعات وكفرات الهواتف (`hat_*`, `phone_*`) الموجودة في المتجر |
| **مناطق التوصيل السريع** | `/settings/shipping-zones` | `src/app/(admin)/settings/shipping-zones/page.tsx` | `/api/shipping-zones` + `GeographicMapEditor.tsx` | رسم مضلعات GeoJSON على خريطة Web Mercator وحفظ/نشر سياسات التوصيل | `checkout.ts` يقيم الأهلية جغرافيًا | **معطّل (`BROKEN`):** الصفحة تستدعي `fetch("/api/shipping-zones")` في الأسطر `67`, `185`, `215` **بدون هيدر `Authorization: Bearer <token>`** بينما `/api/shipping-zones` يطلب `authorize` ويرد بـ `401` |
| **إعدادات التخزين السحابي** | `/settings/cloudinary` | `src/app/(admin)/settings/cloudinary/page.tsx` | `/api/cloudinary/accounts` | عرض، إضافة، تفعيل، إزالة حسابات Cloudinary | يستخدمها المتجر والإدارة في الرفع | **منفذ ومُتحقَّق منه (`VERIFIED`)** حسب تأكيد المالك |

---

## القسم 3: إدارة المنتجات — تحليل تفصيلي

### 3.1 دورة حياة إنشاء المنتج وتعديله وحفظه
- **الإنشاء ([`products/new/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx#L550-L648)):**
  - يولّد UUID عبر `crypto.randomUUID()` كمعرف للمنتج ومعرف لكل متغير.
  - يرسل الحزمة عبر `orderOperation({ action: "catalog", create: true, product_id, product: sanitizeForFirestore(productData), variants: updates, expected: {} })` إلى [`/api/order-operations`](file:///d:/kenditasarl/kenditasarl-admin/src/app/api/order-operations/route.ts#L56-L165) الذي ينفذ الكتابة داخل **Firestore Transaction** (لأن `firestore.rules:58-60` تمنع الكتابة المباشرة لـ `variants` من المتصفح).
- **التعديل ([`products/[id]/edit/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/page.tsx)):**
  - يقرأ وثيقة `products/{id}` ومجموعتي `variants` و`media` الفرعيتين (للتوافق مع المنتجات القديمة).
  - يرسل التحديث مع `expected` (خريطة مراجعات المخزون `stock_revision`) لمنع تعارض التعديل المتزامن (`409 conflict`).
  - يمنع `/api/order-operations` تمرير مفتاح `print_template_revision` أو أي مفاتيح منقّطة (`k.includes(".")`) حمايةً لسلامة القوالب المنشورة.

### 3.2 الحقول الأساسية، الترجمات، والتصنيفات
- **الترجمات الثلاثية:** `name_ar`, `name_tr`, `name_en` / `description_ar`, `description_tr`, `description_en` / `fabric_ar|tr|en` / `print_type_ar|tr|en` / `features_ar|tr|en`.
- **حقول غير معروضة في النموذج رغم وجودها في State والحفظ:**
  - `instructions_ar`, `instructions_tr`, `instructions_en` موجودة في `products/new` (سطر 80-82, 550-552) و`products/[id]/edit` لكنها بلا حقول إدخال JSX.
  - `linkedReadyDesigns`, `readyDesignsData`, `templateSearchInput`, `isSearchingTemplate`, `showAdvancedCustomization` موجودة في `edit/page.tsx` دون واجهة مستخدم فعالة.
- **التصنيفات المتاحة في القائمة المنسدلة (`products/new/page.tsx:718-723`):**
  1. `tshirts` (تيشيرتات)
  2. `hoodies` (هوديز)
  3. `mugs` (أكواب)
  4. `hats` (قبعات)
  5. `phone_cases` (أغلفة هواتف)
- **التفعيل والأسعار:** `is_active` و`isActive` (كلاهما يُحفظ للتوافق)، و`base_price` كـ `number` بالليرة التركية.

### 3.3 الألوان، المقاسات، المتغيرات (`variants`)، والمخزون
يختلف سلوك المتغيرات حسب الفئة برمجيًا عبر شرطين في `products/new/page.tsx` و`edit/page.tsx`:
- `isMug`: `category === "mugs"` -> يدعم نمطين:
  - كوب أبيض كلاسيكي (`hasColors = false`): متغير وحيد بلون `#ffffff` ومقاسات السعة (`mugCapacities`: مثل `11oz`, `15oz`).
  - كوب ملوّن (`hasColors = true` عند `mugStyle === "color_handle"` أو `"magic"`): يدعم عدة ألوان لكل لون مخزون حسب السعة.
- `hasSizes`: `category === "tshirts" || category === "hoodies"` -> المقاسات المتاحة للملابس (`S, M, L, XL, XXL`, إلخ).
- **القبعات وكفرات الهواتف (`!isMug && !hasSizes`)** (`products/new/page.tsx:628-631, 994-1005`):
  - يُجبر النموذج المتغير على حقل إدخال رقمي واحد للمخزون باسم `Standard` (يُقرأ في الواجهة من `"One Size"` أو `sizes[0]` ويُحفظ باسم `{ Standard: stock }`).
  - **لا يوجد** اختيار موديل الهاتف، **لا يوجد** اختيار نوع الكفر، **لا يوجد** اختيار طراز القبعة أو مقاسها.

### 3.4 الصور (`Ready` vs `Blank`)، تطبيع الصور، والربط بالمتغيرات
- ترفع الصور إلى Cloudinary عبر `/api/upload` وتُخزن كمصفوفة `images: ProductImageItem[]` داخل وثيقة المنتج، مع توليد حقول قديمة للتوافق (`base_images.front|back|left|right`, `variant.image_front`, `variant.image_back`).
- **مشكلة جسيمة في التطبيع واختيار الأوجه:**
  1. في [`products/new/page.tsx:264-297`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx#L264-L297) و`edit/page.tsx:464-470`: عند رفع صورة `blank`, إذا لم يكن المنتج كوبًا (`!isMug`), يستدعي النظام **`normalizeGarmentImageFile(file)`** التي تقيّس ارتفاع الصورة إلى `740px` داخل لوحة `1000x1000` (معيار تيشيرت مقاس L — 74 سم طول!). هذا يشوّه التأطير الفيزيائي للقبعات وكفرات الهواتف.
  2. في [`products/new/page.tsx:1013`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/new/page.tsx#L1013) و`edit/page.tsx:1303`: يمرّر شبكة الأوجه `faces={isMug ? MUG_SUPPORTED_FACES : APPAREL_SUPPORTED_FACES}`. أي أن **القبعات وكفرات الهواتف تعرض خانات "الكتف الأيمن"، "الكتف الأيسر"، و"الياقة / الرقبة"** بدل خانات القبعة أو الكفر!
- **تكرار وحذف المنتجات:**
  - **تكرار منتج (Duplicate):** غير موجود (`NOT IMPLEMENTED`).
  - **حذف منتج:** موجود فقط في `products/page.tsx:41-50` عبر Client SDK `deleteDoc(doc(db, "products", id))` — لا يحذف الـ Subcollections (`variants`, `media`, `print_template_*`) ويفشل بأخطاء صلاحيات إذا وُجد `print_template_revision`.

### 3.5 البنية الفعلية لبيانات Product / Variant / Media
- **وثيقة `products/{id}` (المُنشأة من Admin):**
  - **أساسي مطلوب:** `name_ar`, `name_tr`, `name_en`, `description_ar/tr/en`, `category`, `category_id`, `base_price` (`number`), `is_active` (`boolean`), `isActive` (`boolean`), `colors` (`string[]`), `images` (`ProductImageItem[]`), `base_images` (`{ front, back, left, right }`), `customization_config` (`CustomizationConfig`), `created_at`, `updated_at`.
  - **اختياري / مشروط:** `fabric_*`, `print_type_*`, `features_*`, `instructions_*`, `mug_meta` (للأكواب فقط: `style`, `capacities`, `interiorColor`, `magicRevealEffect`, إلخ)، `print_template_revision` (يضاف حصريًا عبر `/api/print-templates` عند النشر).
- **وثيقة `products/{id}/variants/{variantId}`:**
  - `colorName_ar`, `colorName_tr`, `colorName_en`, `hex`, `sizes` (`Record<string, number>` مثل `{ M: 10 }` أو `{ "11oz": 10 }` أو `{ Standard: 10 }`), `image_front`, `image_back`, `stock_revision` (يُدار في الخادم).
- **وثيقة `products/{id}/media/{mediaId}`:**
  - مجموعة فرعية قديمة تُقرأ فقط في `edit/page.tsx` وتُستخدم كـ Fallback في Store إذا غابت `images` و`base_images`. Admin الجديد لا يكتب فيها.

---

## القسم 4: نظام تخصيص المنتجات

يتكون نظام التخصيص في Admin من 5 طبقات رئيسية:

1. **[`CustomizationSection.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/products/[id]/edit/CustomizationSection.tsx):**
   - يتحكم في: تفعيل التخصيص (`enabled`), أدوات العميل (`allowCustomerUpload`, `allowText`, `allowStickers`), السماح بالوضع الحر (`allowFreeMode` مع نافذة تأكيد)، نوع القطعة (`garmentType`: يدعم 6 خيارات في الواجهة: `tshirt`, `hoodie`, `mug`, `hat`, `phone_case`, `generic`), استراتيجية الطباعة (`printStrategy`: `dtf_only` | `sublimation_only` | `customer_choice`), التقنية الافتراضية (`defaultPrintMethod`: `DTF` | `Sublimation`), والمواضع المعتمدة (`allowedPlacements`).
   - لا توجد إعدادات في Admin للتحكم بأنواع ملفات الرفع المسموحة أو قائمة خطوط مخصصة لكل منتج (تلك مضبوطة في Store و`fonts.ts`).
2. **[`StructuredImageFacesGrid.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/StructuredImageFacesGrid.tsx):**
   - يوفر فقط مصفوفتين: `APPAREL_SUPPORTED_FACES` (6 أوجه: `front`, `back`, `right_shoulder`, `left_shoulder`, `collar`, `other`) و`MUG_SUPPORTED_FACES` (3 أوجه: `front`, `back`, `other`).
3. **[`PrintAreaEditorModal.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintAreaEditorModal.tsx) (2,683 سطرًا):**
   - محرر بصري يتيح السحب وتغيير الحجم مباشرة فوق صورة الموكاب الفارغة (`nativeWidth x nativeHeight`) مع تحويل رياضي دقيق عبر [`coordinateMapping.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinateMapping.ts).
   - يدعم نوعين من المعايرة: `free_mode` (منطقة الوجه العامة) و`calibratedPlacements` (موضع محدد من الكتالوج).
   - يحتوي على Preset جاهزة (`FACE_SMART_PRESETS`, `MUG_SMART_PRESETS`, **`HAT_SMART_PRESETS`**, **`PHONE_CASE_SMART_PRESETS`**)، وعلى أبعاد فيزيائية افتراضية: للقبعات `24x18 cm` كإطار أساسي و`11x5.5` للأمام / `8x3` للخلف / `6x4` للجانب؛ وللكفرات `16x22 cm` كإطار و`7.5x15.5 cm` كافتراضي (`أسطر 364-369، 457-477`).
   - يسمح باختيار دقة الإخراج (`150`, `300`, `600 DPI`), هامش الأمان `bleedMm` (0–20 مم)، وتقنيات الطباعة (`DTF`, `DTG`, `UV`, `Sublimation`, `Embroidery` — أسطر 2568-2573).
   - **تناقض حرج:** تقنيات `DTG`, `UV`, `Embroidery` وهامش `bleedMm > 0` التي يسمح بها `PrintAreaEditorModal` تُرفَض لاحقًا عند نشر قالب الطباعة أو توليد ملفات الإنتاج!
4. **[`PrintTemplateBuilder.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/PrintTemplateBuilder.tsx) + [`TemplateOverlay.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/TemplateOverlay.tsx) + [`printTemplate.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/printTemplate.ts):**
   - محرر القوالب المرقّمة غير القابلة للتعديل (`/products/[id]/template`).
   - يدعم: `coordinateSpace` (`FULL_MOCKUP_NATIVE`, `PRINT_AREA_LOCAL`, `STANDALONE_SURFACE`), `mirror` (`NONE`, `OUTPUT_HORIZONTAL`), `maxElements`, `maxUploads`, `allowLayers`, وتحديد `safeArea` مستطيلة.
   - **قيود صارمة:** `method` مقيد بـ `z.enum(["DTF", "Sublimation"])` (`printTemplate.ts:96`)، ولا يدعم `clipPath` أو `bleed` أو مواضع غير مستطيلة.
5. **عقد `customization_config` الفعلي ([`customizationConfig.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/customizationConfig.ts#L92-L140)):**
   - الحقول الرئيسية: `enabled`, `allowCustomerUpload`, `allowText`, `allowStickers`, `allowFreeMode`, `productType`, `garmentType`, `printStrategy`, `defaultPrintMethod`, `allowedPrintMethods`, `allowedPlacements`, `defaultPlacementId`, `calibratedPlacements` (`Record<string, CalibratedPlacementRect>`), `freeModeBounds`, `image_geometries` (`ImageSpecificGeometry[]`), و`faces` (`Record<string, { name, enabled, printArea }>`).

**الخلاصة:** أدوات التخصيص في مستوى `printPlacementConfig` و`PrintAreaEditorModal` ديناميكية جزئيًا ومصممة نظريًا لـ 6 فئات، لكن نموذج المنتج (`products/new` و`edit`) والتسعير (`settings/pricing`) وخط الإنتاج (`production-plan.ts` و`printTemplate.ts`) ما زالت مبنية بشروط ثابتة تفترض التيشيرتات والأكواب.

---

## القسم 5: جاهزية فئات المنتجات

| الفئة | وجود التصنيف | إنشاء/تعديل منتج | خصائص ومتغيرات | صور الأوجه والموكاب | مناطق الطباعة والمعايرة | التخصيص (Admin) | التسعير | Store (تصفح/صفحة فئة) | Design Studio | ملفات الإنتاج | الحكم العام |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **1. التيشيرتات (`tshirts`)** | موجود | مكتمل | ألوان + مقاسات S..XXL | 6 أوجه (`APPAREL_SUPPORTED_FACES`) + تطبيع 740px | كاملة (5–7 مواضع) | كامل | كامل في التبويب القديم والمرقّم | `/tshirts` + `/products` + Header | كامل | كامل (`DTF`/`Sublimation`) | **جاهز ومكتمل** |
| **2. الأكواب (`mugs`)** | موجود | مكتمل | `mug_meta` (كلاسيكي/سحري/ملون) + سعات `11oz` | 3 أوجه (`MUG_SUPPORTED_FACES`) + `normalizeMugImageFile` | `mug_full_wrap`, `mug_front`, `mug_back` | كامل | موجود في التبويب القديم (`mug_*`) | `/mugs` + `/products` + Header | كامل (+ 3D كوب) | كامل (تنبيه: `bleed` قد يعارض `production-plan` الصارم إذا لم يُنشَر Snapshot رسمي) | **جاهز ومكتمل وظيفيًا** |
| **3. الهوديز (`hoodies`)** | موجود | مكتمل | يرث منطق الملابس (`hasSizes`) ومواضع الهودي | يستخدم نفس `APPAREL_SUPPORTED_FACES` + تطبيع 740px | مواضع `hoodie` معرفة في `printPlacementConfig` | كامل | يرث مواضع الملابس | **لا توجد صفحة `/hoodies`** (تظهر في `/products` وتبويب `ProductSelector`) | كامل (`apparel`) | كامل | **مكتمل تقريبًا (ناقص صفحة فئة مستقلة في Store)** |
| **4. القبعات (`hats`)** | موجود | جزئي (بلا نوع القبعة) | ألوان فقط + مخزون `Standard` إجباري | **خاطئ:** يعرض أوجه الأكتاف والياقة ويطبق تطبيع التيشيرت `740px` | معرّفة نظريًا (`hat_front_crown`, `hat_left_side`, `hat_right_side`, `hat_back_arch`) | جزئي (لا يدعم التطريز في العقد الصارم) | **ناقص:** لا توجد حقول `hat_*` في التبويب القديم لـ `settings/pricing` | يوجد مسار `/hats` في Store | يتعرف على `hat` نظريًا عبر `productStudioProfile` | **معيق:** يرفض `Embroidery` وأي قناع مقوس (`clipPath`) | **غير جاهز للإنتاج (PARTIAL)** |
| **5. كفرات الهواتف (`phone_cases`)** | موجود | ضعيف (بلا ماركة/موديل/خامة) | ألوان فقط + مخزون `Standard` إجباري | **خاطئ:** يعرض أوجه الأكتاف والياقة ويطبق تطبيع التيشيرت `740px` | معرّفة نظريًا (`phone_full_back`, `phone_lower_badge`) | ناقص (بلا Camera Cutout أو Mask) | **ناقص:** لا توجد حقول `phone_*` في `settings/pricing` ولا تسعير حسب الموديل | **لا توجد صفحة `/phone-cases`** | يتعرف على `phone_case` نظريًا عبر `productStudioProfile` | **معيق:** `production-plan.ts:87` يرفض `clipPath` و`bleed` و`UV`، مما يمنع استثناء فتحة الكاميرا | **غير جاهز (PARTIAL / BLOCKED)** |
| **6. عام (`generic`)** | كنوع برمجي فقط | غير موجود في `<select>` القسم | — | — | موضع `generic_center` فقط | موجود كخيار في `CustomizationSection` | غير موجود في `settings/pricing` | Fallback | Fallback | مستطيل أساسي | **داخلي/احتياطي فقط** |

---

## القسم 6: تحليل جاهزية القبعات (`hats`)

1. **التصنيف والمعرف:** المعرّف المعتمد في Admin هو `"hats"` (`products/new/page.tsx:721`), ويطابقه Store و`printPlacementConfig` إلى `"hat"`.
2. **إنشاء وتعديل منتج قبعة:** يمكن إنشاء القبعة واختيار `hats`, لكن **لا يوجد** حقل لتحديد نوع القبعة (`hatStyle`: Baseball / Snapback / Trucker / Bucket / Beanie) على غرار `mug_meta.style`.
3. **الألوان والمقاسات:** الألوان مدعومة، لكن المقاسات مقفلة برمجيًا عند `Standard` (`!isMug && !hasSizes`), فلا يمكن تعريف مقاسات مثل `S/M`, `L/XL`, `Adjustable`, `Kids`.
4. **الصور الفارغة والأوجه (`BUG`):**
   - `StructuredImageFacesGrid` يتلقى `APPAREL_SUPPORTED_FACES` (`products/new:1013`, `edit:1303`), فيُظهر للمدير حقول "الكتف الأيمن" و"الكتف الأيسر" و"الياقة" بدل "أمام التاج (Crown)", "الجانب الأيمن", "الجانب الأيسر", "القوس الخلفي".
   - عند رفع صورة فارغة (`blank`), يعمل `normalizeGarmentImageFile` الخاص بالملابس بدل أبعاد القبعة.
5. **مواضع الطباعة والأبعاد الفيزيائية:**
   - معرّفة في `printPlacementConfig.ts:680-750`:
     - `hat_front_crown` (`11 × 5.5 cm`, حد أدنى `5×3`, أقصى `12.5×6`, 300 DPI = `1299×650 px`, وجه `front`)
     - `hat_left_side` (`6 × 4 cm`, وجه `left_shoulder`)
     - `hat_right_side` (`6 × 4 cm`, وجه `right_shoulder`)
     - `hat_back_arch` (`8 × 3 cm`, وجه `back`)
   - في `PrintAreaEditorModal.tsx:365, 457-474`: توجد `HAT_SMART_PRESETS` وإطار أساسي `24×18 cm`.
6. **طرق الطباعة والتطريز:**
   - يتيح `PrintAreaEditorModal.tsx:2572` اختيار `Embroidery` (التطريز)؛ **لكن** `CustomizationSection.tsx:27` يقتصر على `dtf_only | sublimation_only | customer_choice`، و`printTemplate.ts:96` يحصر `method` في `["DTF", "Sublimation"]`. لا يوجد دعم حقيقي لخيارات التطريز (عدد الغرز/ألوان الخيوط/ملفات DST).
7. **رسوم التخصيص:** `settings/pricing/page.tsx` تبويب Legacy لا يعرض `hat_front_crown`, `hat_left_side`, `hat_right_side`, `hat_back_arch` في الواجهة أو القيم الافتراضية (بينما يعرفها Store في `src/lib/pricing.ts`!).
8. **التكامل مع Store والإنتاج:** صفحة `/hats` موجودة في Store (`src/app/[locale]/hats/page.tsx`) و`productStudioProfile.ts` يدعم `hat`، لكن التصميم/الإنتاج الفعلي للقبعات لم يُختبر وتصطدم أوجهه بأسماء `left_shoulder`/`right_shoulder` وبمنع القوس غير المستطيل في `production-plan.ts`.
9. **ما يمكن إعادة استخدامه:** محرك `PrintAreaEditorModal` مع `HAT_SMART_PRESETS`, بنية `productStudioProfile` في Store، ومواضع `PRINT_CONFIG.hat` في `printPlacementConfig.ts`، مع تعديل أسماء الأوجه في واجهة Admin (`HAT_SUPPORTED_FACES`) وإضافة تسعيرها في `/settings/pricing`.

---

## القسم 7: تحليل جاهزية كفرات الهواتف (`phone_cases`)

1. **التصنيف والمعرف:** المعرّف في Admin هو `"phone_cases"` (`products/new/page.tsx:722`), ويطابقه المحرك إلى `"phone_case"`.
2. **الماركات والموديلات وأنواع الكفرات (`NOT IMPLEMENTED`):**
   - **لا توجد أي حقول** في `products/new` أو `products/[id]/edit` لتحديد الماركة (Apple, Samsung, Xiaomi...) أو الموديل (iPhone 15 Pro, S24 Ultra...) أو نوع/خامة الكفر (Silicone, Hard Case, MagSafe, Shockproof).
   - الملاحظة التقنية المهمة: العقد [`printTemplate.ts:143`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/printTemplate.ts#L143) يملك حقل `model?: string` ضمن `catalogVariantSchema`, لكن لا واجهة المنتج ولا `/api/order-operations` يستخدمانه فعليًا لربط كل موديل هاتف بموكاب وصورة وأبعاد فيزيائية مستقلة!
3. **الصور الفارغة ومنطقة الكاميرا المستثناة (`BUG / NOT IMPLEMENTED`):**
   - ترفع الصور بنفس شبكة الملابس (`APPAREL_SUPPORTED_FACES`) وبنفس تطبيع `normalizeGarmentImageFile` الخاص بالتيشيرت (`740px`).
   - لا يوجد محدد لمنطقة فتحة الكاميرا (Camera Cutout / Safe Mask) داخل الموكاب أو المحرر؛ هناك فقط نص وصفي في `phone_lower_badge` ("أسفل الكاميرا").
4. **Print Mask وClipPath:**
   - رغم وجود `clipPath?: string` و`shape?: 'rectangle' | 'circle'` في واجهة `PrintArea` (`customizationConfig.ts:34-35`), فإن **خط الإنتاج يرفضهما صراحةً**:
     - `production-plan.ts:87`: `if (area?.bleed || area?.bleedMm || area?.clipPath || (area?.shape && area.shape !== "rectangle")) throw Error("MAPPING");`
     - `production-quality.ts:21`: يرفض أي `o.clipPath` غير `"rect"`.
   - هذا يعني استحالة تطبيق قناع حواف الكفر المنحنية أو تفريغ جزيرة الكاميرا في ملف التصدير بدون تحديث `production-plan.ts` و`production-renderer.ts`.
5. **مواضع الطباعة والأبعاد الفيزيائية:**
   - في `printPlacementConfig.ts:753-795`: `phone_full_back` (`7.5×15.5 cm`, 300 DPI = `886×1831 px`) و`phone_lower_badge` (`6.5×10 cm`, `768×1181 px`).
   - في `PrintAreaEditorModal.tsx:368, 460, 476`: أبعاد ثابتة (`16×22 cm` إطار، `7.5×15.5 cm` افتراضي) لا تتغير باختلاف موديل الهاتف!
6. **التسعير حسب الموديل وطرق الطباعة:**
   - لا يوجد تسعير per-model في `products/new` أو `settings/pricing` (سعر واحد للمنتج `base_price`), ولا توجد حقول `phone_full_back` / `phone_lower_badge` في صفحة `settings/pricing`.
   - طباعة **UV Printing** موجودة كخيار شكلي في `PrintAreaEditorModal.tsx:2570`, لكنها مرفوضة في `CustomizationSection` وفي `printTemplate.ts:96`.
7. **Store والتكامل:** لا توجد صفحة فئة `/phone-cases` في Store (`src/app/[locale]/` يضم `tshirts`, `hats`, `mugs` فقط)، وإن كان تبويب `phone_cases` موجودًا في `ProductSelector.tsx` داخل الاستوديو.

---

## القسم 8: قواعد البيانات وعقود البيانات (Firestore Schema & Collections)

### 8.1 جرد المجموعات والعقود المستخدمة في Admin
استنادًا إلى الكود الفعلي و[`firestore.rules`](file:///d:/kenditasarl/firestore.rules):

| المجموعة / المسار | المسؤولية | القراءة / الكتابة من Admin | الحقول الأساسية والعلاقات | التوافق بين Admin وStore |
|---|---|---|---|---|
| `products/{id}` | سجل المنتج الرئيسي | قراءة: Client SDK؛ كتابة: `/api/order-operations` (أو Client في `products/page.tsx` للحذف المكسور) | `name_{ar,tr,en}`, `description_*`, `category`, `category_id`, `base_price`, `is_active`/`isActive`, `colors`, `images[]`, `base_images`, `customization_config`, `mug_meta?`, `print_template_revision?` | متوافق؛ Store يقرأ `images` و`customization_config` و`mug_meta`, ويسقط إلى `base_images`/`media` |
| `products/{id}/variants/{vid}` | متغيرات اللون والمخزون | قراءة: Client SDK؛ كتابة: **Server Transaction فقط** (`/api/order-operations`)؛ Rules تمنع Client write | `colorName_{ar,tr,en}`, `hex`, `sizes: Record<string, number>`, `image_front`, `image_back`, `stock_revision` | متوافق؛ Store Checkout يخصم المخزون ويرفع `stock_revision` ذريًا |
| `products/{id}/media/{mid}` | صور قديمة (Legacy) | قراءة فقط في `edit/page.tsx` | `url`, `face` | Store `getProductMedia` يقرأها فقط كـ Fallback إذا غابت `images` |
| `products/{id}/print_template_private/draft` | مسودة قالب الطباعة المحمي | `/api/print-templates` فقط | `definition`, `revision`, `status` (`DRAFT`/`ARCHIVED`), `updatedAt` | داخلي للإدارة |
| `products/{id}/print_template_revisions/{rev}` | نسخ قوالب الطباعة المنشورة غير القابلة للتعديل | `/api/print-templates` (نشر فقط) | نسخة كاملة من `PrintTemplate` مع `revision` (SHA-256) | يقرأه `checkout.ts` في Store للتحقق من الأسعار والإحداثيات |
| `categories` | تصنيفات المتجر في Firestore | Rules تسمح للأدمن بالكتابة، لكن **Admin لا يستخدمها برمجيًا**! | تصنيفات يدوية في Firestore | Admin يثبّت الـ 5 تصنيفات في الكود، لا يقرأ `categories` من Firestore |
| `design_assets` & `asset_categories` | مكتبة الملصقات والتصاميم الجاهزة وأقسامها | قراءة/كتابة عبر Client SDK في `/assets` | `url`, `name`, `category`, `type` (`"sticker"|"print"`), `price`, `createdAt`؛ والأقسام: `name_{ar,tr,en}`, `order` | متوافق 100%؛ Store `FabricCanvas` يقرأهما مباشرة |
| `designs` | تصاميم العملاء المحفوظة والقوالب الجاهزة | قراءة/تعديل `is_template` عبر صفحة `/designs` المخفية | `product_id`, `preview_image_url`, `is_template`, `canvas_json`, `user_id` | يكتبها Store، يقرأها Admin فقط في المسار المخفي `/designs` |
| `orders` (+ `orders/{id}/order_items` أو حقل `items[]`) | طلبات الشراء | قراءة: `onSnapshot`/Client SDK؛ تعديل الحالة: `/api/order-operations` | `order_number`, `user_id`, `status`, `payment_status`, `payment_method`, `shipping_code`, `total`, `items[]` (يضم `canvas_json`, `production_snapshot`, `is_immutable_snapshot`, `review_receipts?`), `address`, `locale` | متوافق مع اختلاف مسميات الحالات في `/orders` (`processing` vs `ready`/`printing`...) |
| `order_notifications` | سجل إشعارات تغيير الحالة | يكتبها `/api/order-operations` | `order_id`, `event: "status_change"`, `order_status`, `status` | داخلي لـ `orderNotifications.ts` |
| `admins/{uid}` | عضويات الإدارة | قراءة وثيقة المستخدم نفسه فقط (`hasAdminMembership`) + الخادم | `role: "admin" \| "superadmin"` | يحكم دخول Admin وجميع APIs |
| `users/{uid}` (+ `addresses`) | بيانات العملاء وعناوينهم | قراءة داخل `orders/[id]/page.tsx` | `full_name`, `email`, `phone`, `preferred_language` | يكتبها Store (محمية بالملكية أو Admin) |
| `settings/pricing` & `delivery_zones/default_zone` | التسعير والشحن التوافقي (Legacy 03B) | قراءة/كتابة عبر Client SDK في `settings/pricing/page.tsx` | `customization.{base_includes_first_face, face_prices, placement_prices, placement_rules, extra_text_price, custom_upload_image_price}`, `delivery.*` | يقرأهما `src/lib/pricing.ts` في Store؛ **نقص:** غياب `hat_*` و`phone_*` في واجهة Admin |
| `pricing_policies/default` (+ `drafts`, `revisions`) | محرك التسعير المرقّم (Versioned Pricing) | `/api/pricing-policies` | `activeRevisionId`, `rules[]` (`amountMinor` بالكوروش TRY), `quantityTiers[]` | يقرأها `src/lib/server/checkout.ts` في Store؛ **ملاحظة:** واجهة Client في Store ما زالت تشترك في `settings/pricing` |
| `shipping_zone_policies/default` (+ `drafts`, `revisions`) | سياسات ومضلعات التوصيل السريع GeoJSON | `/api/shipping-zones` | `zones[]` (`Polygon` GeoJSON, `feeMinor`, `serviceHours` بتوقيت `Europe/Istanbul`) | يقرأها `checkout.ts` في Store؛ **معطّل حاليًا من واجهة Admin بسبب خطأ 401** |
| `settings/storage` & `settings/storage/cloudinary/{id}` | حسابات Cloudinary | `/api/cloudinary/accounts` (الخادم فقط) | `name`, `cloud_name`, `api_key`, `api_secret`, `is_active` | مشترك بين Admin وStore عبر الخادم |
| `matching_collection_templates` | المجموعات العائلية/المشتركة | `/api/matching-collections` | `slug`, `title_{tr,ar,en}`, `description_*`, `badge_*`, `coverImageUrl`, `allowedProductIds[]`, `suggestedRoles[]`, `isActive`, `sortOrder` | يقرأها Store في `/matching-collections` |

> [!NOTE]
> في بيانات المشروع الحية `kanditasarl` (التي تم التحقق من استعادة الاتصال بها مسبقًا قبل هذا التدقيق)، تضم قاعدة البيانات فعليًا: منتجين نشطين (تيشيرت بسعر 550 ليرة وكوب بسعر 221.96 ليرة)، 23 أصل تصميم في `design_assets`، حساب مشرف `superadmin` في `admins`، وحساب Cloudinary نشط واحد.

---

## القسم 9: التكامل بين Admin وStore

تم فحص ملفات Store في `D:\kenditasarl\src/` لتتبع ما يستهلكه المتجر فعليًا من إعدادات Admin:

| الإعداد / البيانات في Admin | أين يُحفظ | أين يُقرأ في Store | هل يُستخدم فعليًا؟ | الاختلافات والقيم الثابتة التي تتجاوز Admin |
|---|---|---|---|---|
| **المنتج والفئة والأسعار** (`products/{id}`) | `products` + `variants` | `products.ts`, `tshirts/page.tsx`, `hats/page.tsx`, `mugs/page.tsx`, `products/page.tsx`, `products/[id]/page.tsx` | **نعم** | **نقص مسارات Store:** لا توجد صفحات `/phone-cases` أو `/hoodies` في `src/app/[locale]/` (رغم وجود تبويباتها في `ProductSelector.tsx` داخل الاستوديو) |
| **أدوات التخصيص** (`enabled`, `allowCustomerUpload`, `allowText`, `allowStickers`, `allowFreeMode`) | `customization_config` | `design-studio/[[...productId]]/page.tsx` + `FabricCanvas.tsx` | **نعم** | في `FabricCanvas` يعمل التفعيل؛ لكن إذا غاب الحقل يفترض `true` |
| **استراتيجية الطباعة** (`printStrategy`, `defaultPrintMethod`) | `customization_config` | `design-studio/[[...productId]]/page.tsx` + `FabricCanvas.tsx` | **نعم** | يقتصر على `DTF` و`Sublimation`؛ القيم الأخرى (`UV`, `Embroidery`, `DTG`) من `PrintAreaEditorModal` لا يستهلكها المحرر أو الإنتاج |
| **الصور الفارغة ومناطق الطباعة** (`images[]` + `calibratedPlacements` + `freeModeBounds`) | `products.images` + `customization_config` | `design-studio/[[...productId]]/page.tsx:180-298`, `placementBounds.ts`, `FabricCanvas.tsx` | **نعم (مرتبط بقوة)** | بالنسبة للأكواب: إذا لم تُرفع صورة ظهر، الاستوديو ينسخ صورة الأمام للخلف (`design-studio/page.tsx:268-270`). أما القبعات والكفرات فتتأثر سلبًا بتطبيع `normalizeGarmentImageFile` |
| **مواصفات الكوب** (`mug_meta`) | `products/{id}.mug_meta` | `FabricCanvas.tsx`, `MugPreview3D` | **نعم** | — |
| **الألوان والمقاسات** (`variants`) | `products/{id}/variants` | `products/[id]/page.tsx`, `design-studio`, `checkout.ts` | **نعم** | مقاسات القبعات والكفرات مقفلة على `Standard` من Admin، فيفشل تنويع المقاس أو الموديل في Store |
| **تسعير المواضع الإضافية** (`settings/pricing`) | `settings/pricing` | `src/lib/pricing.ts` (واجهة العميل) + `checkoutArt.ts` (الخادم) | **نعم (مع عدم تطابق مفاتيح)** | Store `pricing.ts` يعرّف أسعار `hat_front_crown`, `hat_left_side`, `hat_right_side`, `hat_back_arch`, `phone_full_back`, `phone_lower_badge`, `generic_center` لكن Admin `settings/pricing/page.tsx` لا يوفر لها مدخلات! |
| **قالب الطباعة المرقّم** (`print_template_revision`) | `products/{id}/print_template_revisions` | `checkout.ts` (`publishedTemplateSchema`) | **نعم** (عند النشر) | **حرج:** `ProductionFileGenerator` في Admin يعتمد على `schema_version === 1` + `coordinateFaces` في `production_snapshot`, وإلا يجبر الموظف على مراجعة يدوية via `/api/production/coordinate-review` |
| **مكتبة الرسومات والملصقات** | `design_assets` + `asset_categories` | `FabricCanvas.tsx` (درج الملصقات) | **نعم** | متطابق |
| **مناطق التوصيل السريع** | `shipping_zone_policies/default` | `checkout.ts` (`evaluateExpressEligibility`) | **نعم في الخادم** | واجهة Admin معطلة حاليًا بسبب غياب Bearer token (`401`) |
| **سلة التسوق وحفظ التصميم والطلب** | `cart`, `designs`, `orders` | `Cart` / `Checkout` (`checkout.ts` + `checkoutArt.ts`) | **نعم** | `checkoutArt.ts` يولّد `production_snapshot` و`canvas_json` و`is_immutable_snapshot: true` لكل عنصر مخصص |

---

## القسم 10: الطلبات والإنتاج (`Orders & Production Pipeline`)

### 10.1 إدارة الطلبات وتفاصيلها
- **[`orders/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/page.tsx):**
  - اشتراك لحظي (`onSnapshot`) في `orders`.
  - **خلل واجهة:** دالة `getStatusBadge` تعرف 5 حالات فقط (`pending`, `processing`, `shipped`, `delivered`, `cancelled`), بينما الحالات الفعلية للطلب في نظام الإنتاج هي **8 حالات** (`pending`, `ready`, `printing`, `quality_check`, `packed`, `shipped`, `delivered`, `cancelled`). أي طلب في حالة `ready` أو `printing` أو `quality_check` أو `packed` يظهر في الجدول كـ `"جديد / قيد المراجعة"`.
- **[`orders/[id]/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx):**
  - يجمع العناصر المتشابهة في التصميم والمقاسات (`GroupedOrderItem`) ويميز بين `custom` / `ready` / `blank`.
  - يعرض معاينات الأوجه المتعددة مع Lightbox، تفاصيل العميل والعنوان، حالة الدفع (`payment_status`)، وإمكانية طباعة ملصق شحن/طلب بمقاس A4.
  - يحدث الحالة وكود التتبع عبر `/api/order-operations` مع فحص `previous` لتجنب التعديل المتضارب، ويرسل إشعارًا مسجلاً في `order_notifications`.
  - يتيح فتح [`CoordinatesInspectionModal.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/CoordinatesInspectionModal.tsx) لمعاينة إحداثيات البكسل والسنتيمتر على كل عنصر.

### 10.2 خط أنابيب الإنتاج والتصدير (`ProductionFileGenerator` + `production-*.ts`)
آلية توليد ملفات المطبعة تمر عبر:
1. **`productionPlan(item, reviewed)` ([`src/lib/production-plan.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L65-L115)):**
   - يتحقق من `item.is_immutable_snapshot === true`.
   - يطلب إما بيانات معتمدة من الخادم (`schema_version === 1` + `production_snapshot.coordinateFaces`) أو إيصال مراجعة موقع بالبصمة `SHA-256` عبر `/api/production/coordinate-review` ([`coordinate-review.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/coordinate-review.ts)).
   - يحسب أبعاد الإخراج بالبكسل (`widthCm / 2.54 * targetDPI`) ويحظر تجاوز `16,384 px` للبعد الواحد أو `64,000,000 px²` للمساحة.
   - يتحقق من تطابق النسبة الفيزيائية والبكسلية ضمن هامش `0.1%` (`> 0.001` يرمي `GEOMETRY`).
2. **بوابات الجودة والخطوط ([`src/lib/production-quality.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-quality.ts) + [`src/lib/fonts.ts`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/fonts.ts)):**
   - يفلتر طبقات الخلفية والموكاب والخطوط الإرشادية (`background`, `mockup`, `print_area_guide`, `guideline`, `clippath`).
   - يحسب الـ DPI الفعلي لكل صورة باستخدام مصفوفة التحويل والقيمة المفردة العظمى؛ يعطي `WARNING` تحت `120 DPI` و`NOT_READY` عند غياب ملف الصورة أو وجود مرشحات/فلاتر غير مدعومة.
   - يتحقق من الخطوط محليًا عبر بصمة `SHA-256` لملفات WOFF المخزنة في `/public/production-fonts/` (`production-fonts.json`), ويرفض الخطوط غير المثبتة أو تنسيق النص العربي بـ `charSpacing` أو أنماط الأحرف المتقطعة (`fonts.ts:63`).
3. **التصيير والحقن والحزم (`production-renderer.ts`, `png-dpi.ts`, `production-zip.ts`, `production-job.ts`):**
   - يعيد رسم Scene على Fabric Canvas باستخدام `outputTransform`, يطبق `mirrorHorizontal` إذا لزم الأمر (مهم للسبليميشن)، ويحقن مقطع **`pHYs`** داخل رأس ملف PNG عبر [`setDpiOnPngBlob`](file:///d:/kenditasarl/kenditasarl-admin/src/lib/png-dpi.ts#L28-L51) لتقرأ برامج RIP والفوتوشوب الملف بدقة **300 DPI** فيزيائيًا.
   - يضغط الملفات الناتجة لكل وجه/موضع (`{face}~{placement}.png`) مع `manifest.json` داخل ملف **ZIP**.

### 10.3 جاهزية نظام الإنتاج للقبعات وكفرات الهواتف
- **لا توجد مشكلة للتيشيرتات والأكواب المستطيلة القياسية**, لكن هناك **3 قيود مانعة** للقبعات والكفرات دون كسر الحالي:
  1. `production-plan.ts:87` يرمي خطأ `MAPPING` لأي `bleed`, `bleedMm`, `clipPath`, أو `shape !== "rectangle"` — أي طلب كوب أو قبعة أو كفر يحتوي `bleed` في `printArea` أو قناع منحني/كاميرا **سيفشل توليده** في الإنتاج الصارم!
  2. `production-quality.ts:21` يرفض أي `clipPath` غير مستطيل على كائنات التصميم (يمنع قص الزوايا الدائرية أو جزيرة الكاميرا لكفرات الهواتف).
  3. غياب دعم خيوط/ملفات التطريز للقبعات، وغياب توليد تقارير الطباعة الخاصة بأبعاد موديل الهاتف المختار.

---

## القسم 11: الوظائف الناقصة والمعلقة

### 11.1 تصنيف الحالة
- **وظائف مكتملة برمجيًا:**
  - إدارة الأصول وتصنيفاتها (`assets/page.tsx`)
  - إعدادات حسابات Cloudinary والرفع السحابي (`settings/cloudinary`, `/api/upload`)
  - إدارة المجموعات المشتركة (`matching-collections`)
  - محرر قوالب الطباعة المرقّمة (`products/[id]/template`, `/api/print-templates`)
  - إنشاء/تعديل التيشيرتات والأكواب مع معايرة البكسل والسنتيمتر (`products/new`, `products/[id]/edit`, `PrintAreaEditorModal`)
  - توليد حزمة الإنتاج `ZIP + 300 DPI PNG` (`ProductionFileGenerator`, `orders/[id]`)
  - محرك التسعير المرقّم في الخادم (`VersionedPricingManager`, `/api/pricing-policies`)
- **وظائف مكتملة جزئيًا:**
  - `dashboard/page.tsx`: الأعداد حقيقية، لكن الأرباح والمبيعات وأحدث الطلبات هي مجرد Placeholders.
  - `orders/page.tsx`: شارات الحالة ناقصة وتحتوي `processing` الخاطئة.
  - `settings/pricing/page.tsx`: التبويب القديم يفتقد `hat_*` و`phone_*`, ولا يربط الشحن المرقّم بالواجهة بوضوح مع خريطة المناطق.
  - `products/page.tsx`: الحذف يستخدم Client SDK دون تنظيف `variants`/`media` ودون صلاحية إذا وُجد `print_template_revision`.
  - دعم `hats` و`phone_cases` (التصنيف والمواضع مكتوبة في الكونفيج، لكن نموذج المنتج والأوجه وتطبيع الصور والإنتاج لا يدعمها).
- **وظائف متوقفة بسبب خطأ (`BROKEN`):**
  - `settings/shipping-zones/page.tsx` (`loadData`, `handleSaveDraft`, `handlePublish`): تستدعي `/api/shipping-zones` بدون إرسال ترويسة `Authorization: Bearer <token>`, فتفشل دائمًا بـ `401 UNAUTHORIZED`.
  - توليد الإنتاج للطلبات التي تحمل `bleed > 0` في `printArea` عند المرور بـ `production-plan.ts:87` (حيث `products/new:285` يضع `bleed: 3` للأكواب تلقائيًا، و`PrintAreaEditorModal` يتيح `bleedMm`, بينما `production-plan.ts:87` يرمي `MAPPING`!).
- **موجودة في الواجهة دون منطق فعلي / متعارضة:**
  - خيارات `DTG`, `UV`, `Embroidery` في `PrintAreaEditorModal.tsx:2569-2572`: غير مدعومة في `CustomizationSection` أو `printTemplate` أو `productionPlan`.
- **موجودة في الكود دون واجهة:**
  - صفحة `/designs` (`src/app/(admin)/designs/page.tsx`): غير مضافة في قائمة التنقل الجانبية و`orderBy` الخاص بها معطّل.
  - حقول `instructionsAr/Tr/En` في `products/new` و`edit`.
  - متغيرات ربط التصاميم الجاهزة `linkedReadyDesigns`, `readyDesignsData`, `templateSearchInput` في `products/[id]/edit`.
  - حقل `model` في `printTemplate.ts:143` (موجود في Schema دون واجهة ربط موديلات الهواتف).
- **موجودة في Admin وغير مرتبطة بـ Store (أو متعارضة):**
  - فئتا `hoodies` و`phone_cases` موجودتان في قائمة Admin دون صفحات `/hoodies` أو `/phone-cases` في Store.
- **حالة `TODO` / `FIXME` / `Placeholder`:**
  - الفحص الشامل لجميع ملفات `.ts`/`.tsx` داخل `kenditasarl-admin/src` أظهر **0 تعليقات `TODO` أو `FIXME`**.
  - وُجدت حالة `Placeholder` صريحة واحدة في `dashboard/page.tsx:28` (`revenue: 0 // Placeholder`) وفي `dashboard/page.tsx:74-82` (صندوق المخطط البياني وأحدث الطلبات).
- **وظائف تحتاج اختبار مستخدم فعلي بجلسة Admin مصرح بها:**
  - التفاعل المباشر مع `PrintAreaEditorModal` على المتصفح، دورة نشر `/products/[id]/template`، وتنزيل ZIP فعلي لطلب يحتوي كوبًا + تيشيرت من حساب حقيقي.

---

## القسم 12: تقييم الحالة الوظيفية (المصفوفة الشاملة)

> [!IMPORTANT]
> التعريفات المعتمدة في الجدول:  
> - `IMPLEMENTED`: منفذة برمجيًا كاملة. `PARTIAL`: منفذة جزئيًا. `BROKEN`: موجودة لكنها تتعطل عند التشغيل. `NOT IMPLEMENTED`: غير موجودة.  
> - `VERIFIED`: جرى التحقق الفعلي منها (مثل تأكيد المالك لدخول Admin والرفع لـ Cloudinary). `NOT VERIFIED`: لم يتم تشغيلها في جلسة مصرح بها ضمن هذا التدقيق.

| القسم | الوظيفة | حالة التنفيذ | حالة التحقق | الملفات | المشكلة | الأولوية |
|---|---|---|---|---|---|---|
| **المصادقة** | تسجيل الدخول وفحص `admins/{uid}` | IMPLEMENTED | VERIFIED | `src/app/login/page.tsx`, `src/app/(admin)/layout.tsx`, `src/lib/adminMembership.ts` | صفحة `/` توجه مؤقتًا قبل حارس الـ Layout؛ UI عربية فقط | P3 |
| **لوحة القيادة** | إحصائيات المنتجات/الطلبات/الأصول | IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/dashboard/page.tsx` | — | P3 |
| **لوحة القيادة** | حساب الأرباح + رسم المبيعات + أحدث الطلبات | PARTIAL | NOT VERIFIED | `src/app/(admin)/dashboard/page.tsx:28,74-82` | قيم Placeholder ثابتة (`revenue: 0`) | P2 |
| **المنتجات** | عرض القائمة والبحث | IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/products/page.tsx` | — | P2 |
| **المنتجات** | حذف منتج | BROKEN | NOT VERIFIED | `src/app/(admin)/products/page.tsx:41-50`, `firestore.rules:51` | يحذف بـ Client SDK؛ يترك `variants`/`media` ويفشل مع `print_template_revision` | P1 |
| **المنتجات** | تكرار منتج (Duplicate) | NOT IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/products/` | غير متوفر | P3 |
| **المنتجات** | إنشاء وتعديل التيشيرت والأكواب | IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/products/new/page.tsx`, `[id]/edit/page.tsx`, `api/order-operations/route.ts` | حقول `instructions_*` و`linkedReadyDesigns` بدون UI | P2 |
| **المنتجات** | إدارة التصنيفات (`categories`) من Admin | NOT IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/products/new/page.tsx:718-723` | التصنيفات الـ 5 مثبّتة Hardcoded في `<select>` | P3 |
| **التخصيص** | إعدادات الأدوات والاستراتيجية والوضع الحر | IMPLEMENTED | NOT VERIFIED | `products/[id]/edit/CustomizationSection.tsx`, `src/lib/customizationConfig.ts` | استراتيجية الطباعة محصورة في DTF/Sublimation فقط | P1 |
| **التخصيص** | محرر مناطق الطباعة البصري (px & cm & DPI) | IMPLEMENTED | NOT VERIFIED | `src/components/admin/PrintAreaEditorModal.tsx`, `src/lib/coordinateMapping.ts` | يقدم خيارات `UV`/`Embroidery`/`bleed` غير مقبولة في خط الإنتاج | P1 |
| **التخصيص** | محرر القوالب المرقّمة غير القابلة للتعديل | IMPLEMENTED | NOT VERIFIED | `products/[id]/template/page.tsx`, `PrintTemplateBuilder.tsx`, `api/print-templates/route.ts` | يتطلب توافقًا صارمًا؛ لا يدعم `clipPath` أو `bleed` | P1 |
| **التخزين** | إدارة حسابات Cloudinary والرفع السحابي | IMPLEMENTED | VERIFIED | `settings/cloudinary/page.tsx`, `api/upload/route.ts`, `lib/server/cloudinaryServer.ts` | تم التحقق من نجاحه عبر المالك | P2 |
| **الأصول** | مكتبة الملصقات والتصاميم وأقسامها | IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/assets/page.tsx` | الكتابة عبر Client SDK مباشرة بدل API Route | P3 |
| **القوالب الجاهزة** | إدارة التصاميم الجاهزة (`/designs`) | PARTIAL | NOT VERIFIED | `src/app/(admin)/designs/page.tsx` | مسار مخفي غير مدرج في Sidebar، إنجليزي فقط، `orderBy` معلّق | P2 |
| **المجموعات** | إدارة المجموعات المشتركة | IMPLEMENTED | NOT VERIFIED | `matching-collections/page.tsx`, `api/matching-collections/route.ts` | واجهة تركية فقط داخل Admin العربي | P3 |
| **التسعير** | التسعير والشحن (Legacy + Versioned) | PARTIAL | NOT VERIFIED | `settings/pricing/page.tsx`, `VersionedPricingManager.tsx`, `api/pricing-policies/route.ts` | يفتقد أسعار مواضع القبعات وكفرات الهواتف في التبويب القديم | P1 |
| **الشحن السريع** | خريطة ومضلعات التوصيل السريع | BROKEN | NOT VERIFIED | `settings/shipping-zones/page.tsx:67,185,215`, `api/shipping-zones/route.ts` | يفتقد هيدر `Authorization: Bearer` -> خطأ `401` دائم | **P0** |
| **الطلبات** | جدول قائمة الطلبات الفوري | PARTIAL | NOT VERIFIED | `src/app/(admin)/orders/page.tsx:42-58` | شارات الحالة تفتقد `ready/printing/quality_check/packed` | P1 |
| **الطلبات** | صفحة تفاصيل الطلب وتحديث الحالة (8 حالات) | IMPLEMENTED | NOT VERIFIED | `src/app/(admin)/orders/[id]/page.tsx`, `api/order-operations/route.ts` | — | P2 |
| **الإنتاج** | توليد ملفات PNG 300 DPI + ZIP + Manifest | PARTIAL | NOT VERIFIED | `ProductionFileGenerator.tsx`, `production-plan.ts`, `production-quality.ts`, `png-dpi.ts` | يرمي `MAPPING` عند وجود `bleed` (المضاف تلقائيًا للأكواب!) أو `clipPath` غير مستطيل | **P0** |
| **الفئات الجديدة** | جاهزية القبعات (`hats`) | PARTIAL | NOT VERIFIED | `products/new`, `edit`, `StructuredImageFacesGrid.tsx`, `printPlacementConfig.ts` | تستخدم أوجه الأكتاف والياقة، تطبيع 740px، مخزون `Standard` فقط، بلا تطريز حقيقي | **P1** |
| **الفئات الجديدة** | جاهزية كفرات الهواتف (`phone_cases`) | PARTIAL | NOT VERIFIED | `products/new`, `edit`, `PrintAreaEditorModal.tsx`, `production-plan.ts` | بلا ماركة/موديل/خامة، أوجه ملابس، تطبيع 740px، بلا قناع كاميرا (ممنوع في الإنتاج) | **P1** |
| **الإدارة** | إدارة العملاء، المشرفين، الكوبونات، التقارير المالية | NOT IMPLEMENTED | NOT VERIFIED | غير موجودة | غير منفذة في الكود | P3 |

---

## القسم 13: الأدلة البصرية

- **بيان المصادقة:** جميع مسارات لوحة الإدارة الفعلية تقع تحت مجموعة `(admin)` المحمية في [`src/app/(admin)/layout.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/layout.tsx#L29-L60) عبر `Firebase Auth + admins/{uid}` وتقوم بإعادة التوجيه التلقائي إلى `/login` عند غياب الجلسة الإدارية.
- **الالتزام بقيود الفحص:** نظرًا لعدم توفر جلسة دخول Admin مصرح بها في بيئة هذا التدقيق، والتزامًا صارمًا بقاعدة *"لا تتجاوز المصادقة للوصول إلى الصفحات"*، لم يتم تشغيل تجاوزات أو تصوير الشاشات الداخلية، وتم الاعتماد كليًا على القراءة المباشرة والموثقة للشيفرة المصدرية في `kenditasarl-admin` و`kenditasarl`.

---

## القسم 14: خطة التطوير المقترحة (توصيات فقط — دون تنفيذ)

> [!CAUTION]
> البنود أدناه خطة عمل مقترحة ومرتبة حسب الاعتماديات والأولوية؛ يُحظر تنفيذ أي منها ضمن مهمة التدقيق الحالية.

### 1. نواقص تؤثر مباشرة على الوظائف الحالية (الإصلاح أولًا)
1. **إصلاح مصادقة `/settings/shipping-zones` (`P0`):** تمرير `Authorization: Bearer <idToken>` في `fetch` داخل [`settings/shipping-zones/page.tsx`](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/settings/shipping-zones/page.tsx#L67) أسوةً بـ `matching-collections`.
2. **فك تعارض `bleed` في خط الإنتاج (`P0`):** حسم تعارض `production-plan.ts:87` مع `bleed: 3` المُضاف تلقائيًا للأكواب في `products/new:285` و`PrintAreaEditorModal`, إما بدعم `bleedMm` في معادلة التحويل والقطع داخل `production-plan.ts` و`production-renderer.ts` أو تصفير الحقل عند التصيير المتوافق.
3. **إصلاح حذف المنتجات (`P1`):** نقل حذف المنتج إلى `/api/order-operations` (`action: "delete"`) عبر Admin SDK Transaction/Batch لحذف `variants` و`media` ومنع حذف المنتجات المرتبطة بطلبات أو قوالب منشورة (أو تحويل الحذف إلى أرشفة `is_active: false`).
4. **توحيد شارات حالات الطلب في `/orders` (`P1`):** تحديث `getStatusBadge` في `orders/page.tsx:42-58` لتغطية الحالات الثماني كاملة (`ready`, `printing`, `quality_check`, `packed`).

### 2. متطلبات ضرورية قبل تطوير القبعات وكفرات الهواتف
1. **فك ربط شبكة الصور و`garmentNormalizer` بشرط `isMug` الثنائي (`P1`):**
   - تحديث `StructuredImageFacesGrid.tsx` لإضافة `HAT_SUPPORTED_FACES` و`PHONE_CASE_SUPPORTED_FACES` بدل حصر الاختيار بين `MUG` و`APPAREL`.
   - في `products/new` و`edit`, إيقاف استدعاء `normalizeGarmentImageFile` (الخاصة بارتفاع التيشيرت `740px`) لمنتجات `hats` و`phone_cases`, وإضافة دالة تطبيع مخصصة لكل منهما (أو استخدام المحاذاة النسبية النظيفة داخل `1000x1000`).
2. **إضافة حقول التسعير الناقصة (`P1`):** إضافة `hat_front_crown`, `hat_left_side`, `hat_right_side`, `hat_back_arch`, `phone_full_back`, `phone_lower_badge`, `generic_center` إلى واجهة `settings/pricing/page.tsx` وتطابقها مع `src/lib/pricing.ts` في Store.
3. **توحيد تقنيات الطباعة (`PrintMethod`) بين الواجهة والإنتاج (`P1`):** تحديث `CustomizationSection.tsx`, `printTemplate.ts:96`, و`production-plan.ts` لتنسيق دعم `UV` و`Embroidery` أو إخفاء غير المدعوم منها صراحةً.

### 3. تطوير إعدادات القبعات في Admin
- إضافة قسم **`hat_meta`** في `products/new` و`edit` (إعادة استخدام نمط بطاقات `mug_meta`): نوع القبعة (`baseball`, `snapback`, `trucker`, `bucket`, `beanie`)، وخيار المقاسات المتعددة (إتاحة `One Size` / `S-M` / `L-XL` / `Kids` بدل إجبار `Standard`).
- ربط `HAT_SUPPORTED_FACES` (`front`, `back`, `left_shoulder` أو `left_side`, `right_shoulder` أو `right_side`) وتمرير `HAT_SMART_PRESETS` في `PrintAreaEditorModal` مع أبعاد فيزيائية مضبوطة للانحناء.
- **مكونات قابلة لإعادة الاستخدام:** `CustomizationSection.tsx`, `PrintAreaEditorModal.tsx` (`HAT_SMART_PRESETS`), `PRINT_CONFIG.hat` في `printPlacementConfig.ts`.

### 4. ربط القبعات بـ Design Studio (في Store)
- ضمان أن خريطة الأوجه في `design-studio/[[...productId]]/page.tsx` تطابق تسميات `left_side`/`right_side` (أو تترجم `left_shoulder`/`right_shoulder` إلى `"الجانب الأيسر / الأيمن"` عند `family === 'hat'` في الواجهة، دون استخدام كلمة "كتف" أو "Konum" التزامًا بـ `AGENTS.md`).
- التحقق من صفحة `/hats` في Store وربط `HatPrintGuide` بمقاسات `calibratedPlacements` القادمة من Admin.
- اختبار دورة السلة -> Checkout -> `ProductionFileGenerator` لعنصر قبعة بدون أخطاء `MAPPING`.

### 5. تطوير إعدادات كفرات الهواتف في Admin
- **إدارة الموديلات والخامات:** تفعيل حقل `model` الموجود في `printTemplate.ts:143` أو إضافة مصفوفة/شرائح موديلات الهاتف داخل `variants` (الماركة + الموديل مثل `iPhone 15 Pro` + نوع الحماية `Silicone/Hard/MagSafe` + السعر والمخزون والأبعاد الفيزيائية الخاصة بكل موديل!).
- **دعم القناع وفتحة الكاميرا (`Camera Cutout` / `Safe Mask`):** إضافة أداة تحديد مستطيل/مسار استثناء الكاميرا لكل موديل داخل `PrintAreaEditorModal.tsx`, وتحديث `production-plan.ts` و`production-quality.ts` و`production-renderer.ts` لقص/تخطي منطقة الكاميرا والحواف المنحنية (`clipPath` / SVG mask) عند التصدير.

### 6. ربط كفرات الهواتف بـ Design Studio (في Store)
- إنشاء صفحة الفئة `/phone-cases` في `D:\kenditasarl\src\app\[locale]\phone-cases\page.tsx` وإضافتها لقوائم التنقل والترجمة (`ar/tr/en`) في Store.
- إضافة منتقي **الماركة / موديل الهاتف** داخل صفحة تفاصيل المنتج وفي `FabricCanvas` / `ProductSelector`، بحيث يبدّل صورة الموكاب الفارغة وقناع الكاميرا والأبعاد الفيزيائية بالسم ديناميكيًا عند تغيير الموديل.
- تمرير قناع الكاميرا داخل `production_snapshot` لكي تُطبع وتُعرض المعاينة والإنتاج بدون طباعة فوق عدسات الكاميرا.

### 7. تحسينات يمكن تأجيلها (بعد استقرار القبعات والكفرات)
- استكمال ربط أرباح لوحة القيادة والمخطط البياني وأحدث الطلبات في `dashboard/page.tsx` ببيانات حقيقية من `orders`.
- إدراج مسار `/designs` في القائمة الجانبية بعد إضافة الفهرس المركب في Firestore وترجمته للعربية.
- ترحيل كتابة `/assets` و`/settings/pricing` (التبويب القديم) من Client SDK إلى Server API Routes لزيادة الأمان.
- إزالة أو تفعيل الحقول اليتيمة في `products/new` و`edit` (`instructions_*`, `linkedReadyDesigns`).

### 8. وظائف مستقبلية غير ضرورية حاليًا
- نظام إدارة المشرفين/الصلاحيات من الواجهة (`admins`), لوحة حسابات العملاء، نظام الكوبونات التسويقية، ومحرر CRUD للتصنيفات الديناميكية.

---

**تأكيد الالتزام بنطاق التدقيق:**  
لم يتم تعديل أي ملف برمجي أو ملف إعدادات أو قاعدة بيانات أو بيانات عملاء في `D:\kenditasarl` أو `D:\kenditasarl\kenditasarl-admin`. الملف الوحيد الذي تم إنشاؤه هو هذا التقرير في المسار:  
`D:\kenditasarl\KENDINTASARLA_ADMIN_COMPLETE_CURRENT_STATE_AUDIT.md`
