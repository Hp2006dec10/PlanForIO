import type { ReactNode } from 'react';
import Brand from './Brand';
import ThemeToggle from './ThemeToggle';
import styles from './AuthLayout.module.css';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background bg-dot-matrix">
      <header className="border-b border-border bg-background/90">
        <div className={`mx-auto flex h-12 max-w-7xl items-center justify-between px-4 sm:h-14 sm:px-8 lg:px-12 ${styles.header}`}>
          <Brand />
          <ThemeToggle />
        </div>
      </header>
      <main className={`mx-auto flex w-full max-w-[30rem] flex-1 flex-col justify-center-safe px-4 py-3 sm:px-6 sm:py-4 ${styles.content}`}>
        {children}
      </main>
    </div>
  );
}

export function AuthCard({ title, description, children }: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`w-full rounded-md border border-border bg-card p-4 sm:p-5 ${styles.card}`}>
      <div className={`mb-4 ${styles.heading}`}>
        <h1 tabIndex={-1} data-message-focus-fallback className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</div>}
      </div>
      {children}
    </section>
  );
}

export function AuthSkeleton() {
  return (
    <div role="status" className={`w-full space-y-4 rounded-md border border-border bg-card p-4 sm:p-5 ${styles.card}`}>
      <span className="sr-only">Loading account form</span>
      <div aria-hidden="true" className="h-5 w-40 animate-pulse rounded bg-muted" />
      <div aria-hidden="true" className="h-4 w-3/4 animate-pulse rounded bg-muted" />
      <div aria-hidden="true" className="mt-6 h-10 animate-pulse rounded bg-muted" />
      <div aria-hidden="true" className="h-10 animate-pulse rounded bg-muted" />
    </div>
  );
}
