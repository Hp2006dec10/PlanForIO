'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogSheetClass } from './dialogStyles';

export default function ResponsiveListFilters<T extends object>({
  title, value, activeFilters, onChange, children,
}: {
  title: string;
  value: T;
  activeFilters: number;
  onChange: (value: T) => void;
  children: (value: T, onChange: (value: T) => void) => ReactNode;
}) {
  const [draft, setDraft] = useState<T | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isOpen = draft !== null;

  useEffect(() => {
    if (!isOpen) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => { if (desktop.matches) setDraft(null); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [isOpen]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null) return;

    onChange(draft);
    setDraft(null);
  }

  return (
    <>
      <div className="lg:hidden">
        <Dialog.Root open={isOpen} onOpenChange={open => setDraft(open ? value : null)}>
          <Dialog.Trigger asChild>
            <button ref={triggerRef} type="button" className="button-secondary">
              <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" />
              {title}
              {activeFilters > 0 && <span className="font-mono text-xs text-muted-foreground">({activeFilters})</span>}
            </button>
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className={`${dialogOverlayClass} z-50`} />
            <Dialog.Content
              aria-describedby={undefined}
              className={`${dialogSheetClass} z-50`}
              onCloseAutoFocus={event => {
                event.preventDefault();
                triggerRef.current?.focus({ preventScroll: true });
              }}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2.5 pr-3 pl-5">
                <Dialog.Title className="text-xl font-semibold tracking-tight">{title}</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" aria-label="Close filters" className="icon-button">
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </Dialog.Close>
              </div>

              <form onSubmit={applyFilters} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  {draft && children(draft, setDraft)}
                </div>
                <div className={dialogFooterClass}>
                  <Dialog.Close asChild>
                    <button type="button" className="button-secondary">Cancel</button>
                  </Dialog.Close>
                  <button type="submit" className="button-primary">Apply</button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <div className="hidden lg:block">{children(value, onChange)}</div>
    </>
  );
}
