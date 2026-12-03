import MatchingEditor from '@/components/discovery/MatchingEditor';
import styles from '@/components/matching/studio.module.css';
export default function Page({searchParams:q}:{searchParams:{collection?:string;draft?:string}}){
    return <div className={styles.route}><MatchingEditor key={JSON.stringify([q.collection,q.draft])} slug={q.collection||''} draftId={q.draft||''}/></div>;
}
