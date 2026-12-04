'use client';

import { useRef, type ReactNode } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogPanelClass } from '@/app/components/dialogStyles';

export default function EditorDialog({
  open, onClose, title, error, saving, submitLabel, onSubmit, children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  error: string;
  saving: boolean;
  submitLabel: string;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root open={open} onOpenChange={nextOpen => { if (!nextOpen && !saving) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={`${dialogOverlayClass} z-50`} />
        <Dialog.Content
          ref={contentRef}
          aria-describedby={undefined}
          className={`${dialogPanelClass} z-50`}
          onOpenAutoFocus={event => {
            const input = contentRef.current?.querySelector<HTMLElement>('[data-initial-focus]');
            if (!input) return;
            event.preventDefault();
            previousFocus.current = document.activeElement as HTMLElement | null;
            input.focus();
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            previousFocus.current?.focus();
          }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2.5 pr-3 pl-5">
            <Dialog.Title className="text-xl font-semibold tracking-tight">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label="Close dialog" disabled={saving} className="icon-button">
                <X aria-hidden="true" className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" aria-busy={saving}>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive">
                  <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {error}
                </div>
              )}
              {children}
            </div>
            <div className={dialogFooterClass}>
              <Dialog.Close asChild>
                <button type="button" disabled={saving} className="button-secondary">Cancel</button>
              </Dialog.Close>
              <button type="submit" disabled={saving} className="button-primary">
                {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {submitLabel}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
