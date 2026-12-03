import { redirect } from 'next/navigation';
import { CollectionPage } from '@/components/discovery/Collections';
export default function Page({params,searchParams:q}:{params:{locale:string};searchParams:Record<string,string>}){
    if(q.collection||q.custom==='1'||q.draft)redirect('/'+params.locale+'/matching-collections/design-studio?'+new URLSearchParams(q));
    return <CollectionPage key={q.type||q.product||q.category||'all'} category={q.category} type={q.type} product={q.product} variant={q.variant} color={q.color}/>;
}
