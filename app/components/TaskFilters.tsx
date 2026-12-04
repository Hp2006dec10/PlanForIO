'use client';

import { FilterSelect, ListSearch, SortDirection } from './ListFilters';
import ResponsiveListFilters from './ResponsiveListFilters';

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

const statuses = [
  { id: 'all', label: 'All tasks' },
  { id: 'pending', label: 'Pending' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
];

const priorities = [
  { value: 'all', label: 'Priority' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const sortOptions = [
  { value: 'createdAt', label: 'Added' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'name', label: 'Name' },
];

export default function TaskFilters({
  searchQuery, setSearchQuery, statusFilter, setStatusFilter, priorityFilter,
  setPriorityFilter, sortBy, setSortBy, sortOrder, setSortOrder,
}: TaskFiltersProps) {
  const value = { searchQuery, statusFilter, priorityFilter, sortBy, sortOrder };
  const activeFilters = [searchQuery.trim(), statusFilter !== 'all', priorityFilter !== 'all'].filter(Boolean).length;

  function applyFilters(filters: typeof value) {
    setSearchQuery(filters.searchQuery);
    setStatusFilter(filters.statusFilter);
    setPriorityFilter(filters.priorityFilter);
    setSortBy(filters.sortBy);
    setSortOrder(filters.sortOrder);
  }

  return (
    <ResponsiveListFilters title="Search & filters" value={value} activeFilters={activeFilters} onChange={applyFilters}>
      {(filters, change) => (
        <div className="space-y-3">
          <div role="group" aria-label="Task status" className="grid grid-cols-[0.9fr_0.9fr_1.15fr_1.05fr] border-b border-border sm:flex sm:flex-wrap sm:gap-1">
            {statuses.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filters.statusFilter === id}
                onClick={() => change({ ...filters, statusFilter: id })}
                className="mb-[-1px] min-h-10 cursor-pointer rounded-t border-b-2 border-transparent px-0.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-accent aria-pressed:text-foreground sm:px-3 sm:text-sm"
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
            <ListSearch label="Search tasks" value={filters.searchQuery} onChange={searchQuery => change({ ...filters, searchQuery })} />
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:flex">
              <FilterSelect label="Filter by priority" value={filters.priorityFilter} onChange={priorityFilter => change({ ...filters, priorityFilter })} options={priorities} />
              <FilterSelect label="Sort tasks by" value={filters.sortBy} onChange={sortBy => change({ ...filters, sortBy })} options={sortOptions} />
              <SortDirection value={filters.sortOrder} onChange={sortOrder => change({ ...filters, sortOrder })} />
            </div>
          </div>
        </div>
      )}
    </ResponsiveListFilters>
  );
}
