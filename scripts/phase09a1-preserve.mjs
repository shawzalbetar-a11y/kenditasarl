import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const files = [];
for (const root of ['src', 'messages', 'docs/mug-mobile-ui-handoff']) {
  function walk(dir) { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, entry.name); if (entry.isDirectory()) walk(p); else files.push(p); } }
  walk(root);
}
files.push('.env.local', 'firestore.rules');
const hashes = {};
for (const file of files) if (fs.existsSync(file)) hashes[file.replaceAll('\\', '/')] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
fs.mkdirSync('docs/phase09a1', { recursive: true });
fs.writeFileSync('docs/phase09a1/before-hashes.json', JSON.stringify(hashes, null, 2));
for (const file of files.filter(f => f.startsWith('src') || f.startsWith('messages'))) { const dest = path.join('scratch/phase09a1/before-source', file); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(file, dest); }
console.log(`Preserved ${files.length} source/evidence hashes; no secrets copied.`);
