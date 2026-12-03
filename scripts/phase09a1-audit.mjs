import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import ts from 'typescript';
const out='docs/phase09a1';
const hashes=JSON.parse(fs.readFileSync(`${out}/before-hashes.json`));const changed=[];let protectedCount=0;
for(const [file,hash]of Object.entries(hashes)){
 const current=fs.existsSync(file)?crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'):null;
 if(current!==hash)changed.push(file);
 if(file.startsWith('docs/mug-mobile-ui-handoff/')&&current===hash)protectedCount++;
}
const dictionaries={};for(const l of ['ar','tr','en'])dictionaries[l]=JSON.parse(fs.readFileSync(`messages/${l}.json`));
function flatten(obj,prefix=''){return Object.entries(obj).flatMap(([k,v])=>typeof v==='object'?flatten(v,`${prefix}${k}.`):[`${prefix}${k}`]).sort();}
const keys=Object.fromEntries(Object.entries(dictionaries).map(([l,d])=>[l,flatten(d)]));
const oldChanged=[],deleted=[],added={};
function values(o,p=''){return Object.entries(o).flatMap(([k,v])=>typeof v==='object'?values(v,`${p}${k}.`):[[`${p}${k}`,v]]);}
for(const l of ['ar','tr','en']){
 const old=Object.fromEntries(values(JSON.parse(fs.readFileSync(`scratch/phase09a1/before-source/messages/${l}.json`))));
 const now=Object.fromEntries(values(dictionaries[l]));added[l]=Object.keys(now).filter(k=>!(k in old));
 for(const[k,v]of Object.entries(old)){if(!(k in now))deleted.push(`${l}:${k}`);else if(v!==now[k])oldChanged.push(`${l}:${k}`);}
}
const integrity={changedSinceTaskStart:changed,rc1FilesUnchanged:protectedCount,rc1Changed:changed.filter(p=>p.startsWith('docs/mug-mobile-ui-handoff/')),environmentUnchanged:!changed.includes('.env.local'),rulesUnchanged:!changed.includes('firestore.rules'),dictionaryKeyParity:JSON.stringify(keys.ar)===JSON.stringify(keys.tr)&&JSON.stringify(keys.tr)===JSON.stringify(keys.en),deletedKeys:deleted,changedExistingValues:oldChanged,addedKeys:added};
fs.writeFileSync(`${out}/integrity.json`,JSON.stringify(integrity,null,2));
const seen=new Set(),controls=[];
function inspect(file){
 if(seen.has(file)||!fs.existsSync(file))return;seen.add(file);
 const source=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);const used=new Set(),imports=[];
 function visit(node){
  if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)){
   const spec=node.moduleSpecifier.text;const names=[];if(node.importClause?.name)names.push(node.importClause.name.text);const binds=node.importClause?.namedBindings;if(binds&&ts.isNamedImports(binds))names.push(...binds.elements.map(e=>e.name.text));imports.push({spec,names});
  }
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
   const tag=node.tagName.getText(ast);used.add(tag);
   const attrs=Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(ast),a.initializer?.getText(ast)||'true']));
   if(['button','input','select','textarea','Link','DesignStudioLink'].includes(tag)||attrs.role==='"button"'){
    const parent=ts.isJsxElement(node.parent)?node.parent.getText(ast):node.getText(ast);const handler=attrs.onClick||attrs.onChange||attrs.href||'';
    let conditions=[];for(let a=node.parent;a;a=a.parent){if(ts.isConditionalExpression(a))conditions.push(a.condition.getText(ast).slice(0,130));if(ts.isBinaryExpression(a)&&a.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken)conditions.push(a.left.getText(ast).slice(0,130));}
    controls.push({product_type:file.includes('Mug')?'mug':'product-policy dependent',parent_control:path.basename(file,'.tsx'),nested_control:attrs['data-testid']||attrs['aria-label']||attrs.title||parent.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,140),source_component:file,line:ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1,tag,handler,conditions,desktop_behavior:file.includes('Mobile')?'Equivalent tool when rendered by desktop; see matrix':'Rendered subject to product policy and responsive classes',mobile_behavior:file.includes('Mobile')?'Mobile-specific component':'Responsive/shared component; see runtime matrix',expected_behavior:'Allowed action must be visible, receive clicks, and preserve state',actual_problem:'See linked runtime evidence; inventory alone does not establish functional success',root_cause:'Not inferred from DOM/source presence',fix_applied:'See report change map',test_result:'PARTIAL',test_id:attrs['data-testid']||null});
   }
  }ts.forEachChild(node,visit);
 }visit(ast);
 for(const{spec,names}of imports){if(!names.some(n=>used.has(n)))continue;let p=spec.startsWith('@/')?path.join('src',spec.slice(2)):spec.startsWith('.')?path.join(path.dirname(file),spec):null;if(!p)continue;p=p.replaceAll('\\','/');for(const ext of ['.tsx','/index.tsx'])if(fs.existsSync(p+ext)){inspect(p+ext);break;}}
}
inspect('src/components/editor/FabricCanvas.tsx');inspect('src/components/editor/ProductSelector.tsx');inspect('src/app/[locale]/products/[id]/page.tsx');
const evidenceFiles=['nested-complete/results.json','after-final/results.json','accessibility/results.json'];const tests=evidenceFiles.flatMap(f=>{try{const v=JSON.parse(fs.readFileSync(`${out}/${f}`));return v.tests||v;}catch{return[];}});
for(const c of controls){const id=c.test_id?.replace(/^['"]|['"]$/g,'');const matches=tests.filter(t=>t.name===id);if(matches.length){c.test_result=matches.every(m=>m.pass)?'PASS':'PARTIAL';c.actual_problem=matches.every(m=>m.pass)?'No failure in tested state':'See runtime result';c.evidence=matches.map(t=>t.name);}}
fs.writeFileSync(`${out}/nested-control-inventory.json`,JSON.stringify({scope:'All controls in JSX reachable from rendered local editor components plus product/selector. Dynamic mapped controls are templates, not a claim of every value being tested.',components:[...seen],controls},null,2));
const escape=s=>String(s??'').replaceAll('|','\\|').replace(/\s+/g,' ');
fs.writeFileSync(`${out}/nested-control-inventory.md`,'# Nested control source inventory\n\nRuntime results take precedence. PARTIAL means not fully verified, never a DOM-only PASS. Dynamic maps appear once per source template.\n\n| Product type | Parent control | Nested control | Source component | Desktop behavior | Mobile behavior | Expected behavior | Actual problem | Root cause | Fix applied | Test result |\n|---|---|---|---|---|---|---|---|---|---|---|\n'+controls.map(c=>`| ${[c.product_type,c.parent_control,c.nested_control,`${c.source_component}:${c.line}`,c.desktop_behavior,c.mobile_behavior,c.expected_behavior,c.actual_problem,c.root_cause,c.fix_applied,c.test_result].map(escape).join(' | ')} |`).join('\n')+'\n');
console.log(JSON.stringify({integrity,components:seen.size,controlTemplates:controls.length},null,2));
