# KENDİN TASARLA — DEPLOYMENT-02
## Vercel Runtime & Firebase Admin Connectivity Report

**Date:** 2026-12-05  
**Store Repository:** `D:\kenditasarl` (branch `main`, production URL: `https://kenditasarl.vercel.app`)  
**Fix Commit:** `a9e77291fb61ece09752fffdba10377fd03f42a9` (`fix(store): harden Firebase Admin initialization for Vercel and add safe server error logging`)  
**Tag Integrity:** `matching-stable-02` untouched (`ffb8a85`).  
**Current Status:** **Code fix deployed & verified live on Vercel (fail-fast + sanitized diagnostics active); live `HTTP 200` on Vercel requires verifying/updating `FIREBASE_SERVICE_ACCOUNT_KEY` in Vercel Production Environment Variables.**

---

## 1. Root Cause Analysis

### Observed Production Failure (Before Fix)
Probing all Firebase Admin endpoints on `https://kenditasarl.vercel.app` showed that **every** server-side Firestore endpoint was failing after **8–9.7 seconds per Firestore call**:

| Endpoint (Vercel Production) | Status (Before Fix) | Latency (Before Fix) | Response |
|---|---:|---:|---|
| `GET /api/matching-collections` | `500` | `9660 ms` (user observed `7.36 s`) | `{"error":"LOAD_FAILED"}` |
| `GET /api/matching-collections?catalog=1` | `500` | `8266 ms` | `{"error":"LOAD_FAILED"}` |
| `GET /api/phone-catalog` | `503` | `8054 ms` | `{"error":"phone_catalog_unavailable","brands":[],"models":[]}` |
| `POST /api/checkout/calculate-delivery` | `200` (fallback) | `18302 ms` (2 × ~9 s) | Returned default pricing fallback (`policyRevisionId: null`) |

### Local Real-Firebase Proof (Rules, IAM, Indexes, and Data Are Healthy)
Running the exact same API route handlers locally against the **same real Firebase project** returned:
- `GET /api/matching-collections`: **HTTP 200** (`2112 ms`, `templates=1`)
- `GET /api/matching-collections?catalog=1`: **HTTP 200** (`1448 ms`, `products=4`)
- `GET /api/phone-catalog`: **HTTP 200** (`99 ms`, `brands=3`, `models=5`)
- Reproducing an unauthenticated `initializeApp({ projectId })` locally failed in **`9530 ms`** with `Could not load the default credentials` (matching Vercel's 8–9.7 s duration).

### Why It Happened in Code + Vercel Runtime
1. **Silent Credential Failure & Broken App Caching (`src/lib/server/cloudinaryServer.ts`):**
   - Previously, `app()` parsed `process.env.FIREBASE_SERVICE_ACCOUNT_KEY` with raw `cert(JSON.parse(serviceAccountJson))` inside a `try/catch` that swallowed errors and still called `initializeApp({ projectId }, "cloudinary-server")` **without credentials**.
   - Once cached in `getApps()`, every subsequent Firestore/Auth call attempted Google Application Default Credentials and probed GCE Metadata (`169.254.169.254`) inside Vercel's AWS Lambda runtime for ~8–9.5 seconds before throwing `Could not load the default credentials`.
   - `authorize()` also called `getAuth(app())` outside its `try/catch` block.
2. **Silent `catch` in `GET /api/matching-collections` (`src/app/api/matching-collections/route.ts`):**
   - Line 97 caught all exceptions with `catch { return NextResponse.json({ error: 'LOAD_FAILED' }, { status: 500 }); }` and logged nothing, hiding the root exception from Vercel Runtime Logs.
3. **Vercel `FIREBASE_SERVICE_ACCOUNT_KEY` Value Issue (Confirmed After Deploy):**
   - After deploying `a9e7729` (which adds multi-format safe JSON parsing — plain JSON, double-encoded JSON, single/double-quoted JSON, multi-line JSON with raw newlines, Base64 JSON, and `\\n` private-key normalization — plus fail-fast validation on Vercel), live latency dropped immediately from **8,054–9,660 ms** to **315–337 ms** (`GET /api/matching-collections?catalog=1` = `315 ms`, `GET /api/phone-catalog` = `337 ms`).
   - This proves `a9e7729` is live and that the value currently stored in Vercel's Production `FIREBASE_SERVICE_ACCOUNT_KEY` is still missing/unassigned to Production, set to a local file path instead of JSON, malformed/truncated, or mismatched with `NEXT_PUBLIC_FIREBASE_PROJECT_ID`. The exact sanitized diagnostic is now emitted in Vercel Runtime Logs under `[SERVER_ERROR]` (`operation: "firebase_admin_init"`).

---

## 2. Implemented Fix

1. **`src/lib/server/firebaseServiceAccount.ts` (New):**
   - Pure, dependency-free parser `parseFirebaseServiceAccountJson()` supporting standard JSON, double-encoded JSON strings, quoted JSON, multi-line JSON with raw newlines inside strings, Base64-encoded JSON, and `\\n` / `\r\n` normalization inside `private_key`.
   - Explicitly detects file paths pasted instead of JSON (`reason: "path_provided_instead_of_json"`) and validates `project_id`, `client_email`, and PEM `private_key` markers.
2. **`src/lib/server/serverErrorLog.ts` (New):**
   - Exports `sanitizeServerError()` and `logServerError(operation, err, context)` using `console.error("[SERVER_ERROR]", { operation, code, reason, ... })`.
   - Redacts PEM private keys, Bearer tokens, API keys, JWTs, and email addresses so zero secrets or customer PII ever reach logs.
3. **`src/lib/server/cloudinaryServer.ts` (Updated):**
   - Added `resolveFirebaseAdminConfig()` supporting:
     - **Vercel / Production:** `FIREBASE_SERVICE_ACCOUNT_KEY` (Priority 1, never uses Windows paths).
     - **Localhost:** `GOOGLE_APPLICATION_CREDENTIALS` local JSON file (with Windows path protection on non-Windows/Vercel runtimes).
     - **Project ID verification:** rejects mismatches between `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and service account `project_id` (`firebase_project_id_mismatch`).
     - **App reuse & fail-fast:** reuses valid `"cloudinary-server"` app and fails fast without caching a broken credential-less app on Vercel.
   - Wrapped `getAuth(app())` inside `authorize()`'s `try/catch` and extended `isServerCredentialError()` so auth endpoints fail closed with `503`.
4. **`src/lib/server/draftPreviewAuth.ts` (Updated):**
   - Reuses `parseFirebaseServiceAccountJson()` and guards against Windows `GOOGLE_APPLICATION_CREDENTIALS` paths on non-Windows/Vercel runtimes.
5. **API Routes Safe Logging & Dynamic Export (Updated):**
   - `src/app/api/matching-collections/route.ts` (`export const dynamic = 'force-dynamic'` + `logServerError('GET /api/matching-collections', err, { mode })`).
   - `src/app/api/matching-bundles/studio/route.ts` (moved `serverDb()` inside `try` + `logServerError` on `500`).
   - `src/app/api/matching-bundles/route.ts` & `src/app/api/matching-bundles/[id]/route.ts` (`logServerError` on `500`).
   - `src/app/api/phone-catalog/route.ts`, `src/app/api/phone-cases/route.ts`, `src/app/api/phone-cases/variant-geometry/route.ts` (replaced raw `err.message` logs with `logServerError`).
6. **`tests/production/deployment02-firebase-admin-init.mts` (New):**
   - 15 automated tests covering all JSON encodings, Windows-path blocking on Vercel, project ID mismatch detection, fail-fast missing credentials, secret redaction, app reuse, and live real-Firebase API verification in both Localhost (`GOOGLE_APPLICATION_CREDENTIALS`) and simulated Vercel (`VERCEL=1` + `FIREBASE_SERVICE_ACCOUNT_KEY`) modes.

---

## 3. Required Environment Variables (Names Only)

### Vercel (Production & Preview)
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `FIREBASE_SERVICE_ACCOUNT_KEY` *(Required for all Firebase Admin API routes on Vercel — MUST be valid minified JSON of the Firebase service account key matching `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, NOT a file path)*
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- **Do NOT set `GOOGLE_APPLICATION_CREDENTIALS` to a Windows path in Vercel.**

### Localhost (`.env.local`)
- All `NEXT_PUBLIC_FIREBASE_*` and `CLOUDINARY_*` variables above.
- `GOOGLE_APPLICATION_CREDENTIALS` pointing to the local `firebase-admin.json` file (already working).

### Manual Steps in Vercel to Complete `HTTP 200` Activation
1. Open **Vercel Dashboard → Project `kenditasarl` → Logs (Runtime Logs)** and look for the latest `[SERVER_ERROR]` entry with `operation: "firebase_admin_init"` to see the exact `code` and `reason` (`firebase_admin_credential_missing`, `path_provided_instead_of_json`, `invalid_json`, `firebase_project_id_mismatch`, etc.).
2. Generate a clean single-line JSON string locally from your `firebase-admin.json` file (do NOT print or commit it — copy directly to clipboard):
   ```powershell
   (Get-Content "D:\kenditasarl-secrets\firebase-admin.json" -Raw | ConvertFrom-Json | ConvertTo-Json -Compress) | Set-Clipboard
   ```
   *(Replace the file path if your `.env.local` `GOOGLE_APPLICATION_CREDENTIALS` points to a different local path.)*
3. In **Vercel → Settings → Environment Variables → `FIREBASE_SERVICE_ACCOUNT_KEY`**:
   - Paste the clipboard value (a single-line `{...}` JSON object with no surrounding extra quotes).
   - Ensure **Production** (and Preview if desired) is checked.
   - Verify `NEXT_PUBLIC_FIREBASE_PROJECT_ID` matches the `project_id` inside that JSON, and remove `GOOGLE_APPLICATION_CREDENTIALS` from Vercel if present.
4. Click **Save**, then trigger **Redeploy** (Deployments → latest deployment → `...` → **Redeploy**).
5. Verify `https://kenditasarl.vercel.app/api/matching-collections` returns **HTTP 200** with published templates, and `https://kenditasarl.vercel.app/api/phone-catalog` returns **HTTP 200**.

---

## 4. Verification & Test Results

| Check | Scope | Result |
|---|---|---|
| `npx tsx tests/production/deployment02-firebase-admin-init.mts` | 13 unit cases + 2 live real-Firebase modes (Localhost GAC & Simulated Vercel `FIREBASE_SERVICE_ACCOUNT_KEY`) | **15/15 PASS** (HTTP 200 on `/api/matching-collections`, `?catalog=1`, `/api/phone-catalog`) |
| `npx tsx tests/production/matching03a5-bundle-checkout.mts` | Multi-product bundle checkout regression (esbuild mocks) | **10/10 PASS** |
| `npx tsx tests/production/matching03a4-multi-product-cart.mts` | Multi-product cart regression | **8/8 PASS** |
| `npx tsx tests/production/matching03a5d-creative-freedom.mts` | Creative freedom & approval regression | **7/7 PASS** |
| `npx tsc -p tsconfig.json --noEmit --incremental false` | Store production TypeScript check | **PASS (exit 0)** |
| `npx tsc -p tsconfig.tests.json --noEmit --incremental false` | Tests TypeScript check | **PASS (exit 0)** |
| Isolated `npm run build` (`PHASE09A1_DIST_DIR=.next-deployment02-check`) | Next.js 14.2.5 standalone production build | **PASS (15/15 static pages, all API routes dynamic)** |
| Live Vercel Probe after `a9e7729` | `GET /api/matching-collections` / `?catalog=1` / `/api/phone-catalog` | **Deployed & failing fast (`315–337 ms` vs prior `8–9.7 s`) with structured `[SERVER_ERROR]` logging; awaiting Vercel `FIREBASE_SERVICE_ACCOUNT_KEY` Production env fix for `HTTP 200`** |
