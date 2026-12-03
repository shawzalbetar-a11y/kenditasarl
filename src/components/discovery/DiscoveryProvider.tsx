"use client";
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { DiscoverySet } from '@/lib/matchingDiscovery';
const Context = createContext({ sets: [] as DiscoverySet[], loading: true, error: false, retry: () => { } });
export const useDiscovery = () => useContext(Context);
export function DiscoveryProvider({ children }: {
    children: React.ReactNode;
}) {
    const [sets, setSets] = useState<DiscoverySet[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
    const path = usePathname();
    useEffect(() => {
        if (/\/(design-studio|checkout|account|cart)(\/|$)/.test(path))
            return;
        let alive = true, running = false;
        async function refresh() {
            if (running || document.hidden)
                return;
            running = true;
            try {
                const rows: DiscoverySet[] = [];
                let cursor: string | null = null;
                do {
                    const res: Response = await fetch('/api/matching-collections' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
                    if (!res.ok)
                        throw Error();
                    const page: {
                        templates: DiscoverySet[];
                        nextCursor: string | null;
                    } = await res.json();
                    rows.push(...page.templates);
                    cursor = page.nextCursor;
                } while (cursor && alive);
                if (alive) {
                    setSets(rows.sort((a, b) => a.sortOrder - b.sortOrder));
                    setError(false);
                }
            }
            catch {
                if (alive) {
                    setSets([]);
                    setError(true);
                }
            }
            finally {
                running = false;
                if (alive)
                    setLoading(false);
            }
        }
        refresh();
        const interval = setInterval(refresh, 60000);
        document.addEventListener('visibilitychange', refresh);
        return () => { alive = false; clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
    }, [attempt, path]);
    return <Context.Provider value={{ sets, loading, error, retry: () => setAttempt(n => n + 1) }}>{children}</Context.Provider>;
}
