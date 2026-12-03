import React from 'react';import {createRoot} from 'react-dom/client';
import {ProductDemographics, productDemographics, type ProductProfile} from '../../kenditasarl-admin/src/components/admin/ProductDemographics';
import Manager from '../../kenditasarl-admin/src/components/matching/MatchingCollectionsManager';
const products=[{id:'real-fixture-shirt',title:{ar:'قميص الاختبار',tr:'Test Tişört',en:'Test Shirt'},category:'tshirts',family:'tshirt',type:'tshirt',published:true,eligible:true,customizable:true,methods:['DTF'],faces:['front'],placements:['full_front'],mappings:[{face:'front',placementId:'full_front',label:{ar:'طباعة أمامية',tr:'Tam Ön Baskı',en:'Full front'}}],storageVersion:1}];
const root=createRoot(document.getElementById('root')!);
(window as any).saved=[];
function ProfileForm({asset}:{asset:string}) {
 const [profile,setProfile]=React.useState<ProductProfile>(()=>productDemographics(JSON.parse(sessionStorage.getItem('profile-qa')||'{}')));
 return <main dir="rtl" style={{maxWidth:800,margin:'2rem auto'}}><ProductDemographics value={profile}
   variants={[{id:'qa-option',colorName_ar:'أبيض'}]} images={[{url:asset}]} upload={async()=>null}
   onChange={p=>{const next={...profile,...p};setProfile(next);sessionStorage.setItem('profile-qa',JSON.stringify(next));}}/></main>;
}
(window as any).mountProfile=(asset:string)=>root.render(<ProfileForm key={Math.random()} asset={asset}/>);
(window as any).mountMatching=(locale:'ar'|'tr'|'en')=>root.render(<Manager key={locale} locale={locale} setLocale={(l)=>(window as any).mountMatching(l)} products={products} templates={[]} loading={false} hasMore={false} loadMore={()=>{}} save={async b=>{(window as any).saved.push(b);}} upload={async()=>null}/>);
