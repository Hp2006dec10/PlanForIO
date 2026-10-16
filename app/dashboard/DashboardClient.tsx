'use client';

import { useState, useMemo, useSyncExternalStore } from 'react';
import {
  Folder, Plus, AlertCircle, CheckCircle2, Search, Menu, Calendar, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import Sidebar from './components/Sidebar';
import TaskCard from './components/TaskCard';
import TaskFilters from './components/TaskFilters';
import TaskModal from './components/TaskModal';
import AnniversaryCard from './components/AnniversaryCard';
import AnniversaryFilters from './components/AnniversaryFilters';
import AnniversaryModal from './components/AnniversaryModal';
import { Task, List, UserInfo, Anniversary } from './types';

interface DashboardClientProps {
  user: UserInfo;
  initialLists: List[];
}

const emptySubscribe = () => () => {};

export default function DashboardClient({ user, initialLists }: DashboardClientProps) {
  const [lists, setLists] = useState<List[]>(initialLists);
  const [activeListId, setActiveListId] = useState<string | null>(
    initialLists.length > 0 ? initialLists[0].id : null
  );

  const [currentUser, setCurrentUser] = useState<UserInfo>(user);

  const handleToggleUserReminders = async (enabled: boolean) => {
    setCurrentUser(prev => ({ ...prev, emailRemindersEnabled: enabled }));
    try {
      const res = await fetch('/api/user/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailRemindersEnabled: enabled }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCurrentUser(prev => ({ ...prev, emailRemindersEnabled: !enabled }));
        setErrorMessage(data.message || 'Failed to update reminder settings');
      }
    } catch (err) {
      setCurrentUser(prev => ({ ...prev, emailRemindersEnabled: !enabled }));
      setErrorMessage('Network error, failed to update settings');
    }
  };

  // App settings & state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Filter/Sort States for Tasks
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all, pending, in_progress, completed
  const [priorityFilter, setPriorityFilter] = useState('all'); // all, low, medium, high
  const [sortBy, setSortBy] = useState('createdAt'); // createdAt, dueDate, priority, name
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter/Sort States for Anniversaries
  const [anniversarySearchQuery, setAnniversarySearchQuery] = useState('');
  const [anniversarySortBy, setAnniversarySortBy] = useState('nextOccurrence'); // nextOccurrence, date, name
  const [anniversarySortOrder, setAnniversarySortOrder] = useState<'asc' | 'desc'>('asc');

  // List Inline state (shared with Sidebar)
  const [isCreatingList, setIsCreatingList] = useState(false);

  // Modals States
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [anniversaryModalOpen, setAnniversaryModalOpen] = useState(false);
  const [editingAnniversary, setEditingAnniversary] = useState<Anniversary | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  // Find currently active list
  const activeList = useMemo(() => {
    return lists.find(l => l.id === activeListId) || null;
  }, [lists, activeListId]);

  // List Operations
  const handleCreateList = async (name: string) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => [...prev, data.list]);
        setActiveListId(data.list.id);
        return true;
      } else {
        setErrorMessage(data.message || 'Failed to create list');
        return false;
      }
    } catch (err) {
      setErrorMessage('Network error, please try again.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRenameList = async (listId: string, name: string) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch(`/api/lists/${listId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => prev.map(l => l.id === listId ? { ...l, name: data.list.name } : l));
        return true;
      } else {
        setErrorMessage(data.message || 'Failed to rename list');
        return false;
      }
    } catch (err) {
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteList = async (listId: string) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch(`/api/lists/${listId}`, { method: 'DELETE' });
      const data = await res.json();

      if (res.ok && data.success) {
        const remainingLists = lists.filter(l => l.id !== listId);
        setLists(remainingLists);
        if (activeListId === listId) {
          setActiveListId(remainingLists.length > 0 ? remainingLists[0].id : null);
        }
        return true;
      } else {
        setErrorMessage(data.message || 'Failed to delete list');
        return false;
      }
    } catch (err) {
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // Task Operations
  const handleOpenCreateTask = () => {
    setEditingTask(null);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: Task) => {
    setEditingTask(task);
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (payload: {
    name: string;
    description: string | null;
    dueDate: string | null;
    priority: 'low' | 'medium' | 'high';
    status: 'pending' | 'in_progress' | 'completed';
  }) => {
    setIsLoading(true);
    setErrorMessage('');

    try {
      let res;
      if (editingTask) {
        res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      } else {
        res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      }

      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => prev.map(l => {
          if (l.id !== activeListId) return l;
          if (editingTask) {
            return {
              ...l,
              tasks: l.tasks.map(t => t.id === editingTask.id ? data.task : t)
            };
          } else {
            return {
              ...l,
              tasks: [data.task, ...l.tasks]
            };
          }
        }));
        setTaskModalOpen(false);
        return true;
      } else {
        setErrorMessage(data.message || 'Failed to save task');
        return false;
      }
    } catch (err) {
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) return;

    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => prev.map(l => {
          if (l.id !== activeListId) return l;
          return {
            ...l,
            tasks: l.tasks.filter(t => t.id !== taskId)
          };
        }));
      }
    } catch (err) {
      console.error('Delete task error:', err);
    }
  };

  const handleToggleTaskStatus = async (task: Task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';

    // Optimistic Update
    setLists(prev => prev.map(l => {
      if (l.id !== task.listId) return l;
      return {
        ...l,
        tasks: l.tasks.map(t => t.id === task.id ? { ...t, status: nextStatus } : t)
      };
    }));

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        // Rollback on failure
        setLists(prev => prev.map(l => {
          if (l.id !== task.listId) return l;
          return {
            ...l,
            tasks: l.tasks.map(t => t.id === task.id ? task : t)
          };
        }));
      }
    } catch (err) {
      // Rollback on network error
      setLists(prev => prev.map(l => {
        if (l.id !== task.listId) return l;
        return {
          ...l,
          tasks: l.tasks.map(t => t.id === task.id ? task : t)
        };
      }));
    }
  };

  // Anniversary Operations
  const handleOpenCreateAnniversary = () => {
    setEditingAnniversary(null);
    setAnniversaryModalOpen(true);
  };

  const handleOpenEditAnniversary = (anniversary: Anniversary) => {
    setEditingAnniversary(anniversary);
    setAnniversaryModalOpen(true);
  };

  const handleSaveAnniversary = async (payload: {
    name: string;
    description: string | null;
    date: string;
    isImportant: boolean;
    reminderTime: '12 AM' | '8 AM';
  }) => {
    setIsLoading(true);
    setErrorMessage('');

    try {
      let res;
      if (editingAnniversary) {
        res = await fetch(`/api/anniversaries/${editingAnniversary.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      } else {
        res = await fetch('/api/anniversaries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      }

      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => prev.map(l => {
          if (l.id !== activeListId) return l;
          const currentAnniversaries = l.anniversaries || [];
          if (editingAnniversary) {
            return {
              ...l,
              anniversaries: currentAnniversaries.map(a => a.id === editingAnniversary.id ? data.anniversary : a)
            };
          } else {
            return {
              ...l,
              anniversaries: [data.anniversary, ...currentAnniversaries]
            };
          }
        }));
        setAnniversaryModalOpen(false);
        return true;
      } else {
        setErrorMessage(data.message || 'Failed to save special date');
        return false;
      }
    } catch (err) {
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAnniversary = async (anniversaryId: string) => {
    if (!confirm('Are you sure you want to delete this special date?')) return;

    try {
      const res = await fetch(`/api/anniversaries/${anniversaryId}`, { method: 'DELETE' });
      const data = await res.json();

      if (res.ok && data.success) {
        setLists(prev => prev.map(l => {
          if (l.id !== activeListId) return l;
          const currentAnniversaries = l.anniversaries || [];
          return {
            ...l,
            anniversaries: currentAnniversaries.filter(a => a.id !== anniversaryId)
          };
        }));
      }
    } catch (err) {
      console.error('Delete anniversary error:', err);
    }
  };

  // Filter and Sort active tasks
  const filteredAndSortedTasks = useMemo(() => {
    if (!activeList) return [];

    let result = [...activeList.tasks];

    // 1. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t =>
        t.name.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q))
      );
    }

    // 2. Status Filter
    if (statusFilter !== 'all') {
      result = result.filter(t => t.status === statusFilter);
    }

    // 3. Priority Filter
    if (priorityFilter !== 'all') {
      result = result.filter(t => t.priority === priorityFilter);
    }

    // 4. Sort
    result.sort((a, b) => {
      if (sortBy === 'dueDate') {
        const dateA = a.dueDate ? new Date(a.dueDate).getTime() : (sortOrder === 'asc' ? Infinity : -Infinity);
        const dateB = b.dueDate ? new Date(b.dueDate).getTime() : (sortOrder === 'asc' ? Infinity : -Infinity);
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }

      if (sortBy === 'createdAt') {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }

      if (sortBy === 'priority') {
        const priorityWeight: Record<'low' | 'medium' | 'high', number> = { high: 3, medium: 2, low: 1 };
        const weightA = priorityWeight[a.priority as 'low' | "medium" | "high"] || 0;
        const weightB = priorityWeight[b.priority as 'low' | "medium" | "high"] || 0;
        return sortOrder === 'asc' ? weightA - weightB : weightB - weightA;
      }

      const rawA = a[sortBy as keyof Task];
      const rawB = b[sortBy as keyof Task];
      const strA = String(rawA ?? '').toLowerCase();
      const strB = String(rawB ?? '').toLowerCase();

      if (strA < strB) return sortOrder === 'asc' ? -1 : 1;
      if (strA > strB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [activeList, searchQuery, statusFilter, priorityFilter, sortBy, sortOrder]);

  // Filter and Sort active anniversaries
  const filteredAndSortedAnniversaries = useMemo(() => {
    if (!activeList || activeList.type !== 'anniversary' || !activeList.anniversaries) return [];

    let result = [...activeList.anniversaries];

    // 1. Search Query Filter
    if (anniversarySearchQuery.trim()) {
      const q = anniversarySearchQuery.toLowerCase();
      result = result.filter(a =>
        a.name.toLowerCase().includes(q) ||
        (a.description && a.description.toLowerCase().includes(q))
      );
    }

    // Helper to calculate days remaining
    const getDaysRemaining = (dateStr: string | Date) => {
      const date = new Date(dateStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const nextOccurrence = new Date(today.getFullYear(), date.getMonth(), date.getDate());
      if (nextOccurrence < today) {
        nextOccurrence.setFullYear(today.getFullYear() + 1);
      }
      return Math.ceil((nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    };

    // 2. Sort
    result.sort((a, b) => {
      if (anniversarySortBy === 'nextOccurrence') {
        const daysA = getDaysRemaining(a.date);
        const daysB = getDaysRemaining(b.date);
        return anniversarySortOrder === 'asc' ? daysA - daysB : daysB - daysA;
      }

      if (anniversarySortBy === 'date') {
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        const valA = dateA.getMonth() * 100 + dateA.getDate();
        const valB = dateB.getMonth() * 100 + dateB.getDate();
        return anniversarySortOrder === 'asc' ? valA - valB : valB - valA;
      }

      // Name sort
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      if (nameA < nameB) return anniversarySortOrder === 'asc' ? -1 : 1;
      if (nameA > nameB) return anniversarySortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [activeList, anniversarySearchQuery, anniversarySortBy, anniversarySortOrder]);

  const activeTasksCount = useMemo(() => {
    if (!activeList) return { total: 0, completed: 0, pending: 0 };
    const total = activeList.tasks.length;
    const completed = activeList.tasks.filter(t => t.status === 'completed').length;
    return {
      total,
      completed,
      pending: total - completed
    };
  }, [activeList]);

  const highPriorityTasksCount = useMemo(() => {
    if (!activeList || activeList.type === 'anniversary') return 0;
    return activeList.tasks.filter(t => t.priority === 'high' && t.status !== 'completed').length;
  }, [activeList]);

  const completionPercentage = useMemo(() => {
    if (!activeTasksCount.total) return 0;
    return Math.round((activeTasksCount.completed / activeTasksCount.total) * 100);
  }, [activeTasksCount]);

  const isAnniversaryActive = activeList?.type === 'anniversary';

  return (
    <div className="fixed inset-0 overflow-hidden bg-background font-sans text-foreground flex flex-col md:flex-row antialiased">
      <Sidebar
        user={currentUser}
        lists={lists}
        activeListId={activeListId}
        setActiveListId={setActiveListId}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        onCreateList={handleCreateList}
        onRenameList={handleRenameList}
        onDeleteList={handleDeleteList}
        isLoading={isLoading}
        isCreatingList={isCreatingList}
        setIsCreatingList={setIsCreatingList}
        onToggleUserReminders={handleToggleUserReminders}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-background">
        {/* Top Navbar */}
        <header className="h-12 shrink-0 border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Quick Search */}
            {activeListId && (
              <div className="relative max-w-sm w-full hidden sm:block">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={isAnniversaryActive ? "Search special dates..." : "Search tasks..."}
                  value={isAnniversaryActive ? anniversarySearchQuery : searchQuery}
                  onChange={e => isAnniversaryActive ? setAnniversarySearchQuery(e.target.value) : setSearchQuery(e.target.value)}
                  className="w-full bg-background border border-border rounded py-1 pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-sans"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                  <kbd className="text-[10px] font-mono text-muted-foreground border border-border rounded px-1">
                    /
                  </kbd>
                </div>
              </div>
            )}
          </div>

          {/* Right Status */}
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono tabular-nums text-muted-foreground px-2 py-1 rounded border border-border bg-card">
              <Calendar className="h-3 w-3 text-accent" />
              <span>
                {mounted ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date()) : ''}
              </span>
            </div>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 max-w-5xl mx-auto w-full">
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
                className="mb-4 p-2.5 rounded border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage('')}
                  className="hover:opacity-80 p-0.5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {!activeList ? (
            /* Empty State: No active list selected */
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
              className="py-16 flex flex-col justify-center items-center text-center max-w-sm mx-auto px-4"
            >
              <div className="h-8 w-8 rounded border border-border bg-muted flex items-center justify-center mb-3 text-muted-foreground">
                <Folder className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold tracking-tight mb-1 text-foreground">
                No collection selected
              </h2>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                Select a collection in the sidebar or create a new one to organize tasks.
              </p>
              <button
                type="button"
                onClick={() => setIsCreatingList(true)}
                className="inline-flex items-center gap-1.5 py-1 px-3 rounded bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer pressable"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Collection
              </button>
            </motion.div>
          ) : (
            /* Active List Workspace */
            <div className="max-w-4xl mx-auto space-y-4 min-w-0">
                {/* List Header, Title & Productivity Progress */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-border">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded border border-border bg-muted/40 flex items-center justify-center text-accent">
                        {isAnniversaryActive ? (
                          <Calendar className="h-3.5 w-3.5" />
                        ) : (
                          <Folder className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div>
                        <h1 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
                          {activeList.name}
                        </h1>
                      </div>
                    </div>

                    {isAnniversaryActive ? (
                      <p className="text-xs font-mono text-muted-foreground mt-1 tabular-nums">
                        {(activeList.anniversaries || []).length} dates tracked
                      </p>
                    ) : (
                      <div className="mt-1">
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-muted-foreground">
                          <span className="text-foreground font-semibold">{activeTasksCount.total} total</span>
                          <span>·</span>
                          <span className="text-emerald-500 font-semibold">{activeTasksCount.completed} done</span>
                          <span>·</span>
                          <span>{activeTasksCount.pending} remaining</span>
                          {highPriorityTasksCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-500 font-semibold">{highPriorityTasksCount} urgent</span>
                            </>
                          )}
                        </div>

                        {/* Productivity Progress Bar */}
                        {activeTasksCount.total > 0 && (
                          <div className="flex items-center gap-2 mt-1.5 max-w-xs">
                            <div className="h-1.5 flex-1 bg-muted rounded-full overflow-hidden border border-border">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${completionPercentage}%`,
                                }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="h-full bg-accent rounded-full"
                              />
                            </div>
                            <span className="text-[11px] tabular-nums font-mono text-muted-foreground">
                              {completionPercentage}%
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Primary Action Button */}
                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    {isAnniversaryActive ? (
                      <button
                        type="button"
                        onClick={handleOpenCreateAnniversary}
                        className="inline-flex items-center gap-1.5 py-1 px-3 rounded bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer pressable"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Date
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleOpenCreateTask}
                        className="inline-flex items-center gap-1.5 py-1 px-3 rounded bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer pressable"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New Task
                      </button>
                    )}
                  </div>
                </div>

                {isAnniversaryActive ? (
                  <>
                    {/* Filtering, Sorting for Anniversary */}
                    <AnniversaryFilters
                      searchQuery={anniversarySearchQuery}
                      setSearchQuery={setAnniversarySearchQuery}
                      sortBy={anniversarySortBy}
                      setSortBy={setAnniversarySortBy}
                      sortOrder={anniversarySortOrder}
                      setSortOrder={setAnniversarySortOrder}
                    />

                    {/* Anniversary List */}
                    {filteredAndSortedAnniversaries.length === 0 ? (
                      <div className="bg-card rounded-md border border-border p-8 text-center shadow-xs">
                        <div className="h-7 w-7 rounded border border-border bg-muted flex items-center justify-center mx-auto mb-2 text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" />
                        </div>
                        <h3 className="text-xs font-semibold mb-1 text-foreground">No celebration dates found</h3>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto mb-3 leading-relaxed">
                          Add birthdays, anniversaries, or annual events to keep track of reminders.
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenCreateAnniversary}
                          className="inline-flex items-center gap-1.5 py-1 px-3 rounded border border-border bg-card hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Date
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <AnimatePresence mode="popLayout" initial={false}>
                          {filteredAndSortedAnniversaries.map(anniversary => (
                            <AnniversaryCard
                              key={anniversary.id}
                              anniversary={anniversary}
                              onEdit={handleOpenEditAnniversary}
                              onDelete={handleDeleteAnniversary}
                              mounted={mounted}
                              userRemindersEnabled={currentUser.emailRemindersEnabled}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Filtering, Sorting for Tasks */}
                    <TaskFilters
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      statusFilter={statusFilter}
                      setStatusFilter={setStatusFilter}
                      priorityFilter={priorityFilter}
                      setPriorityFilter={setPriorityFilter}
                      sortBy={sortBy}
                      setSortBy={setSortBy}
                      sortOrder={sortOrder}
                      setSortOrder={setSortOrder}
                    />

                    {/* Tasks List */}
                    {filteredAndSortedTasks.length === 0 ? (
                      <div className="bg-card rounded-md border border-border p-8 text-center shadow-xs">
                        <div className="h-7 w-7 rounded border border-border bg-muted flex items-center justify-center mx-auto mb-2 text-muted-foreground">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </div>
                        <h3 className="text-xs font-semibold mb-1 text-foreground">All tasks complete</h3>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto mb-3 leading-relaxed">
                          No tasks match the active filters. Create a new task to stay productive.
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenCreateTask}
                          className="inline-flex items-center gap-1.5 py-1 px-3 rounded border border-border bg-card hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New Task
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <AnimatePresence mode="popLayout" initial={false}>
                          {filteredAndSortedTasks.map(task => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              onToggleStatus={handleToggleTaskStatus}
                              onEdit={handleOpenEditTask}
                              onDelete={handleDeleteTask}
                              mounted={mounted}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </>
                )}
            </div>
          )}
        </main>
      </div>

      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        editingTask={editingTask}
        onSave={handleSaveTask}
        isLoading={isLoading}
      />

      <AnniversaryModal
        isOpen={anniversaryModalOpen}
        onClose={() => setAnniversaryModalOpen(false)}
        editingAnniversary={editingAnniversary}
        onSave={handleSaveAnniversary}
        isLoading={isLoading}
        userRemindersEnabled={currentUser.emailRemindersEnabled}
      />
    </div>
  );
}