import {initializeApp}from'firebase-admin/app';import{getFirestore}from'firebase-admin/firestore';import fs from'node:fs';import crypto from'node:crypto';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:18080';const db=getFirestore(initializeApp({projectId:'demo-kenditasarla-rules'},'phase09a2-inspect'));
const designs=(await db.collection('designs').where('user_id','==','phase09a2-customer').get()).docs.map(d=>({id:d.id,...d.data()}));
const cart=(await db.collection('cart_items').get()).docs.map(d=>({id:d.id,...d.data()})).filter(d=>d.product_id?.startsWith('phase09a2-'));
const data={readOnly:true,designs,cart,summary:{designCount:designs.length,cartCount:cart.length,savedImage:designs.some(d=>d.canvas_json?.includes('/api/mock-storage/')),immutableCart:cart.every(d=>d.is_immutable_snapshot&&d.production_snapshot&&d.canvas_json),snapshotHashes:cart.map(d=>({id:d.id,hash:crypto.createHash('sha256').update(d.production_snapshot||'').digest('hex')}))}};
fs.writeFileSync('docs/phase09a2/local-flow/persistence.json',JSON.stringify(data,null,2));
const flowPath='docs/phase09a2/local-flow/results.json',flow=JSON.parse(fs.readFileSync(flowPath));const saveStep=flow.steps.find(s=>s.name==='save-design-ui');
if(saveStep){const saved=designs.find(d=>saveStep.objects?.every(o=>d.canvas_json?.includes(o.id)));saveStep.pass=!!saved;saveStep.persistedDesignId=saved?.id;saveStep.evidence='Read-only Firestore verification of exact object IDs saved via customer UI';fs.writeFileSync(flowPath,JSON.stringify(flow,null,2));}
console.log(data.summary);process.exit(0);
