'use client';

import { useState } from 'react';
import {
  Folder, Edit2, Trash2, LogOut, X, Check, Calendar, Plus, Sun, Moon, Bell, BellOff
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { logoutAction } from '@/app/actions/logout';
import { motionTokens } from '@/lib/motionTokens';
import { List, UserInfo } from '../types';

interface SidebarProps {
  user: UserInfo;
  lists: List[];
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
  onToggleUserReminders: (enabled: boolean) => Promise<void>;
}

export default function Sidebar({
  user,
  lists,
  activeListId,
  setActiveListId,
  sidebarOpen,
  setSidebarOpen,
  onCreateList,
  onRenameList,
  onDeleteList,
  isLoading,
  isCreatingList,
  setIsCreatingList,
  onToggleUserReminders,
}: SidebarProps) {
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editListName, setEditListName] = useState('');
  const reduce = useReducedMotion();
  const [isDark, setIsDark] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return true;
  });

  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove('dark');
      setIsDark(false);
    } else {
      document.documentElement.classList.add('dark');
      setIsDark(true);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;

    const success = await onCreateList(newListName);
    if (success) {
      setNewListName('');
      setIsCreatingList(false);
    }
  };

  const handleRenameSubmit = async (listId: string) => {
    if (!editListName.trim()) return;

    const success = await onRenameList(listId, editListName);
    if (success) {
      setEditingListId(null);
    }
  };

  const regularLists = lists.filter(l => l.type !== 'anniversary');
  const anniversaryLists = lists.filter(l => l.type === 'anniversary');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-card border-r border-border select-none text-foreground font-sans">
      {/* Brand Header */}
      <div className="h-12 px-4 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center h-6 w-6 rounded bg-primary text-primary-foreground font-mono font-bold text-xs">
            TF
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold tracking-tight text-foreground">
              TaskFlow
            </span>
            <span className="text-[10px] font-mono text-muted-foreground border border-border px-1 rounded">
              v1.0
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lists Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {/* Special Dates Section */}
        {anniversaryLists.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 py-1 text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
              Special Dates
            </div>
            {anniversaryLists.map(list => {
              const isActive = list.id === activeListId;
              const count = list.anniversaries?.length || 0;

              return (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => {
                    setActiveListId(list.id);
                    setSidebarOpen(false);
                  }}
                  className={`
                    relative w-full flex items-center justify-between rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer group
                    ${isActive
                      ? 'bg-muted text-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'}
                  `}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeListIndicator"
                      transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
                      className="absolute left-0 top-1 bottom-1 w-0.5 bg-accent rounded-full"
                    />
                  )}

                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-accent' : 'text-muted-foreground'}`} />
                    <span className="truncate">{list.name}</span>
                  </div>

                  {count > 0 && (
                    <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded border border-border text-muted-foreground">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Regular Tasks Lists Section */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
            <span>Collections</span>
            <button
              type="button"
              onClick={() => setIsCreatingList(true)}
              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              title="New Collection"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Inline List Creation */}
          <AnimatePresence>
            {isCreatingList && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
                onSubmit={handleCreateSubmit}
                className="flex items-center gap-1 p-1 rounded border border-border bg-background overflow-hidden mb-1"
              >
                <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0 ml-1" />
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Collection name..."
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  className="bg-transparent border-none outline-none text-xs w-full py-0.5 px-1 text-foreground placeholder:text-muted-foreground font-sans"
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="p-1 text-emerald-500 hover:bg-muted rounded cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingList(false)}
                  className="p-1 text-muted-foreground hover:bg-muted rounded cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {/* List of Task Collections */}
          {regularLists.length === 0 ? (
            <p className="text-xs text-muted-foreground font-mono px-2 py-2 italic">No collections yet.</p>
          ) : (
            <div className="space-y-0.5">
              {regularLists.map((list) => {
                const isActive = list.id === activeListId;
                const isEditing = list.id === editingListId;
                const uncompletedCount = list.tasks.filter((t) => t.status !== 'completed').length;

                return (
                  <div
                    key={list.id}
                    className={`
                      group relative flex items-center justify-between rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer
                      ${isActive
                        ? 'bg-muted text-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'}
                    `}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeListIndicator"
                        transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
                        className="absolute left-0 top-1 bottom-1 w-0.5 bg-accent rounded-full"
                      />
                    )}

                    {isEditing ? (
                      <div className="flex items-center gap-1 w-full z-10">
                        <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <input
                          type="text"
                          autoFocus
                          value={editListName}
                          onChange={(e) => setEditListName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameSubmit(list.id);
                            if (e.key === 'Escape') setEditingListId(null);
                          }}
                          className="bg-background border border-border rounded px-1.5 py-0.5 text-xs w-full focus:outline-none focus:border-accent text-foreground font-sans"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameSubmit(list.id)}
                          className="p-0.5 text-emerald-500 hover:bg-muted rounded"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingListId(null)}
                          className="p-0.5 text-muted-foreground hover:bg-muted rounded"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveListId(list.id);
                            setSidebarOpen(false);
                          }}
                          className="flex items-center gap-2 text-left flex-1 min-w-0 z-10 cursor-pointer"
                        >
                          <Folder
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isActive ? 'text-accent' : 'text-muted-foreground'
                            }`}
                          />
                          <span className="truncate pr-2">{list.name}</span>
                        </button>

                        <div className="flex items-center gap-1 z-10">
                          {uncompletedCount > 0 && !isActive && (
                            <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded border border-border text-muted-foreground">
                              {uncompletedCount}
                            </span>
                          )}

                          <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingListId(list.id);
                                setEditListName(list.name);
                              }}
                              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              title="Rename"
                            >
                              <Edit2 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteList(list.id)}
                              className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* User Profile & Quick Settings */}
      <div className="p-3 border-t border-border bg-card space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-mono font-bold text-xs shrink-0">
              {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="min-w-0 overflow-hidden">
              <p className="text-xs font-semibold text-foreground truncate">{user.name}</p>
              <p className="text-[11px] font-mono text-muted-foreground truncate">{user.email}</p>
            </div>
          </div>
        </div>

        {/* Minimal Toggle Switch for Email Reminders */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded border border-border bg-background text-xs">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
            {user.emailRemindersEnabled ? <Bell className="h-3 w-3 text-accent" /> : <BellOff className="h-3 w-3 text-muted-foreground" />}
            Email Alerts
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={user.emailRemindersEnabled}
            onClick={() => onToggleUserReminders(!user.emailRemindersEnabled)}
            className={`
              relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-150 ease-out focus:outline-none
              ${user.emailRemindersEnabled ? 'bg-accent' : 'bg-muted'}
            `}
          >
            <span
              className={`
                pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition duration-150 ease-out
                ${user.emailRemindersEnabled ? 'translate-x-3' : 'translate-x-0.5'}
              `}
            />
          </button>
        </div>

        {/* Sign Out Action */}
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-1.5 py-1 px-2 rounded text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence mode="wait">
        {sidebarOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: motionTokens.duration.fast }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs -z-10"
              aria-hidden="true"
            />

            {/* Sliding Drawer */}
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{
                duration: reduce ? 0.1 : motionTokens.duration.normal,
                ease: motionTokens.easing.smooth,
              }}
              className="w-4/5 max-w-xs h-full shadow-lg"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
