# KENDIN TASARLA — Real Firebase Connection & Original Workflow Recovery Report

**Date:** 2026-11-24  
**Scope:** Store (`D:\kenditasarl`) & Admin (`D:\kenditasarl\kenditasarl-admin`)  
**Target Firebase Project ID:** `kanditasarl`

---

## 1. Root Cause — What Changed the Original Connection & Startup Workflow

Inspection of Git history (`git diff` against `HEAD`) identified three local modifications in the Store workspace that forced all local development runs into an isolated Firebase Emulator + Mock Storage mode:

1. **`package.json` (`scripts.dev`):**
   - Changed `"dev"` from `"next dev -H 0.0.0.0"` to `"node scripts/dev-isolated.mjs start"`.
   - Running `npm run dev` automatically launched Firebase Auth/Firestore Emulators (`19099` / `18080`) with `demo-kenditasarla-rules` and seeded only mock `mug-001`.
2. **`src/lib/firebase.ts` (`isEmulatorMode` & `projectId`):**
   - Added `(typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"))` and `process.env.NODE_ENV === "development"` to `isEmulatorMode`, and overrode `projectId` to `"demo-kenditasarla-rules"`.
   - Even when Next.js was run directly, every `localhost` / development session was forced to call `connectAuthEmulator(..., "http://127.0.0.1:19099")` and `connectFirestoreEmulator(..., "127.0.0.1", 18080)`, completely hiding the real `kanditasarl` Firestore catalog and Auth users.
3. **`src/lib/server/mockStorage.ts` (`isMockStorageEnabled`):**
   - Added `process.env.NODE_ENV === "development" ||` to `isMockStorageEnabled()`, activating local `.mock_storage` unconditionally during local development regardless of `MOCK_CLOUDINARY` / `MOCK_STORAGE`.

Meanwhile, `.env.local` in both Store and Admin already pointed to `NEXT_PUBLIC_FIREBASE_PROJECT_ID=kanditasarl` (`kanditasarl.firebaseapp.com`, `kanditasarl.firebasestorage.app`), and `kenditasarl-admin/src/lib/firebase.ts` + `kenditasarl-admin/package.json` (`next dev -p 3001`) were already using the original real-Firebase logic.

---

## 2. Files Restored / Modified

| File | Action | Details |
| :--- | :--- | :--- |
| [`package.json`](file:///d:/kenditasarl/package.json) | Restored default `dev` | Restored `"dev": "next dev -H 0.0.0.0"`. Preserved `"dev:isolated"`, `"dev:store"`, `"dev:emulators"`, `"dev:seed"`, `"dev:test"`, `"check:canvas"` as explicit opt-in scripts. |
| [`src/lib/firebase.ts`](file:///d:/kenditasarl/src/lib/firebase.ts) | Restored to `HEAD` | Removed forced `localhost` and `NODE_ENV === "development"` emulator overrides. Uses `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (`kanditasarl`) and only enables emulators when explicitly requested via `NEXT_PUBLIC_FIREBASE_EMULATOR=1`, `NEXT_PUBLIC_CHECKOUT_EMULATOR=1`, or `demo-kenditasarla-rules`. |
| [`src/lib/server/mockStorage.ts`](file:///d:/kenditasarl/src/lib/server/mockStorage.ts) | Restored to `HEAD` | Removed `process.env.NODE_ENV === "development"` override. Mock storage now activates only when `NODE_ENV !== "production"` AND (`MOCK_CLOUDINARY === "1"` or `MOCK_STORAGE === "1"`). |

No Firestore documents, products, variants, users, prices, print coordinates, `FabricCanvas.tsx`, `firestore.rules`, `.env.local`, or RC1 backups were modified or deleted.

---

## 3. Connected Firebase Project & Real Firestore Data

- **Connected Project ID:** `kanditasarl`
- **Emulator Ports (`18080`, `19099`):** Confirmed stopped (`false`); **0 requests** to emulator endpoints during browser verification.
- **Real Firestore Network Traffic Verified:** `firestore.googleapis.com` and `identitytoolkit.googleapis.com`.
- **Real Catalog Found in `kanditasarl` (`products` collection: 2 active products, `design_assets`: 23):**
  1. **T-Shirt (`KK8nOfDgL9KTChh1M1bM`):**
     - Category: `category_id: "tshirts"`, `category: "tshirts"`
     - Active: `is_active: true`, `isActive: true`
     - Price: `550`
     - Variants: 1 color (`#000000` / Black) with sizes `S`, `M`, `L`, `XL`, `XXL`
     - Images: 6 Cloudinary images (`res.cloudinary.com`) — 3 `ready` + 3 `blank` (`front`, `back`, `right_shoulder`), `customization_config` present
  2. **Mug (`6eZKK1wiiYGt4ftFTRjj`):**
     - Category: `category_id: "mugs"`, `category: "mugs"`
     - Active: `is_active: true`, `isActive: true`
     - Price: `221.96`
     - Variants: 1 color (`#ffffff` / Classic White), `11oz`
     - Images: 6 Cloudinary images (`res.cloudinary.com`) — 3 `ready` + 3 `blank`, `customization_config` present

---

## 4. Verification Results

| Check | Status | Observed Result |
| :--- | :--- | :--- |
| **TypeScript & JSX Check** | PASS | `npm run check:canvas` passed (`0` AST/JSX errors, `tsc --noEmit` clean). |
| **Store Startup (`localhost:3000`)** | PASS | `npm run dev` started `next dev -H 0.0.0.0` cleanly using `.env.local` without emulators or seeding. |
| **Admin Startup (`localhost:3001`)** | PASS | `npm --prefix kenditasarl-admin run dev` started `next dev -p 3001` cleanly using `.env.local`. |
| **Homepage (`/ar`)** | PASS | Real T-shirt (`tt`) and Mug (`gf`) rendered with 4 `res.cloudinary.com` images loaded (`naturalWidth > 0`). |
| **T-Shirts Category (`/ar/tshirts`, `/tr/tshirts`)** | PASS | Real T-shirt (`tt`, `550`) rendered in both Arabic and Turkish; empty-state message `"لا توجد منتجات مطابقة لخيارات البحث حاليًا"` no longer appears. |
| **Mugs Category (`/ar/mugs`)** | PASS | Real Mug (`gf`, `221.96`) rendered with Cloudinary images. |
| **Product Details (`/ar/products/KK8nOfDgL9KTChh1M1bM`)** | PASS | Rendered title `tt`, price `550`, sizes `S, M, L, XL, XXL`, and working Design Studio link. |
| **Design Studio (Selector + Canvas)** | PASS | `/ar/design-studio` selector listed real T-shirt (`tt`) and Mug (`gf`). Direct entry on `/ar/design-studio/KK8nOfDgL9KTChh1M1bM` and `/ar/design-studio/6eZKK1wiiYGt4ftFTRjj` rendered `canvas.upper-canvas` with real product data. |
| **Restart Persistence** | PASS | Stopped Store (`localhost:3000`), restarted via `npm run dev`, and re-verified `/ar/tshirts` and `/tr/tshirts` immediately displayed real Firestore products without seeding. |
| **Phone Number Sign-In (Client UI)** | PARTIAL (UI + Auth Config Verified; Live SMS Not Sent) | Opening `AuthModal` via the account button displays Phone Sign-In, phone input, and `#recaptcha-container` bound to real Firebase Auth (`kanditasarl`, no emulator). Live SMS OTP delivery & full sign-in were not completed because no authorized test phone/OTP was provided and test accounts must not be fabricated against live Firebase. |
| **Admin Login & Protection (`/login`, `/products`)** | PARTIAL (Auth Endpoint & Route Guard Verified; Full Login Requires Owner Credentials) | `/products` cleanly redirects unauthenticated visitors to `/login`. Submitting an auth probe on `/login` directly hits real `identitytoolkit.googleapis.com` (not emulator) and displays the localized auth error without creating mock admins. Full `/products` table rendering after sign-in requires the user's real admin credentials. |

---

## 5. Remaining Observations & Notes

1. **Server-Side Firebase Admin Credentials (`FIREBASE_SERVICE_ACCOUNT_KEY` / ADC):**
   - In `.env.local` (Store & Admin), `FIREBASE_SERVICE_ACCOUNT_KEY` is currently empty (`len=0`), and Google Application Default Credentials (`%APPDATA%\gcloud\application_default_credentials.json`) are not present on this local Windows machine.
   - Public Firestore catalog reads (Homepage, `/tshirts`, `/mugs`, `/products/[id]`, `/design-studio`) and Client SDK Firebase Auth (`signInWithPhoneNumber`, `signInWithEmailAndPassword`, `hasAdminMembership` via `admins/{uid}`) work directly against `kanditasarl`.
   - However, server-side Next.js API routes that use `firebase-admin` with `checkRevoked: true` or Admin Firestore writes (`/api/auth/check-conflict`, `/api/auth/verify-phone`, `/api/checkout/confirm`, `/api/upload`) will return HTTP `503` locally until `FIREBASE_SERVICE_ACCOUNT_KEY` is populated in `.env.local` or ADC is configured (`gcloud auth application-default login`).
2. **Pre-existing Translation Key Notice on Product Details (`/ar/products/KK8nOfDgL9KTChh1M1bM`):**
   - Browser console logged `IntlError: MISSING_MESSAGE: Could not resolve ProductPage.right_shoulder` because `src/app/[locale]/products/[id]/page.tsx` looks up `t(img.face)` under `ProductPage` while `right_shoulder` currently lives under `Editor` in `messages/{ar,en,tr}.json`. (Left untouched to keep changes strictly scoped to Firebase/startup recovery.)
