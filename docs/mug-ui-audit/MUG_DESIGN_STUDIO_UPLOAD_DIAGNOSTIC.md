# Kendin Tasarla — Mug Design Studio Artwork Upload Pipeline & Deep Failure Diagnosis

**Document ID:** `MUG_DESIGN_STUDIO_UPLOAD_DIAGNOSTIC`  
**Product Focus:** Mug Design Studio (`mug-001` Ceramic, Magic, Inner Color)  
**System Target:** Next.js Storefront Client -> Route Handler API -> Cloudinary + Firebase Admin  
**Status:** Complete Forensic Architecture & Root Cause Diagnostic  
**Date:** 2026-11-19  

---

## 1. Executive Summary & Diagnostic Statement

During mobile and desktop testing of the Mug Design Studio, users and automated test agents encountered the critical error banner:
> **Turkish:** *"Görsel yüklenemedi veya doğrulanamadı. Yerel önizleme korundu; lütfen tekrar yüklemeyi deneyin."*  
> **Arabic:** *"تعذر رفع الصورة أو التحقق من الرابط. تم الاحتفاظ بالمعاينة المحلية مؤقتًا. يرجى إعادة المحاولة."*  
> **English:** *"Artwork could not be uploaded or verified. Local preview preserved; please retry."*

This document provides a forensic, line-by-line tracing of the entire upload pipeline, isolating the two distinct architectural root causes responsible for this banner, detailing the fallback behavior that prevents data loss, and providing remediation instructions.

---

## 2. End-to-End Pipeline Architecture & Code Trace

```mermaid
sequenceDiagram
    autonumber
    actor User as Designer / Customer
    participant Canvas as FabricCanvas.tsx (Client)
    participant ClientAPI as cloudinaryClient.ts
    participant Route as /api/upload/route.ts
    participant Auth as Firebase Admin (cloudinaryServer.ts)
    participant Cloudinary as Cloudinary API
    participant CDN as Cloudinary CDN / Image Server

    User->>Canvas: Selects image file (JPEG/PNG/WebP/SVG/HEIC)
    Note over Canvas: Client FileReader generates local data:image/base64 URL
    Canvas->>Canvas: Immediately adds fabric.Image to Canvas (Instant Visual Feedback)
    Canvas->>ClientAPI: uploadCustomerImage(file, { folder: 'customer-designs' })
    ClientAPI->>ClientAPI: Gets Firebase Auth ID Token (auth.currentUser.getIdToken(true))
    ClientAPI->>Route: POST /api/upload (FormData: file + folder + Bearer Token)
    
    rect rgb(240, 240, 240)
        Note over Route,Auth: Server-Side Authorization Phase
        Route->>Auth: authorize(request)
        Auth->>Auth: Checks FIREBASE_SERVICE_ACCOUNT_KEY / ADC
        alt Credentials Missing or Revoked
            Auth-->>Route: Throws ServerCredentialError (503)
            Route-->>ClientAPI: 503 { error: 'Server authentication configuration is unavailable.' }
        else Token Verified
            Auth-->>Route: Authenticated UID
            Route->>Cloudinary: uploadStream(buffer, folder)
            Cloudinary-->>Route: { secure_url, public_id, width, height }
            Route-->>ClientAPI: 200 { url: secure_url, public_id }
        end
    end

    alt Upload Failed (503 or Network Error)
        ClientAPI-->>Canvas: Throws Error("Upload failed: 503")
        Canvas->>Canvas: Retains local dataURL on fabric.Image
        Canvas->>Canvas: Adds object.id to failedUploads Set
        Canvas->>User: Displays Warning Banner ("Görsel yüklenemedi veya doğrulanamadı...")
    else Upload Succeeded (HTTP 200)
        ClientAPI-->>Canvas: Returns { url: "https://res.cloudinary.com/..." }
        Canvas->>CDN: verifyImageUrlLoadable(url) [CORS Image Probe, 12s timeout]
        alt Image Probe Fails (CORS / Network / 404)
            CDN-->>Canvas: Timeout or img.onerror
            Canvas->>Canvas: Retains local dataURL, marks failedUploads
            Canvas->>User: Displays Warning Banner
        else Image Probe Succeeds
            CDN-->>Canvas: img.onload (200 OK)
            Canvas->>Canvas: Updates fabric.Image._element.src = secure_url
            Canvas->>Canvas: Sets customData.uploadedUrl = secure_url
            Canvas->>Canvas: Removes object.id from failedUploads
            Canvas->>User: Banner disappears, ready for production checkout
        end
    end
```

---

## 3. Step-by-Step Code Flow Analysis

### Step 3.1: Client-Side Selection & Instant Preview
- **File:** `src/components/editor/FabricCanvas.tsx`
- **Method:** `handleImageUpload(e: React.ChangeEvent<HTMLInputElement> | File)`
- **Behavior:**
  1. The user selects a file via `<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/heic">` or drops an image onto the canvas stage.
  2. A local `FileReader` instance reads the file as `dataURL` (`data:image/png;base64,...`).
  3. A new `fabric.Image` is instantiated immediately and rendered on the active print zone (e.g. `mug_full_wrap`, `mug_front`, or `mug_two_sided`).
  4. The object is assigned a unique ID (`uuidv4()`), custom metadata (`isUploadedArtwork: true`, `originalFileName: file.name`, `aspectRatio: img.width / img.height`), and centered inside the active print boundary.
  5. **Safety Mechanism:** The user sees their design immediately without waiting for network latency.

### Step 3.2: Asynchronous Server Upload Dispatch
- **File:** `src/lib/cloudinaryClient.ts`
- **Function:** `uploadCustomerImage(file: File, options?: UploadOptions): Promise<UploadResult>`
- **Behavior:**
  1. Retrieves the current Firebase user via `auth.currentUser`.
  2. If signed in, obtains a fresh ID token using `await currentUser.getIdToken(true)`.
  3. Prepares a `FormData` payload:
     - `file`: Raw binary `File` object.
     - `folder`: `'customer-designs'` (or `'mug-designs'`).
     - `tags`: `'kenditasarl,mug-studio,customer-artwork'`.
  4. Dispatches `fetch('/api/upload', { method: 'POST', headers: { Authorization: 'Bearer <token>' }, body: formData })`.

### Step 3.3: Route Handler & Server Authentication
- **File:** `src/app/api/upload/route.ts` & `src/lib/cloudinaryServer.ts`
- **Functions:** `POST(request: NextRequest)` and `authorize(request: NextRequest)`
- **Authentication Check:**
  ```typescript
  // src/lib/cloudinaryServer.ts -> authorize()
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('Missing or malformed Authorization header', 401);
  }
  const rawToken = authHeader.split('Bearer ')[1].trim();
  const adminAuth = getAdminAuth(); // Retrieves Firebase Admin Auth instance
  const decodedToken = await adminAuth.verifyIdToken(rawToken, true);
  ```

---

## 4. Root Cause Analysis of the Upload Failure Banner

The warning banner is triggered by two independent points of failure in the pipeline:

### Root Cause 1: Server-Side 503 — Missing Firebase Admin Credentials (`FIREBASE_SERVICE_ACCOUNT_KEY`)
- **Location:** `src/lib/cloudinaryServer.ts` -> `isServerCredentialError(err)` & `handleUpload()`
- **Mechanism:**
  1. When Next.js runs in development without the Firebase Emulator suite or when deployed to a server environment where `FIREBASE_SERVICE_ACCOUNT_KEY` is not populated in `.env.local` or environment variables, `adminAuth.verifyIdToken()` cannot verify tokens.
  2. `isServerCredentialError` detects errors containing:
     - `Could not load the default credentials`
     - `The project ID must be a string`
     - `FIREBASE_SERVICE_ACCOUNT_KEY environment variable is missing`
  3. When detected, the server logs:
     `[AUTH] Server credentials unavailable to verify token revocation: returning 503`
  4. The route handler returns an HTTP 503 status code with:
     `{ error: 'Server authentication configuration is unavailable. Please try again later.' }`
  5. On the client, `uploadCustomerImage` throws `Error: Server authentication configuration is unavailable`.
  6. In `FabricCanvas.tsx`, the `catch` block catches this error, marks the object ID in `failedUploads`, and displays the localized banner.

### Root Cause 2: Client-Side CORS / Network Image Probe Failure (`verifyImageUrlLoadable`)
- **Location:** `src/components/editor/FabricCanvas.tsx` -> `verifyImageUrlLoadable(url: string)`
- **Mechanism:**
  1. Even if the server successfully uploads the image to Cloudinary and returns an HTTPS URL (`https://res.cloudinary.com/kanditasarl/...`), `FabricCanvas.tsx` does not blindly trust the URL.
  2. To guarantee that the Production Renderer (which uses WebGL and Canvas 2D) can render high-resolution raster print output without tainted canvas security errors (`SecurityError: Failed to execute 'toDataURL' on 'HTMLCanvasElement'`), `FabricCanvas.tsx` executes:
     ```typescript
     async function verifyImageUrlLoadable(url: string): Promise<boolean> {
       return new Promise((resolve) => {
         const img = new Image();
         img.crossOrigin = 'anonymous';
         let done = false;
         const timer = setTimeout(() => {
           if (!done) { done = true; resolve(false); }
         }, 12000);
         img.onload = () => { if (!done) { done = true; clearTimeout(timer); resolve(true); } };
         img.onerror = () => { if (!done) { done = true; clearTimeout(timer); resolve(false); } };
         img.src = url;
       });
     }
     ```
  3. If Cloudinary CORS policy headers (`Access-Control-Allow-Origin: *`) are missing, or if the testing environment is offline, behind a strict corporate proxy, or using a mock URL that does not resolve over DNS, `img.onerror` or the 12-second timeout triggers.
  4. `verifyImageUrlLoadable` returns `false`.
  5. `FabricCanvas.tsx` logs: `[UPLOAD VERIFY] Image failed cross-origin load verification`.
  6. The client preserves the local dataURL, appends the object to `failedUploads`, and keeps the banner visible.

---

## 5. Fallback & Safe Preservation Behavior

The application architecture includes deliberate safety mechanisms to protect customer artwork:

| Failure Phase | What Happens to Canvas Artwork | Can Customer Keep Editing? | Can Customer Checkout? |
| :--- | :--- | :--- | :--- |
| **Server 503 (Missing Admin Key)** | Fabric.js keeps local `data:image/...` base64 | **YES.** Customer can move, scale, rotate, align | **BLOCKED.** Add to Cart modal warns that image is not uploaded to cloud |
| **Network Disconnection** | Fabric.js keeps local `data:image/...` base64 | **YES.** Customer can continue designing offline | **BLOCKED.** Add to Cart disabled until reconnect |
| **CORS Probe Failure** | Fabric.js keeps local `data:image/...` base64 | **YES.** Design remains visible and editable | **WARNED.** User prompted to retry upload |
| **Successful Retry** | Local base64 swapped with HTTPS Cloudinary URL | **YES.** Artwork seamlessly updated | **UNLOCKED.** Production snapshot captures cloud URL |

---

## 6. How the Redesign UI/UX Should Handle Upload Failures

In the upcoming mobile UI/UX redesign:
1. **Never use a disruptive full-screen modal** when an upload fails: keep the local preview active on the canvas so the user's creative flow is not broken.
2. **Transform the current banner** (which pushes content down and causes layout shift) into a compact floating status pill or toast anchored below the top canvas bar.
3. **Add an explicit "Retry" button (Tekrar Dene)** directly on the selected object toolbar when a failed artwork is selected.
4. **Visual Indicator on Object:** Add a subtle non-printing badge (e.g. orange cloud with exclamation mark) on the corner of the object bounding box indicating "Local preview only — pending cloud sync".
5. **Checkout Gatekeeper:** When the user taps "Sepete Ekle" (Add to Cart) with pending local uploads, display a dedicated bottom sheet with an automatic background sync progress bar.
