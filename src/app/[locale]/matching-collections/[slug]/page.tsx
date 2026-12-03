import { CollectionPage } from '@/components/discovery/Collections';
export default function Page({ params }: {
    params: {
        slug: string;
    };
}) { return <CollectionPage slug={params.slug}/>; }
