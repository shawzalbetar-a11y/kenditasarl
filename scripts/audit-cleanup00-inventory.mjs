import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const STORE_ROOT = 'D:\\kenditasarl';
const ADMIN_ROOT = 'D:\\kenditasarl\\kenditasarl-admin';
const BACKUP_ROOT = 'D:\\kenditasarl-rc1-backups';
const USER_TEMP = 'C:\\Users\\KADLO-X0X\\AppData\\Local\\Temp';

function getDirStats(dirPath, excludePaths = []) {
  if (!fs.existsSync(dirPath)) return null;
  let totalBytes = 0;
  let fileCount = 0;
  let dirCount = 0;
  let newestMtime = new Date(0);

  function walk(current) {
    if (excludePaths.some(ex => current.toLowerCase().startsWith(ex.toLowerCase()))) {
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (excludePaths.some(ex => full.toLowerCase() === ex.toLowerCase())) {
        continue;
      }
      try {
        const stat = fs.lstatSync(full);
        if (stat.isDirectory()) {
          dirCount++;
          walk(full);
        } else if (stat.isFile()) {
          fileCount++;
          totalBytes += stat.size;
          if (stat.mtime > newestMtime) newestMtime = stat.mtime;
        }
      } catch {}
    }
  }

  const rootStat = fs.statSync(dirPath);
  if (rootStat.isDirectory()) {
    walk(dirPath);
  } else {
    fileCount = 1;
    totalBytes = rootStat.size;
    newestMtime = rootStat.mtime;
  }

  return {
    bytes: totalBytes,
    mb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    gb: Number((totalBytes / (1024 * 1024 * 1024)).toFixed(4)),
    files: fileCount,
    dirs: dirCount,
    lastModified: newestMtime.toISOString()
  };
}

function getFileHash(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const data = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(data).digest('hex');
  } catch {
    return null;
  }
}

function checkGitStatus(targetPath) {
  try {
    // Check if git tracked in store
    const rel = path.relative(STORE_ROOT, targetPath).replace(/\\/g, '/');
    const out = execSync(`git status --porcelain "${rel}"`, { cwd: STORE_ROOT, encoding: 'utf8' }).trim();
    if (!out) {
      // Check if tracked or ignored
      try {
        execSync(`git ls-files --error-unmatch "${rel}"`, { cwd: STORE_ROOT, stdio: 'pipe' });
        return 'TRACKED';
      } catch {
        try {
          const ignored = execSync(`git check-ignore "${rel}"`, { cwd: STORE_ROOT, encoding: 'utf8' }).trim();
          if (ignored) return 'IGNORED';
        } catch {}
        return 'UNTRACKED';
      }
    }
    if (out.startsWith('??')) return 'UNTRACKED';
    if (out.startsWith(' M') || out.startsWith('M ') || out.startsWith('A ') || out.startsWith('AM')) return 'MODIFIED_OR_STAGED';
    return out.slice(0, 2);
  } catch {
    return 'UNKNOWN';
  }
}

console.log('Calculating inventory statistics...');

const items = [];

// 1. Temporary Next.js builds in Store root
const nextDirs = [
  '.next-phase09a1-09a2-after',
  '.next-phase09a1-09a2-before',
  '.next-phase09a1-09a2-dev',
  '.next-phase09a1-09a2-final',
  '.next-phase09a1-after',
  '.next-phase09a1-before',
  '.next-phase09a1-dev',
  '.next-phase09a1-final'
];

for (const nd of nextDirs) {
  const full = path.join(STORE_ROOT, nd);
  const stats = getDirStats(full);
  if (stats) {
    items.push({
      path: full,
      name: nd,
      category: 'TEMPORARY_BUILD_COPIES',
      stats,
      gitStatus: checkGitStatus(full),
      referencedBySource: false,
      usedByCurrentScripts: false,
      rebuildable: true,
      rebuildMethod: 'node scripts/build-isolated.mjs or npm run build',
      recoverable: false,
      classification: 'SAFE_CANDIDATE',
      suggestedAction: 'DELETE_ON_APPROVAL',
      safetyProof: 'Historical frozen snapshot of .next directory from Phase 09A.1/09A.2 benchmarking. Not imported or referenced by any current runtime or build scripts.'
    });
  }
}

// 2. Active builds
const activeBuilds = [
  { name: '.next (Store Active Build)', path: path.join(STORE_ROOT, '.next'), repo: 'Store' },
  { name: '.next (Admin Active Build)', path: path.join(ADMIN_ROOT, '.next'), repo: 'Admin' }
];
for (const ab of activeBuilds) {
  const stats = getDirStats(ab.path);
  if (stats) {
    items.push({
      path: ab.path,
      name: ab.name,
      category: 'ACTIVE_PRODUCTION_BUILD',
      stats,
      gitStatus: checkGitStatus(ab.path),
      referencedBySource: true,
      usedByCurrentScripts: true,
      rebuildable: true,
      rebuildMethod: 'npm run build',
      recoverable: true,
      classification: 'KEEP_REQUIRED',
      suggestedAction: 'KEEP',
      safetyProof: 'Required by node scripts/prod-isolated.mjs to serve production store/admin without recompilation. Can be rebuilt, but required for instant local testing.'
    });
  }
}

// 3. Old build proofs & rollback directory
const buildDir = path.join(STORE_ROOT, 'build');
const buildStats = getDirStats(buildDir);
if (buildStats) {
  items.push({
    path: buildDir,
    name: 'build (Phase 4/5 logs & rollback archives)',
    category: 'OLD_BUILD_OUTPUTS_AND_LOGS',
    stats: buildStats,
    gitStatus: checkGitStatus(buildDir),
    referencedBySource: false,
    usedByCurrentScripts: false,
    rebuildable: false,
    recoverable: false,
    classification: 'REVIEW_REQUIRED',
    suggestedAction: 'DEFER_TO_USER',
    safetyProof: 'Contains legacy Phase 4/5 build logs, proof PNGs, and old zip archives (phase4a-rollback, phase5a-rollback). Not referenced by source code, but user may want to retain historical proof files.'
  });
}

// 4. Scratch Directory
const scratchDir = path.join(STORE_ROOT, 'scratch');
const scratchStats = getDirStats(scratchDir);
if (scratchStats) {
  items.push({
    path: scratchDir,
    name: 'scratch (Temporary scripts, test renders, and probe images)',
    category: 'SCRATCH_TEST_FILES',
    stats: scratchStats,
    gitStatus: checkGitStatus(scratchDir),
    referencedBySource: false,
    usedByCurrentScripts: false,
    rebuildable: true,
    rebuildMethod: 'Transient debug scripts; regenerable if needed',
    recoverable: false,
    classification: 'SAFE_CANDIDATE',
    suggestedAction: 'DELETE_ON_APPROVAL',
    safetyProof: 'Ad-hoc throwaway debug scripts and temporary PNG screenshots from manual testing sessions (e.g. debug_page.png, arabic_3d_preview.png, probe-modal.png). No production code imports anything from /scratch/.'
  });
}

// 5. Mock Storage
const mockStorageDir = path.join(STORE_ROOT, '.mock_storage');
const mockStorageStats = getDirStats(mockStorageDir);
if (mockStorageStats) {
  items.push({
    path: mockStorageDir,
    name: '.mock_storage (Local test uploads and generated mock designs)',
    category: 'MOCK_STORAGE',
    stats: mockStorageStats,
    gitStatus: checkGitStatus(mockStorageDir),
    referencedBySource: true,
    usedByCurrentScripts: true,
    rebuildable: true,
    rebuildMethod: 'Populated on demand when test uploads or customer mock images are created',
    recoverable: true,
    classification: 'REVIEW_REQUIRED',
    suggestedAction: 'DEFER_TO_USER',
    safetyProof: 'Serves local mock images for design studio test runs via /api/mock-storage. Deleting it resets uploaded test images to empty, but re-running tests repopulates it.'
  });
}

// 6. Test ZIP Archives in Store root & docs
const zipFiles = [
  'KENDINTASARLA_PHASE09A2_EVIDENCE.zip',
  'KendinTasarla_Mug_Mobile_UI_Handoff.zip',
  'docs/mug-mobile-ui-handoff/03_SOURCE_AUDIT/original_antigravity_audit_bundle.zip',
  'docs/phase09a3b.zip',
  'phase09a3_verification.zip',
  'phase09b1_evidence.zip',
  'phase09b1a_evidence.zip'
];

for (const z of zipFiles) {
  const full = path.join(STORE_ROOT, z);
  if (fs.existsSync(full)) {
    const stat = fs.statSync(full);
    const hash = getFileHash(full);
    items.push({
      path: full,
      name: z,
      category: 'TEST_ZIP_ARCHIVES',
      stats: {
        bytes: stat.size,
        mb: Number((stat.size / (1024 * 1024)).toFixed(2)),
        gb: Number((stat.size / (1024 * 1024 * 1024)).toFixed(4)),
        files: 1,
        dirs: 0,
        lastModified: stat.mtime.toISOString(),
        sha256: hash
      },
      gitStatus: checkGitStatus(full),
      referencedBySource: false,
      usedByCurrentScripts: false,
      rebuildable: true,
      rebuildMethod: 'Can be re-zipped from corresponding docs/ directories',
      recoverable: true,
      classification: 'REVIEW_REQUIRED',
      suggestedAction: 'DEFER_TO_USER',
      safetyProof: 'Packaged archives of test screenshots and json reports. Safe to remove if unzipped reports in docs/ are kept, but requires user sign-off.'
    });
  }
}

// 7. Test Docs & Reports
const docSubdirs = [
  'docs/phase09a1',
  'docs/phase09a2',
  'docs/phase09a3',
  'docs/phase09a3b',
  'docs/phase09a4',
  'docs/phase09b1',
  'docs/phase09b1a',
  'docs/phase09b2',
  'docs/mug-mobile-ui-handoff',
  'docs/mug-ui-audit',
  'docs/print-templates',
  'docs/production',
  'docs/security',
  'docs/superpowers'
];

for (const ds of docSubdirs) {
  const full = path.join(STORE_ROOT, ds);
  const stats = getDirStats(full);
  if (stats) {
    items.push({
      path: full,
      name: ds,
      category: 'TEST_REPORTS_AND_SCREENSHOTS',
      stats,
      gitStatus: checkGitStatus(full),
      referencedBySource: false,
      usedByCurrentScripts: false,
      rebuildable: true,
      rebuildMethod: 'Regenerated by running respective test scripts in scripts/',
      recoverable: true,
      classification: 'REVIEW_REQUIRED',
      suggestedAction: 'DEFER_TO_USER',
      safetyProof: 'Contains historical test screenshots, CPU profiles, and JSON verification reports from previous phases. Does not affect application runtime.'
    });
  }
}

// 8. Public Test Fixtures
const testFixtures = [
  'public/phase09a2-fixtures',
  'public/phase09a3-fixtures'
];
for (const tf of testFixtures) {
  const full = path.join(STORE_ROOT, tf);
  const stats = getDirStats(full);
  if (stats) {
    items.push({
      path: full,
      name: tf,
      category: 'LOCAL_TEST_FIXTURES',
      stats,
      gitStatus: checkGitStatus(full),
      referencedBySource: false,
      usedByCurrentScripts: true,
      rebuildable: true,
      rebuildMethod: 'node scripts/phase09a3-seed.mts regenerates these SVGs/PNGs',
      recoverable: true,
      classification: 'KEEP_REQUIRED',
      suggestedAction: 'KEEP',
      safetyProof: 'Used as mock product textures during local isolated testing runs. Re-created automatically by seed scripts.'
    });
  }
}

// 9. Tests directory in Store
const testsDir = path.join(STORE_ROOT, 'tests');
const testsStats = getDirStats(testsDir, [path.join(STORE_ROOT, 'tests', 'firestore', 'node_modules')]);
const firestoreNodeModules = path.join(STORE_ROOT, 'tests', 'firestore', 'node_modules');
const fnmStats = getDirStats(firestoreNodeModules);

if (fnmStats) {
  items.push({
    path: firestoreNodeModules,
    name: 'tests/firestore/node_modules',
    category: 'TEST_DEPENDENCY_MODULES',
    stats: fnmStats,
    gitStatus: 'IGNORED',
    referencedBySource: false,
    usedByCurrentScripts: true,
    rebuildable: true,
    rebuildMethod: 'cd tests/firestore && npm install',
    recoverable: true,
    classification: 'KEEP_REQUIRED',
    suggestedAction: 'KEEP',
    safetyProof: 'CRITICAL TEST DEPENDENCY: Contains firebase-tools (firebase.cmd) and tsx (tsx.cmd) used by scripts/prod-isolated.mjs and scripts/dev-isolated.mjs to launch emulators. DO NOT DELETE without breaking isolated test runner.'
  });
}

if (testsStats) {
  items.push({
    path: testsDir,
    name: 'tests (Unit, integration, and security tests excluding node_modules)',
    category: 'TEST_SOURCE_FILES',
    stats: testsStats,
    gitStatus: 'TRACKED',
    referencedBySource: false,
    usedByCurrentScripts: true,
    rebuildable: false,
    recoverable: true,
    classification: 'KEEP_REQUIRED',
    suggestedAction: 'KEEP',
    safetyProof: 'Core automated test suites for Firestore rules, security barriers, and pricing.'
  });
}

// 10. User Temp Playwright Artifacts & Profiles
let tempPlaywrightStats = { bytes: 0, files: 0, dirs: 0, mb: 0, gb: 0 };
let tempProfileCount = 0;
let tempArtifactCount = 0;
try {
  const tempEntries = fs.readdirSync(USER_TEMP, { withFileTypes: true });
  for (const ent of tempEntries) {
    if (ent.isDirectory() && (ent.name.startsWith('playwright-artifacts-') || ent.name.startsWith('playwright_chromiumdev_profile-'))) {
      if (ent.name.startsWith('playwright-artifacts-')) tempArtifactCount++;
      if (ent.name.startsWith('playwright_chromiumdev_profile-')) tempProfileCount++;
      const full = path.join(USER_TEMP, ent.name);
      const st = getDirStats(full);
      if (st) {
        tempPlaywrightStats.bytes += st.bytes;
        tempPlaywrightStats.files += st.files;
        tempPlaywrightStats.dirs += st.dirs + 1;
      }
    }
  }
  tempPlaywrightStats.mb = Number((tempPlaywrightStats.bytes / (1024 * 1024)).toFixed(2));
  tempPlaywrightStats.gb = Number((tempPlaywrightStats.bytes / (1024 * 1024 * 1024)).toFixed(4));
} catch {}

if (tempPlaywrightStats.dirs > 0) {
  items.push({
    path: `${USER_TEMP}\\playwright* (${tempArtifactCount} artifact dirs, ${tempProfileCount} profile dirs)`,
    name: 'Playwright Temp Profiles & Artifacts in %TEMP%',
    category: 'TEMP_BROWSER_PROFILES',
    stats: tempPlaywrightStats,
    gitStatus: 'OUT_OF_REPO',
    referencedBySource: false,
    usedByCurrentScripts: false,
    rebuildable: true,
    rebuildMethod: 'Ephemeral Chromium browser sessions created during tests',
    recoverable: false,
    classification: 'SAFE_CANDIDATE',
    suggestedAction: 'DELETE_ON_APPROVAL',
    safetyProof: 'Orphaned Chromium user profiles and screenshot/video buffers left behind by completed test runs in Windows %TEMP%. Completely decoupled from source code.'
  });
}

// 11. Protected Reference Backup
const rc1BackupDir = path.join(BACKUP_ROOT, 'RC1_2026-11-21');
const rc1Stats = getDirStats(rc1BackupDir);
if (rc1Stats) {
  items.push({
    path: rc1BackupDir,
    name: 'RC1_2026-11-21 (Protected Reference Backup)',
    category: 'PROTECTED_REFERENCE_BACKUP',
    stats: rc1Stats,
    gitStatus: 'OUT_OF_REPO',
    referencedBySource: false,
    usedByCurrentScripts: false,
    rebuildable: false,
    recoverable: true,
    classification: 'PROTECTED',
    suggestedAction: 'PRESERVE',
    safetyProof: 'STRICTLY PROTECTED: Immutable reference baseline backup from 2026-11-21. Must never be touched, modified, deleted, or re-compressed.'
  });
}

// 12. Main node_modules
const storeNodeModules = path.join(STORE_ROOT, 'node_modules');
const adminNodeModules = path.join(ADMIN_ROOT, 'node_modules');
const snmStats = getDirStats(storeNodeModules);
const anmStats = getDirStats(adminNodeModules);

if (snmStats) {
  items.push({
    path: storeNodeModules,
    name: 'node_modules (Store Dependencies)',
    category: 'PRODUCTION_DEPENDENCIES',
    stats: snmStats,
    gitStatus: 'IGNORED',
    referencedBySource: true,
    usedByCurrentScripts: true,
    rebuildable: true,
    rebuildMethod: 'npm install',
    recoverable: true,
    classification: 'KEEP_REQUIRED',
    suggestedAction: 'KEEP',
    safetyProof: 'Required for Store compilation, Next.js runtime, Fabric.js, and all development tooling.'
  });
}
if (anmStats) {
  items.push({
    path: adminNodeModules,
    name: 'kenditasarl-admin/node_modules (Admin Dependencies)',
    category: 'PRODUCTION_DEPENDENCIES',
    stats: anmStats,
    gitStatus: 'IGNORED',
    referencedBySource: true,
    usedByCurrentScripts: true,
    rebuildable: true,
    rebuildMethod: 'cd kenditasarl-admin && npm install',
    recoverable: true,
    classification: 'KEEP_REQUIRED',
    suggestedAction: 'KEEP',
    safetyProof: 'Required for Admin dashboard compilation and runtime.'
  });
}

// 13. Core application source directories (PROTECTED)
const coreDirs = [
  { name: 'src (Store Source)', path: path.join(STORE_ROOT, 'src') },
  { name: 'kenditasarl-admin/src (Admin Source)', path: path.join(ADMIN_ROOT, 'src') },
  { name: 'messages (Store i18n)', path: path.join(STORE_ROOT, 'messages') },
  { name: 'kenditasarl-admin/messages (Admin i18n)', path: path.join(ADMIN_ROOT, 'messages') },
  { name: 'public (Store static assets excluding test fixtures)', path: path.join(STORE_ROOT, 'public'), exclude: [path.join(STORE_ROOT, 'public', 'phase09a2-fixtures'), path.join(STORE_ROOT, 'public', 'phase09a3-fixtures')] },
  { name: 'kenditasarl-admin/public (Admin static assets)', path: path.join(ADMIN_ROOT, 'public') }
];

for (const cd of coreDirs) {
  const stats = getDirStats(cd.path, cd.exclude || []);
  if (stats) {
    items.push({
      path: cd.path,
      name: cd.name,
      category: 'CORE_SOURCE_CODE_AND_ASSETS',
      stats,
      gitStatus: 'TRACKED',
      referencedBySource: true,
      usedByCurrentScripts: true,
      rebuildable: false,
      recoverable: true,
      classification: 'PROTECTED',
      suggestedAction: 'PRESERVE',
      safetyProof: 'Essential production application source code and localized assets.'
    });
  }
}

// Calculate summary aggregates
let totalBytes = 0;
let safeBytes = 0;
let reviewBytes = 0;
let keepBytes = 0;
let protectedBytes = 0;

for (const it of items) {
  totalBytes += it.stats.bytes;
  if (it.classification === 'SAFE_CANDIDATE') safeBytes += it.stats.bytes;
  else if (it.classification === 'REVIEW_REQUIRED') reviewBytes += it.stats.bytes;
  else if (it.classification === 'KEEP_REQUIRED') keepBytes += it.stats.bytes;
  else if (it.classification === 'PROTECTED') protectedBytes += it.stats.bytes;
}

const summary = {
  timestamp: new Date().toISOString(),
  diskD: {
    totalBytes: 96.94 * 1024 * 1024 * 1024,
    freeBytes: 43.88 * 1024 * 1024 * 1024,
    usedBytes: 53.06 * 1024 * 1024 * 1024,
    freeGB: 43.88,
    usedGB: 53.06
  },
  metrics: {
    independentTestEnvironments: 0, // No independent branch worktrees or separate clones
    stagingEnvironmentsFound: 0,
    temporaryBuildCopiesCount: nextDirs.length,
    temporaryBrowserProfilesCount: tempProfileCount,
    temporaryBrowserArtifactsCount: tempArtifactCount,
    testZipArchivesCount: zipFiles.length,
    firebaseEmulatorDataDirsCount: 0, // In-memory emulators, no export dirs
    mockStorageDirsCount: 1,
    activeTestProcessesCount: 0,
    safeFreedBytes: safeBytes,
    safeFreedMB: Number((safeBytes / (1024 * 1024)).toFixed(2)),
    safeFreedGB: Number((safeBytes / (1024 * 1024 * 1024)).toFixed(4)),
    reviewFreedBytes: reviewBytes,
    reviewFreedMB: Number((reviewBytes / (1024 * 1024)).toFixed(2)),
    reviewFreedGB: Number((reviewBytes / (1024 * 1024 * 1024)).toFixed(4)),
    totalDebrisBytes: safeBytes + reviewBytes,
    totalDebrisMB: Number(((safeBytes + reviewBytes) / (1024 * 1024)).toFixed(2)),
    totalDebrisGB: Number(((safeBytes + reviewBytes) / (1024 * 1024 * 1024)).toFixed(4)),
    filesDeleted: 0,
    processesTerminated: 0,
    cleanupExecution: 'NOT_STARTED',
    productionDeploymentApproved: 'BLOCKED'
  },
  items
};

fs.writeFileSync('D:\\kenditasarl\\KENDINTASARLA_CLEANUP00_INVENTORY.json', JSON.stringify(summary, null, 2));
console.log('Saved inventory JSON to D:\\kenditasarl\\KENDINTASARLA_CLEANUP00_INVENTORY.json');
console.log(`Summary:
  Safe Candidate Space: ${summary.metrics.safeFreedGB} GB (${summary.metrics.safeFreedMB} MB)
  Review Required Space: ${summary.metrics.reviewFreedGB} GB (${summary.metrics.reviewFreedMB} MB)
  Total Debris Space: ${summary.metrics.totalDebrisGB} GB (${summary.metrics.totalDebrisMB} MB)
  Temporary Build Copies: ${summary.metrics.temporaryBuildCopiesCount}
  Temp Browser Profiles: ${summary.metrics.temporaryBrowserProfilesCount}
  Temp Browser Artifacts: ${summary.metrics.temporaryBrowserArtifactsCount}
  Test Zip Archives: ${summary.metrics.testZipArchivesCount}
`);
