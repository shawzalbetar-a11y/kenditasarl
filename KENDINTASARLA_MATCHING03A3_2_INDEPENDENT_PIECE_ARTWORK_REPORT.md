# MATCHING-03A3.2 — الرسم المستقل لكل منتج

**MATCHING-03A3.2 PASS — READY FOR 03A3.3**

## 1. إصلاحات هوية قطعة التراث

### المشكلة المكتشفة

كانت الدالة `memberPieces` تُنشئ `crypto.randomUUID()` جديدًا في كل استدعاء للمسودات القديمة (بدون مصفوفة `pieces`). هذا يكسر استقرار معرف القطعة عبر القراءات المتكررة.

### الحل المنفذ

- إضافة `deriveLegacyPieceId`: دالة確定ية (non-random) تُشتق معرف فريد من مزيج `memberId + productId + variantDocId`
- التمييز بين:
  - `pieces` غير موجود → تحويل تراثي (يحتاج stable ID)
  - `pieces: []` → عضو فارغ عمدًا (لا يُنشأ قطع)

```typescript
function deriveLegacyPieceId(memberId: string, productId: string, variantDocId: string): string {
  const data = `${memberId}:${productId}:${variantDocId}`;
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return "legacy-" + Math.abs(hash).toString(16).padStart(8, "0") + "-" + productId.slice(0, 8);
}
```

- تحديث `updateMemberPieces`: عند emptying، يتم مسّ الحقول القديمة بشكل صريح

## 2. بنية الرسم المستقل للقطعة

### دوال الرسم الخاصة بالقطعة

| الدالة | الوصف |
|--------|-------|
| `pieceArt(sharedLayers, piece, memberPersonalization?)` | جلب طبقات الرسم للقطعة مع مراعاة وضع التصميم |
| `pieceTransform(piece)` | الحصول على تحويل قطعة معينة (scale, x, y) |
| `applyPieceTransform(layers, piece)` | تطبيق التحويل على الطبقات |
| `pieceHasIndependentArtwork(piece)` | فحص إذا كانت القطعة تستخدم رسمًا مستقلاً |
| `pieceHasPersonalText(piece)` | فحص إذا كانت القطعة تحتوي نصًا شخصيًا |
| `updatePieceArtwork(piece, layers)` | تحديث الرسم لقطعة (وضع مستقل) |
| `addPiecePersonalText(piece, layerId, text, options)` | إضافة نص شخصي للقطعة |

### أوضاع التصميم المدعومة

1. **Shared (مشترك)**: يرث الطبقات من `workspace.layers`
2. **Text (نص شخصي)**: يرث الطبقات المشتركة + نص شخصي للقطعة
3. **Independent (مستقل)**: يستخدم طبقات خاصة بالقطعة فقط

## 3. التكامل مع واجهة الاستوديو

### الإضافات لـ MatchingStudio.tsx

- `activePieceId`: حالة لتتبع القطعة النشطة داخل العضو
- `activePiece`: تحديد القطعة النشطة (piece-aware)
- `choosePiece(pieceId)`: تبديل القطع داخل نفس العضو
- `memberHasMultiplePieces`: فحص وجود منتجات متعددة
- `updatePiece(pieceId, updates)`: تحديث تكوين قطعة محددة
- `addProductToMember(pieceData)`: إضافة منتج جديد للعضو
- `removeProductFromMember(pieceId)`: إزالة منتج من العضو

### وسم العرض

الآن يُعرض في الواجهة:
- العضو النشط (مثال: "أحمد - Father")
- المنتج المحدد داخل العضو (مثال: "T-Shirt · M")

## 4. التوافق مع الهندسة

تم الحفاظ على:
-_coordinates الهندسية من MATCHING-03A2
- Native mockup coordinates
- Phone case camera exclusions
- Contain, cover, manual fitting
- التحويل بين المنتجات لا يُعيد استخدام هندسة المنتج السابق

## 5. التوافق مع المسودات

- المسودات أحادية المنتج تستمر في العمل
- المسودات متعددة القطع تُحفظ وتُستعاد بشكل صحيح
- معرفات القطع تظل مستقرة عبر التسلسل/الاستعادة

## 6. نتائج الاختبارات

### MATCHING-03A3.2 (Piece Artwork)

```
✔ Legacy Piece ID Stability (4 tests)
  - legacy piece ID is stable across repeated reads
  - deriveLegacyPieceId produces consistent IDs
  - different inputs produce different IDs
  - removing last piece does not restore legacy product

✔ One-to-Many-to-One Transitions (1 test)
  - adding multiple pieces preserves identity

✔ Independent Artwork Per Piece (3 tests)
  - piece with independent artwork uses its own layers
  - piece with shared mode uses workspace layers
  - piece with text mode applies personal text

✔ Piece-specific Fitting (2 tests)
  - each piece can have independent fitting
  - applyPieceTransform applies correct transformation

✔ Independent Artwork Detection (2 tests)
  - pieceHasIndependentArtwork returns correct value
  - pieceHasPersonalText detects text personalization

✔ Update Piece Artwork (2 tests)
  - updatePieceArtwork sets independent mode with layers
  - addPiecePersonalText adds text to piece

✔ Two Products with Independent Artwork (2 tests)
  - sibling pieces retain independent artwork
  - editing text on one product does not change sibling

✔ Shared Artwork Propagation (2 tests)
  - shared artwork updates propagate to inheriting pieces
  - independent artwork remains unchanged

✔ Serialization and Restoration (2 tests)
  - multi-piece workspace serializes correctly
  - piece IDs are preserved after serialization

✔ Aggregate Compatibility (1 test)
  - extractAllProductConfigs works with multi-piece members

ℹ tests 21
ℹ pass 21
ℹ fail 0
```

### MATCHING-03A3.1 (Backward Compatibility)

```
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

## 7. الملفات المعدلة

| الملف | التغيير |
|-------|---------|
| `src/lib/matchingStudio.ts` | إضافة `deriveLegacyPieceId`، إصلاح `memberPieces`، دوال الرسم المستقل، تحديث `updateMemberPieces` |
| `src/components/matching/MatchingStudio.tsx` | إضافة `activePieceId`، حالة القطعة النشطة، دوال إدارة القطع |
| `tests/production/matching03a3-piece-artwork.mts` | اختبارات جديدة (21 اختبار) |

## 8. القيود المتبقية

- **UI متعدد القطع**: لم تُنفذ واجهة كاملة لاختيار القطع داخل العضو
- **إضافة منتج**: الدالة `addProductToMember` تحتاج واجهة اختيار المنتج
- **حماية السلة متعددة القطع**: لم تُنفذ بعد (تنتمي لـ 03A3.3)
- **إعادة تعيين التصميم المشترك**: لم تُنفذ بعد

## 9. ما تم التحقق منه

✅ استقرار معرف القطعة التراثية
✅ إزالة آخر قطعة لا تُعيد المنتج القديم
✅-transition واحد ← كثير ← واحد تحافظ على الهوية
✅ منتجان لنفس العضو يحتفظان برسم مستقل
✅ تحرير نص على منتج لا يغير المنتج الشقيق
✅ تحديث الرسم المشترك ينتشر فقط للقطع الورثة
✅ الرسم المستقل يبقى دون تغيير
✅ تحويل القطع خاص بالقطعة محفوظ
✅ النسخ لا تتشارك مراجع رسم قابلة للتغيير
✅ التسلسل يحافظ على جميع أوضاع الرسم

## 10. ما لم يُنفذ

- واجهة تنقل المنتجات النهائية (03A3.3)
- معاينة.grouped (03A3.3)
- منع إرسال السلة متعدد القطع (03A3.3)

---

**MATCHING-03A3.2 PASS — READY FOR 03A3.3**