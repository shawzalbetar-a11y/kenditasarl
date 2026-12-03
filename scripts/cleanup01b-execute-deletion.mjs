import fs from 'node:fs';
import path from 'node:path';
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

console.log('=== CLEANUP-01B: Step 3 (Authorized Sequential Deletion) ===');
console.log(`Starting sequential deletion of ${ALLOWED_TARGETS.length} verified directories...`);

const deletionResults = [];
let hasError = false;

for (let i = 0; i < ALLOWED_TARGETS.length; i++) {
  const target = ALLOWED_TARGETS[i];
  const targetName = path.basename(target);
  console.log(`\n[${i + 1}/${ALLOWED_TARGETS.length}] Processing: ${target}`);

  // Re-verify immediately before deletion
  if (!fs.existsSync(target)) {
    console.error(`ERROR: Target does not exist before deletion: ${target}`);
    deletionResults.push({
      target,
      name: targetName,
      status: 'FAILED_NOT_FOUND',
      error: 'Target does not exist'
    });
    hasError = true;
    break;
  }

  const lstat = fs.lstatSync(target);
  if (!lstat.isDirectory() || lstat.isSymbolicLink()) {
    console.error(`ERROR: Target is not a directory or is a symbolic link: ${target}`);
    deletionResults.push({
      target,
      name: targetName,
      status: 'FAILED_INVALID_TYPE',
      error: 'Target is not a directory or is a symbolic link'
    });
    hasError = true;
    break;
  }

  // Execute PowerShell Remove-Item with LiteralPath
  const cmd = `powershell -NoProfile -Command "Remove-Item -LiteralPath '${target}' -Recurse -Force"`;
  console.log(`Executing: ${cmd}`);
  const startTime = Date.now();

  try {
    execSync(cmd, { stdio: 'pipe' });
  } catch (err) {
    console.error(`ERROR during deletion of ${target}:`, err.message);
    deletionResults.push({
      target,
      name: targetName,
      status: 'FAILED_EXECUTION',
      error: err.message
    });
    hasError = true;
    break;
  }

  // Verify deletion success immediately
  if (fs.existsSync(target)) {
    console.error(`ERROR: Target still exists after deletion command: ${target}`);
    deletionResults.push({
      target,
      name: targetName,
      status: 'FAILED_STILL_EXISTS',
      error: 'Target still exists'
    });
    hasError = true;
    break;
  }

  const elapsedMs = Date.now() - startTime;
  console.log(`SUCCESS: Removed ${targetName} in ${elapsedMs}ms`);

  deletionResults.push({
    target,
    name: targetName,
    status: 'DELETED_AND_VERIFIED',
    elapsedMs,
    verifiedGone: true
  });
}

const summary = {
  timestamp: new Date().toISOString(),
  totalAttempted: deletionResults.length,
  totalDeleted: deletionResults.filter(r => r.status === 'DELETED_AND_VERIFIED').length,
  hasError,
  allEightRemoved: deletionResults.length === 8 && deletionResults.every(r => r.status === 'DELETED_AND_VERIFIED'),
  results: deletionResults
};

console.log('\n=== Deletion Summary ===');
console.log(`Deleted and verified: ${summary.totalDeleted} / 8`);
console.log(`All 8 removed successfully: ${summary.allEightRemoved}`);
console.log(`Has error: ${summary.hasError}`);

fs.writeFileSync('D:\\kenditasarl\\scripts\\cleanup01b-deletion-execution.json', JSON.stringify(summary, null, 2));
console.log('Saved execution log to scripts/cleanup01b-deletion-execution.json');

if (hasError || !summary.allEightRemoved) {
  process.exit(1);
}
