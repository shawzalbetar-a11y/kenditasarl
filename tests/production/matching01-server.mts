import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';import path from 'node:path';
import {emptyMatchingTemplate,adaptMasterDesignToTargetPlacement,digest} from '../../src/lib/matchingCollections';
import {matchingProductContext} from '../../src/lib/server/matchingProducts';
const require=createRequire(import.meta.url),deps=createRequire(new URL('../firestore/package.json',import.meta.url));
class MemoryDb{
 store=new Map<string,any>();serial=Promise.resolve();counter=0;
 getAll=async(...refs:any[])=>Promise.all(refs.map(r=>r.get()));
 doc=(path:string):any=>({firestore:this,path,id:path.split('/').pop(),collection:(s:string)=>this.collection(path+'/'+s),get:async()=>this.snap(path),set:async(d:any)=>this.store.set(path,structuredClone(d)),update:async(d:any)=>this.store.set(path,{...this.store.get(path),...structuredClone(d)})});
 snap=(path:string):any=>({id:path.split('/').pop(),ref:this.doc(path),exists:this.store.has(path),data:()=>this.store.get(path),get:(k:string)=>this.store.get(path)?.[k]});
 collection=(path:string):any=>{const query=(filters:any[]=[],limit=1000):any=>({path,doc:(id='auto-'+(++this.counter))=>this.doc(path+'/'+id),where:(...f:any[])=>query([...filters,f],limit),limit:(n:number)=>query(filters,n),orderBy:()=>query(filters,limit),get:async()=>{const docs=Array.from(this.store.keys()).filter(k=>k.startsWith(path+'/')&&!k.slice(path.length+1).includes('/')).map(this.snap).filter(s=>filters.every(([k,op,v])=>op==='=='&&s.get(k)===v)).slice(0,limit);return {docs,size:docs.length,empty:!docs.length};}});return query();};
 batch=()=>{const writes:Array<()=>void>=[];const b:any={set:(r:any,d:any)=>{writes.push(()=>this.store.set(r.path,structuredClone(d)));return b;},create:(r:any,d:any)=>{writes.push(()=>{assert.ok(!this.store.has(r.path));this.store.set(r.path,d);});return b;},update:(r:any,d:any)=>{writes.push(()=>this.store.set(r.path,{...this.store.get(r.path),...structuredClone(d)}));return b;},delete:(r:any)=>{writes.push(()=>this.store.delete(r.path));return b;},commit:async()=>{writes.forEach(w=>w());}};return b;};
 runTransaction=async(fn:any)=>{const prev=this.serial;let release!:()=>void;this.serial=new Promise(r=>release=r);await prev;try{const b=this.batch();let written=false;const tx={...b,get:async(r:any)=>{assert.equal(written,false,'all reads before writes');return r.get();},set:(...args:any[])=>{written=true;return b.set(...args);},create:(...args:any[])=>{written=true;return b.create(...args);},update:(...args:any[])=>{written=true;return b.update(...args);},delete:(...args:any[])=>{written=true;return b.delete(...args);}};const result=await fn(tx);await b.commit();return result;}finally{release();}};
}
const db=new MemoryDb();(globalThis as any).matchingDb=db;
const mocks={name:'isolated firebase',setup(build:any){build.onResolve({filter:/cloudinaryServer$/},()=>({path:'firebase',namespace:'isolated'}));build.onLoad({filter:/.*/,namespace:'isolated'},()=>({contents:`export const serverDb=()=>globalThis.matchingDb;export const authorize=async(req,admin)=>req.headers.get('authorization')==='Bearer '+(admin?'admin':'buyer')?(admin?'admin':'buyer'):403;export const serverAuth=()=>({});export const verifyUserId=async()=>null;export const cloudinary=()=>({});`,loader:'js'}));}};
async function route(entry:string,name:string){const out=path.resolve('scratch/matching01/'+name+'.cjs');await deps('esbuild').build({entryPoints:[entry],bundle:true,platform:'node',packages:'external',outfile:out,plugins:[mocks],logLevel:'silent'});return require(out);}
const admin=await route('kenditasarl-admin/src/app/api/matching-collections/route.ts','admin-route');
const req=(body:any,who='admin',key?:string)=>new Request('http://localhost/test',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+who,...(key?{'idempotency-key':key}:{})},body:JSON.stringify(body)});
const draft={...emptyMatchingTemplate(),slug:'atomic-test'};
const parallel=await Promise.all([admin.POST(req({template:draft})),admin.POST(req({template:draft}))]);assert.deepEqual(parallel.map(r=>r.status).sort(),[200,409]);const saved=db.store.get('matching_collection_templates/atomic-test');assert.equal(saved.publicationStatus,'draft');assert.equal(saved.isActive,false);assert.equal((await admin.POST(req({action:'publish',id:saved.id}))).status,409);assert.equal((await admin.POST(req({template:{...saved,slug:'changed'}}))).status,409);assert.equal((await admin.POST(req({template:draft},'buyer'))).status,403);console.log('PASS admin authorization, atomic slug, clean draft, readiness, immutable slug');
const catalog=JSON.parse(fs.readFileSync('scratch/matching01/live-catalog.json','utf8')),phone=JSON.parse(fs.readFileSync('scratch/case07e3/live.json','utf8'));
for(const p of catalog.products){db.store.set('products/'+p.id,p);for(const v of p.variants)db.store.set(`products/${p.id}/variants/${v.id}`,v);}
for(const v of phone.variants){db.store.set(`products/${v.calibration.productId}/calibrations/${v.activeCalibrationRevisionId}`,v.calibration);db.store.set('phone_brands/'+v.brandId,{isActive:true,name_en:v.brandId});db.store.set('phone_models/'+v.modelId,{isActive:true,brandId:v.brandId,name_en:v.modelId});}
db.store.set('settings/pricing',{customization:{face_prices:{front:50},placement_rules:{include_first_placement_free:true}}});
const canvasData={referenceBounds:{width:1000,height:1000},objects:[{type:'rect',left:300,top:400,width:400,height:200,fill:'#2468ac',strokeWidth:0}]},master={id:'master',userId:'buyer',revision:1,revisionHash:digest(canvasData),canvasData};db.store.set('master_designs/master',master);
async function item(p:any,v:any,id:string){const c=await matchingProductContext(db as any,p.id,v.id),t=c.targets[0],a=adaptMasterDesignToTargetPlacement(master,t.rect);return {id,bundleId:'bundle',productId:p.id,productTitle:p.name_en||'Product',variantId:v.id,variantDocId:v.id,color:v.hex,size:Object.keys(v.sizes)[0],quantity:1,face:t.face,placementId:t.placementId,templateRevisionId:c.revision,targetPlacementRect:t.rect,mapping:a.mapping,canvasJson:a.canvasJson,validationStatus:a.validationStatus,createdAt:'',updatedAt:''};}
const shirt=catalog.products.find((p:any)=>p.category_id==='tshirts'),pPhone=catalog.products.find((p:any)=>p.category_id==='phone_cases');const shirtItem=await item(shirt,shirt.variants[0],'shirt'),phoneItem=await item(pPhone,pPhone.variants[0],'phone');
const drafts=await route('src/app/api/matching-bundles/route.ts','draft-route'),convert=await route('src/app/api/matching-bundles/[id]/add-to-cart/route.ts','cart-route');
const bundleBody={id:'bundle',title:'Mixed',masterDesignId:'master',masterRevision:1,masterRevisionHash:master.revisionHash,items:[shirtItem,phoneItem]};
let res=await drafts.POST(req(bundleBody,'buyer'));assert.equal(res.status,200,JSON.stringify(await res.json()));
res=await drafts.POST(req({...bundleBody,items:[shirtItem]},'buyer'));assert.equal(res.status,200);assert.equal(db.store.has('matching_bundle_drafts/bundle/items/phone'),false);res=await drafts.POST(req(bundleBody,'buyer'));assert.equal(res.status,200);
console.log('PASS bundle owner/master validation and removal of stale item documents');
const stocksBefore=JSON.stringify(Array.from(db.store.entries()).filter(([k])=>k.includes('/variants/')));
res=await convert.POST(req({},'buyer','once'),{params:{id:'bundle'}});const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));assert.equal(result.cartItemIds.length,2);const cart=Array.from(db.store.entries()).filter(([k])=>k.startsWith('cart_items/'));assert.equal(cart.length,2);assert.ok(cart.every(([,v])=>v.unit_price>0));assert.notEqual(cart[0][1].variant_doc_id,cart[1][1].variant_doc_id);
res=await convert.POST(req({},'buyer','once'),{params:{id:'bundle'}});assert.equal((await res.json()).idempotentReplay,true);assert.equal(Array.from(db.store.keys()).filter(k=>k.startsWith('cart_items/')).length,2);assert.equal(stocksBefore,JSON.stringify(Array.from(db.store.entries()).filter(([k])=>k.includes('/variants/'))));
console.log('PASS real checkout mixed V1/V2, independent prices/snapshots, replay, unchanged inventory');
const bad={...bundleBody,id:'bad',items:[{...shirtItem,id:'a',quantity:4},{...shirtItem,id:'b',quantity:4}]};res=await drafts.POST(req(bad,'buyer'));assert.equal(res.status,200);res=await convert.POST(req({},'buyer'),{params:{id:'bad'}});assert.equal(res.status,409);assert.equal(Array.from(db.store.keys()).filter(k=>k.startsWith('cart_items/')).length,2);assert.equal(db.store.get('matching_bundle_drafts/bad').status,'draft');console.log('PASS aggregate stock rejects bundle with no partial cart writes');
// Exercise aggregation inside the authoritative cart transaction independently of bundle preflight.
const checkout=await route('src/lib/server/checkout.ts','checkout-route');const row=cart.find(([,v])=>v.product_id===shirt.id)![1];const line={product_id:row.product_id,variant_id:row.variant_id,variant_doc_id:row.variant_doc_id,color:row.color,size:row.size,quantity:4,design_id:row.design_id,design_type:'custom'};
res=await checkout.checkoutRequest(req({lines:[line,line]},'buyer'),'add');assert.equal(res.status,409,JSON.stringify(await res.clone().json()));assert.equal((await res.json()).error,'NO_STOCK');assert.equal(Array.from(db.store.keys()).filter(k=>k.startsWith('cart_items/')).length,2);console.log('PASS authoritative transaction aggregates duplicate inventory');
fs.writeFileSync('scratch/matching01/server-results.json',JSON.stringify({cart:cart.map(([id,v])=>({id,productId:v.product_id,variantId:v.variant_doc_id,unitPrice:v.unit_price,quantity:v.quantity})),noStockWrites:true},null,2));
const labels={ar:'مجموعة اختبار معزولة',tr:'Yalıtılmış Test Seti',en:'Isolated test bundle'};
res=await admin.POST(req({template:{...saved,title:labels,collectionType:'family',coverImageUrl:'https://example.com/test.png',allowedProductIds:[shirt.id,pPhone.id],suggestedRoles:[{id:'shirt-role',label:labels,productIds:[shirt.id],required:true,minQuantity:1,maxQuantity:1},{id:'phone-role',label:labels,productIds:[pPhone.id],required:true,minQuantity:1,maxQuantity:1}]}}));assert.equal(res.status,200,JSON.stringify(await res.clone().json()));res=await admin.POST(req({action:'publish',id:saved.id}));assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
const publicRoute=await route('src/app/api/matching-collections/route.ts','public-route');res=await publicRoute.GET(new Request('http://localhost/api/matching-collections'));assert.equal((await res.json()).templates.length,1);
res=await drafts.POST(req({...bundleBody,id:'roles-invalid',templateId:saved.id,items:[shirtItem,phoneItem]},'buyer'));assert.equal(res.status,200);res=await convert.POST(req({},'buyer'),{params:{id:'roles-invalid'}});assert.equal((await res.json()).error,'ROLE_REQUIRED');
res=await admin.POST(req({action:'archive',id:saved.id}));assert.equal(res.status,200);res=await publicRoute.GET(new Request('http://localhost/api/matching-collections'));assert.equal((await res.json()).templates.length,0);console.log('PASS published lifecycle, real capability readiness, public archive protection and template role enforcement');
const familyRoles=['father','mother','child'].map((id,index)=>({id,label:labels,required:index<2,repeatable:index===2,minQuantity:index===2?0:1,maxQuantity:index===2?6:1,productIds:[shirt.id],placements:[{productId:shirt.id,face:'front',placementId:'full_front'}]}));
const family={...draft,slug:'family-regression',title:labels,coverImageUrl:'https://example.com/family.jpg',collectionType:'family',allowedProductIds:[shirt.id],suggestedRoles:familyRoles};
res=await admin.POST(req({template:family}));assert.equal(res.status,200);
res=await admin.POST(req({id:family.slug,action:'publish'}));assert.equal(res.status,200);
let existing=(await res.json()).template;
const incorrect=structuredClone(existing);
incorrect.suggestedRoles[2].productIds=[];
incorrect.suggestedRoles[2].placements=[];
incorrect.suggestedRoles[0].placements.push({productId:pPhone.id,face:'front',placementId:'phone_full_back'});
res=await admin.POST(req({template:incorrect}));assert.equal(res.status,409);
const errors=(await res.json()).issues;assert.ok(errors.some(i=>i.roleId==='child'&&i.code==='missingRoleProduct'));assert.ok(errors.some(i=>i.roleId==='father'&&i.code==='invalidMapping'));assert.ok(!errors.some(i=>i.roleId==='mother'));console.log('PASS three roles sharing one variant pool, optional zero, isolated mappings and structured HTTP 409');
import {associations} from '../../src/lib/matchingDiscovery';
const publicSets=async()=>{const response=await publicRoute.GET(new Request('http://localhost/api/matching-collections'));assert.equal(response.status,200);return (await response.json()).templates;};
const familySets=await publicSets();
assert.equal(familySets[0].suggestedRoles.length,3);
assert.equal(associations(familySets,shirt.id,'incompatible-variant').length,0);
assert.equal(associations(familySets,shirt.id,shirt.variants[0].id).length,1);
const mixedSaved=db.store.get('matching_collection_templates/'+saved.id);
res=await admin.POST(req({action:'publish',id:mixedSaved.id}));assert.equal(res.status,200);
const mixedSets=await publicSets();
assert.equal(associations(mixedSets,shirt.id).length,2);
assert.equal(associations(mixedSets,pPhone.id).length,1);
assert.deepEqual(new Set(mixedSets.find(s=>s.id===mixedSaved.id).products.map(p=>p.category)),new Set(['tshirts','phone_cases']));
assert.ok(!JSON.stringify(mixedSets).includes('nativeWidth'));
const shirtKey='products/'+shirt.id;const vKey=shirtKey+'/variants/'+shirt.variants[0].id;
const vData=db.store.get(vKey);db.store.set(vKey,{...vData,sizes:Object.fromEntries(Object.keys(vData.sizes).map(k=>[k,0]))});
assert.equal((await publicSets()).find(s=>s.slug===family.slug).available,false);
db.store.set(shirtKey,{...shirt,is_active:false});assert.equal((await publicSets()).length,0);
console.log('PASS discovery handles duplicate associations, mixed V1/V2, restricted variants, publication and product/stock transitions in isolated storage');

// MATCHING-02B uses the same in-memory Firestore, checkout implementation and real contract fixtures.
db.store.set(shirtKey,shirt);db.store.set(vKey,vData);
const {newMember}=await import('../../src/lib/matchingStudio');
const studioRoute=await route('src/app/api/matching-bundles/studio/route.ts','studio-save');
const readBundle=await route('src/app/api/matching-bundles/[id]/route.ts','studio-read');
const fetchDraft=(id:string,user='buyer')=>readBundle.GET(new Request('http://localhost/api/matching-bundles/'+id+'?studio=1',{headers:{authorization:'Bearer '+user}}),{params:{id}});
const designLayer={id:'print',type:'rect',left:450,top:450,width:100,height:100,fill:'#222222',strokeWidth:0};
const configured=(i:any,roleId:string)=>({...newMember(roleId),productId:i.productId,variantDocId:i.variantDocId,size:i.size,face:i.face,placementId:i.placementId,revision:i.templateRevisionId});
// Metadata belongs only to this in-memory product fixture.
db.store.set('products/'+shirt.id,{...db.store.get('products/'+shirt.id),gender:'unisex',age_group:'child'});
const testHat=catalog.products.find((p:any)=>p.category_id==='hats'),testHatItem=await item(testHat,testHat.variants[0],'hat');
const testHatPath='products/'+testHat.id+'/variants/'+testHat.variants[0].id;
const originalTestHat=db.store.get(testHatPath);
db.store.set(testHatPath,{...originalTestHat,sizes:{...originalTestHat.sizes,Standard:5}});
db.store.set('products/'+testHat.id,{...db.store.get('products/'+testHat.id),gender:'unisex',age_group:'child'});
const first={...configured(testHatItem,'son'),personalName:'Sam',roleLabel:'Runner'};
const second={...configured(phoneItem,'daughter'),personalName:'Lina',personalization:{mode:'independent',layers:[{...designLayer,fill:'#990011'}]}};
const state={version:2,id:'studio-fixture',slug:'',templateId:null,title:'Isolated studio',revision:0,layers:[designLayer],members:[first,second]};
res=await studioRoute.POST(req(state,'admin'));assert.equal(res.status,403);
res=await studioRoute.POST(req(state,'buyer'));assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
assert.equal((await fetchDraft(state.id,'admin')).status,403);
const loaded=await (await fetchDraft(state.id)).json();assert.equal(loaded.master.canvasData.objects[0].id,'print');
assert.deepEqual(loaded.bundle.items.map((m:any)=>[m.personalName,m.roleId,m.variantDocId]),[['Sam','son',testHatItem.variantDocId],['Lina','daughter',phoneItem.variantDocId]]);
const dupe=await Promise.all([1,2].map(()=>studioRoute.POST(req({...state,revision:1},'buyer'))));assert.deepEqual(dupe.map(r=>r.status).sort(),[200,409]);
console.log('PASS authenticated atomic save/restore, stable item IDs, role labels, private names, V1/V2 variants and concurrent revision conflict');
const totalBefore=db.store.size;
res=await convert.POST(req({},'buyer','studio-once'),{params:{id:state.id}});assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
assert.ok(db.store.size>totalBefore);const printCopies=[first,second].map(m=>db.store.get('designs/bundle_'+state.id+'_'+m.id));
assert.ok(JSON.stringify(printCopies[1].canvas_json).includes('#990011'));assert.ok(JSON.stringify(printCopies[0].canvas_json).includes('#222222'));
assert.equal(printCopies[1].phone_case_snapshot.variantKey,db.store.get('products/'+pPhone.id+'/variants/'+phoneItem.variantDocId).variantKey);
assert.ok(printCopies[1].phone_case_snapshot.exclusions.length);assert.equal((await convert.POST(req({},'buyer','studio-once'),{params:{id:state.id}})).status,200);
console.log('PASS mixed studio conversion reaches authoritative checkout with independently derived artwork, camera exclusions and idempotent replay');
const draftOnly={...state,id:'text-fixture',layers:[{...designLayer,type:'textbox',text:'Hello'}],members:[{...first,personalization:{mode:'text',values:{print:'name'}}}]};
assert.equal((await studioRoute.POST(req(draftOnly,'buyer'))).status,200);
const countBefore=Array.from(db.store.keys()).filter(k=>k.startsWith('cart_items/')).length;
res=await convert.POST(req({},'buyer'),{params:{id:'text-fixture'}});assert.equal(res.status,409);assert.equal((await res.json()).error,'PERSONALIZED_TEXT_REVIEW');
assert.equal(Array.from(db.store.keys()).filter(k=>k.startsWith('cart_items/')).length,countBefore);
res=await studioRoute.POST(req({...state,id:'forbidden-policy',slug:family.slug,templateId:familySets[0].id,members:[{...configured(shirtItem,'son'),face:'front',placementId:'full_front',roleId:family.suggestedRoles[0].id,personalization:{mode:'independent',layers:[designLayer]}}]},'buyer'));assert.equal(res.status,409);
assert.equal((await res.json()).error,'DESIGN_POLICY');
assert.equal((await studioRoute.POST(req({...draftOnly,revision:1,members:[]},'buyer'))).status,200);
assert.equal((await (await fetchDraft('text-fixture')).json()).bundle.items.length,0);
console.log('PASS personalization policy, explicitly unsupported text conversion, no partial cart lines, atomic member removal');

const uploadUrl=shirt.images[0].url;
db.store.set('upload_receipts/'+digest(uploadUrl)+'/owners/buyer',{url:uploadUrl});
const imageMaster={...state,id:'studio-upload-receipt',layers:[{...designLayer,type:'image',src:uploadUrl,originalAssetUrl:uploadUrl,isCustomUpload:true}],members:[first]};
assert.equal((await studioRoute.POST(req(imageMaster,'buyer'))).status,200);
res=await convert.POST(req({},'buyer'),{params:{id:imageMaster.id}});
assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
const imageDesign=db.store.get('designs/bundle_'+imageMaster.id+'_'+first.id);
assert.equal(imageDesign.role_label,'Runner');assert.equal(imageDesign.recipient_name,'Sam');assert.equal(imageDesign.role_id,'son');
assert.ok(imageDesign.canvas_json.includes(uploadUrl));
console.log('PASS uploaded artwork with an owned HTTPS receipt passes checkout; role identity, role label and recipient name stay separate');

const nameLayer={id:'name-line',type:'textbox',fontFamily:'Cairo',fontSize:72,fontWeight:'bold',fontStyle:'normal',textAlign:'center',direction:'rtl',text:'Family',originX:'center',originY:'center',left:500,top:500,width:760,height:81.36,lineHeight:1.16,fill:'#333333',angle:9,strokeWidth:0};
const names=['أحمد','Mira'];
const personalized=names.map((name,i)=>({...configured(phoneItem,'child'),personalName:'Recipient '+(i+1),gender:i?'female':'male',personalization:{mode:'text',values:{'name-line':name},colors:{'name-line':i?'#1166aa':'#cc2255'}}}));
const named={...state,id:'matching-03a-names',layers:[nameLayer],members:personalized};
assert.equal((await studioRoute.POST(req(named,'buyer'))).status,200);
const restored=await (await fetchDraft(named.id)).json();
assert.deepEqual(restored.bundle.items.map((m:any)=>m.personalization),personalized.map(m=>m.personalization));
res=await convert.POST(req({},'buyer','named'),{params:{id:named.id}});
assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
const namedResult=await res.json(),evidence=[];
for(const [i,m] of personalized.entries()){
 const design=db.store.get('designs/bundle_'+named.id+'_'+m.id), cart=db.store.get('cart_items/'+namedResult.cartItemIds[i]);
 const face=JSON.parse(design.canvas_json)[phoneItem.face],layer=face.objects.find((o:any)=>o.id===nameLayer.id);
 assert.equal(layer.text,names[i]);assert.equal(layer.fill,m.personalization.colors['name-line']);assert.equal(layer.fontFamily,'Cairo');assert.equal(layer.angle,9);
 assert.equal(design.recipient_name,m.personalName);
 const frozen=JSON.parse(cart.production_snapshot).matching_recipient; assert.equal(frozen.memberId,m.id);assert.deepEqual(frozen.values,m.personalization.values);
 evidence.push({member:m,layer:nameLayer,design,cart});
}
db.store.set(testHatPath,originalTestHat);
const hat=catalog.products.find((p:any)=>p.category_id==='hats'),hatItem=await item(hat,hat.variants[0],'hat');
const capMember={...configured(hatItem,'custom'),personalName:'Ali',personalization:{mode:'text',values:{'name-line':'Ali'},colors:{'name-line':'#126640'}}};
Object.assign(capMember.personalization,{weights:{'name-line':'normal'}});
const capLayer={...nameLayer,direction:'ltr'};
const capState={...named,id:'matching03a-hat',members:[capMember],layers:[capLayer]};
assert.equal((await studioRoute.POST(req(capState,'buyer'))).status,200);
const hatStockPath='products/'+hat.id+'/variants/'+hat.variants[0].id,originalHat=db.store.get(hatStockPath);
if (!originalHat.sizes.Standard) {
 const unavailable=await convert.POST(req({},'buyer'),{params:{id:capState.id}});
 assert.equal((await unavailable.json()).error,'OUT_OF_STOCK');
 db.store.set(hatStockPath,{...originalHat,sizes:{...originalHat.sizes,Standard:1}});
}
res=await convert.POST(req({},'buyer'),{params:{id:capState.id}});
assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
db.store.set(hatStockPath,originalHat);
const capCart=db.store.get('cart_items/'+(await res.json()).cartItemIds[0]);
const capFace=Object.values<any>(JSON.parse(capCart.canvas_json))[0];
assert.equal((typeof capFace === "string" ? JSON.parse(capFace) : capFace).objects[0].fontWeight,"normal");
evidence.push({member:capMember,layer:capLayer,design:db.store.get('designs/bundle_'+capState.id+'_'+capMember.id),cart:capCart});
fs.mkdirSync('scratch/matching03a',{recursive:true});fs.writeFileSync('scratch/matching03a/converted.json',JSON.stringify(evidence));
console.log('PASS two children, cloud draft, frozen named designs, Arabic and Latin, rotation, per-member color, two cart lines');
for(const [id,member,reason] of [
 ['mismatch',{...first,ageGroup:'adult'},'RECIPIENT_ELIGIBILITY'],
 ['dtf',{...configured(shirtItem,'son'),personalization:personalized[0].personalization},'CALIBRATION'],
 ['long',{...personalized[0],personalization:{mode:'text',values:{'name-line':'W'.repeat(80)}}},'PERSONALIZED_TEXT_REVIEW']
] as const){
 assert.equal((await studioRoute.POST(req({...named,id,members:[member]},'buyer'))).status,200);
 const response=await convert.POST(req({},'buyer'),{params:{id}});assert.equal((await response.json()).error,reason);
}
console.log('PASS incompatible demographics, missing DTF mirror and oversized personalized text stay blocked');
const beforeAdmin=JSON.stringify(Array.from(db.store.entries()).filter(([k])=>k.includes('/variants/')));
const operations=await route('kenditasarl-admin/src/app/api/order-operations/route.ts','matching03a-admin');
for(const product of [shirt,pPhone]){
 const body={action:'catalog',product_id:product.id,product:{gender:'unisex',age_group:'all'},preserveExistingVariants:true,variants:[],expected:{}};
 assert.equal((await operations.POST(req(body,'buyer'))).status,403);
 assert.equal((await operations.POST(req(body))).status,200);
 assert.equal(db.store.get('products/'+product.id).age_group,'all');
 assert.equal((await operations.POST(req({...body,product:{gender:'invalid'}}))).status,400);
}
assert.equal(JSON.stringify(Array.from(db.store.entries()).filter(([k])=>k.includes('/variants/'))),beforeAdmin);
console.log('PASS Admin V1/V2 optional demographics, authorization, invalid value rejection and unchanged variant stock');
const {memberArt,chooseProduct,selectionIssue,selectionReference,canReviewCalibration,reconcilePolicy}=await import('../../src/lib/matchingStudio');
const {visibleAudiences,recipientSizeEligible}=await import('../../src/lib/matchingDemographics');
const projection=async(query:string)=>(await publicRoute.GET(new Request('http://localhost/api/matching-collections?'+query))).json();
const getProduct=async(id:string)=>(await projection('catalog=1&product='+id)).products[0];
for(const policy of ['shared','personalized','individual']){
 const current=db.store.get('matching_collection_templates/'+family.slug);
 res=await admin.POST(req({action:'unpublish',id:current.id}));assert.equal(res.status,200);
 const draft=(await res.json()).template;
 assert.equal((await admin.POST(req({template:{...draft,designMode:policy}}))).status,200);
 const reopened=(await (await admin.GET(new Request('http://localhost/test',{headers:{authorization:'Bearer admin'}}))).json()).templates.find((t:any)=>t.id===draft.id);
 assert.equal(reopened.designMode,policy);
 assert.equal((await admin.POST(req({action:'publish',id:draft.id,template:reopened}))).status,200);
 assert.equal((await projection('studio=1&templateId='+draft.id)).templates[0].designMode,policy);
}
console.log('PASS draft save, Admin reopen, publish and Studio projection for all three policies');
const privateMember={...personalized[0],personalization:{mode:'text' as const,values:{},personalLayers:[
 {...nameLayer,id:'personal-name',text:'أحمد',left:450,top:410,angle:12,fontSize:48,width:560,fill:'#633399'},
 {...nameLayer,id:'personal-line',text:'Team 24',direction:'ltr',left:550,top:610,angle:-15,fontSize:40,width:530,fill:'#116688',textAlign:'right'}]}};
const relatives=['father','mother','son','daughter'].map((role,i)=>({...privateMember,id:'relative-'+i,roleId:role,personalization:{...privateMember.personalization,personalLayers:privateMember.personalization.personalLayers.map((o,j)=>({...o,id:'personal-'+i+'-'+j,left:350+i*50,text:j?o.text:['أحمد','Lina','Ali','نور'][i]}))}}));
assert.equal(new Set(relatives.map(m=>memberArt([designLayer],m as any)[1].left)).size,4);
const one={...named,id:'private03a1',layers:[designLayer],members:[privateMember]};
const rec=reconcilePolicy({...one,members:relatives,policy:'personalized'} as any,{...family,designMode:'shared'} as any);
assert.deepEqual(rec.members[1].previousPersonalization,relatives[1].personalization);assert.equal(rec.members[1].personalization.mode,'shared');
assert.equal((await studioRoute.POST(req(one,'buyer'))).status,200);
assert.deepEqual((await (await fetchDraft(one.id)).json()).bundle.items[0].personalization,privateMember.personalization);
res=await convert.POST(req({},'buyer'),{params:{id:one.id}});assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
const privateCart=db.store.get('cart_items/'+(await res.json()).cartItemIds[0]);
const privateDesign=db.store.get('designs/bundle_'+one.id+'_'+privateMember.id),face=JSON.parse(privateDesign.canvas_json)[privateMember.face];
assert.deepEqual(face.objects.map((o:any)=>o.id),['print','personal-name','personal-line']);
assert.deepEqual(face.objects.slice(1).map((o:any)=>[o.text,o.angle,o.fontSize,o.fill,o.textAlign]),privateMember.personalization.personalLayers.map(o=>[o.text,o.angle,o.fontSize,o.fill,o.textAlign]));
fs.mkdirSync('scratch/matching03a1',{recursive:true});fs.writeFileSync('scratch/matching03a1/converted.json',JSON.stringify([{layer:designLayer,member:privateMember,cart:privateCart}]));
console.log('PASS four recipients, rotated private text, recoverable previous policy, account draft and cart snapshot');
const ref=await getProduct(shirt.id),vr=shirt.variants[0].id;
for(const product of [shirt,pPhone]){
 const presentation={audiences:['mens','womens','girls','unisex'],images:[{variantId:product.variants[0].id,audience:'womens',url:'https://res.cloudinary.com/fixture/image/upload/look.jpg'}]};
 res=await operations.POST(req({action:'catalog',product_id:product.id,product:{matching_presentation:presentation},preserveExistingVariants:true,variants:[],expected:{}}));assert.equal(res.status,200);
 assert.deepEqual((await db.doc('products/'+product.id).get()).data().matching_presentation,presentation);
 const projected=await getProduct(product.id), variant=projected.variants.find((v:any)=>v.docId===presentation.images[0].variantId);
 assert.deepEqual(visibleAudiences(projected),presentation.audiences);assert.equal(variant.audienceImages.womens,presentation.images[0].url);
 assert.ok(variant.presentationImage);assert.ok(!variant.targets.some((t:any)=>t.image===presentation.images[0].url));
}
const parent=db.store.get(shirtKey), baseVariant=ref.variants.find((v:any)=>v.docId===vr), t=baseVariant.targets.find((t:any)=>t.placementId==='full_front');
const member={...chooseProduct(newMember('father'),ref,null,baseVariant),face:t.face,placementId:t.placementId,...selectionReference(baseVariant,t)};
assert.ok(recipientSizeEligible(ref,newMember('father'),'M'));assert.equal(recipientSizeEligible(ref,newMember('son'),'M'),false);
assert.ok(recipientSizeEligible(ref,newMember('son'),'6-7 years'));assert.equal(recipientSizeEligible(ref,newMember('son'),'0-3 months'),false);
db.store.set(shirtKey,{...parent,name_en:'New title'});
const after=await getProduct(shirt.id), vAfter=after.variants.find((v:any)=>v.docId===vr);
assert.equal(vAfter.targets.find((u:any)=>u.placementId===t.placementId).geometryKey,t.geometryKey);
assert.equal(selectionIssue(member,[after],null),'');
assert.equal(JSON.stringify(Array.from(db.store.entries()).filter(([k])=>k.includes('/variants/'))),beforeAdmin);
console.log('PASS V1/V2 visibility and image persistence, unchanged stock, age-specific sizes and presentation-only update');
const moved=structuredClone(parent),placement=moved.customization_config.calibratedPlacements[t.placementId];
assert.ok(placement);placement.x+=18;
db.store.set(shirtKey,moved);
const changed=await getProduct(shirt.id), vChanged=changed.variants.find((v:any)=>v.docId===vr), tChanged=vChanged.targets.find((u:any)=>u.placementId===t.placementId);
assert.notEqual(tChanged.geometryKey,t.geometryKey);
assert.equal(selectionIssue(member,[changed],null),'calibrationChanged');assert.ok(canReviewCalibration(member,[designLayer],vChanged,tChanged));
const accepted={...member,...selectionReference(vChanged,tChanged)};assert.equal(selectionIssue(accepted,[changed],null),'');
assert.equal(canReviewCalibration({...accepted,geometryFamily:'0'.repeat(64)},[designLayer],vChanged,tChanged),false);
assert.equal(selectionIssue({...accepted,placementId:'removed'},[changed],null),'badCalibration');
assert.equal(selectionIssue(accepted,[],null),'productUnpublished');
assert.equal(selectionIssue({...accepted,size:'missing'},[changed],null),'sizeUnavailable');
assert.equal(selectionIssue({...accepted,variantDocId:'missing'},[changed],null),'colorUnavailable');
assert.equal(selectionIssue(accepted,[{...changed,gender:'unknown',age_group:'unknown',audience:''}],null),'unknownDemographics');
console.log('PASS revised front placement, confirmed reprojection, incompatible or missing calibration and specific eligibility reasons');


// Use the same affine transform after account restore and cart conversion.
const {fitArtwork,projectStudioArt,permitsPersonalization}=await import("../../src/lib/matchingStudio");
const phoneCtx=await matchingProductContext(db as any,second.productId,second.variantDocId,undefined,true);
const phoneTarget=phoneCtx.targets.find(t=>t.face===second.face&&t.placementId===second.placementId);
const fitted={...second, revision:phoneCtx.revision, fitting:fitArtwork(second.personalization.layers,phoneTarget.rect,"cover")!};
const fittedState={...state,id:"fitted-phone",members:[fitted]};
assert.equal((await studioRoute.POST(req(fittedState,"buyer"))).status,200);
const readFitted=await (await fetchDraft(fittedState.id)).json();
assert.deepEqual(readFitted.bundle.items[0].fitting,fitted.fitting);
assert.deepEqual(readFitted.master.canvasData.objects,state.layers);
res=await convert.POST(req({},"buyer","fitted"),{params:{id:fittedState.id}});
assert.equal(res.status,200,JSON.stringify(await res.clone().json()));
const frozen=db.store.get("designs/bundle_"+fittedState.id+"_"+fitted.id);
const rendered=JSON.parse(frozen.canvas_json)[second.face].objects[0];
const expectedFitted=projectStudioArt(memberArt(state.layers,fitted),phoneTarget.rect,true).adaptedObjects[0];
for (const prop of ["left","top","scaleX","scaleY","clipPath"])assert.deepEqual(rendered[prop],expectedFitted[prop]);
assert.equal(permitsPersonalization({...family,designMode:"shared"},fitted),false);
console.log("PASS per-member Cover survives account draft and cart snapshot with unchanged master");
// Exercise the editor's canonical input key through the real Admin write and Store read paths.
const {inventoryRows,singleInventorySize}=await import("../../kenditasarl-admin/src/lib/productInventory");
const {matchingVariantStock}=await import("../../src/lib/server/matchingProducts");
for(const initial of [{sizes:{Standard:0}},{sizes:{"One Size":0}},{size:"Standard",stock:0}]){
  const pid="inventory-fixture", path="products/"+pid+"/variants/blue";
  db.store.set("products/"+pid,{id:pid});db.store.set(path,{...initial,stock_revision:2,hex:"#0000ff"});
  function edit(quantity:any){
    const current=db.store.get(path), rows=inventoryRows(current), size=singleInventorySize(current,rows);
    assert.equal(rows.length,1);
    return {action:"catalog",product_id:pid,product:{name_en:"Inventory test"},variants:[{id:"blue",data:{hex:"#0000ff",sizes:{[size]:quantity}}}],
      expected:{blue:{sizes:current.sizes??null,size:current.size??null,stock:current.stock??null,rev:current.stock_revision}}};
  }
  const stale=edit(8);
  for(const count of [12,12,0,7]){
    const before=db.store.get(path);
    assert.equal((await operations.POST(req(edit(count)))).status,200);
    const reopened=(await db.doc(path).get()).data();
    assert.equal(inventoryRows(reopened)[0].stock,count);
    assert.equal(matchingVariantStock({},reopened,singleInventorySize(reopened,inventoryRows(reopened))),count);
    assert.equal(reopened.stock_revision,before.stock_revision+Number(inventoryRows(before)[0].stock!==count));
    assert.equal(Object.hasOwn(reopened,"sizes"),Object.hasOwn(initial,"sizes"));
  }
  assert.equal((await operations.POST(req(stale))).status,409);
  for(const invalid of [-1,1.5,"7",null]) assert.equal((await operations.POST(req(edit(invalid)))).status,400);
  assert.equal(inventoryRows(db.store.get(path))[0].stock,7);
}
console.log("PASS 03A2 V1 inventory form serialization, 0→12→12→0→7, Admin reopen, Store read, stale revision and invalid values");

if(process.argv.includes("--inventory-browser")){
 const {inventoryBrowser}=await import("./matching03a2-inventory-browser.mts");
 await inventoryBrowser(db,operations,catalog.products.find((p:any)=>p.category_id==="hats"));
}
