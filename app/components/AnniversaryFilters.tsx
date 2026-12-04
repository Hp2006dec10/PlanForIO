'use client';

import { FilterSelect, ListSearch, SortDirection } from './ListFilters';
import ResponsiveListFilters from './ResponsiveListFilters';

interface AnniversaryFiltersProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: string;
  setSortBy: (sort: string) => void;
  sortOrder: 'asc' | 'desc';
  setSortOrder: (order: 'asc' | 'desc') => void;
}

const sortOptions = [
  { value: 'nextOccurrence', label: 'Days remaining' },
  { value: 'date', label: 'Calendar date' },
  { value: 'name', label: 'Name' },
];

export default function AnniversaryFilters({
  searchQuery, setSearchQuery, sortBy, setSortBy, sortOrder, setSortOrder,
}: AnniversaryFiltersProps) {
  const value = { searchQuery, sortBy, sortOrder };

  function applyFilters(filters: typeof value) {
    setSearchQuery(filters.searchQuery);
    setSortBy(filters.sortBy);
    setSortOrder(filters.sortOrder);
  }

  return (
    <ResponsiveListFilters title="Search & sort" value={value} activeFilters={searchQuery.trim() ? 1 : 0} onChange={applyFilters}>
      {(filters, change) => (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <ListSearch label="Search special dates" value={filters.searchQuery} onChange={searchQuery => change({ ...filters, searchQuery })} />
          <div className="flex gap-2">
            <FilterSelect label="Sort special dates by" value={filters.sortBy} onChange={sortBy => change({ ...filters, sortBy })} options={sortOptions} />
            <SortDirection value={filters.sortOrder} onChange={sortOrder => change({ ...filters, sortOrder })} />
          </div>
        </div>
      )}
    </ResponsiveListFilters>
  );
}
