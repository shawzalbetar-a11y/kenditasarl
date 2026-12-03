# MATCHING-03A3.1 — بنية المنتج متعددة الأعضاء

**MATCHING-03A3.1 PASS — READY FOR 03A3.2**

## 1. قيود البنية السابقة

كانت المشكلة الأساسية أن كل `Member` يجمع بين هوية المستلم ومنتج واحد فقط. الحقول التالية كانت مرتبطة مباشرة داخل `memberSchema`:

- `productId`, `variantDocId`, `size`, `face`, `placementId`, `revision`
- `geometryKey`, `geometryFamily`, `offerKey`
- `quantity`, `scaleMultiplier`, `fitting`
- `personalization`, `previousPersonalization`

لم يكن هناك فصل بين هوية العضو ( receiver/ recipient) وبين قطعة المنتج ( product piece). عند إضافة منتج ثانٍ لنفس العضو، كان يُنشأ عضو جديد مما يؤدي إلى ازدواجية هوية المستلم.

## 2. بنية العضو والقطعة الجديدة

### Piece Schema (قطعة المنتج)

```typescript
export const pieceSchema = z.object({
  id: key,                    // pieceId فريد ومستقر
  memberId: key,              // مرجع إلى العضو الأب
  productId: z.string().max(128),
  variantDocId: z.string().max(128),
  size: z.string().max(50),
  face: z.string().max(50),
  placementId: z.string().max(100),
  revision: z.string().max(64),
  geometryKey: z.string().length(64).optional(),
  geometryFamily: z.string().length(64).optional(),
  offerKey: z.string().length(64).optional(),
  quantity: z.number().int().min(1).max(30),
  scaleMultiplier: z.number().min(0.1).max(1).optional(),
  fitting: z.object({...}).optional(),
  personalization: personalizationSchema,
  previousPersonalization: personalizationSchema.optional(),
});
```

### Member Schema (محدث)

يحتفظ بالحقول القديمة للتوافق الخلفي، ويضيف مصفوفة `pieces` اختيارية:

```typescript
export const memberSchema = z.object({
  // ... الحقول القديمة (التوافق الخلفي)
  productId: z.string().max(128),
  variantDocId: z.string().max(128),
  // ... باقي الحقول
  
  // الحقول الجديدة للمنتجات المتعددة
  pieces: z.array(pieceSchema).max(10).optional(),
});
```

### العلاقة

- **عضو واحد ← عدة قطع**: يمكن للعضو拥有 1-10 قطع
- ** pieceId فريد**: كل قطعة لها معرفها المستقل
- **partition**: القطعة تحتفظ بـ `memberId` للربط بالعضو

## 3. التوافق مع المسودات الحالية

### التحويل التلقائي

عند استعادة مسودة قديمة (بدون مصفوفة `pieces`)، تتحول الحقول القديمة إلى قطعة واحدة:

```typescript
function memberPieces(member: Member): Piece[] {
  if (!member.pieces || member.pieces.length === 0) {
    if (!member.productId) return [];
    // تحويل تلقائي للقطعة الوحيدة
    return [{
      id: crypto.randomUUID(),
      memberId: member.id,
      productId: member.productId,
      // ... باقي الحقول
    }];
  }
  return member.pieces;
}
```

### الحفظ

عند وجود قطعة واحدة فقط، تُستخدم الحقول القديمة (التوافق مع API الحالي). عند وجود قطع متعددة، تُحفظ مصفوفة `pieces`.

## 4. عمليات الحالة المنفذة

أضيفت إلى `useWorkspace.ts`:

| الدالة | الوصف |
|--------|-------|
| `addProductToMember(memberId, pieceData)` | إضافة منتج جديد لعضو |
| `selectPiece(memberId, pieceId)` | تحديد قطعة للعرض |
| `updatePiece(memberId, pieceId, updates)` | تحديث تكوين قطعة محددة |
| `removeProductFromMember(memberId, pieceId)` | إزالة قطعة مع الحفاظ على العضو |
| `getMemberProducts(memberId)` | جلب جميع قطع العضو |
| `duplicateProduct(memberId, pieceId)` | تكرار قطعة (مع معرف جديد) |

أضيفت إلى `matchingStudio.ts`:

| الدالة | الوصف |
|--------|-------|
| `newPiece(memberId)` | إنشاء قطعة جديدة |
| `memberPieces(member)` | جلب القطع (يتضمن التحويل التلقائي) |
| `memberHasPieces(member)` | فحص وجود قطع |
| `updateMemberPieces(member, pieces)` | تحديث جميع القطع |
| `addPieceToMember(member, piece?)` | إضافة قطعة للعضو |
| `removePieceFromMember(member, pieceId)` | إزالة قطعة من العضو |
| `updatePieceInMember(member, pieceId, updates)` | تحديث قطعة محددة |
| `extractAllProductConfigs(workspace)` | استخراج كل التكوينات للتجميع |
| `countMembers(workspace)` | عدّ الأعضاء |
| `countProductPieces(workspace)` | عدّ القطع الإجمالي |
| `getMembersWithPieces(workspace)` | قائمة الأعضاء مع عدد القطع |

## 5. الملفات المعدلة

| الملف | التغيير |
|-------|---------|
| `src/lib/matchingStudio.ts` | إضافة `pieceSchema`، `Piece` type، دوال إدارة القطع، دوال التجميع |
| `src/components/matching/useWorkspace.ts` | استيراد عمليات القطع، إضافة الدوال للـ hook |

## 6. نتائج الاختبارات المستهدفة

```
✔ creates a new piece with unique ID
✔ adds multiple pieces to same member
✔ updates a specific piece without affecting others
✔ removes one piece while preserving others
✔ three members with seven products scenario
✔ different sizes for same product across members
✔ converts legacy single-product member to piece
✔ serializes and deserializes multi-piece workspace
✔ extracts product configs for aggregate calculations
✔ piece IDs remain stable across operations
✔ each piece has globally unique ID within workspace

ℹ tests 11
ℹ pass 11
ℹ fail 0
```

## 7. القيود المتبقية

- **الواجهة**: لم تُعدّل واجهة الاستوديو بعد. العمليات متاحة برمجيًا فقط.
- **الـ undo/redo**: يعمل على مستوى workspace العام. لا يوجد undo/redo خاص بكل قطعة.
- **الـ selection**: التبديل بين القطع داخل نفس العضو يحتاج تكامل UI.
- **الأصناف المحجوبة**: التحقق من stock و eligibility يستخدم التكوينات المستخرجة من القطع.

## 8. تغييرات Git

هذه المهمة أضافت ملفات جديدة:
- `src/lib/matchingStudio.ts` (محدث - عمليات القطع)
- `src/components/matching/useWorkspace.ts` (محدث - hook operations)
- `tests/production/matching03a3-member-products.mts` (جديد)

لم تُنفذ أي عمليات git (add, commit, push) بناءً على التوجيهات.

## 9. المتابعة المطلوبة لـ 03A3.2

المهام التالية تنتظر:
- محرر التصميم المستقل لكل قطعة
- واجهة تنقل المنتجات النهائية
- إعادة تعيين التصميم المشترك الشامل
- معاينة.grouped UI