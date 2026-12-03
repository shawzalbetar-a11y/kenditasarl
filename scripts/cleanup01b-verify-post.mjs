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

console.log('=== CLEANUP-01B: Step 4 (Post-Cleanup Integrity Verification) ===');

// Load Pre-Baseline
const preBaseline = JSON.parse(fs.readFileSync('D:\\kenditasarl\\scripts\\cleanup01b-pre-baseline.json', 'utf8'));

// 1. Verify 8 targets are completely gone
const targetsCheck = ALLOWED_TARGETS.map(t => ({
  path: t,
  name: path.basename(t),
  exists: fs.existsSync(t),
  verifiedGone: !fs.existsSync(t)
}));
const allEightGone = targetsCheck.every(t => t.verifiedGone);
console.log(`All 8 targets verified gone: ${allEightGone}`);

// 2. Protected assets existence
const protectedAssetsPost = {
  activeNextStore: {
    path: 'D:\\kenditasarl\\.next',
    exists: fs.existsSync('D:\\kenditasarl\\.next')
  },
  activeNextAdmin: {
    path: 'D:\\kenditasarl\\kenditasarl-admin\\.next',
    exists: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\.next')
  },
  nodeModulesStore: {
    path: 'D:\\kenditasarl\\node_modules',
    exists: fs.existsSync('D:\\kenditasarl\\node_modules')
  },
  nodeModulesAdmin: {
    path: 'D:\\kenditasarl\\kenditasarl-admin\\node_modules',
    exists: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\node_modules')
  },
  testFirestoreModules: {
    path: 'D:\\kenditasarl\\tests\\firestore\\node_modules',
    exists: fs.existsSync('D:\\kenditasarl\\tests\\firestore\\node_modules')
  },
  rc1Backup: {
    path: 'D:\\kenditasarl-rc1-backups\\RC1_2026-11-21',
    exists: fs.existsSync('D:\\kenditasarl-rc1-backups\\RC1_2026-11-21')
  },
  srcStore: {
    path: 'D:\\kenditasarl\\src',
    exists: fs.existsSync('D:\\kenditasarl\\src')
  },
  srcAdmin: {
    path: 'D:\\kenditasarl\\kenditasarl-admin\\src',
    exists: fs.existsSync('D:\\kenditasarl\\kenditasarl-admin\\src')
  },
  publicStore: {
    path: 'D:\\kenditasarl\\public',
    exists: fs.existsSync('D:\\kenditasarl\\public')
  },
  messagesStore: {
    path: 'D:\\kenditasarl\\messages',
    exists: fs.existsSync('D:\\kenditasarl\\messages')
  },
  scratchStore: {
    path: 'D:\\kenditasarl\\scratch',
    exists: fs.existsSync('D:\\kenditasarl\\scratch')
  },
  docsStore: {
    path: 'D:\\kenditasarl\\docs',
    exists: fs.existsSync('D:\\kenditasarl\\docs')
  },
  mockStorage: {
    path: 'D:\\kenditasarl\\.mock_storage',
    exists: fs.existsSync('D:\\kenditasarl\\.mock_storage')
  }
};

const allProtectedIntact = Object.values(protectedAssetsPost).every(a => a.exists);
console.log(`All protected assets intact: ${allProtectedIntact}`);

// 3. RC1 files check
const RC1_DIR = 'D:\\kenditasarl-rc1-backups\\RC1_2026-11-21';
let rc1PostFiles = [];
if (fs.existsSync(RC1_DIR)) {
  rc1PostFiles = fs.readdirSync(RC1_DIR).map(f => {
    const full = path.join(RC1_DIR, f);
    const st = fs.statSync(full);
    return { name: f, bytes: st.size, lastModified: st.mtime.toISOString() };
  });
}
const rc1Unmodified = JSON.stringify(rc1PostFiles) === JSON.stringify(preBaseline.rc1Files);
console.log(`RC1 Backup verified unmodified: ${rc1Unmodified}`);

// 4. Git HEAD & Status comparisons
const gitPost = {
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

const storeHeadUnchanged = gitPost.store.head === preBaseline.gitBaseline.store.head;
const adminHeadUnchanged = gitPost.admin.head === preBaseline.gitBaseline.admin.head;
console.log(`Store Git HEAD unchanged: ${storeHeadUnchanged} (${gitPost.store.head})`);
console.log(`Admin Git HEAD unchanged: ${adminHeadUnchanged} (${gitPost.admin.head})`);

// 5. Source file hashes post-check
const sourceHashesPost = [];
const hashDifferences = [];

for (const b of preBaseline.sourceHashes) {
  if (fs.existsSync(b.path)) {
    const content = fs.readFileSync(b.path);
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    const matched = hash === b.sha256;
    sourceHashesPost.push({
      path: b.path,
      name: b.name,
      bytes: content.length,
      sha256: hash,
      matched
    });
    if (!matched) {
      hashDifferences.push({ path: b.path, expected: b.sha256, actual: hash });
    }
  } else {
    sourceHashesPost.push({
      path: b.path,
      name: b.name,
      exists: false,
      matched: false
    });
    hashDifferences.push({ path: b.path, error: 'File missing post-cleanup' });
  }
}

const fabricCanvasCheck = sourceHashesPost.find(h => h.name === 'FabricCanvas.tsx');
console.log(`FabricCanvas.tsx SHA-256 matched: ${fabricCanvasCheck ? fabricCanvasCheck.matched : false}`);
console.log(`All 27 critical source hashes matched: ${hashDifferences.length === 0}`);
if (hashDifferences.length > 0) {
  console.error('Hash differences found:', hashDifferences);
}

// 6. Disk space post-measurement
let diskSpacePost = {};
try {
  const psDisk = `powershell -NoProfile -Command "Get-PSDrive D | Select-Object Used, Free | ConvertTo-Json"`;
  const rawDisk = execSync(psDisk, { encoding: 'utf8' }).trim();
  const d = JSON.parse(rawDisk);
  const total = d.Used + d.Free;
  diskSpacePost = {
    totalBytes: total,
    totalGB: parseFloat((total / (1024 * 1024 * 1024)).toFixed(2)),
    usedBytes: d.Used,
    usedGB: parseFloat((d.Used / (1024 * 1024 * 1024)).toFixed(2)),
    freeBytes: d.Free,
    freeGB: parseFloat((d.Free / (1024 * 1024 * 1024)).toFixed(2))
  };
} catch (e) {
  console.error('Error measuring disk space post-cleanup:', e.message);
}

const freeDeltaBytes = diskSpacePost.freeBytes - preBaseline.diskSpaceBefore.freeBytes;
const freeDeltaMB = parseFloat((freeDeltaBytes / (1024 * 1024)).toFixed(2));
const freeDeltaGB = parseFloat((freeDeltaBytes / (1024 * 1024 * 1024)).toFixed(4));

console.log(`Disk D free before: ${preBaseline.diskSpaceBefore.freeGB} GB (${preBaseline.diskSpaceBefore.freeBytes} bytes)`);
console.log(`Disk D free after:  ${diskSpacePost.freeGB} GB (${diskSpacePost.freeBytes} bytes)`);
console.log(`Free space increase: ${freeDeltaMB} MB (${freeDeltaGB} GB / ${freeDeltaBytes} bytes)`);
console.log(`Expected size removed: ${preBaseline.grandCandidateMB} MB (${preBaseline.grandCandidateBytes} bytes)`);

// 7. TypeScript verification for Store and Admin
console.log('\nRunning TypeScript check for Store (D:\\kenditasarl)...');
let storeTsc = { pass: false, output: '' };
try {
  const tscCmd = `powershell -NoProfile -Command "npx tsc --noEmit --project D:\\kenditasarl\\tsconfig.json"`;
  const tscOut = execSync(tscCmd, { encoding: 'utf8' });
  storeTsc = { pass: true, output: tscOut.trim() || 'No TypeScript diagnostics (Clean)' };
  console.log('Store TypeScript check passed!');
} catch (e) {
  storeTsc = { pass: false, output: e.stdout ? e.stdout.toString() : e.message };
  console.log('Store TypeScript result:', storeTsc.output.slice(0, 300));
}

console.log('\nRunning TypeScript check for Admin (D:\\kenditasarl\\kenditasarl-admin)...');
let adminTsc = { pass: false, output: '' };
try {
  const tscCmd = `powershell -NoProfile -Command "npx tsc --noEmit --project D:\\kenditasarl\\kenditasarl-admin\\tsconfig.json"`;
  const tscOut = execSync(tscCmd, { encoding: 'utf8' });
  adminTsc = { pass: true, output: tscOut.trim() || 'No TypeScript diagnostics (Clean)' };
  console.log('Admin TypeScript check passed!');
} catch (e) {
  adminTsc = { pass: false, output: e.stdout ? e.stdout.toString() : e.message };
  console.log('Admin TypeScript result:', adminTsc.output.slice(0, 300));
}

const postReport = {
  timestamp: new Date().toISOString(),
  allEightGone,
  allProtectedIntact,
  rc1Unmodified,
  storeHeadUnchanged,
  adminHeadUnchanged,
  fabricCanvasMatched: fabricCanvasCheck ? fabricCanvasCheck.matched : false,
  allHashesMatched: hashDifferences.length === 0,
  hashDifferences,
  diskSpaceBefore: preBaseline.diskSpaceBefore,
  diskSpaceAfter: diskSpacePost,
  reclaimedCalculatedBytes: preBaseline.grandCandidateBytes,
  reclaimedCalculatedMB: preBaseline.grandCandidateMB,
  reclaimedCalculatedGB: preBaseline.grandCandidateGB,
  actualFreeDeltaBytes: freeDeltaBytes,
  actualFreeDeltaMB: freeDeltaMB,
  actualFreeDeltaGB: freeDeltaGB,
  targetsCheck,
  protectedAssetsPost,
  storeTsc,
  adminTsc,
  sourceHashesPost
};

fs.writeFileSync('D:\\kenditasarl\\scripts\\cleanup01b-post-verification.json', JSON.stringify(postReport, null, 2));
console.log('Saved post-cleanup verification to scripts/cleanup01b-post-verification.json');
