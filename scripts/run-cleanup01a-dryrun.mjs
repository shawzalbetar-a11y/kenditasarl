import { execSync } from 'node:child_process';
import fs from 'node:fs';

const targets = [
  'D:\\kenditasarl\\.next-phase09a1-09a2-after',
  'D:\\kenditasarl\\.next-phase09a1-09a2-before',
  'D:\\kenditasarl\\.next-phase09a1-09a2-dev',
  'D:\\kenditasarl\\.next-phase09a1-09a2-final',
  'D:\\kenditasarl\\.next-phase09a1-after',
  'D:\\kenditasarl\\.next-phase09a1-before',
  'D:\\kenditasarl\\.next-phase09a1-dev',
  'D:\\kenditasarl\\.next-phase09a1-final'
];

console.log('=== Step 2: PowerShell -WhatIf Dry Run ===');

const results = [];
for (const t of targets) {
  // Execute PowerShell WhatIf on each directory specifically without wildcards
  const cmd = `powershell -NoProfile -Command "Remove-Item -LiteralPath '${t}' -Recurse -Force -WhatIf"`;
  console.log(`Executing Dry-Run: ${cmd}`);
  try {
    const out = execSync(cmd, { encoding: 'utf8' }).trim();
    console.log(`Output: ${out}`);
    results.push({
      target: t,
      command: cmd,
      success: true,
      whatIfOutput: out
    });
  } catch (err) {
    console.error(`Error on ${t}: ${err.message}`);
    results.push({
      target: t,
      command: cmd,
      success: false,
      error: err.message
    });
  }
}

fs.writeFileSync('D:\\kenditasarl\\scripts\\cleanup01a-dryrun-results.json', JSON.stringify(results, null, 2));
console.log('Dry run completed for all 8 directories. Results saved to scripts/cleanup01a-dryrun-results.json');
