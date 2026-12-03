# KENDİN TASARLA — Mobile Mug UI Design Handoff

## Purpose
Mobile-only (below lg / 1024px) redesign of existing mug design studio. Desktop must remain unchanged. Scope initially only `/[locale]/design-studio/...` on mug products, not global store routes. Do not make a new editor engine.

## Image sets
- `01_MUG_EDITOR_REFERENCE/`: concept images 01-10, visual guidance for mug editor.
- `02_OTHER_FLOW_CONCEPTS_OUT_OF_SCOPE/`: images 11-17 showing save/cart/order/shipping/product-picker concepts; NOT permission to implement or alter these pages. Some contain features not in source.
- `03_SOURCE_AUDIT/`: Antigravity ground-truth audit, structured handoff, real screenshots and controls list.

## Key distinctions
1. Illustrative designs are NOT pixel-perfect specs or authoritative inventories. UI screenshots may contain imagined functions, inconsistent prices, labels, 3D mug depictions, effects, and mock brand colors. Verify every control against source and real component state.
2. Production uses Fabric.js 2D flat panoramic sheet `mug_full_wrap`, 1840x760 px at 23 x 9.5 cm. 3D mug is separate real Three.js preview (`Mug3DStage`). Do not accidentally replace the editable 2D canvas with a fake interactive mug bitmap.
3. Three modes: `mug_full_wrap`, `mug_front`, `mug_two_sided`. Mug variants standard, magic, inner_color; sizes 11oz, 15oz where configured. 85 controls were enumerated in audit: do not reduce coverage.
4. Selecting an object must cause zero layout shift; `mockupContainerRef` dimensions, zoom, pan, object coords must remain unchanged before/after toolbars. Never mount a second Fabric canvas just for mobile. Contextual toolbar should be fixed-height dock or overlay not influencing stage flex layout.
5. Mobile-only modifications: prefer new presentation components and CSS <1024px; preserve existing desktop DOM behavior. Protect SSR/hydration, stage singleton and persisted drafts. `lg:` breakpoint and landscape conditions.
6. Trust Firebase / server verified asset prices, per-product print config and snapshots. Values displayed in concept images are demonstrative only. No new features from concept image without separate approval.
7. Current documented upload error may involve local Firebase Admin credentials (HTTP 503) or failed Cloudinary URL CORS/timeout. Diagnose actual network error before touching Firebase rules. Do not weaken rules or edit secrets.

## Suggested phases
- 08C.0: screen-to-component mapping and implementation contract only (read only).
- 08C.1: mobile-only shell + stable 2D/3D canvas sizing and selected-object tool dock (scenes 01-02).
- 08C.2: graphics, upload, text, layers, controls sheets (scenes 03-07) with all real tools.
- 08C.3: 3D preview, mug modes and variants, validation, cart integration (scenes 08-10; reuse real functionality).
- 08C.4: browser acceptance + RTL / landscape / legacy drafts / pricing / production output + upload root-cause analysis; no production changes.

## Required invariants
No production deployments, no Firebase rules changes, no Cloudinary key changes, no .env.local edits, no git push; no change to admin, checkout/pricing, production renderer or immutable snapshot. Desktop at 1024px and up must match baseline (screenshot/DOM behavior).
