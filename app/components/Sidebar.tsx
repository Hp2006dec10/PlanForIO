'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CalendarDays, Check, Ellipsis, Folder, LogOut, Pencil, Plus, Repeat, Trash2, X } from 'lucide-react';
import { Dialog, DropdownMenu } from 'radix-ui';
import { logoutAction } from '@/app/actions/logout';
import Brand from '@/app/components/Brand';
import motion from '@/app/components/EntranceMotion.module.css';
import ThemeToggle from '@/app/components/ThemeToggle';
import { CollectionSummary, UserInfo } from '../dashboard/types';
import { useAppMessage } from './AppMessageProvider';

interface SidebarProps {
  user: UserInfo;
  lists: CollectionSummary[];
  activeListId: string | null;
  setActiveListId: (id: string | null) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  onCreateList: (name: string) => Promise<boolean>;
  onRenameList: (listId: string, newName: string) => Promise<boolean>;
  onDeleteList: (listId: string) => Promise<boolean>;
  isLoading: boolean;
  isCreatingList: boolean;
  setIsCreatingList: (creating: boolean) => void;
  mobileError: string;
}

const menuItemClass = 'flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm outline-none data-highlighted:bg-muted';

export default function Sidebar({
  user, lists, activeListId, setActiveListId, sidebarOpen, setSidebarOpen,
  onCreateList, onRenameList, onDeleteList, isLoading, isCreatingList,
  setIsCreatingList, mobileError,
}: SidebarProps) {
  const pendingListDeletion = useRef<string | null>(null);
  const logoutPending = useRef(false);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editListName, setEditListName] = useState('');
  const { showConfirm } = useAppMessage();

  useEffect(() => {
    if (!sidebarOpen) return;
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeOnDesktop = () => { if (desktop.matches) setSidebarOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [sidebarOpen, setSidebarOpen]);

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newListName.trim() || isLoading) return;
    if (await onCreateList(newListName)) {
      setNewListName('');
      setIsCreatingList(false);
      setSidebarOpen(false);
    }
  };

  const handleRenameSubmit = async (event: React.FormEvent, listId: string) => {
    event.preventDefault();
    if (!editListName.trim() || isLoading) return;
    if (await onRenameList(listId, editListName)) setEditingListId(null);
  };

  const handleLogout = async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;

    try {
      const confirmed = await showConfirm({
        title: 'Sign out?',
        message: 'Do you want to sign out of Planforio?',
        confirmLabel: 'Sign out',
      });
      if (confirmed) await logoutAction();
    } 
    finally {
      logoutPending.current = false;
    }
  };

  function selectList(id: string) {
    setActiveListId(id);
    setSidebarOpen(false);
  }

  const regularLists = lists.filter(list => list.type !== 'anniversary' && list.type !== 'routine');
  const builtInLists = lists.filter(list => list.type === 'anniversary' || list.type === 'routine')
    .sort((a, b) => a.type.localeCompare(b.type));

  function listRow(list: CollectionSummary) {
    const active = list.id === activeListId;
    const isDateList = list.type === 'anniversary';
    const isRoutine = list.type === 'routine';
    const count = isDateList
      ? list.anniversaries?.length ?? 0
      : list.taskCounts.pending;
    const Icon = isRoutine ? Repeat : isDateList ? CalendarDays : Folder;

    if (list.id === editingListId) {
      return (
        <form key={list.id} onSubmit={event => handleRenameSubmit(event, list.id)} className="flex items-center">
          <input
            aria-label="New collection name"
            className="field-control min-h-9 px-2"
            value={editListName}
            autoFocus
            maxLength={50}
            onChange={event => setEditListName(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') setEditingListId(null); }}
            required
          />
          <button type="submit" className="icon-button" aria-label="Save collection name" disabled={isLoading}><Check className="size-4" /></button>
          <button type="button" className="icon-button" aria-label="Cancel rename" onClick={() => setEditingListId(null)}><X className="size-4" /></button>
        </form>
      );
    }

    return (
      <div key={list.id} className={`flex items-center rounded border-l-2 pr-0.5 transition-colors ${active ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-muted'}`}>
        <button
          type="button"
          aria-current={active ? 'true' : undefined}
          onClick={() => selectList(list.id)}
          className={`flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded pl-2.5 text-left text-sm ${active ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon aria-hidden="true" className={`size-4 shrink-0 ${active ? 'text-accent' : ''}`} />
          <span className="min-w-0 flex-1 truncate" title={list.name}>{list.name}</span>
          {!isRoutine && <span className="pr-2 font-mono text-xs text-muted-foreground tabular-nums">{count}</span>}
        </button>
        {!isDateList && !isRoutine && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" aria-label={`Options for ${list.name}`} className="icon-button min-h-8 min-w-8">
                <Ellipsis aria-hidden="true" className="size-4" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="z-60 min-w-32 rounded-md border border-border bg-popover p-1"
                onCloseAutoFocus={() => {
                  if (pendingListDeletion.current !== list.id) return;
                  pendingListDeletion.current = null;
                  // Let the menu return focus to its trigger before opening the confirmation.
                  queueMicrotask(() => void onDeleteList(list.id));
                }}
              >
                <DropdownMenu.Item
                  className={menuItemClass}
                  onSelect={() => {
                    setEditingListId(list.id);
                    setEditListName(list.name);
                  }}
                >
                  <Pencil aria-hidden="true" className="size-4" /> Rename
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className={`${menuItemClass} text-destructive`}
                  disabled={isLoading}
                  onSelect={() => { pendingListDeletion.current = list.id; }}
                >
                  <Trash2 aria-hidden="true" className="size-4" /> Delete
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full w-full flex-col bg-card">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4 md:h-16">
        <Brand />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button type="button" onClick={() => setSidebarOpen(false)} className="icon-button md:hidden" aria-label="Close navigation" data-message-focus-fallback>
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <nav aria-label="Workspace navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {mobileError && (
          <p role="alert" className="flex items-start gap-2 rounded border border-destructive/40 p-2 text-sm text-destructive md:hidden">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {mobileError}
          </p>
        )}
        <div className="space-y-1">
          <div className="flex min-h-9 items-center justify-between pl-2.5">
            <h2 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Collections</h2>
            <button
              type="button"
              aria-label="New collection"
              title="New collection"
              className="icon-button"
              onClick={() => setIsCreatingList(true)}
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </div>

          {isCreatingList && (
            <form onSubmit={handleCreateSubmit} className="flex items-center">
              <input
                aria-label="Collection name"
                placeholder="Collection name"
                value={newListName}
                onChange={event => setNewListName(event.target.value)}
                onKeyDown={event => { if (event.key === 'Escape') setIsCreatingList(false); }}
                className="field-control min-h-9 px-2"
                maxLength={50}
                required
                autoFocus
              />
              <button type="submit" disabled={isLoading} className="icon-button" aria-label="Create collection"><Check className="size-4" /></button>
              <button type="button" onClick={() => setIsCreatingList(false)} className="icon-button" aria-label="Cancel new collection"><X className="size-4" /></button>
            </form>
          )}

          {regularLists.length ? regularLists.map(listRow) : (
            <p className="px-2.5 py-2 text-sm leading-snug text-muted-foreground">Create a collection to organize your tasks.</p>
          )}
        </div>

        {builtInLists.length > 0 && (
          <div className="space-y-1 border-t border-border pt-1">
            {builtInLists.map(listRow)}
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <div className="flex items-center gap-2.5 px-2">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted text-xs font-semibold">
            {user.name?.charAt(0).toUpperCase() || 'U'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground" title={user.email}>{user.email}</p>
          </div>
          <button type="button" onClick={handleLogout} aria-label="Sign out" title="Sign out" className="icon-button">
            <LogOut aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden h-full w-60 shrink-0 border-r border-border md:flex">{sidebarContent}</aside>
      <Dialog.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={`fixed inset-0 z-40 bg-black/55 md:hidden ${motion.overlay}`} />
          <Dialog.Content
            className={`fixed inset-y-0 left-0 z-50 w-[min(20rem,calc(100%-2rem))] border-r border-border md:hidden ${motion.drawer}`}
            aria-describedby={undefined}
            onCloseAutoFocus={event => {
              event.preventDefault();
              document.getElementById('workspace-navigation-button')?.focus();
            }}
          >
            <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
            {sidebarContent}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
