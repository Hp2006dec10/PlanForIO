'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { AlertDialog, Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogPanelClass } from './dialogStyles';

export interface AlertOptions {
  title: string;
  message: string;
  buttonLabel?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
}

type AlertResult = 'acknowledged' | 'dismissed';

interface AppMessageActions {
  showAlert: (options: AlertOptions) => Promise<AlertResult>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
}

type MessageOptions =
  | { kind: 'alert'; options: AlertOptions }
  | { kind: 'confirm'; options: ConfirmOptions };

type Message = MessageOptions & {
  id: number;
  returnFocus: HTMLElement | null;
  fallbackFocus: HTMLElement | null;
  finish: (accepted: boolean) => void;
};

interface RouteScope {
  pathname: string;
}

interface MessageQueue {
  route: RouteScope;
  messages: Message[];
}

const fallbackFocusSelector = '[data-message-focus-fallback]';
const AppMessageContext = createContext<AppMessageActions | null>(null);

export function useAppMessage() {
  const context = useContext(AppMessageContext);
  if (!context) throw new Error('useAppMessage must be used within AppMessageProvider');
  return context;
}

export default function AppMessageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const route = useMemo<RouteScope>(() => ({ pathname }), [pathname]);
  const activeRoute = useRef<RouteScope | null>(route);
  const pending = useRef(new Set<Message>());
  const nextId = useRef(0);
  const [queue, setQueue] = useState<MessageQueue | null>(null);

  useLayoutEffect(() => {
    activeRoute.current = route;
    const requests = pending.current;

    return () => {
      activeRoute.current = null;
      for (const request of requests) request.finish(false);
      requests.clear();
      setQueue(current => current?.route === route ? null : current);
    };
  }, [route]);

  const enqueue = useCallback((content: MessageOptions, finish: Message['finish']) => {
    if (activeRoute.current !== route) {
      finish(false);
      return;
    }

    const activeElement = document.activeElement;
    const opener = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
    const previous = opener?.closest('[data-app-message-dialog]') ? pending.current.values().next().value : undefined;
    const message: Message = {
      ...content,
      id: nextId.current++,
      returnFocus: previous?.returnFocus ?? opener,
      fallbackFocus: previous?.fallbackFocus ?? (
        opener?.closest('[role="dialog"]')?.querySelector<HTMLElement>(fallbackFocusSelector)
        ?? document.querySelector<HTMLElement>(`main ${fallbackFocusSelector}`)
      ),
      finish,
    };
    pending.current.add(message);
    setQueue(current => ({
      route,
      messages: [...(current?.route === route ? current.messages : []), message],
    }));
  }, [route]);

  const actions = useMemo<AppMessageActions>(() => ({
    showAlert: options => new Promise(resolve => {
      enqueue({ kind: 'alert', options }, accepted => resolve(accepted ? 'acknowledged' : 'dismissed'));
    }),
    showConfirm: options => new Promise(resolve => {
      enqueue({ kind: 'confirm', options }, resolve);
    }),
  }), [enqueue]);

  const message = queue?.route === route ? queue.messages[0] : undefined;

  function finishMessage(request: Message, accepted: boolean) {
    if (!pending.current.delete(request)) return;
    setQueue(current => current?.route === route
      ? { route, messages: current.messages.filter(message => message !== request) }
      : current);
    request.finish(accepted);
  }

  function restoreFocus(request: Message, event: Event) {
    event.preventDefault();
    if (activeRoute.current !== route || pending.current.size > 0) return;

    if (request.returnFocus?.isConnected) {
      request.returnFocus.focus({ preventScroll: true });
      if (document.activeElement === request.returnFocus) return;
    }

    if (request.fallbackFocus?.isConnected) request.fallbackFocus.focus({ preventScroll: true });
  }

  return (
    <AppMessageContext.Provider value={actions}>
      {children}
      {message && (
        <AppMessageDialog
          key={message.id}
          message={message}
          onResolve={accepted => finishMessage(message, accepted)}
          onCloseAutoFocus={event => restoreFocus(message, event)}
        />
      )}
    </AppMessageContext.Provider>
  );
}

function AppMessageDialog({ message, onResolve, onCloseAutoFocus }: {
  message: Message;
  onResolve: (accepted: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const Primitive = message.kind === 'confirm' ? AlertDialog : Dialog;
  const { title, message: description } = message.options;

  return (
    <Primitive.Root open onOpenChange={open => { if (!open) onResolve(false); }}>
      <Primitive.Portal>
        <Primitive.Overlay className={`${dialogOverlayClass} z-70`} />
        <Primitive.Content
          data-app-message-dialog
          className={`${dialogPanelClass} z-70`}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <div className="min-h-0 space-y-2 overflow-y-auto p-5">
            <Primitive.Title className="break-words text-xl font-semibold tracking-tight">{title}</Primitive.Title>
            <Primitive.Description className="break-words text-sm leading-relaxed text-muted-foreground">
              {description}
            </Primitive.Description>
          </div>
          <div className={dialogFooterClass}>
            {message.kind === 'confirm' ? (
              <>
                <AlertDialog.Cancel className="button-secondary">
                  {message.options.cancelLabel ?? 'Cancel'}
                </AlertDialog.Cancel>
                <AlertDialog.Action
                  className={message.options.destructive
                    ? 'button-secondary border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 dark:text-background'
                    : 'button-primary'}
                  onClick={() => onResolve(true)}
                >
                  {message.options.confirmLabel}
                </AlertDialog.Action>
              </>
            ) : (
              <Dialog.Close className="button-primary" onClick={() => onResolve(true)}>
                {message.options.buttonLabel ?? 'OK'}
              </Dialog.Close>
            )}
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
