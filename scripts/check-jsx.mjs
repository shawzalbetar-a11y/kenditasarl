import fs from 'node:fs';
import { execSync } from 'node:child_process';
import ts from 'typescript';

const TARGET_FILE = 'src/components/editor/FabricCanvas.tsx';

function checkFile() {
  console.log(`[JSX-CHECK] Validating ${TARGET_FILE}...`);

  if (!fs.existsSync(TARGET_FILE)) {
    console.error(`[JSX-CHECK] ERROR: Target file ${TARGET_FILE} not found!`);
    process.exit(1);
  }

  const content = fs.readFileSync(TARGET_FILE, 'utf8');

  // 1. Textual sanity checks (diff markers, truncation artifacts)
  if (content.includes('... [truncated')) {
    console.error(`[JSX-CHECK] ERROR: Truncation marker "... [truncated" detected in ${TARGET_FILE}! File was truncated.`);
    process.exit(1);
  }

  const conflictRegexes = [
    { name: 'Git conflict head', regex: /^<{7}( |$)/m },
    { name: 'Git conflict mid', regex: /^={7}$/m },
    { name: 'Git conflict tail', regex: /^>{7}( |$)/m },
  ];

  for (const c of conflictRegexes) {
    if (c.regex.test(content)) {
      console.error(`[JSX-CHECK] ERROR: Unresolved ${c.name} detected in ${TARGET_FILE}!`);
      process.exit(1);
    }
  }

  // 2. TypeScript AST Parse with JSX support
  const sourceFile = ts.createSourceFile(
    TARGET_FILE,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );

  const diagnostics = sourceFile.parseDiagnostics || [];
  if (diagnostics.length > 0) {
    console.error(`[JSX-CHECK] ERROR: ${diagnostics.length} syntax/JSX parse error(s) found:`);
    for (const d of diagnostics) {
      const pos = sourceFile.getLineAndCharacterOfPosition(d.start || 0);
      const msg = typeof d.messageText === 'string' ? d.messageText : d.messageText.messageText;
      console.error(`  Line ${pos.line + 1}, Col ${pos.character + 1}: ${msg}`);
    }
    process.exit(1);
  }

  console.log(`[JSX-CHECK] ✓ AST & JSX parse clean (0 syntax errors).`);

  // 3. Full project TypeScript verification
  console.log(`[JSX-CHECK] Running full TypeScript check (tsc --noEmit)...`);
  try {
    execSync('npx tsc --noEmit', { stdio: 'inherit' });
    console.log(`[JSX-CHECK] ✓ TypeScript compilation passed cleanly.`);
  } catch (err) {
    console.error(`[JSX-CHECK] ERROR: tsc --noEmit failed!`);
    process.exit(1);
  }

  console.log(`[JSX-CHECK] SUCCESS: ${TARGET_FILE} is 100% syntactically valid and compilation-ready.`);
  process.exit(0);
}

checkFile();
