# KENDİN TASARLA — HAT-03: Production Integration & Print Geometry Verification Report

- **Date:** 2026-11-26
- **Projects:** Store (`D:\kenditasarl`) & Admin (`D:\kenditasarl\kenditasarl-admin`)
- **Firebase Project:** `kanditasarl`
- **Reference Order:** `ORD-1083` (`orders/0HSb2kKh5T0eK71tfI7m`, item `IDnbydobFlLBy6S0mial`)
- **Product:** Baseball Cap (`81b769e8-e80e-427b-90ad-66835d2dfb30`, Variant `#ffffff_Standard`, White / Standard, Qty `1`)

---

## 1. Real Order `ORD-1083` Snapshot & 4-Face Integrity Verification (Read-Only)

Read-only inspection via Firebase Admin SDK (`kanditasarl`) confirmed the real database document was **never modified**:

- **Order Metadata:** `order_number: "ORD-1083"`, `status: "delivered"`, `locale: "ar"`, `schema_version: 1`.
- **Order Line Item (`items/IDnbydobFlLBy6S0mial`):**
  - `product_id`: `"81b769e8-e80e-427b-90ad-66835d2dfb30"`
  - `variant_id`: `"#ffffff_Standard"`, `variant_doc_id`: `"284f3208-89e0-4337-b9fe-0331b9a6eb6f"`
  - `color`: `"#ffffff"`, `size`: `"Standard"`, `quantity`: `1`
  - `design_type`: `"custom"`, `design_id`: `"90KMNdt0d0BaaEpoPVPC"`
  - `print_method`: `"Sublimation"`, `placement_mode`: `"standard"`
  - `selected_placement_ids`: `["hat_front_crown", "hat_back_arch", "hat_right_side", "hat_left_side"]`
  - `is_immutable_snapshot`: `true`, `snapshot_version`: `1`, `art_version`: `"deee1694e3dc4ddb4f08dadc7e1422166b9083f3b4792da6cdfd2581f040e426"`
- **Snapshot Independence:** All four faces (`front`, `back`, `right_shoulder`, `left_shoulder`) have independent `1000×1000` `FULL_MOCKUP_NATIVE` scenes inside `canvas_json`, independent Cloudinary `preview_images`, and independent entries inside `production_snapshot.coordinateFaces` bound strictly to the purchase-time `production_snapshot.customization_config` (`garmentType: "hat"`, `productType: "hats"`, `printStrategy: "customer_choice"`, `allowedPrintMethods: ["DTF", "Sublimation"]`, `defaultPrintMethod: "Sublimation"`).

| Face ID | Placement ID | Snapshot PrintRect (px) | Physical Size (cm) | Target DPI | `area.printMethod` | Customer `c.printMethod` | `mirror` (`c` / `area`) | `bleed` (mm) | Artwork Object & Asset |
|---|---|---:|---:|---:|---|---|---|---|---|
| `front` | `hat_front_crown` | `271, 300, 458×306` | `11 × 5.5` | `300` | `DTF` | `Sublimation` | `null` / `undefined` | `3` | Vector SVG `group` (74 paths) `stickers/unhbrpatfhuil5etsinl.svg` |
| `back` | `hat_back_arch` | `340, 395, 320×120` | `8 × 3` | `300` | `Sublimation` | `Sublimation` | `null` / `undefined` | `3` | Raster PNG `474×636` `prints/oqxfhgfrj188kgpotjc4.png` |
| `right_shoulder` | `hat_right_side` | `225, 481, 321×125` (raw `320.5×124.58`) | `8.01 × 3.11` | `300` | `Sublimation` | `Sublimation` | `null` / `undefined` | `3` | Raster PNG `474×636` `prints/oqxfhgfrj188kgpotjc4.png` |
| `left_shoulder` | `hat_left_side` | `516, 509, 319×134` (raw `318.89×134.24`) | `7.97 × 3.36` | `300` | `Sublimation` | `Sublimation` | `null` / `undefined` | `3` | Raster PNG `480×644` `prints/aakkzcfk7z67nxihzior.png` |

---

## 2. Admin UI Hat Labels & Localization Fixes (Task 2)

While internal IDs (`front`, `back`, `right_shoulder`, `left_shoulder`) and placement IDs (`hat_front_crown`, `hat_back_arch`, `hat_right_side`, `hat_left_side`) remain untouched for snapshot compatibility:

- Created single-source helper [production-labels.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-labels.ts) with:
  - `resolveOrderItemGarmentType(item)` (resolves `hat` from `design_data.product`, `production_snapshot.customization_config`, `productData.category`, and `selected_placement_ids` prefixes).
  - `getLocalizedFaceLabel(faceKey, garmentType, locale, placementId)` returning Hat labels across `ar`, `tr`, and `en` with **zero** shoulder/sleeve/collar wording:
    - `front`: AR `الجهة الأمامية للقبعة` · TR `Şapka Ön Yüz` · EN `Hat Front`
    - `back`: AR `الجهة الخلفية للقبعة` · TR `Şapka Arka Yüz` · EN `Hat Back`
    - `right_shoulder`: AR `الجانب الأيمن للقبعة` · TR `Şapka Sağ Yan` · EN `Hat Right Side`
    - `left_shoulder`: AR `الجانب الأيسر للقبعة` · TR `Şapka Sol Yan` · EN `Hat Left Side`
  - T-shirts, hoodies, and mugs keep their existing labels intact.
- Updated [orders/[id]/page.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/app/(admin)/orders/[id]/page.tsx) (`getFaceBadgeName`, `getActiveDesignFaces`, `CoordinatesInspectionModal` props, and `ProductionFileGenerator` props).
- Updated [CoordinatesInspectionModal.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/admin/CoordinatesInspectionModal.tsx) to use localized garment-aware face headings and replace `"سم أسفل الياقة"` with `"سم من أعلى الموضع"` for non-apparel items (hats, mugs, phone cases).
- Updated [ProductionFileGenerator.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx) so per-face PNG download links render localized Hat face labels instead of raw keys (`left_shoulder` / `right_shoulder`), and error states render a detailed per-face diagnostics box (`diagnoseProductionItem`).
- Updated [ar.json](file:///d:/kenditasarl/kenditasarl-admin/messages/ar.json), [tr.json](file:///d:/kenditasarl/kenditasarl-admin/messages/tr.json), and [en.json](file:///d:/kenditasarl/kenditasarl-admin/messages/en.json) under `"Production"` with 100% key parity.

---

## 3. Production Pipeline Diagnosis on Unmodified `ORD-1083` (Tasks 3, 4, 5, 6, 7)

Running real `productionPlan(item)` and browser `buildPackage("ORD-1083", item)` against the unmodified Firestore record throws **`CALIBRATION`** (halting on the first face, `left_shoulder`) because the purchase-time snapshot contains **four strict Phase 4 contract blockers**:

1. **`customer_choice` Print Method Conflict on `front` (`CALIBRATION` — FIXED safely):**
   - `ORD-1083` has `printStrategy: "customer_choice"` and `allowedPrintMethods: ["DTF", "Sublimation"]`, and the customer selected `"Sublimation"`, while `front.printArea.printMethod` still held `"DTF"`.
   - Fixed in [production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L82-L87): when `printStrategy === "customer_choice"` and `allowedPrintMethods.includes(c.printMethod)` (and `area.allowedMethods` permits it if set), `productionPlan` now accepts the customer's chosen method instead of rejecting with `CALIBRATION`.
2. **Bleed Conflict (`bleed: 3` mm on all 4 faces vs `MAPPING` — DOCUMENTED, KEPT STRICT PENDING OWNER DECISION):**
   - In Admin's `PrintAreaEditorModal.tsx` and Store/Admin `customizationConfig.ts`, `bleed` defaults to `2–5` mm (`3` mm on all 4 faces of `ORD-1083`) as UI metadata ("هامش الأمان (Bleed - ملم)"). Neither `production-renderer.ts` nor `placementBounds.ts` currently expands output canvases by `bleed`; `production-zip.ts` only writes `bleed` into `production-info.json`.
   - Conversely, [production-plan.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-plan.ts#L91) explicitly throws `MAPPING` for any non-zero `bleed` / `bleedMm`, and the Phase 4 test suite (`tests/production/phase4b.mts:109` & `phase4b-browser.mts:126`) explicitly asserts `bleed: 3 => MAPPING`.
   - **Per Task 5 rule**, `production-plan.ts` was **not** weakened here; instead, Admin's `ProductionFileGenerator` now reports `"هامش الأمان Bleed = 3 مم (عقد الإنتاج الحالي يشترط bleed = 0 للتصدير المباشر)"` clearly per face.
   - **Proposed Options for Product Owner Decision:**
     - *Option A (Guidance-Only Bleed):* Treat `bleed` as safe-margin UI guide only, allow `bleed >= 0` in `production-plan.ts`, keep recording `bleed` in `production-info.json`, and update `phase4b` fixture expectations.
     - *Option B (Physical Expanded Bleed Output):* Keep rejecting zero-expansion `bleed > 0` until `production-renderer.ts` expands PNG dimensions by `2 * round(bleedMm / 25.4 * targetDPI)` px around the print rect.
     - *Option C (Strict `bleed: 0`):* Default `PrintAreaEditorModal.tsx` `bleedMm` to `0` for new/updated product templates and re-issue a `reviewRef` via Admin `coordinate-review` API for legacy orders.
3. **Unset Mirror Calibration (`c.mirror === null` on all 4 faces — `CALIBRATION`, KEPT STRICT):**
   - `area.mirrorHorizontal` was never explicitly set (`undefined`) in the Baseball Cap calibration, producing `coordinateFaces[face].mirror = null`.
   - Phase 4 contracts (`phase4a.mts:80`, `phase4b-browser.mts:124`) strictly require an explicit boolean (`"NONE"` or `"OUTPUT_HORIZONTAL"`), especially critical for `Sublimation`.
4. **Physical-to-Pixel Aspect Ratio Discrepancies (`GEOMETRY`, KEPT STRICT):**
   - `front` (`hat_front_crown`): Snapshot `rect = 458×306 px` (`ratio = 1.49673`) vs `11 × 5.5 cm` (`ratio = 2.00000`) -> **`33.62%` delta** (`> 0.1%`).
   - `back` (`hat_back_arch`): `320×120 px` (`ratio = 2.66667`) vs `8 × 3 cm` (`ratio = 2.66667`) -> **`0.000%` exact match**.
   - `right_shoulder` (`hat_right_side`): `321×125 px` vs `8.01 × 3.11 cm` -> **`0.294%` delta** (already `0.113%` pre-rounding from 2-decimal cm truncation in Admin calibration, amplified by `Math.round()` in `placementBounds.ts`).
   - `left_shoulder` (`hat_left_side`): `319×134 px` vs `7.97 × 3.36 cm` -> **`0.360%` delta** (already `0.147%` pre-rounding + integer pixel rounding).

### Runtime Quality & Error Reporting Improvement (Task 7)
Updated [production-job.ts](file:///d:/kenditasarl/kenditasarl-admin/src/lib/production-job.ts#L64-L88) to attach `{ face, placement, outputKey, lowestDPI }` metadata onto any runtime `Error` thrown during per-face quality/rendering (`LOW_DPI`, `IMAGE`, `FONT`) without changing `err.message`, and updated [ProductionFileGenerator.tsx](file:///d:/kenditasarl/kenditasarl-admin/src/components/ProductionFileGenerator.tsx) to surface structured per-face blocker reasons in AR/TR/EN.

---

## 4. Headless Chromium PNG & ZIP Verification (Tasks 3, 4, 8)

To verify actual rasterization, DPI metadata, SVG/group handling, transparency, and ZIP generation independently of `ORD-1083`'s snapshot blockers:

1. **In-memory simulation on real `ORD-1083` canvas scenes & live Cloudinary assets** (no DB writes; supplying `bleed: 0`, `mirror: "NONE"`, matching `area.printMethod: "Sublimation"`, and rect-proportioned `heightCm`):
   - **ZIP (`ORD-1083`) Contents:** 4 layout PNGs + `raw-assets/` (3 raster PNG assets) + `production-info.json`.
   - `front~hat_front_crown-300dpi-print-layout.png`: `1299×868 px`, `pHYs: 300 DPI (ppu=11811)`, `4/4` transparent corners, `15.79%` non-zero alpha, vector SVG group (74 child paths) rendered cleanly (`effectiveDpi: []`, SVG scalable).
   - `back~hat_back_arch-300dpi-print-layout.png`: `945×354 px` (`8×3 cm`), `pHYs: 300 DPI`, `4/4` transparent corners, `20.31%` non-zero alpha, **`633` Effective DPI**.
   - `right_shoulder~hat_right_side-300dpi-print-layout.png`: `946×368 px`, `pHYs: 300 DPI`, `4/4` transparent corners, `21.11%` non-zero alpha, **`609` Effective DPI**.
   - `left_shoulder~hat_left_side-300dpi-print-layout.png`: `941×395 px`, `pHYs: 300 DPI`, `4/4` transparent corners, `22.76%` non-zero alpha, **`574` Effective DPI**.
2. **Automated 1-Face & 4-Face Hat Export Tests** in [hat03-verification.mts](file:///d:/kenditasarl/tests/production/hat03-verification.mts):
   - 1-face hat (`front`) produces **1** PNG (`front~hat_front_crown-300dpi-print-layout.png`) and **0** empty PNGs.
   - 4-face hat produces **4** independent PNGs (`1299×650`, `945×354`, `709×472`, `709×472` at `300 DPI`) + `production-info.json`.

*(Note on Admin live UI click: browser Admin panel authentication was not signed in during this headless verification run; `buildPackage()` behavior on `ORD-1083` was verified directly by bundling and running the exact Admin production modules inside Playwright Chromium.)*

---

## 5. Verification & Non-Regression Results (Task 9)

All post-edit checks ran after the final edit:

- **`kenditasarl-admin` TypeScript (`npx tsc --noEmit`):** **PASS** (`0` errors)
- **Store JSX & Canvas check (`npm run check:canvas`):** **PASS** (`FabricCanvas.tsx` AST/JSX + TypeScript clean)
- **Store TypeScript (`npx tsc --noEmit`):** **PASS** (`0` errors)
- **`tests/production/hat03-verification.mts` (3 tests):** **PASS (3/3)** — AR/TR/EN Hat labels & dictionary parity, `customer_choice` + strict contract/diagnostics, Chromium 1-face & 4-face PNG/ZIP export
- **`tests/production/phase4a.mts` (4 tests):** **PASS (4/4)** — coordinate spaces, legacy restore, mug wrap, Chrome nested assets/fonts & PNG/ZIP membership
- **`src/lib/coordinateMapping.test.ts` (10 tests):** **PASS**
- **`src/lib/hat02CartValidation.test.ts` (15 combinations + 7 negatives + Admin sync):** **PASS**
- **`src/lib/hat02Integration.test.ts` (5 suites):** **PASS**
- **`src/lib/pricing.test.ts` (15 tests):** **PASS**
- **`tests/production/phase4b.mts` (1 Chromium golden-comparison suite):** **1 pre-existing font subpixel raster diff failure** on `type/front raster difference 230 / 0.6163` (`mean < 0.4` threshold vs stored golden raster); rejection matrix (`bleed`, `mirror`, `aspect`, `font`, `glyph`, `lowDpi`, etc.) & manifest invariants align cleanly and no renderer/font files were modified in HAT-03.
