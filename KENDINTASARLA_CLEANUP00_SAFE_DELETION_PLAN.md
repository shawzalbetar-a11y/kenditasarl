# Kendin Tasarla — Phase CLEANUP-00: Safe Deletion & Environment Decommissioning Plan

**Project:** Kendin Tasarla (Store & Admin)  
**Workspace:** `D:\kenditasarl` (Store) & `D:\kenditasarl\kenditasarl-admin` (Admin)  
**Status:** `AUDIT_COMPLETE` | **Execution Status:** `NOT_STARTED`  
**Execution Phase Target:** Phase CLEANUP-01 (Awaiting User Review & Approval)  
**Date:** November 23, 2026  

---

## 1. Executive Summary & Safety Policy

This document presents the **Safe Deletion & Environment Decommissioning Plan** generated as part of **Phase CLEANUP-00: Full Test Environment Discovery & Safe Cleanup Audit**. 

In strict adherence to the **Read-Only Audit Mandate**:
- **Zero files were deleted** during this audit (`FILES_DELETED = 0`).
- **Zero processes were terminated** (`PROCESSES_TERMINATED = 0`).
- **Zero modifications** were made to repository source code, environment configs, or build pipelines.
- **The RC1 Reference Backup** (`D:\kenditasarl-rc1-backups\RC1_2026-11-21\`) is **fully intact and strictly protected** (`RC1_BACKUP_PROTECTED = PASS`).
- **All cleanup operations remain completely unexecuted** until explicit user authorization is granted (`CLEANUP_EXECUTION = NOT_STARTED`).
- **Production deployment remains blocked** (`PRODUCTION_DEPLOYMENT_APPROVED = BLOCKED`).

### Reclaimable Disk Space Summary

| Deletion Tier | Risk Level | Target Description | Size (MB) | Size (GB) | File Count | Proposed Action in CLEANUP-01 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Tier 1** | **Zero Risk** | Temporary Next.js build copies, browser temp profiles & artifacts, scratch test dir | **3,115.37 MB** | **3.0423 GB** | **14,258** | **Immediate Deletion on Approval** |
| **Tier 2** | **Low Risk** | Redundant test evidence ZIP archives (duplicate data already in docs/artifacts) | **47.83 MB** | **0.0467 GB** | **7** | **Safe Deletion after Review** |
| **Tier 3** | **Medium Risk**| Historical test screenshots/reports (`docs/phase*`), old build logs, mock storage | **245.04 MB** | **0.2393 GB** | **1,183** | **Selective Archival / Deletion** |
| **Tier 4** | **CRITICAL** | RC1 Backup, active `.next`, node_modules, `tests/firestore/node_modules`, configs | **2,246.33 MB** | **2.1937 GB** | **117,160** | **STRICTLY PROTECTED - DO NOT TOUCH** |
| **Total Reclaimable (Tier 1 + 2)** | — | **Zero / Low Risk Candidates** | **3,163.20 MB** | **3.0891 GB** | **14,265** | **Recommended Cleanup Scope** |
| **Total Reclaimable (Tier 1 + 2 + 3)**| — | **All Identified Debris** | **3,408.24 MB** | **3.3284 GB** | **15,448** | **Full Cleanup Scope** |

---

## 2. Tier 1: Safe to Delete Immediately (Zero Risk)

These targets consist solely of temporary benchmarking snapshots, orphaned headless browser profiles in `%TEMP%`, and temporary scratch debugging files. They are **not referenced** by any source code, active build scripts, or repository dependencies.

### 2.1 Inventory & Impact Analysis

#### Item 1.1–1.8: Temporary Next.js Build Snapshots (8 directories)
- **Paths:**
  - `D:\kenditasarl\.next-phase09a1-09a2-after` (342.08 MB / 274 files)
  - `D:\kenditasarl\.next-phase09a1-09a2-before` (341.97 MB / 274 files)
  - `D:\kenditasarl\.next-phase09a1-09a2-dev` (240.27 MB / 163 files)
  - `D:\kenditasarl\.next-phase09a1-09a2-final` (342.09 MB / 274 files)
  - `D:\kenditasarl\.next-phase09a1-after` (338.00 MB / 273 files)
  - `D:\kenditasarl\.next-phase09a1-before` (337.34 MB / 272 files)
  - `D:\kenditasarl\.next-phase09a1-dev` (220.13 MB / 167 files)
  - `D:\kenditasarl\.next-phase09a1-final` (337.99 MB / 273 files)
- **Total Footprint:** **2,499.88 MB** (2.4413 GB) / **1,970 files**
- **Git Status:** Ignored by `.gitignore` (`.next*`).
- **Source Dependency Check:** `0` references found in `src/`, `kenditasarl-admin/src/`, `package.json`, or root scripts.
- **Impact / Risk:** **ZERO RISK**. These were frozen copies of `.next` used strictly for Phase 09A.1 and 09A.2 before/after build size and memory comparison benchmarks. Active dev and prod runners use `D:\kenditasarl\.next`.
- **Rebuildability:** Any production build can be regenerated at any time via `node scripts/build-isolated.mjs` or `npm run build`.
- **Proposed Command (PowerShell):**
  ```powershell
  # Verification Dry-Run:
  Get-ChildItem -Path "D:\kenditasarl" -Filter ".next-phase09a1*" -Directory | Remove-Item -Recurse -Force -WhatIf

  # Execution (in CLEANUP-01):
  Get-ChildItem -Path "D:\kenditasarl" -Filter ".next-phase09a1*" -Directory | Remove-Item -Recurse -Force
  ```
- **Rollback / Recovery:** If ever needed for historical byte-comparison, the active `.next` represents the latest identical production build.

---

#### Item 1.9: Orphaned Playwright Browser Profiles & Artifacts in User Temp
- **Paths:**
  - `C:\Users\KADLO-X0X\AppData\Local\Temp\playwright_dev_profile_*` (90 user data profile directories)
  - `C:\Users\KADLO-X0X\AppData\Local\Temp\playwright-artifacts-*` (37 browser session artifact directories)
- **Total Footprint:** **592.23 MB** / **11,878 files**
- **Git Status:** External to repository.
- **Source Dependency Check:** None. Created dynamically during headless Chromium test runs.
- **Impact / Risk:** **ZERO RISK**. These are abandoned Chromium sandbox cache directories, IndexedDB stores, and trace files created by Playwright during Phase 09A/09B automated tests.
- **Proposed Command (PowerShell):**
  ```powershell
  # Verification Dry-Run:
  Get-ChildItem -Path $env:TEMP -Filter "playwright*" -Directory | Remove-Item -Recurse -Force -WhatIf

  # Execution (in CLEANUP-01):
  Get-ChildItem -Path $env:TEMP -Filter "playwright*" -Directory | Remove-Item -Recurse -Force
  ```
- **Rollback / Recovery:** Playwright creates fresh ephemeral directories automatically on each test run.

---

#### Item 1.10: Scratch Test Directory
- **Path:** `D:\kenditasarl\scratch`
- **Total Footprint:** **23.26 MB** / **410 files**
- **Git Status:** Untracked / ignored scratch directory.
- **Source Dependency Check:** `0` imports in `src/` or `kenditasarl-admin/src/`. Contains ad-hoc SVG probes, temporary canvas test renders, and temporary node scripts.
- **Impact / Risk:** **ZERO RISK**. Contains intermediate debugging renders from Phase 09A.3 and 09B.1.
- **Proposed Command (PowerShell):**
  ```powershell
  # Verification Dry-Run:
  Remove-Item -Path "D:\kenditasarl\scratch" -Recurse -Force -WhatIf

  # Execution (in CLEANUP-01):
  Remove-Item -Path "D:\kenditasarl\scratch" -Recurse -Force
  ```
- **Rollback / Recovery:** Scratch scripts are disposable debugging aids; all official test scripts reside under `scripts/`.

---

## 3. Tier 2: Safe to Delete After User Review (Low Risk — Redundant Archives)

These are packaged `.zip` archives of test evidence, screenshots, and handoffs from previous phases. Because the original uncompressed evidence files are preserved in `docs/` and in the Antigravity conversation brain artifacts (`C:\Users\KADLO-X0X\.gemini\antigravity\brain\f61f5472-3080-4e52-9d4d-a10bd6954062`), these `.zip` files are redundant duplicates.

### 3.1 Inventory & Impact Analysis

| File Path | Size (MB) | Content Description | Original Source Location |
| :--- | :---: | :--- | :--- |
| `D:\kenditasarl\KendinTasarla_Mug_Mobile_UI_Handoff.zip` | 22.61 MB | Mobile UI Handoff screenshots & specs | `docs/mug-mobile-ui-handoff/` |
| `D:\kenditasarl\KENDINTASARLA_PHASE09A2_EVIDENCE.zip` | 14.83 MB | Phase 09A.2 test evidence screenshots | `docs/phase09a2/` & Artifacts |
| `D:\kenditasarl\phase09b1_evidence.zip` | 4.73 MB | Phase 09B.1 visual UX screenshots | `docs/phase09b1/` & Artifacts |
| `D:\kenditasarl\docs\phase09a3b.zip` | 2.31 MB | Phase 09A.3B test verification package | `docs/phase09a3b/` |
| `D:\kenditasarl\phase09a3_verification.zip` | 1.22 MB | Phase 09A.3 verification bundle | `docs/phase09a3/` |
| `D:\kenditasarl\phase09b1a_evidence.zip` | 1.08 MB | Phase 09B.1A verification bundle | `docs/phase09b1a/` |
| `D:\kenditasarl\docs\mug-mobile-ui-handoff\03_SOURCE_AUDIT\original_antigravity_audit_bundle.zip` | 1.05 MB | Legacy audit bundle archive | `docs/mug-mobile-ui-handoff/` |
| **Tier 2 Total** | **47.83 MB** (7 files) | Redundant archive snapshots | — |

- **Impact / Risk:** **LOW RISK**. No build, dev, or production runtime depends on `.zip` files.
- **Proposed Command (PowerShell):**
  ```powershell
  # Verification Dry-Run:
  Get-ChildItem -Path "D:\kenditasarl" -Filter "*.zip" -File | Remove-Item -Force -WhatIf
  Remove-Item -Path "D:\kenditasarl\docs\phase09a3b.zip" -Force -WhatIf
  Remove-Item -Path "D:\kenditasarl\docs\mug-mobile-ui-handoff\03_SOURCE_AUDIT\original_antigravity_audit_bundle.zip" -Force -WhatIf

  # Execution (in CLEANUP-01):
  Get-ChildItem -Path "D:\kenditasarl" -Filter "*.zip" -File | Remove-Item -Force
  if (Test-Path "D:\kenditasarl\docs\phase09a3b.zip") { Remove-Item -Path "D:\kenditasarl\docs\phase09a3b.zip" -Force }
  if (Test-Path "D:\kenditasarl\docs\mug-mobile-ui-handoff\03_SOURCE_AUDIT\original_antigravity_audit_bundle.zip") { Remove-Item -Path "D:\kenditasarl\docs\mug-mobile-ui-handoff\03_SOURCE_AUDIT\original_antigravity_audit_bundle.zip" -Force }
  ```
- **Rollback / Recovery:** Archives can be re-compressed from `docs/` directories at any time with `Compress-Archive`.

---

## 4. Tier 3: Review Required (Medium Risk — Historical Docs & Logs)

These directories contain historical Markdown audit reports, test screenshots, old build logs, and mock file storage. While completely unused by runtime code, they represent test history.

### 4.1 Inventory Breakdown

| Directory Path | Size (MB) | File Count | Content Description | Recommendation |
| :--- | :---: | :---: | :--- | :--- |
| `D:\kenditasarl\docs\mug-mobile-ui-handoff` | 78.72 MB | 330 | Full UI handoff specification & visual diffs | Keep or Archive |
| `D:\kenditasarl\docs\phase09a2` | 55.46 MB | 219 | Phase 09A.2 test screenshots and reports | Safe to Delete if not auditing |
| `D:\kenditasarl\docs\phase09a3` | 34.16 MB | 40 | Phase 09A.3 test runs and print flow logs | Safe to Delete if not auditing |
| `D:\kenditasarl\docs\phase09a1` | 22.19 MB | 345 | Phase 09A.1 performance benchmarks & traces | Safe to Delete if not auditing |
| `D:\kenditasarl\docs\phase09a3b` | 19.62 MB | 19 | Phase 09A.3B 3D color preview traces | Safe to Delete if not auditing |
| `D:\kenditasarl\docs\phase09b1` | 14.30 MB | 61 | Phase 09B.1 UX screenshots | Safe to Delete if not auditing |
| `D:\kenditasarl\build` | 13.94 MB | 37 | Old Phase 4/5 build logs & rollback snapshots | Safe to Delete |
| `D:\kenditasarl\docs\mug-ui-audit` | 2.21 MB | 23 | Early mug UI layout audit reports | Safe to Delete |
| `D:\kenditasarl\docs\phase09b2` | 1.41 MB | 24 | Phase 09B.2 drawer testing screenshots | Safe to Delete |
| `D:\kenditasarl\docs\phase09b1a` | 1.10 MB | 15 | Phase 09B.1A panel UX screenshots | Safe to Delete |
| `D:\kenditasarl\.mock_storage` | 0.70 MB | 33 | Local test image uploads from mock tests | Safe to Delete |
| `D:\kenditasarl\docs\production` | 0.55 MB | 22 | Production workflow documentation | **KEEP (Documentation)** |
| `D:\kenditasarl\docs\phase09a4` | 0.39 MB | 13 | Phase 09A.4 memory profile json outputs | Safe to Delete |
| `D:\kenditasarl\docs\print-templates` | 0.25 MB | 5 | DTF print guidelines and templates | **KEEP (Reference)** |
| `D:\kenditasarl\docs\security` | 0.03 MB | 2 | Security audit notes | **KEEP (Documentation)** |
| `D:\kenditasarl\docs\superpowers` | 0.01 MB | 2 | Custom tool documentation | **KEEP (Documentation)** |
| **Tier 3 Total** | **245.04 MB** | **1,183** | Historical Documentation & Logs | — |

- **Impact / Risk:** **LOW TO MEDIUM RISK**. Deleting test screenshots and traces reduces documentation clutter but destroys visual evidence of past test passes.
- **Proposed Command (Selective Cleanup in CLEANUP-01):**
  ```powershell
  # Delete only obsolete build logs and mock uploads:
  Remove-Item -Path "D:\kenditasarl\build" -Recurse -Force -WhatIf
  Remove-Item -Path "D:\kenditasarl\.mock_storage" -Recurse -Force -WhatIf
  ```

---

## 5. Tier 4: DO NOT TOUCH (Protected & Required Dependencies)

These assets are **strictly off-limits**. Under no circumstances should they be deleted, moved, modified, or truncated.

```
========================================================================================
                              STRICTLY PROTECTED ASSETS
========================================================================================
[1] IMMUTABLE REFERENCE BACKUP:
    - Path: D:\kenditasarl-rc1-backups\RC1_2026-11-21\ (58.83 MB / 3 files)
    - Protection: Immutable reference baseline. NO DELETIONS, NO MODIFICATIONS.

[2] PRODUCTION CREDENTIALS & RULES:
    - Paths:
      * D:\kenditasarl\.env.local & .env.production
      * D:\kenditasarl\kenditasarl-admin\.env.local & .env.production
      * D:\kenditasarl\firestore.rules & firestore.indexes.json
      * Service account JSON keys
    - Protection: Contains API keys and live production security rules.

[3] ACTIVE NEXT.JS BUILDS:
    - Paths:
      * D:\kenditasarl\.next (491.02 MB / 338 files)
      * D:\kenditasarl\kenditasarl-admin\.next (186.37 MB / 250 files)
    - Protection: Required to run isolated production servers immediately.

[4] TEST TOOLING RUNTIME ENGINE:
    - Path: D:\kenditasarl\tests\firestore\node_modules (291.66 MB / 30,170 files)
    - Protection: Provides `firebase-tools` (firebase.cmd) and `tsx` (tsx.cmd)
      executed by scripts/prod-isolated.mjs, scripts/dev-isolated.mjs, and
      scripts/phase09a3-seed.mts. MUST NOT BE DELETED.

[5] PRODUCTION NODE MODULES:
    - Paths:
      * D:\kenditasarl\node_modules (544.22 MB / 45,112 files)
      * D:\kenditasarl\kenditasarl-admin\node_modules (621.69 MB / 41,347 files)
    - Protection: Application runtime dependencies.

[6] CORE SOURCE CODE & I18N DICTIONARIES:
    - Paths:
      * D:\kenditasarl\src (4.35 MB / 134 files)
      * D:\kenditasarl\kenditasarl-admin\src (1.24 MB / 73 files)
      * D:\kenditasarl\messages (0.10 MB / 3 files: ar.json, en.json, tr.json)
      * D:\kenditasarl\kenditasarl-admin\messages (0.03 MB / 3 files)
      * D:\kenditasarl\public (excluding temporary fixtures)
========================================================================================
```

---

## 6. Execution Roadmap for Phase CLEANUP-01

When the user gives explicit consent to proceed with **Phase CLEANUP-01**, execution should follow this strict 6-step protocol:

```mermaid
flowchart TD
    Step1["Step 1: Pre-Execution Verification<br/>Verify ports inactive, git status clean"] --> Step2["Step 2: Tier 1 Dry-Run (-WhatIf)<br/>Verify 8x .next copies, %TEMP%, scratch"]
    Step2 --> Step3["Step 3: Execute Tier 1 Deletion<br/>Reclaim 3.04 GB / 14,258 files"]
    Step3 --> Step4["Step 4: Execute Tier 2 Deletion<br/>Reclaim 47.83 MB / 7 redundant ZIPs"]
    Step4 --> Step5["Step 5: Runtime Integrity Verification<br/>Verify npm run build & dev-isolated.mjs"]
    Step5 --> Step6["Step 6: Post-Cleanup Audit & Git Status<br/>Record final disk space & clean tree"]
```

### Protocol Steps:
1. **Pre-Execution Check:** Verify all dev servers are stopped and ports (3000, 3001, 18080, 19099) are inactive.
2. **Execute Tier 1 Deletion:**
   - Remove 8 temporary `.next-phase09a1*` folders (reclaims **2.44 GB**).
   - Purge Playwright temp browser profiles in `%TEMP%` (reclaims **592 MB**).
   - Purge `scratch/` directory (reclaims **23 MB**).
3. **Execute Tier 2 Deletion:**
   - Purge 7 root/doc redundant `.zip` files (reclaims **47.83 MB**).
4. **Non-Destructive Validation:**
   - Run `node scripts/prod-isolated.mjs --dry-run` or check emulator dependencies.
   - Verify `tests/firestore/node_modules\.bin\firebase.cmd` is intact.
   - Verify `D:\kenditasarl\.next` and `kenditasarl-admin\.next` are intact.
5. **Git Hygiene Check:**
   - Run `git status` on Store and Admin to confirm zero tracked source files were touched.
6. **Disk Audit Recalibration:**
   - Measure D: drive free space (expected increase from 43.88 GB to ~46.97 GB free).

---

## 7. Acceptance Decisions Matrix

| Decision Variable | Target State | Current Audit State | Verdict |
| :--- | :---: | :---: | :---: |
| `ENVIRONMENT_DISCOVERY_COMPLETE` | `PASS` | All test environments and copies discovered | **PASS** |
| `DISK_USAGE_INVENTORY_COMPLETE` | `PASS` | Exact byte-level measurements recorded | **PASS** |
| `ACTIVE_PROCESS_INVENTORY_COMPLETE` | `PASS` | All ports & processes verified inactive | **PASS** |
| `SOURCE_DEPENDENCY_AUDIT_COMPLETE` | `PASS` | No source files import candidates | **PASS** |
| `RC1_BACKUP_PROTECTED` | `PASS` | `RC1_2026-11-21` unmodified and protected | **PASS** |
| `PRODUCTION_CONFIG_PROTECTED` | `PASS` | `.env*` and security rules untouched | **PASS** |
| `SAFE_DELETION_CANDIDATES_IDENTIFIED` | `PASS` | Tier 1 (3.04 GB) & Tier 2 (47.8 MB) mapped | **PASS** |
| `PROJECT_BASELINE_RECORDED` | `PASS` | Full baseline in INVENTORY.json | **PASS** |
| `FILES_DELETED` | `0` | Exactly 0 files deleted | **0** |
| `PROCESSES_TERMINATED` | `0` | Exactly 0 processes killed | **0** |
| `CLEANUP_EXECUTION` | `NOT_STARTED` | Awaiting Phase CLEANUP-01 authorization | **NOT_STARTED** |
| `PRODUCTION_DEPLOYMENT_APPROVED` | `BLOCKED` | Under development; deployment blocked | **BLOCKED** |
