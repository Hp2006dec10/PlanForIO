'use client';

import { Search, ArrowUpDown } from 'lucide-react';
import { motion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';

interface AnniversaryFiltersProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: string;
  setSortBy: (sort: string) => void;
  sortOrder: 'asc' | 'desc';
  setSortOrder: (order: 'asc' | 'desc') => void;
}

export default function AnniversaryFilters({
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  sortOrder,
  setSortOrder,
}: AnniversaryFiltersProps) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2 bg-card rounded-md border border-border shadow-xs">
      {/* Mobile Search Input */}
      <div className="sm:hidden relative w-full">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search special dates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-background border border-border rounded py-1 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent font-sans"
        />
      </div>

      {/* Info indicator */}
      <div className="flex items-center gap-2 px-1 text-xs font-mono text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        <span>Celebrations, milestones & recurring dates</span>
      </div>

      {/* Sorting Control */}
      <div className="flex items-center gap-1.5 self-end sm:self-auto bg-background px-2 py-1 rounded border border-border text-xs font-mono">
        <span className="text-[10px] uppercase text-muted-foreground">
          Sort:
        </span>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="bg-transparent border-none text-xs text-foreground focus:outline-none cursor-pointer pr-1 font-sans [&>option]:bg-card [&>option]:text-foreground dark:[&>option]:bg-zinc-900 dark:[&>option]:text-zinc-100"
        >
          <option value="nextOccurrence" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Days Remaining</option>
          <option value="date" className="bg-card text-foreground dark:bg-zinc-900 dark:text-zinc-100">Calendar Date</option>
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
  );
}
