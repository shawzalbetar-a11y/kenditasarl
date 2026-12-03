import fs from'node:fs';
let script=fs.readFileSync('scripts/phase09a1-nested.mjs','utf8').replaceAll('phase09a1','phase09a2').replaceAll('Phase 09A.1','Phase 09A.2');
script=script.slice(0,script.indexOf("await record('upload-options'"))+"await browser.close();console.log({total:results.length,passed:results.filter(r=>r.pass).length});\n";
fs.writeFileSync('scripts/phase09a2-nested.mjs',script);
