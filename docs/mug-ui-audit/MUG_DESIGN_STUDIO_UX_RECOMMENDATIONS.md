# Kendin Tasarla — Mug Design Studio Mobile UX/UI Redesign Recommendations

**Document ID:** `MUG_DESIGN_STUDIO_UX_RECOMMENDATIONS`  
**Product Focus:** Mug Design Studio (`mug-001` Ceramic, Magic, Inner Color)  
**Target Viewport:** Mobile Portrait (360px - 414px width, e.g. iPhone 13/14 390x844, iPhone X 375x812, Android 360x800) & Landscape  
**Target Redesign Agent:** ChatGPT UI/UX Designer / Product Designer  
**Date:** 2026-11-19  

---

## 1. Executive Summary & Purpose

The Mug Design Studio in Kendin Tasarla features exceptional engineering capabilities:
- Real-time 360° cylindrical Three.js 3D rendering.
- Exact mm-calibrated 1840×760 panoramic sublimation flat sheets.
- 3 distinct print modes (`mug_full_wrap`, `mug_front`, `mug_two_sided`).
- Rich multi-layer graphic, sticker, text, and artwork upload systems.

However, the current mobile user experience suffers from layout friction, canvas resizing upon selection, split control bars, and thumb-unfriendly navigation. This document provides concrete, actionable UI/UX architecture and ergonomic recommendations specifically formatted for ChatGPT to design modern, high-converting mobile screens.

---

## 2. Critical Problem 1: Canvas Shrink on Object Selection (The 21px Drop)

### The Diagnostic Finding
In the current implementation, when a user taps any text or graphic object on the panoramic canvas:
1. `FabricCanvas.tsx` renders `<div className="lg:hidden ...">{renderActiveObjectToolbar('inline')}</div>` directly inside `canvasContainerRef` above `mockupContainerRef`.
2. This toolbar consumes ~108px of vertical flex layout space.
3. The remaining flex height for `mockupContainerRef` drops from **194px down to 173px** (a measured loss of 21 vertical pixels).
4. `ResizeObserver` detects this container size reduction and executes `updateStageDimensions()`.
5. `scale = Math.min(innerW / nativeWidth, innerH / nativeHeight)` recalculates with a smaller `innerH`, causing the entire canvas to visibly scale down and jump upward.
6. When the user taps outside to deselect, the toolbar unmounts, the container expands, and the canvas jumps back to its original size.

### Recommended UX Solutions for ChatGPT Redesign
Choose one of the following architectural redesign patterns:

#### Recommendation A (Best Practice — Floating Contextual Pill):
- Never insert the object toolbar into the document flow (`display: flex` / `shrink-0`).
- Render the object toolbar as an absolute floating pill (`position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); z-index: 40`).
- Because it floats above the stage without occupying layout height, `mockupContainerRef` dimensions remain 100% constant.
- The canvas will never shrink, scale, or shift position when objects are selected.

#### Recommendation B (Bottom Docked Contextual Sheet):
- When an object is selected, animate the primary bottom navigation bar (`Grafikler`, `Görsel Yükle`, `Metin`, `Katmanlar`, `Kontrol`) into a specialized **Object Action Deck** (e.g., `Delete`, `Duplicate`, `Align Center`, `Layer Up/Down`, `Edit`).
- The bottom bar occupies a fixed height (e.g. 64px) whether in "Global Mode" or "Selected Object Mode".
- This provides 0 layout shift and places editing actions directly under the user's thumb.

---

## 3. Ergonomic Thumb-Zone Architecture for Mobile

```
+------------------------------------------+
|  Top Safe Area (Battery, Notch, Island)   |  <- Status Bar
+------------------------------------------+
|  [< Back]  KENDİN TASARLA   [3D] [Cart(2)]|  <- Unified Header (48px)
+------------------------------------------+
|  MODE CHIPS: (•) 360° Wrap  ( ) Ön  ( ) Çift |  <- Sticky Horizontal Pills (36px)
+------------------------------------------+
|                                          |
|                                          |
|          FIXED CANVAS STAGE              |  <- PROTECTED VIEWPORT
|     (Zero Layout Shift Guaranteed)       |     Aspect ratio 2.42 locked
|                                          |
|                                          |
+------------------------------------------+
|  [Undo] [Redo] [Guides]        [Zoom 100%]|  <- Floating Micro Toolbar (32px)
+------------------------------------------+
|       NATURAL THUMB REACH ZONE           |
|                                          |
|  +------------------------------------+  |
|  | Contextual Object Pill / Controls  |  |  <- Easy Reach (48px)
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | [Grafik] [Yükle] [Metin] [Katman]  |  |  <- Bottom Navigation (60px)
|  +------------------------------------+  |
|  |  [Fiyat: 175 TL]   [Sepete Ekle ->] |  |  <- Sticky Bottom CTA (52px)
+------------------------------------------+
|             Home Indicator               |
+------------------------------------------+
```

### Thumb Reach Guidelines
1. **Never place primary editing actions at the top of the mobile screen:** Moving Undo/Redo or Delete to the top corners requires awkward two-handed phone adjustments.
2. **Sticky Dual Action Footer:**
   - Left side: Dynamic real-time price badge (`175 ₺` with subtle "+25 ₺ 360° Wrap" tooltip).
   - Right side: High-contrast primary action button (`Sepete Ekle` / Add to Cart, min 48px height, 44px touch target).
3. **Drawer vs Modal:**
   - On mobile, replace all centered floating modals (such as the Placement Guide and Layers) with smooth draggable **Bottom Sheets** (swipe-down to dismiss, half-expanded and full-expanded snap points).

---

## 4. Consolidating the Header & Canvas Controls

### Current State:
- Currently, mobile displays **3 stacked bars**:
  1. Store Header (`Header.tsx`): 56px height.
  2. Canvas Stage Header (`Top Canvas Bar`): 44px height.
  3. Product Selection Bar (`ProductSelector.tsx`): 48px height.
  - **Total consumed top space: 148px!**

### Redesign Recommendation:
- Collapse into a **Single Dynamic Header Bar (52px)**:
  - Left: Back arrow icon (`←`) with product thumbnail.
  - Center: Product title with quick-switch dropdown (`Seramik Kupa 11oz ▾`).
  - Right: Quick 3D Preview toggle icon (`[3D]`) + Cart badge (`🛒 (1)`).
- Move print mode switches (`360° Tam Sarım`, `Tek Yüz`, `Çift Yüz`) into a horizontally scrollable pill strip immediately above the canvas stage (consuming only 36px).
- This reclaims **over 60px of vertical screen real estate**, allowing the mug canvas to render at maximum clarity.

---

## 5. 3D Preview UX Transitions

### Current State:
- Mobile currently toggles between `2d` and `live_3d` via segmented buttons, or launches the full Three.js modal.
- In `live_3d`, the user can rotate the cup, but cannot edit objects simultaneously.

### Redesign Recommendation:
1. **Interactive Picture-in-Picture (PiP) or Floating 3D Badge:**
   - In 2D panoramic flat mode, show a small floating circular or rounded 3D preview thumbnail in the bottom corner (e.g. 72×72px).
   - As the user types text or moves stickers on the flat sheet, the 3D thumbnail rotates automatically to face the edited area, providing immediate spatial comprehension.
   - Tapping the 3D thumbnail expands it into an immersive full-screen 3D inspect view with smooth physics, angle presets (`Ön`, `Kulp`, `Arka`), and the signature hot liquid reveal animation for Magic Mugs.

---

## 6. Color & Material Selection Integration

### Current State:
- Mug color selection is currently embedded inside the placement options or hidden when standard white is active.
- Magic mugs and inner-color mugs need distinct color selectors.

### Redesign Recommendation:
- Display a floating horizontal swatch palette directly beneath the canvas stage:
  - For Standard Mug: `Beyaz (White)`.
  - For Magic Mug: `Siyah Mat (Matte Black) -> Isı ile Beyaz (Heat Reveal)`.
  - For Inner Color Mug: Circle swatches showing dual colors (White exterior with Red/Blue/Black/Yellow interior & handle).
- Swatch touch targets must be at least 36×36px with clear active selection rings.

---

## 7. Internationalization (i18n) & RTL Safeguards

1. **RTL Symmetry:**
   - In Arabic (`/ar`), ensure the bottom bar icons, toolbars, and swipeable sheets mirror their animation origin from right-to-left.
   - Ensure numbers, prices, and dimensions retain standard format: `١٧٥ ر.س` or `175 ₺`, and `1840 × 760 px`.
2. **Turkish Fashion & POD Terminology Enforcement:**
   - Strictly ban the word `"Konum"` when referring to mug print areas. Always use `"Baskı Alanı"` or `"Yerleşim"`.
   - Brand name must strictly appear as `"KENDİN TASARLA"` or `"Kendin Tasarla"`.
