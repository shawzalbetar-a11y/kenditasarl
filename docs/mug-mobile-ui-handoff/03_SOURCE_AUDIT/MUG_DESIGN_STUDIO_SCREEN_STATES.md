# Kendin Tasarla — Mug Design Studio Screen & Interaction States Map

**Document ID:** `MUG_DESIGN_STUDIO_SCREEN_STATES`  
**Product Focus:** Mug Design Studio (`mug-001` Ceramic, Magic, Inner Color)  
**System Target:** UI/UX State Machine & Visual Transitions  
**Status:** Complete State Inventory (22 Distinct Screen States)  
**Date:** 2026-11-19  

---

## 1. Executive Summary & State Transition Overview

The Mug Design Studio operates as a finite state machine coordinating Canvas graphics, responsive layout viewports, modal dialogs, and slide-over drawers. Below is the master transition diagram connecting the core operational states.

```mermaid
stateDiagram-v2
    [*] --> S01_Initial_Empty

    S01_Initial_Empty --> S02_Canvas_With_Objects: Add Sticker / Upload / Add Text
    S01_Initial_Empty --> S12_Live_3D: Tap 3D Tab
    S01_Initial_Empty --> S13_Full_3D_Modal: Tap Önizleme (Preview)
    S01_Initial_Empty --> S15_Single_Front: Switch to Tek Yüz Mode
    S01_Initial_Empty --> S16_Two_Sided: Switch to Çift Yüz Mode

    S02_Canvas_With_Objects --> S03_Text_Selected: Tap Text Object
    S02_Canvas_With_Objects --> S04_Image_Selected: Tap Image/Sticker Object
    S02_Canvas_With_Objects --> S06_Graphics_Drawer: Tap Grafikler Tab
    S02_Canvas_With_Objects --> S07_Upload_Drawer: Tap Görsel Yükle Tab
    S02_Canvas_With_Objects --> S10_Layers_Drawer: Tap Katmanlar Tab
    S02_Canvas_With_Objects --> S11_Settings_Modal: Tap Kontrol Tab
    S02_Canvas_With_Objects --> S18_Add_To_Cart: Tap Sepete Ekle

    S03_Text_Selected --> S05_Transforming: Drag Handle (Scale/Rotate)
    S03_Text_Selected --> S02_Canvas_With_Objects: Tap Checkmark / Tap Canvas Backdrop

    S04_Image_Selected --> S05_Transforming: Drag Handle (Scale/Rotate)
    S04_Image_Selected --> S02_Canvas_With_Objects: Tap Deselect / Tap Canvas Backdrop

    S07_Upload_Drawer --> S08_Upload_Progress: Select File
    S08_Upload_Progress --> S02_Canvas_With_Objects: Upload Success (Cloud URL)
    S08_Upload_Progress --> S09_Upload_Failure: Upload 503 / Network Error (Fallback Active)

    S15_Single_Front --> S17_Conflict_Modal: Switch from 360° with Overflow Art
    S17_Conflict_Modal --> S15_Single_Front: Confirm Crop / Adjust
    S17_Conflict_Modal --> S01_Initial_Empty: Cancel Switch
```

---

## 2. Complete Screen States Inventory

### State S01: Initial Empty Canvas (360° Panoramic Wrap)
- **State ID:** `MUG_STATE_01_INITIAL_EMPTY`
- **Screenshot:** `MUG_UI_01_INITIAL.png`
- **Entry Condition:** User opens `/tr/design-studio/mug-001` with no saved draft or newly reset canvas.
- **Visual Presentation:**
  - Header: Logo, Language (TR), Cart (0).
  - Mode Bar: `360° Tam Sarım` active, `Tek Yüz` inactive, `Çift Yüz` inactive.
  - View Switcher: `2D Tasarım` active, `3D Canlı` inactive.
  - Stage: Sublimation panoramic sheet (1840×760 aspect 2.42) with light ceramic background and dashed non-printing guides (Sol %35, Orta %30, Sağ %35).
  - Top Canvas Bar: `Önizleme` (active), `Geri Al` (disabled), `Yinele` (disabled), `Sınırlar` (checked).
  - Bottom Navigation: `Grafikler`, `Görsel Yükle`, `Metin`, `Katmanlar`, `Kontrol`.
  - Floating Cart Bar: Price `175 TL` (150 base + 25 wrap fee), `Sepete Ekle` button.
- **Touch Behaviors:** Tapping canvas has no effect; dragging outside pans canvas if zoomed.

---

### State S02: Canvas with Objects (Unselected State)
- **State ID:** `MUG_STATE_02_CANVAS_OBJECTS`
- **Entry Condition:** One or more stickers, uploaded images, or text objects exist on canvas, but none are actively selected (`activeObject === null`).
- **Visual Presentation:** All artwork visible inside panoramic boundary; selection bounding boxes hidden; top Undo button enabled (`historyIndex > 0`).
- **Touch Behaviors:** Tapping any artwork transitions immediately to `S03_Text_Selected` or `S04_Image_Selected`.

---

### State S03: Active Text Object Selected
- **State ID:** `MUG_STATE_03_TEXT_SELECTED`
- **Screenshot:** `MUG_UI_05_TEXT.png` & `MUG_UI_02_OBJECT_SELECTED.png`
- **Entry Condition:** User taps on an existing text element or taps `Metin Ekle`.
- **Visual Presentation:**
  - Blue bounding box with corner scaling handles and rotation handle at top.
  - **Inline Toolbar:** Appears above canvas with `Center Horizontally`, `Duplicate`, `Delete`, and `Layer Order`.
  - **Bottom Dock:** Standard bottom navigation is replaced by `MobileTextToolbar` with font dropdown, size slider, color swatches, bold/italic, arc curvature toggle, and Done (`✓`) button.
  - **Layout Shift:** Stage height decreases by ~21px due to in-flow inline toolbar.
- **Exit Condition:** Tap Done (`✓`) or tap outside on empty canvas area.

---

### State S04: Active Image / Sticker Object Selected
- **State ID:** `MUG_STATE_04_IMAGE_SELECTED`
- **Screenshot:** `MUG_UI_02_OBJECT_SELECTED.png`
- **Entry Condition:** User taps an uploaded graphic or sticker.
- **Visual Presentation:** Bounding box with 8 control handles; inline toolbar displays `Center`, `Flip Horizontal`, `Flip Vertical`, `Duplicate`, `Delete`.
- **Exit Condition:** Tap outside canvas or delete object.

---

### State S05: Object Transforming (Interactive Drag, Scale, Rotate)
- **State ID:** `MUG_STATE_05_TRANSFORMING`
- **Entry Condition:** User touches and drags a corner handle or rotation handle.
- **Visual Presentation:** Real-time transformation; rotation angle tooltip displays current degree (`45°`); print boundary guides change to dashed red if object edges cross safe margins.
- **Exit Condition:** User releases touch (pointerup). State snapshot pushed to Undo history stack.

---

### State S06: Graphics / Sticker Drawer Open
- **State ID:** `MUG_STATE_06_GRAPHICS_DRAWER`
- **Screenshot:** `MUG_UI_03_GRAPHICS.png`
- **Entry Condition:** User taps `Grafikler` in bottom navigation.
- **Visual Presentation:** Slide-over sheet opens from bottom covering the canvas; category chips horizontally scrollable (`E-Ticaret`, `Yaz`, `Doğa`, `Emoji`, `Tipografi`, `Retro`); grid displays sticker cards with thumbnail and price badge (`Ücretsiz` / `15 ₺`).
- **Exit Condition:** Tap close button (`✕`) or tap any sticker card (adds sticker to canvas and closes drawer).

---

### State S07: Artwork Upload Drawer Open
- **State ID:** `MUG_STATE_07_UPLOAD_DRAWER`
- **Screenshot:** `MUG_UI_04_UPLOAD.png`
- **Entry Condition:** User taps `Görsel Yükle` in bottom navigation.
- **Visual Presentation:** Drawer with dashed upload dropzone, file format hints (`PNG, JPG, WebP, SVG, HEIC - max 25MB`), and `Cihazdan Seç` button.
- **Exit Condition:** File selected or close button (`✕`) tapped.

---

### State S08: Artwork Upload In-Progress
- **State ID:** `MUG_STATE_08_UPLOAD_PROGRESS`
- **Entry Condition:** User selects file from native phone picker.
- **Visual Presentation:** Local image instantly placed on canvas with 50% opacity and loading spinner overlay; drawer closes; upload progress bar indicates network dispatch.
- **Exit Condition:** Upload API returns 200 or throws error.

---

### State S09: Artwork Upload Failure (Local Fallback Active)
- **State ID:** `MUG_STATE_09_UPLOAD_FAILURE`
- **Entry Condition:** API returns HTTP 503 or `verifyImageUrlLoadable` times out.
- **Visual Presentation:** Local image remains 100% visible and editable on canvas; orange warning banner displays at top:
  *"Görsel yüklenemedi veya doğrulanamadı. Yerel önizleme korundu; lütfen tekrar yüklemeyi deneyin."*
- **Exit Condition:** User taps retry or deletes the affected image.

---

### State S10: Layers Drawer Open
- **State ID:** `MUG_STATE_10_LAYERS_DRAWER`
- **Screenshot:** `MUG_UI_06_LAYERS.png`
- **Entry Condition:** User taps `Katmanlar` in bottom navigation.
- **Visual Presentation:** Drawer listing all canvas elements sorted by z-index; each row shows thumbnail, object title, lock icon, visibility eye icon, and delete trash icon.
- **Exit Condition:** Tap close (`✕`) or select a layer to focus.

---

### State S11: Placement Guide / Dimension Settings Modal Open
- **State ID:** `MUG_STATE_11_SETTINGS_MODAL`
- **Screenshot:** `MUG_UI_07_SETTINGS.png`
- **Entry Condition:** User taps `Kontrol` tab or clicks placement guide link.
- **Visual Presentation:** Centered modal displaying physical mug dimensions (23.0 × 9.5 cm), DPI specification (300 DPI = 2717 × 1122 px), handle safe distance (1.0 cm), and printing recommendations (Sublimation & DTF).
- **Exit Condition:** Tap backdrop or close button (`✕`).

---

### State S12: Mobile Real-Time 3D View Active
- **State ID:** `MUG_STATE_12_LIVE_3D`
- **Screenshot:** `MUG_UI_08_3D_LIVE.png`
- **Entry Condition:** User taps `3D Canlı` segmented pill in mobile view bar.
- **Visual Presentation:** Canvas replaced by interactive Three.js cylindrical mug stage; real-time texture mapped from 2D canvas; one-finger touch rotates cup horizontally; two-finger pinch zooms in/out.
- **Exit Condition:** User taps `2D Tasarım` tab.

---

### State S13: Full 3D Interactive Inspection Modal Open
- **State ID:** `MUG_STATE_13_FULL_3D_MODAL`
- **Screenshot:** `MUG_UI_09_3D_MODAL.png`
- **Entry Condition:** User taps `Önizleme` (Preview) in top canvas bar.
- **Visual Presentation:** Full-screen modal with dark ambient backdrop, studio lighting, shadow planes, camera preset pills (`Ön`, `Sol`, `Kulp`, `Tam Sarım`), and auto-rotate toggle.
- **Exit Condition:** Tap close button (`✕`) at top right.

---

### State S14: Magic Mug Pour Animation Active
- **State ID:** `MUG_STATE_14_MAGIC_POUR`
- **Entry Condition:** In 3D Modal with a Magic Mug product, user drags the `Sıcak İçecek` slider.
- **Visual Presentation:** Mug outer coating transitions from opaque matte black (`#141414`) to clear gloss, revealing the customer's sublimated artwork beneath.
- **Exit Condition:** User releases slider or closes modal.

---

### State S15: Single Front Print Mode Active
- **State ID:** `MUG_STATE_15_SINGLE_FRONT`
- **Screenshot:** `MUG_UI_10_SINGLE_FRONT.png`
- **Entry Condition:** User taps `Tek Yüz` pill in mode selector.
- **Visual Presentation:** Canvas switches from panoramic sheet to an 800×800 photographic front mockup of the mug; active print area is a centered 8.5×9.0 cm rectangle; base price drops by 25 TL (Wrap upgrade fee removed).
- **Exit Condition:** Switch mode to `360° Tam Sarım` or `Çift Yüz`.

---

### State S16: Two-Sided Print Mode Active
- **State ID:** `MUG_STATE_16_TWO_SIDED`
- **Screenshot:** `MUG_UI_11_TWO_SIDED.png`
- **Entry Condition:** User taps `Çift Yüz` pill in mode selector.
- **Visual Presentation:** Two toggle tabs appear: `Ön Yüz` (Front) and `Arka Yüz` (Back); action button `Tasarımı Karşı Yüze Kopyala` allows instant mirroring of front design to back face; price includes +35 TL two-sided fee.
- **Exit Condition:** Switch mode to `360° Tam Sarım` or `Tek Yüz`.

---

### State S17: Single Face Overflow Conflict Modal
- **State ID:** `MUG_STATE_17_CONFLICT_MODAL`
- **Entry Condition:** User designs across the full 360° wrap (with artwork in Left or Right zones) and attempts to switch to `Tek Yüz` mode.
- **Visual Presentation:** Alert modal warns that elements outside the front zone will be hidden or cropped; options: `Koru ve Kırp` (Proceed & Crop) or `İptal` (Cancel).
- **Exit Condition:** User selects an option.

---

### State S18: Add to Cart Modal Open
- **State ID:** `MUG_STATE_18_ADD_TO_CART`
- **Entry Condition:** User taps `Sepete Ekle` CTA button.
- **Visual Presentation:** Bottom sheet modal displays 3D preview render, itemized pricing (Base + Wrap/Two-Sided + Paid Stickers), quantity stepper (1-99), gift wrapping option, and final `Sepete Ekle` confirmation button.
- **Exit Condition:** Tap confirm (adds to cart and redirects) or cancel (`✕`).

---

### State S19: Validation Warning Modal Open
- **State ID:** `MUG_STATE_19_VALIDATION_WARNING`
- **Entry Condition:** User taps `Sepete Ekle` while artwork has low resolution (<150 DPI) or extends into handle clamp safe zones.
- **Visual Presentation:** Warning list with specific items; button `Yine de Devam Et` (Proceed Anyway) and `Düzelt` (Return to Editor).
- **Exit Condition:** User chooses to proceed or return.

---

### State S20: Mobile Landscape Viewport (812×375)
- **State ID:** `MUG_STATE_20_LANDSCAPE`
- **Screenshot:** `MUG_UI_12_LANDSCAPE_812x375.png`
- **Entry Condition:** User rotates mobile device to landscape.
- **Visual Presentation:** Global header and bottom navigation collapse into a compact vertical side rail; canvas expands to fill maximum width; stage retains 2.414 panoramic aspect ratio.
- **Exit Condition:** User rotates back to portrait.

---

### State S21: Arabic RTL Layout (/ar)
- **State ID:** `MUG_STATE_21_ARABIC_RTL`
- **Screenshot:** `MUG_UI_13_ARABIC_RTL.png`
- **Entry Condition:** User switches language to Arabic or opens `/ar/design-studio/mug-001`.
- **Visual Presentation:** Entire layout mirrors horizontally (`dir="rtl"`); drawer slides from right; back buttons face right; currency displays in Arabic format (`١٧٥ ر.س` / `175 TL`); print zones ordered Right to Left.
- **Exit Condition:** Switch language.

---

### State S22: Desktop Wide Layout (1280×800)
- **State ID:** `MUG_STATE_22_DESKTOP_WIDE`
- **Screenshot:** `MUG_UI_15_DESKTOP_1280x800.png`
- **Entry Condition:** Viewport width >= 1024px.
- **Visual Presentation:** Left side displays sticky tool tabs; center displays panoramic canvas with real-time 3D cylinder docked above the stage; right panel displays layers and real-time order pricing.
- **Exit Condition:** Resize browser window below 1024px.
