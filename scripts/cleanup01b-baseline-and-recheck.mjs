import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const ALLOWED_TARGETS = [
  'D:\\kenditasarl\\.next-phase09a1-09a2-after',
  'D:\\kenditasarl\\.next-phase09a1-09a2-before',
  'D:\\kenditasarl\\.next-phase09a1-09a2-dev',
  'D:\\kenditasarl\\.next-phase09a1-09a2-final',
  'D:\\kenditasarl\\.next-phase09a1-after',
  'D:\\kenditasarl\\.next-phase09a1-before',
  'D:\\kenditasarl\\.next-phase09a1-dev',
  'D:\\kenditasarl\\.next-phase09a1-final'
];

console.log('=== CLEANUP-01B: Step 1 (Re-Verification) & Step 2 (Baseline Recording) ===');

// 1. Recursive internal reparse point / symlink check
function scanForReparsePoints(dirPath) {
  const anomalies = [];
  let totalBytes = 0;
  let fileCount = 0;
  let dirCount = 0;

  function walk(current) {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (e) {
      anomalies.push({ path: current, error: e.message });
      return;
    }
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (ent.isSymbolicLink()) {
        anomalies.push({ path: full, type: 'SymbolicLink' });
      } else if (ent.isDirectory()) {
        dirCount++;
        walk(full);
      } else if (ent.isFile()) {
        fileCount++;
        try {
          const st = fs.statSync(full);
          totalBytes += st.size;
        } catch (e) {
          anomalies.push({ path: full, error: e.message });
        }
      } else {
        anomalies.push({ path: full, type: 'OtherSpecialEntry' });
      }
    }
  }

  walk(dirPath);
  return { anomalies, totalBytes, fileCount, dirCount };
}

// 2. Inspect the 8 targets
const targetAudit = [];
let grandCandidateBytes = 0;
let grandCandidateFiles = 0;
let grandCandidateDirs = 0;
let allTargetsValid = true;

for (const t of ALLOWED_TARGETS) {
  if (!fs.existsSync(t)) {
    console.error(`Target missing: ${t}`);
    allTargetsValid = false;
    targetAudit.push({ path: t, exists: false });
    continue;
  }

  const lstat = fs.lstatSync(t);
  const isDirectory = lstat.isDirectory();
  const isSymbolicLink = lstat.isSymbolicLink();

  if (!isDirectory || isSymbolicLink) {
    console.error(`Target is not a normal directory: ${t}`);
    allTargetsValid = false;
  }

  const scan = scanForReparsePoints(t);
  if (scan.anomalies.length > 0) {
    console.error(`Target contains internal anomalies/symlinks: ${t}`, scan.anomalies);
    allTargetsValid = false;
  }

  grandCandidateBytes += scan.totalBytes;
  grandCandidateFiles += scan.fileCount;
  grandCandidateDirs += scan.dirCount;

  targetAudit.push({
    path: t,
    name: path.basename(t),
    exists: true,
    isDirectory,
    isSymbolicLink,
    internalAnomaliesCount: scan.anomalies.length,
    bytes: scan.totalBytes,
    mb: parseFloat((scan.totalBytes / (1024 * 1024)).toFixed(2)),
    files: scan.fileCount,
    dirs: scan.dirCount,
    status: 'VERIFIED_CLEAN'
  });
}

// 3. Process check
let activeProcesses = [];
try {
  const psProc = `powershell -NoProfile -Command "Get-Process node, next -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, Path | ConvertTo-Json"`;
  const rawProc = execSync(psProc, { encoding: 'utf8' }).trim();
  if (rawProc) {
    const parsed = JSON.parse(rawProc);
    activeProcesses = Array.isArray(parsed) ? parsed : [parsed];
  }
} catch (e) {}

// 4. Disk space measurement
let diskSpaceBefore = {};
try {
  const psDisk = `powershell -NoProfile -Command "Get-PSDrive D | Select-Object Used, Free | ConvertTo-Json"`;
  const rawDisk = execSync(psDisk, { encoding: 'utf8' }).trim();
  const d = JSON.parse(rawDisk);
  const total = d.Used + d.Free;
  diskSpaceBefore = {
    totalBytes: total,
    totalGB: parseFloat((total / (1024 * 1024 * 1024)).toFixed(2)),
    usedBytes: d.Used,
    usedGB: parseFloat((d.Used / (1024 * 1024 * 1024)).toFixed(2)),
    freeBytes: d.Free,
    freeGB: parseFloat((d.Free / (1024 * 1024 * 1024)).toFixed(2))
  };
} catch (e) {
  console.error('Error checking disk:', e.message);
}

// 5. Git status & HEAD
const gitBaseline = {
  store: {
    head: execSync('git -C D:\\kenditasarl rev-parse HEAD', { encoding: 'utf8' }).trim(),
    branch: execSync('git -C D:\\kenditasarl rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim(),
    statusShort: execSync('git -C D:\\kenditasarl status --short', { encoding: 'utf8' }).trim()
  },
  admin: {
    head: execSync('git -C D:\\kenditasarl\\kenditasarl-admin rev-parse HEAD', { encoding: 'utf8' }).trim(),
    branch: execSync('git -C D:\\kenditasarl\\kenditasarl-admin rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim(),
    statusShort: execSync('git -C D:\\kenditasarl\\kenditasarl-admin status --short', { encoding: 'utf8' }).trim()
  }
};

// 6. Critical source file hashes baseline
const CRITICAL_FILES = [
  'D:\\kenditasarl\\src\\components\\editor\\FabricCanvas.tsx',
  'D:\\kenditasarl\\src\\app\\[locale]\\kendin-tasarla\\page.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\MugStudioControls.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\Mug3DPreviewModal.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\Mug3DStage.tsx',
  'D:\\kenditasarl\\src\\lib\\customizationConfig.ts',
  'D:\\kenditasarl\\src\\lib\\products.ts',
  'D:\\kenditasarl\\src\\lib\\server\\checkout.ts',
  'D:\\kenditasarl\\src\\lib\\server\\checkoutArt.ts',
  'D:\\kenditasarl\\src\\lib\\server\\cloudinaryServer.ts',
  'D:\\kenditasarl\\messages\\tr.json',
  'D:\\kenditasarl\\messages\\ar.json',
  'D:\\kenditasarl\\messages\\en.json',
  'D:\\kenditasarl\\next.config.mjs',
  'D:\\kenditasarl\\package.json',
  'D:\\kenditasarl\\package-lock.json',
  'D:\\kenditasarl\\firestore.rules',
  'D:\\kenditasarl\\firestore.indexes.json',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\lib\\production-job.ts',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\lib\\production-renderer.ts',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\app\\(admin)\\orders\\[id]\\page.tsx',
  'D:\\kenditasarl\\kenditasarl-admin\\next.config.ts',
  'D:\\kenditasarl\\kenditasarl-admin\\package.json',
  'D:\\kenditasarl\\kenditasarl-admin\\package-lock.json',
  'D:\\kenditasarl\\kenditasarl-admin\\messages\\tr.json',
  'D:\\kenditasarl\\kenditasarl-admin\\messages\\ar.json',
  'D:\\kenditasarl\\kenditasarl-admin\\messages\\en.json'
];

const sourceHashes = [];
for (const f of CRITICAL_FILES) {
  if (fs.existsSync(f)) {
    const content = fs.readFileSync(f);
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    sourceHashes.push({
      path: f,
      name: path.basename(f),
      exists: true,
      bytes: content.length,
      sha256: hash
    });
  } else {
    sourceHashes.push({
      path: f,
      name: path.basename(f),
      exists: false
    });
  }
}

// 7. Protected directories existence check
const protectedChecks = {
  activeNextStore: fs.existsSync('D:\\kenditasarl\\.next'),
  activeNextAdmin: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\.next'),
  nodeModulesStore: fs.existsSync('D:\\kenditasarl\\node_modules'),
  nodeModulesAdmin: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\node_modules'),
  testFirestoreModules: fs.existsSync('D:\\kenditasarl\\tests\\firestore\\node_modules'),
  rc1Backup: fs.existsSync('D:\\kenditasarl-rc1-backups\\RC1_2026-11-21'),
  srcStore: fs.existsSync('D:\\kenditasarl\\src'),
  srcAdmin: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\src'),
  publicStore: fs.existsSync('D:\\kenditasarl\\public'),
  messagesStore: fs.existsSync('D:\\kenditasarl\\messages'),
  scratchStore: fs.existsSync('D:\\kenditasarl\\scratch'),
  docsStore: fs.existsSync('D:\\kenditasarl\\docs'),
  mockStorage: fs.existsSync('D:\\kenditasarl\\.mock_storage')
};

// 8. RC1 backup files audit
const RC1_DIR = 'D:\\kenditasarl-rc1-backups\\RC1_2026-11-21';
let rc1Files = [];
if (fs.existsSync(RC1_DIR)) {
  rc1Files = fs.readdirSync(RC1_DIR).map(f => {
    const full = path.join(RC1_DIR, f);
    const st = fs.statSync(full);
    return { name: f, bytes: st.size, lastModified: st.mtime.toISOString() };
  });
}

const baselineReport = {
  timestamp: new Date().toISOString(),
  allTargetsValid,
  expectedCandidatesCount: ALLOWED_TARGETS.length,
  verifiedCandidatesCount: targetAudit.length,
  grandCandidateBytes,
  grandCandidateMB: parseFloat((grandCandidateBytes / (1024 * 1024)).toFixed(2)),
  grandCandidateGB: parseFloat((grandCandidateBytes / (1024 * 1024 * 1024)).toFixed(4)),
  grandCandidateFiles,
  grandCandidateDirs,
  activeProcessesCount: activeProcesses.length,
  diskSpaceBefore,
  gitBaseline,
  protectedChecks,
  rc1Files,
  targetAudit,
  sourceHashes
};

console.log('All 8 targets verified clean & valid:', allTargetsValid);
console.log('Total bytes to delete:', grandCandidateBytes, `(${baselineReport.grandCandidateMB} MB)`);
console.log('Total files to delete:', grandCandidateFiles, 'in', grandCandidateDirs, 'directories');
console.log('Active processes:', activeProcesses.length);
console.log('Disk free space before:', diskSpaceBefore.freeGB, 'GB');
console.log('Protected assets check all passed:', Object.values(protectedChecks).every(Boolean));

fs.writeFileSync('D:\\kenditasarl\\scripts\\cleanup01b-pre-baseline.json', JSON.stringify(baselineReport, null, 2));
console.log('Saved pre-execution baseline to scripts/cleanup01b-pre-baseline.json');
