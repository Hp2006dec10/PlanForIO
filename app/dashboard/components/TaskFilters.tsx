'use client';

import { Search, ArrowUpDown } from 'lucide-react';
import { motion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';

interface TaskFiltersProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  priorityFilter: string;
  setPriorityFilter: (priority: string) => void;
  sortBy: string;
  setSortBy: (sort: string) => void;
  sortOrder: 'asc' | 'desc';
  setSortOrder: (order: 'asc' | 'desc') => void;
}

export default function TaskFilters({
  searchQuery,
  setSearchQuery,
  statusFilter,
  setStatusFilter,
  priorityFilter,
  setPriorityFilter,
  sortBy,
  setSortBy,
  sortOrder,
  setSortOrder,
}: TaskFiltersProps) {
  const statusOptions = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'completed', label: 'Completed' },
  ];

  return (
    <div className="flex flex-col gap-2 p-2 bg-card rounded-md border border-border shadow-xs">
      {/* Mobile Search Bar */}
      <div className="sm:hidden relative w-full">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          type="text"
          placeholder="Filter tasks..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-background border border-border rounded py-1 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent font-sans"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded border border-border overflow-x-auto max-w-full font-sans">
          {statusOptions.map((opt) => {
            const isSelected = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`
                  relative px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer select-none whitespace-nowrap
                  ${isSelected
                    ? 'text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'}
                `}
              >
                {isSelected && (
                  <motion.div
                    layoutId="taskStatusTabPill"
                    transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
                    className="absolute inset-0 bg-background rounded shadow-xs border border-border -z-10"
                  />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Priority & Sorting Controls */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Priority Select */}
          <div className="flex items-center gap-1.5 bg-background px-2 py-1 rounded border border-border text-xs font-mono">
            <span className="text-[10px] uppercase text-muted-foreground">
              Priority:
            </span>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="bg-transparent border-none text-xs text-foreground focus:outline-none cursor-pointer pr-1 font-sans [&>option]:bg-card [&>option]:text-foreground dark:[&>option]:bg-zinc-900 dark:[&>option]:text-zinc-100"
            >
              <option value="all" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">All</option>
              <option value="high" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">High</option>
              <option value="medium" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Medium</option>
              <option value="low" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Low</option>
            </select>
          </div>

          {/* Sort By Select */}
          <div className="flex items-center gap-1.5 bg-background px-2 py-1 rounded border border-border text-xs font-mono">
            <span className="text-[10px] uppercase text-muted-foreground hidden sm:inline">
              Sort:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent border-none text-xs text-foreground focus:outline-none cursor-pointer pr-1 font-sans [&>option]:bg-card [&>option]:text-foreground dark:[&>option]:bg-zinc-900 dark:[&>option]:text-zinc-100"
            >
              <option value="createdAt" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Created</option>
              <option value="dueDate" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Due Date</option>
              <option value="priority" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Priority</option>
              <option value="name" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Name</option>
            </select>

            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="p-0.5 rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title={sortOrder === 'asc' ? 'Ascending (Click for Descending)' : 'Descending (Click for Ascending)'}
            >
              <motion.div
                animate={{ rotate: sortOrder === 'asc' ? 0 : 180 }}
                transition={{ duration: motionTokens.duration.fast }}
              >
                <ArrowUpDown className="h-3 w-3" />
              </motion.div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
