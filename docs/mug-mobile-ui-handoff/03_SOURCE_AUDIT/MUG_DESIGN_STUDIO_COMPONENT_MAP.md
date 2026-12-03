# Kendin Tasarla — Mug Design Studio Component Map & Architecture

**Document ID:** `MUG_DESIGN_STUDIO_COMPONENT_MAP`  
**Product Focus:** Mug Design Studio (`mug-001` Ceramic, Magic, Inner Color)  
**System Target:** React / Next.js Component Hierarchy, Interfaces, Hooks, State Stores  
**Status:** Complete Architectural Map  
**Date:** 2026-11-19  

---

## 1. High-Level Architecture Diagram

```mermaid
graph TD
    Page["[locale]/design-studio/[[...productId]]/page.tsx"] --> Layout["Header.tsx (Layout & Navigation)"]
    Page --> Studio["DesignStudio.tsx (Root Studio Container)"]
    
    Studio --> Selector["ProductSelector.tsx (Variant, Mode & Color Strip)"]
    Studio --> Canvas["FabricCanvas.tsx (Fabric.js & Stage Engine)"]
    Studio --> CartModal["AddToCartModal.tsx (Pricing & Order Options)"]
    Studio --> ValidModal["ValidationModal.tsx (Print Resolution & Safe Zone Checks)"]
    Studio --> GuideModal["PlacementGuideModal.tsx (Print Area Dimensions Modal)"]
    
    Canvas --> Backdrop["MugPanoramicSheetBackdrop.tsx (Sublimation Sheet SVG / Texture)"]
    Canvas --> Guides["MugPanoramicGuidesOverlay.tsx (Left/Center/Right Zones & Handle Gap)"]
    Canvas --> Live3D["Mug3DStage.tsx (Real-Time Three.js Cylinder in Mobile/Desktop)"]
    Canvas --> Modal3D["Mug3DPreviewModal.tsx (Full 3D Interactive Modal with Pour Animation)"]
    Canvas --> MobileText["MobileTextToolbar.tsx (Fixed Bottom Typography Tools)"]
    Canvas --> Layers["LayerPanel.tsx (Object Stacking, Lock, Visibility, Delete)"]
    Canvas --> MediaDrawer["UserMediaSidebar.tsx (Uploads, Sticker Catalog & Categories)"]
```

---

## 2. Component Inventory & Responsibility Breakdown

### 2.1 Top-Level Page & Layout
- **Path:** `src/app/[locale]/design-studio/[[...productId]]/page.tsx`
  - **Role:** Route handler and server-side metadata resolver for `/design-studio/mug-001`.
  - **Params:** `params.locale` (`'tr' | 'ar' | 'en'`), `params.productId` (`['mug-001']`).
  - **Data Fetching:** Fetches product document from Firestore collection `products` matching `id == 'mug-001'`.
  - **Client Hydration:** Wraps content with `NextIntlClientProvider` and instantiates `<DesignStudio initialProduct={product} />`.

- **Path:** `src/components/layout/Header.tsx`
  - **Role:** Global store navigation and brand header.
  - **Props:** None (reads route params & global context).
  - **Controls:**
    - Logo link (`KENDİN TASARLA`) navigating to `/`.
    - Language switcher dropdown (`Türkçe`, `العربية`, `English`).
    - User account icon / profile trigger.
    - Cart icon with dynamic count pill.

### 2.2 Studio Orchestration
- **Path:** `src/components/editor/DesignStudio.tsx`
  - **Role:** Top-level state coordinator managing product selection, active color, pricing updates, modal visibility, and persistence triggers.
  - **State Variables:**
    - `currentProduct: Product`
    - `selectedColor: string` (e.g. `'white'`, `'black'`, `'red'`)
    - `selectedSize: string` (e.g. `'11oz'`, `'15oz'`)
    - `activePlacement: string` (`'mug_full_wrap' | 'mug_front' | 'mug_two_sided'`)
    - `activeTab: string` (`'stickers' | 'upload' | 'text' | 'layers' | 'settings'`)
    - `isCartModalOpen: boolean`
    - `isValidationModalOpen: boolean`
    - `isGuideModalOpen: boolean`
  - **Methods & Handlers:**
    - `handleColorChange(color: string)`
    - `handlePlacementChange(placementId: string)`
    - `handleAddToCart()`
    - `handleSaveDraft()`

### 2.3 Canvas & Stage Engine
- **Path:** `src/components/editor/FabricCanvas.tsx`
  - **Role:** Core graphics engine wrapping Fabric.js (`fabric.Canvas`). Manages responsive viewport sizing, active object selections, transformation handles, history (Undo/Redo), print boundaries, and production snapshots.
  - **Ref Hooks:**
    - `canvasContainerRef: HTMLDivElement` (outer stage container)
    - `mockupContainerRef: HTMLDivElement` (responsive canvas wrapper observed by ResizeObserver)
    - `fabricCanvasRef: MutableRefObject<fabric.Canvas | null>`
  - **Key State Variables:**
    - `canvasReady: boolean`
    - `history: string[]` & `historyIndex: number`
    - `activeObject: fabric.Object | null`
    - `mobilePanoramaView: '2d' | 'live_3d'`
    - `mug3DPreviewOpen: boolean`
    - `failedUploads: Set<string>`
    - `showSafeZone: boolean`
    - `isPanning: boolean`
  - **Mug-Specific Logic:**
    - Detects `isMugProduct` via `product.id.startsWith('mug-') || product.type === 'mug'`.
    - Detects `isMugPanoramicWorkspace` when `activePlacement === 'mug_full_wrap'`.
    - Applies `MUG_PANORAMA_SHEET_WIDTH = 1840` and `MUG_PANORAMA_SHEET_HEIGHT = 760`.
    - Syncs live canvas render to `liveMugTextureUrl` for 3D cylinder.

### 2.4 Mug Specialized 2D Sub-Components
- **Path:** `src/components/editor/MugPanoramicSheetBackdrop.tsx`
  - **Role:** Renders the calibrated physical sublimation paper template backdrop behind the Fabric.js canvas in 360° Wrap mode.
  - **Visual Elements:** Subtle ceramic texture, rounded sheet corners, dimension labels (23.0 × 9.5 cm).

- **Path:** `src/components/editor/MugPanoramicGuidesOverlay.tsx`
  - **Role:** Non-printing dashed guides overlay showing:
    - **Left Zone (35%):** Faces away from drinker when held with right hand (or front view from left).
    - **Center Zone (30%):** Direct front face opposite the handle.
    - **Right Zone (35%):** Faces drinker when held with right hand.
    - **Handle Margin (≤1.0 cm):** Red dashed clearance line indicating sublimation heat clamp boundary near handle.

### 2.5 Mug Specialized 3D Sub-Components
- **Path:** `src/components/editor/Mug3DStage.tsx`
  - **Role:** Lightweight real-time Three.js / WebGL cylindrical viewport embedded directly in the canvas stage.
  - **Props:**
    - `textureUrl: string` (live dataURL from 2D canvas)
    - `color: string` (mug base ceramic color)
    - `style: 'standard' | 'magic' | 'inner_color'`
    - `accentColor?: string` (handle & rim color for inner-color mugs)
    - `cameraAngle?: number`
    - `autoRotate?: boolean`
  - **Features:** OrbitControls touch gestures (pinch zoom, drag rotate), specular ceramic highlights.

- **Path:** `src/components/editor/Mug3DPreviewModal.tsx`
  - **Role:** Full-screen high-fidelity interactive 3D inspection modal.
  - **Interactive Features:**
    - Preset camera angle buttons: `Ön (Front)`, `Sol (Left)`, `Kulp (Handle)`, `Tam Sarım (Full Wrap)`.
    - Heat reveal simulation slider (`Sıcak İçecek / Magic Pour`) for thermochromic Magic Mugs.
    - Realistic studio lighting, floor shadows, and rim gloss.

### 2.6 Toolbars & Drawers
- **Path:** `src/components/editor/MobileTextToolbar.tsx`
  - **Role:** Dedicated fixed bottom bar rendered on mobile when a text object is selected on canvas.
  - **Controls:** Font family selector, font size slider/stepper, text color palette swatches, bold (`B`), italic (`I`), alignment (`Left`, `Center`, `Right`), curved text arc toggle, and close/done button.

- **Path:** `src/components/editor/LayerPanel.tsx`
  - **Role:** Layer hierarchy drawer displaying all objects on the active print face.
  - **Features:** Drag-to-reorder, layer locking (prevents accidental touch drag), layer visibility toggle (hide/show), and delete layer.

- **Path:** `src/components/editor/UserMediaSidebar.tsx`
  - **Role:** Slide-over drawer housing:
    - Category tabs (`E-Ticaret`, `Yaz`, `Doğa`, `Emoji`, `Tipografi`, `Retro`).
    - Sticker grid cards with free/paid pricing pills.
    - Artwork upload dropzone with progress indicator.

---

## 3. Custom Hooks & Service Libraries

| Hook / Library | File Location | Purpose & Consumer |
| :--- | :--- | :--- |
| `useAuth` | `src/context/AuthContext.tsx` | Provides user identity, Firebase ID token, and sign-in state to `FabricCanvas.tsx` and `cloudinaryClient.ts`. |
| `useCart` | `src/context/CartContext.tsx` | Manages cart line items, pricing, discounts, and dispatch to Firestore `/carts/{userId}`. |
| `useTranslations` | `next-intl` | Provides localized copy (`Editor.*`, `Common.*`, `Mug.*`) across TR, AR, and EN. |
| `mugMeta.ts` | `src/lib/mugMeta.ts` | Single source of truth for mug constants: dimensions, physical mm, camera angles, sublimation sheet sizes, and mug style detection. |
| `cloudinaryClient.ts`| `src/lib/cloudinaryClient.ts`| Handles client multipart file upload, token injection, and error formatting. |
| `productionRenderer.ts`| `src/lib/productionRenderer.ts`| Generates 300 DPI high-resolution CMYK/RGB print files from canvas snapshots. |
