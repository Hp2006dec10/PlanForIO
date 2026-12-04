import Brand from '@/app/components/Brand';

export default function DashboardLoading() {
  return (
    <div className="min-h-dvh bg-background bg-dot-matrix md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <span role="status" className="sr-only">Loading your workspace</span>
      <div className="hidden border-r border-border bg-card p-4 md:block"><Brand /></div>
      <div>
        <div className="flex h-12 items-center border-b border-border bg-card px-4 sm:px-8 md:h-16">
          <div className="md:hidden"><Brand iconOnly /></div>
        </div>
        <div aria-hidden="true" className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-8">
          <div className="h-7 w-40 animate-pulse rounded bg-muted" />
          <div className="h-16 animate-pulse rounded-md border border-border bg-card" />
          <div className="divide-y divide-border rounded-md border border-border bg-card">
            {[1, 2, 3].map(row => (
              <div key={row} className="flex items-center gap-3 p-4">
                <div className="size-5 shrink-0 animate-pulse rounded bg-muted" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
