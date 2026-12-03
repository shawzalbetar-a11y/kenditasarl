"use client";

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let scrollLocks = 0;
let previousOverflow = '';
const openDialogs: HTMLDialogElement[] = [];

/** Native top-layer dialogs sit above every editor drawer/toolbar without z-index races. */
export default function StudioDialog({ children, label, onClose, className = '' }: {
  children: ReactNode;
  label: string;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement as HTMLElement | null;
    if (scrollLocks++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogs.push(dialog);
    const viewport = window.visualViewport;
    const resize = () => {
      dialog.style.height = `${viewport?.height ?? window.innerHeight}px`;
      dialog.style.top = `${viewport?.offsetTop ?? 0}px`;
    };
    resize();
    dialog.showModal();
    // Avoid opening a mobile keyboard merely by opening a searchable gallery.
    dialog.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (openDialogs.at(-1) !== dialog) return;
      if (event.key === 'Tab') {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
        )).filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
        const first = focusable[0], last = focusable.at(-1);
        if (!first) { event.preventDefault(); dialog.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
          event.preventDefault(); first.focus();
        }
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', onKey, true);
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      dialog.close();
      if (--scrollLocks === 0) document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <dialog ref={ref} aria-label={label} tabIndex={-1} aria-modal="true"
      onCancel={event => { event.preventDefault(); closeRef.current(); }}
      className="fixed inset-x-0 bottom-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-inherit outline-none backdrop:bg-transparent">
      <div className={`absolute inset-0 ${className}`} onClick={event => {
        if (event.target === event.currentTarget) closeRef.current();
      }}>
        {children}
      </div>
    </dialog>, document.body
  );
}
