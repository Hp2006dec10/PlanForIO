import Link from 'next/link';
import { CalendarDays, Check, Circle, Flag, Folder, ListChecks } from 'lucide-react';
import Brand from './Brand';
import LandingEntrance from './LandingEntrance';
import ThemeToggle from './ThemeToggle';
import motion from './EntranceMotion.module.css';

const previewTasks = [
  { name: 'Share weekly priorities', status: 'Done', done: true },
  { name: 'Review project proposal', status: 'In progress', active: true },
  { name: 'Book team planning session', status: 'Pending' },
];

const features = [
  { icon: Folder, title: 'Task collections', text: 'Separate work and personal tasks into lists, then find what you need with search and filters.' },
  { icon: Flag, title: 'Priorities and due dates', text: 'Decide what needs attention first and see how much of each list is complete.' },
  { icon: CalendarDays, title: 'Special dates', text: 'Keep birthdays and anniversaries in one place and see which date is coming up next.' },
];

export default function LandingHero({ isSignedIn }: { isSignedIn: boolean }) {
  const primaryHref = isSignedIn ? '/dashboard' : '/signup';

  return (
    <div className="flex min-h-dvh flex-col bg-background bg-dot-matrix">
      <header className="border-b border-border bg-background/90">
        <nav aria-label="Main navigation" className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-8 lg:px-12">
          <Brand />
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {isSignedIn ? (
              <Link href={primaryHref} className="button-primary">Open workspace</Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex min-h-9 items-center rounded px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-3">
                  Sign in
                </Link>
                <Link href={primaryHref} className="button-primary max-[350px]:hidden">Get started</Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <LandingEntrance>
        <section className="grid items-center gap-9 py-12 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12 lg:py-21">
          <div data-landing-entrance className={`max-w-xl ${motion.intro}`}>
            <p className="mb-4 flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <ListChecks aria-hidden="true" className="size-4" />
              A workspace for tasks and dates
            </p>
            <h1 className="text-[clamp(2.5rem,5.15vw,4.75rem)] leading-[1.05] font-semibold tracking-[-0.062em]">
              Keep track of what matters.
            </h1>
            <p className="mt-5 max-w-[36ch] text-base leading-relaxed text-muted-foreground">
              Organize daily tasks, see what’s due, and keep track of birthdays and anniversaries.
            </p>
            <Link href={primaryHref} className="button-primary mt-7 min-h-11 px-4">
              {isSignedIn ? 'Open workspace' : 'Create an account'}
            </Link>
          </div>

          <figure data-landing-entrance className={`min-w-0 overflow-hidden rounded-md border border-border bg-card ${motion.preview}`} aria-label="Example Planforio workspace">
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3 text-sm sm:px-5">
              <span className="flex items-center gap-2 font-medium">
                <ListChecks aria-hidden="true" className="size-4 text-muted-foreground" />
                Workspace preview
              </span>
              <span className="font-mono text-xs text-muted-foreground">Sample data</span>
            </figcaption>
            <div className="grid sm:grid-cols-[8rem_minmax(0,1fr)] xl:grid-cols-[9.5rem_minmax(0,1fr)]">
              <div className="flex flex-wrap gap-1 border-b border-border bg-background/50 p-2.5 sm:block sm:border-r sm:border-b-0 sm:p-3">
                <div className="hidden px-2 py-2 text-xs font-medium text-muted-foreground sm:block">Collections</div>
                <div className="flex items-center gap-2 rounded bg-accent/10 px-2 py-2 text-sm font-medium text-foreground max-[360px]:gap-1.5 max-[360px]:px-1.5 max-[360px]:text-xs">
                  <Folder aria-hidden="true" className="size-4 shrink-0 text-accent" /> Work
                </div>
                <div className="flex items-center gap-2 rounded px-2 py-2 text-sm text-muted-foreground max-[360px]:gap-1.5 max-[360px]:px-1.5 max-[360px]:text-xs sm:mt-1">
                  <Folder aria-hidden="true" className="size-4 shrink-0" /> Personal
                </div>
                <div className="flex items-center gap-2 rounded px-2 py-2 text-sm text-muted-foreground max-[360px]:gap-1.5 max-[360px]:px-1.5 max-[360px]:text-xs sm:mt-5">
                  <CalendarDays aria-hidden="true" className="size-4 shrink-0" /> Special dates
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 xl:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xl font-semibold tracking-tight">Work</p>
                  <p className="text-xs font-mono tabular-nums text-muted-foreground">1 of 3 done</p>
                </div>
                <div className="my-3 h-1 rounded bg-muted">
                  <div className="h-full w-1/3 rounded bg-accent" />
                </div>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {previewTasks.map(({ name, status, done, active }) => (
                    <li key={name} className="flex min-h-13 items-center gap-2.5 px-2.5 py-2.5 sm:px-3">
                      <span className={`grid size-4 shrink-0 place-items-center rounded border ${done ? 'border-accent bg-accent text-accent-foreground' : active ? 'border-accent/70 text-accent' : 'border-muted-foreground/50'}`}>
                        {done && <Check aria-hidden="true" className="size-3" />}
                        {active && <Circle aria-hidden="true" className="size-1.5 fill-current" />}
                      </span>
                      <span className={`min-w-0 flex-1 text-sm leading-snug ${done ? 'text-muted-foreground line-through' : 'font-medium'}`}>{name}</span>
                      <span className={`shrink-0 text-xs ${active ? 'font-medium text-foreground dark:text-accent' : 'text-muted-foreground'}`}>{status}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="flex min-w-0 items-center gap-2"><CalendarDays aria-hidden="true" className="size-4 shrink-0" /> Next special date</span>
                  <span className="text-right text-foreground">Team anniversary</span>
                </div>
              </div>
            </div>
          </figure>
        </section>

        <section data-landing-entrance aria-label="Planforio features" className={`grid divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0 ${motion.features}`}>
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="py-5 sm:px-4 sm:first:pl-0 sm:last:pr-0 lg:px-6">
              <h2 className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                {title}
              </h2>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>
      </LandingEntrance>

      <footer className="mx-auto flex w-full max-w-7xl items-center gap-3 px-5 py-6 text-xs text-muted-foreground sm:px-8 lg:px-12">
        <Link href="/" className="rounded font-medium text-foreground">Planforio</Link>
      </footer>
    </div>
  );
}
