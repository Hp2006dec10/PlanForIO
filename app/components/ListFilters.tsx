import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, Search } from 'lucide-react';

export function ListSearch({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-72">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="field-control min-h-9 bg-card pl-9"
      />
    </div>
  );
}

export function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="select-control w-full"
      >
        {options.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 sm:right-2.5 sm:size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

export function SortDirection({ value, onChange }: {
  value: 'asc' | 'desc';
  onChange: (value: 'asc' | 'desc') => void;
}) {
  const ascending = value === 'asc';
  const label = ascending ? 'Sort descending' : 'Sort ascending';
  return (
    <button
      type="button"
      className="icon-button border border-border bg-card"
      title={label}
      aria-label={label}
      onClick={() => onChange(ascending ? 'desc' : 'asc')}
    >
      {ascending
        ? <ArrowUpNarrowWide aria-hidden="true" className="size-4" />
        : <ArrowDownWideNarrow aria-hidden="true" className="size-4" />}
    </button>
  );
}
