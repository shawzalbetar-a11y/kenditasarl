# MATCHING-03A3.3 — منتقي المنتجات وإعادة تعيين التصميم المشترك

**MATCHING-03A3.3 PASS — READY FOR 03A3.4**

## 1. التكامل مع واجهة المستخدم

### منتج Navigator (منتقي المنتجات)

تمت إضافة قسم جديد في الشريط الجانبي يظهر منتجات العضو المحدد:

**مكونات الـ UI:**
- عرض المنتجات كقائمة عمودية مدمجة
- لكل منتج: صورة مصغرة، اسم المنتج، اللون، المقاس، وضع التصميم
- حالة التحديد النشط
- زر إزالة المنتج (مع تأكيد)
- زر "إضافة منتج" يفتح لوحة التكوين
- أزرار إعادة التعيين: "إعادة تعيين" (للقطعة المحددة) و "إعادة توحيد التصميم" (للجميع)

**الحالات:**
- `memberProducts`: قائمة قطع العضو النشط
- `activePieceId`: القطعة المحددة حاليًا
- `selectPiece(pieceId)`: دالة تحديد قطعة

### CSS المضافة

```css
.productNavigator - حاوية المنتقي
.productList - قائمة المنتجات
.productItem - عنصر منتج فردي
.productThumb - الصورة المصغرة
.productInfo - معلومات المنتج
.designMode - وضع التصميم (shared/independent/text)
.addProduct - زر الإضافة
.resetPiece, .resetAll - أزرار إعادة التعيين
```

## 2. سلوك منتقي المنتجات

### إضافة منتج لعضو موجود

```typescript
function addProductToMember(pieceData?: Partial<Piece>) {
  // لا يُنشئ عضوًا جديدًا
  // يضيف قطعة جديدة للعضو الحالي
  // يحدد القطعة الجديدة تلقائيًا
}
```

- استخدام لوحة التكوين الموجودة (`setPanel("configure")`)
- الحفاظ على معرفات القطع المستقرة

### التبديل بين المنتجات

```typescript
function selectPiece(pieceId: string | null) {
  setActivePieceId(pieceId);
}
```

- التبديل يستعيد الرسم الهندسة للقطعة المحددة
- لا يُسرب artwork بين القطع

### إزالة منتج

```typescript
function removeProductFromMember(pieceId: string) {
  // يزيل القطعة ويحتفظ بالعضو
  // يحدد قطعة أخرى إذا كانت متاحة
}
```

## 3. إعادة تعيين التصميم المشترك

### إعادة تعيين قطعة واحدة

```typescript
function resetPieceToShared() {
  // تحوّل القطعة المحددة إلى shared mode
  // تحفظ previousPersonalization للـ undo
}
```

### إعادة تعيين الجميع (Global Reset)

```typescript
function resetAllToShared() {
  // تأكيد المستخدم أولاً
  // تحوّل جميع القطع إلى shared mode
  // تحفظ previousPersonalization لكل قطعة
  // تحتفظ بالبيانات الوصفية (أسماء، ألوان، مقاسات)
}
```

**السلوك:**
- إزالة independent artwork و personal text
- الحفاظ على recipient metadata
- استعادة الرسم المشترك مع refit لكل منتج

## 4. حماية السلة (Cart Protection)

تمت إضافة فحص قبل إرسال السلة:

```typescript
const totalPieces = countProductPieces(s);
if (totalPieces > members.length) {
  // تحذير للمستخدم
  if (!window.confirm(message)) return;
}
```

**الشرط:** إذا كان عدد القطع أكبر من عدد الأعضاء → تحذير

## 5. الملفات المعدلة

| الملف | التغيير |
|-------|---------|
| `src/components/matching/MatchingStudio.tsx` | إضافة product navigator، state، reset functions، cart protection |
| `src/components/matching/studio.module.css` | أنماط CSS للمنتقي |
| `tests/production/matching03a3-product-navigator.mts` | اختبارات جديدة (15 اختبار) |

## 6. نتائج الاختبارات

### MATCHING-03A3.3 (Product Navigator)

```
✔ Three Members with Seven Products (4 tests)
✔ Adding Product Without Creating Another Member (1 test)
✔ Product Navigator State (1 test)
✔ Shared Design Reset (3 tests)
✔ Independent Artwork Isolation (1 test)
✔ Product Count and Pricing (2 tests)
✔ Cart Protection Logic (2 tests)
✔ Remove Product Preserves Member (1 test)

ℹ tests 15
ℹ pass 15
ℹ fail 0
```

### MATCHING-03A3.1 + 03A3.2 (Regression)

```
ℹ tests 32
ℹ pass 32
ℹ fail 0
```

## 7. ما تم التحقق منه

✅ ثلاثة أعضاء وسبعة منتجات
✅ إضافة منتج دون إنشاء عضو جديد
✅ منتقي المنتجات الصحيح لكل عضو
✅ التبديل بين القطع دون فقدان artwork
✅ تحرير منتج دون التأثير على القطع الشقيقة
✅ انتشار الرسم المشترك
✅ عزل artwork المستقل
✅ إعادة تعيين قطعة واحدة للتصميم المشترك
✅ إعادة تعيين الجميع مع تأكيد و undo
✅ الأعداد والتسعير الصحيح
✅ حماية السلة متعددة القطع

## 8. القيود المتبقية

- **المعاينة grouped**: لم تُنفذ بعد (03A3.4)
- **استمرار مسودة الـ 3A3.3**: لم تُختبر مع Firebase
- **تفاعل المتصفح**: لم يُختبر فعليًا

---

**MATCHING-03A3.3 PASS — READY FOR 03A3.4**