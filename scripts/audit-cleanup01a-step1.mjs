import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const TARGET_PATHS = [
  'D:\\kenditasarl\\.next-phase09a1-09a2-after',
  'D:\\kenditasarl\\.next-phase09a1-09a2-before',
  'D:\\kenditasarl\\.next-phase09a1-09a2-dev',
  'D:\\kenditasarl\\.next-phase09a1-09a2-final',
  'D:\\kenditasarl\\.next-phase09a1-after',
  'D:\\kenditasarl\\.next-phase09a1-before',
  'D:\\kenditasarl\\.next-phase09a1-dev',
  'D:\\kenditasarl\\.next-phase09a1-final'
];

console.log('=== Step 1: Pre-Cleanup Verification ===');

// 1. Directory Walk & Stats
function getDirStats(dirPath) {
  let bytes = 0;
  let fileCount = 0;
  let dirCount = 0;

  function walk(current) {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        dirCount++;
        walk(full);
      } else if (ent.isFile()) {
        fileCount++;
        try {
          const st = fs.statSync(full);
          bytes += st.size;
        } catch (e) {}
      }
    }
  }

  walk(dirPath);
  return { bytes, fileCount, dirCount };
}

// 2. Check each target
const targetAudit = [];
let totalBytes = 0;
let totalFiles = 0;
let totalDirs = 0;

for (const p of TARGET_PATHS) {
  const exists = fs.existsSync(p);
  let isDirectory = false;
  let isSymbolicLink = false;
  let stats = { bytes: 0, fileCount: 0, dirCount: 0 };

  if (exists) {
    const lstat = fs.lstatSync(p);
    isDirectory = lstat.isDirectory();
    isSymbolicLink = lstat.isSymbolicLink();
    stats = getDirStats(p);
    totalBytes += stats.bytes;
    totalFiles += stats.fileCount;
    totalDirs += stats.dirCount;
  }

  targetAudit.push({
    path: p,
    name: path.basename(p),
    exists,
    isDirectory,
    isSymbolicLink,
    stats: {
      bytes: stats.bytes,
      mb: parseFloat((stats.bytes / (1024 * 1024)).toFixed(2)),
      gb: parseFloat((stats.bytes / (1024 * 1024 * 1024)).toFixed(4)),
      files: stats.fileCount,
      dirs: stats.dirCount
    }
  });
}

// 3. Check Windows ReparsePoint / Junction via powershell
let reparseCheck = {};
try {
  const psCmd = `powershell -NoProfile -Command "@('${TARGET_PATHS.join("','")}') | ForEach-Object { $item = Get-Item -LiteralPath $_; [PSCustomObject]@{ Path = $_; Reparse = [bool]($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint); Attr = $item.Attributes.ToString() } } | ConvertTo-Json"`;
  const raw = execSync(psCmd, { encoding: 'utf8' });
  const parsed = JSON.parse(raw);
  for (const item of parsed) {
    reparseCheck[item.Path] = item;
  }
} catch (e) {
  console.error('Error checking reparse points:', e.message);
}

for (const t of targetAudit) {
  const rp = reparseCheck[t.path];
  t.isReparsePoint = rp ? rp.Reparse : false;
  t.attributes = rp ? rp.Attr : 'Unknown';
}

// 4. Check D: Drive Space
let diskSpace = {};
try {
  const psDisk = `powershell -NoProfile -Command "Get-PSDrive D | Select-Object Used, Free | ConvertTo-Json"`;
  const rawDisk = execSync(psDisk, { encoding: 'utf8' });
  const d = JSON.parse(rawDisk);
  const total = d.Used + d.Free;
  diskSpace = {
    totalBytes: total,
    totalGB: parseFloat((total / (1024 * 1024 * 1024)).toFixed(2)),
    usedBytes: d.Used,
    usedGB: parseFloat((d.Used / (1024 * 1024 * 1024)).toFixed(2)),
    freeBytes: d.Free,
    freeGB: parseFloat((d.Free / (1024 * 1024 * 1024)).toFixed(2))
  };
} catch (e) {
  console.error('Error checking disk space:', e.message);
}

// 5. Git HEAD & Status
let gitStore = {};
let gitAdmin = {};
try {
  gitStore = {
    head: execSync('git -C D:\\kenditasarl rev-parse HEAD', { encoding: 'utf8' }).trim(),
    branch: execSync('git -C D:\\kenditasarl rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim(),
    statusShort: execSync('git -C D:\\kenditasarl status --short', { encoding: 'utf8' }).trim()
  };
} catch (e) {
  gitStore = { error: e.message };
}

try {
  gitAdmin = {
    head: execSync('git -C D:\\kenditasarl\\kenditasarl-admin rev-parse HEAD', { encoding: 'utf8' }).trim(),
    branch: execSync('git -C D:\\kenditasarl\\kenditasarl-admin rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim(),
    statusShort: execSync('git -C D:\\kenditasarl\\kenditasarl-admin status --short', { encoding: 'utf8' }).trim()
  };
} catch (e) {
  gitAdmin = { error: e.message };
}

// 6. Source File Hashes
const CRITICAL_FILES = [
  'D:\\kenditasarl\\src\\app\\[locale]\\kendin-tasarla\\page.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\MugStudioControls.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\Mug3DPreviewModal.tsx',
  'D:\\kenditasarl\\src\\components\\editor\\Mug3DStage.tsx',
  'D:\\kenditasarl\\src\\lib\\customizationConfig.ts',
  'D:\\kenditasarl\\src\\lib\\products.ts',
  'D:\\kenditasarl\\messages\\tr.json',
  'D:\\kenditasarl\\messages\\ar.json',
  'D:\\kenditasarl\\messages\\en.json',
  'D:\\kenditasarl\\package.json',
  'D:\\kenditasarl\\firestore.rules',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\lib\\production-job.ts',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\lib\\production-renderer.ts',
  'D:\\kenditasarl\\kenditasarl-admin\\src\\app\\(admin)\\orders\\[id]\\page.tsx',
  'D:\\kenditasarl\\kenditasarl-admin\\package.json'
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

// 7. Check RC1 Backup
const RC1_DIR = 'D:\\kenditasarl-rc1-backups\\RC1_2026-11-21';
let rc1Audit = { exists: false, files: [] };
if (fs.existsSync(RC1_DIR)) {
  const rc1Entries = fs.readdirSync(RC1_DIR);
  rc1Audit.exists = true;
  rc1Audit.files = rc1Entries.map(f => {
    const full = path.join(RC1_DIR, f);
    const st = fs.statSync(full);
    return { name: f, bytes: st.size, lastModified: st.mtime.toISOString() };
  });
}

// 8. Script Dependency Check
let scriptReferences = [];
const scriptFiles = fs.readdirSync('D:\\kenditasarl\\scripts').map(f => path.join('D:\\kenditasarl\\scripts', f));
scriptFiles.push('D:\\kenditasarl\\package.json');
scriptFiles.push('D:\\kenditasarl\\kenditasarl-admin\\package.json');

for (const sf of scriptFiles) {
  if (fs.statSync(sf).isFile()) {
    const content = fs.readFileSync(sf, 'utf8');
    for (const t of TARGET_PATHS) {
      const baseName = path.basename(t);
      if (content.includes(baseName)) {
        scriptReferences.push({ script: sf, referencedTarget: baseName });
      }
    }
  }
}

// 9. Process Lock / Open Handle Check
let activeProcesses = [];
try {
  const psProc = `powershell -NoProfile -Command "Get-Process node, next -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, Path | ConvertTo-Json"`;
  const rawProc = execSync(psProc, { encoding: 'utf8' }).trim();
  if (rawProc) {
    const parsed = JSON.parse(rawProc);
    activeProcesses = Array.isArray(parsed) ? parsed : [parsed];
  }
} catch (e) {}

const summary = {
  timestamp: new Date().toISOString(),
  targetDirectoriesCount: targetAudit.length,
  totalCandidateBytes: totalBytes,
  totalCandidateMB: parseFloat((totalBytes / (1024 * 1024)).toFixed(2)),
  totalCandidateGB: parseFloat((totalBytes / (1024 * 1024 * 1024)).toFixed(4)),
  totalCandidateFiles: totalFiles,
  totalCandidateDirs: totalDirs,
  diskSpace,
  rc1Audit,
  scriptReferences,
  activeProcesses,
  gitStore,
  gitAdmin,
  targetAudit,
  sourceHashes
};

console.log('Total candidate bytes:', totalBytes, `(${summary.totalCandidateMB} MB / ${summary.totalCandidateGB} GB)`);
console.log('Total candidate files:', totalFiles, 'in', totalDirs, 'dirs');
console.log('D: Free Space:', diskSpace.freeGB, 'GB');
console.log('RC1 Backup exists:', rc1Audit.exists, 'with', rc1Audit.files.length, 'files');
console.log('Script references found:', scriptReferences.length);
console.log('Active processes using targets:', activeProcesses.length);

fs.writeFileSync('D:\\kenditasarl\\scripts\\cleanup01a-step1-summary.json', JSON.stringify(summary, null, 2));
console.log('Saved audit summary to scripts/cleanup01a-step1-summary.json');
