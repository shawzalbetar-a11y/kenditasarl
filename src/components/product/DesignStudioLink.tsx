"use client";

import { useState, type ComponentProps } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';

/** Preserve native link navigation and URL parameters; acknowledge the first click immediately. */
export default function DesignStudioLink({ children, ...props }: ComponentProps<typeof Link>) {
  const [pending, setPending] = useState(false);
  const t = useTranslations('Editor');
  return <Link
    {...props}
    prefetch={true}
    aria-busy={pending}
    style={{ ...(props.style || {}), pointerEvents: pending ? 'none' : undefined }}
    onClick={event => {
      props.onClick?.(event);
      if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        setPending(true);
      }
    }}
  >
    {pending ? <><Loader2 aria-hidden className="h-5 w-5 shrink-0 animate-spin" /><span role="status">{t('openingStudio')}</span></> : children}
  </Link>;
}
