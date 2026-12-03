# Kendin Tasarla — Local Firebase Emulator Startup Reliability Report

**تاريخ الإصلاح:** 24 نوفمبر 2026  
**الحالة:** ALL CHECKS PASSED (100% PASS ✓)  
**اختبار الاتصال:** `scripts/test-startup-reliability.mjs` (Zero ECONNREFUSED)

---

## 1. السبب الجذري (Root Cause Analysis)

### لماذا حدث خطأ `ECONNREFUSED` على المنفذ `127.0.0.1:18080`؟
1. في ملف `src/lib/firebase.ts`:
   عندما يكون التطبيق في بيئة التطوير (`NODE_ENV === "development"` أو `hostname === "localhost"`)، يُفعل المتجر تلقائياً وضع المحاكي (`isEmulatorMode = true`) ويوجه اتصالات Firebase إلى:
   - **Firestore:** `127.0.0.1:18080`
   - **Auth:** `127.0.0.1:19099`
2. لكن في ملف `package.json`، كان أمر التشغيل الأساسي:
   ```json
   "dev": "next dev -H 0.0.0.0"
   ```
   هذا الأمر كان يشغل خادم Next.js بمفرده **دون تشغيل محاكيات Firebase**.
3. عندما حاول خادم Next.js أو المتصفح جلب بيانات المنتج من Firestore، وجد المنفذ `18080` مغلقاً، مما تسبب فوراً في خطأ:
   `connect ECONNREFUSED 127.0.0.1:18080`.
4. بالإضافة إلى ذلك، عند إيقاف السكربتات السابقة، كانت العمليات المتفرعة (child processes) على نظام Windows تترك عمليات Next.js أو Java تعمل كعمليات يتيمة (Orphaned Processes)، مما يسبب تعارضاً في المنافذ أو استمرار محاولة الاتصال بمحاكي مغلق.

---

## 2. المعالجة والإصلاح المعتمد (Implemented Solution)

تم تحديث سكريبت التشغيل المعتمد [`scripts/dev-isolated.mjs`](file:///d:/kenditasarl/scripts/dev-isolated.mjs) دون إنشاء نظام جديد مكرر، ودون تعديل أي منطق داخل المحرر أو Firebase:

1. **التحقق الاستباقي الصارم قبل تشغيل Next.js:**  
   لا يُسمح لخادم Next.js بالبدء إطلاقاً إلا بعد التأكد التام من استجابة المنفذين `18080` و `19099` عبر اتصالات HTTP نشطة وليس مجرد فحص منافذ مجرد.
2. **منع الـ Fallback الصامت إلى Production:**  
   إذا تعذر بدء المحاكي أو كان المنفذ محجوزاً، يُلغى التشغيل فوراً برسالة خطأ صريحة، مع حقن متغيرات العزل الصارمة `ISOLATED_ENV` (`demo-kenditasarla-rules`) التي تمنع تماماً أي اتصال بالإنتاج.
3. **الإدارة السليمة لإيقاف العمليات (Process Tree Teardown):**  
   تمت إضافة دالة `killChildTree` التي تستخدم `taskkill /pid <PID> /T /F` على نظام Windows، مما يضمن أنه بمجرد إيقاف السكربت (Ctrl+C أو إلغاء المهمة)، يتم إنهاء كامل شجرة العمليات (Store + Admin + Emulators + Java) دون ترك أي عملية يتيمة.
4. **تحديث أمر التشغيل الموحد في `package.json`:**  
   تم ربط الأمر القياسي `npm run dev` بسكربت التشغيل المعزول المعتمد مباشرة:
   ```json
   "dev": "node scripts/dev-isolated.mjs start",
   "dev:store": "node scripts/dev-isolated.mjs store",
   "dev:isolated": "node scripts/dev-isolated.mjs start",
   "dev:emulators": "node scripts/dev-isolated.mjs emulators"
   ```

---

## 3. معرّف المحاكي المحلي المعتمد (Emulator Project ID)

- **المعرف الصحيح:** **`demo-kenditasarla-rules`**
- **حالة العزل:** معزول 100% بنظام In-Memory Demo. لا وجود لأي مفاتيح أو اتصال بمشروع `kanditasarl` الإنتاجي.
- **ملفات الإعداد:** لم يتم لمس `.env.local` ولا `firestore.rules`.

---

## 4. نتائج اختبار التحقق والثبات (Verification Results)

تم تشغيل اختبار التحقق عبر المتصفح الفعلي [`scripts/test-startup-reliability.mjs`](file:///d:/kenditasarl/scripts/test-startup-reliability.mjs) وسجلت النتائج التالية:

| الفحص / المسار | المنفذ / الرابط | النتيجة | ملاحظات |
| :--- | :--- | :---: | :--- |
| **Firestore Emulator HTTP** | `http://127.0.0.1:18080/` | **200 OK ✓** | جاهز ومستجيب |
| **Auth Emulator HTTP** | `http://127.0.0.1:19099/` | **200 OK ✓** | جاهز ومستجيب |
| **الصفحة الرئيسية (Home)** | `http://localhost:3000/ar` | **200 OK ✓** | تحميل سليم |
| **صفحة المنتج (Product)** | `http://localhost:3000/tr/products/mug-001` | **200 OK ✓** | تم تحميل بيانات "Seramik Kahve Kupası" من المحاكي |
| **استوديو التصميم (Studio)** | `http://localhost:3000/tr/design-studio/mug-001` | **200 OK ✓** | تم تحميل الكانفاس والمجسم بنجاح |
| **رصد أخطاء ECONNREFUSED** | سجلات الخادم + الكونسول | **0 أخطاء ✓** | اختفاء تام لخطأ رفض الاتصال |
| **اختبار الإيقاف وإعادة التشغيل** | Stop $\rightarrow$ Release $\rightarrow$ Restart | **PASS ✓** | تحرير كامل للمنافذ وإعادة إقلاع نظيفة بثوانٍ |

---

## 5. طريقة تشغيل المشروع مستقبلاً بأمر واحد (Future Usage)

لتشغيل بيئة التطوير المتكاملة (المحاكيات + المتجر + لوحة التحكم) بأمر واحد:
```bash
npm run dev
```

أو لتشغيل المتجر والمحاكيات فقط دون لوحة التحكم:
```bash
npm run dev:store
```

---

## 6. السلامة وعدم التراجع (Compliance)
- `npm run check:canvas` + `npx tsc --noEmit` اجتازا بنجاح تام بنتيجة `0` أخطاء.
- لم يتم تعديل أي أسعار أو إحداثيات طباعة أو ملفات إنتاجية أو نسخ احتياطية.
- تم التوقف فوراً عن أي تطوير إضافي بعد إنجاز المطلوب.
