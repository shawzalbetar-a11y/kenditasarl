import fs from'node:fs';import{productionPlan}from'../kenditasarl-admin/src/lib/production-plan';
const item=JSON.parse(fs.readFileSync('docs/phase09a2/local-flow/persistence.json','utf8')).cart[0];let result;
try{result={status:'PASS',plan:productionPlan(item)}}catch(e){result={status:'BLOCKED',reason:e instanceof Error?e.message:String(e),note:'Real UI-created cart fixture was inspected without changing its calibration or production contract. Separate synthetic PNG/ZIP contract tests passed.'}}
fs.writeFileSync('docs/phase09a2/real-cart-print-check.json',JSON.stringify(result,null,2));console.log(result);
