'use client';

import { CircleHelp, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogPanelClass } from '@/app/components/dialogStyles';

import { routineExamples as examples } from '@/lib/routineGuide';

export default function RoutineGuide() {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button type="button" className="button-secondary min-h-10">
          <CircleHelp aria-hidden="true" className="size-4" /> How routines work
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={`${dialogOverlayClass} z-50`} />
        <Dialog.Content className={`${dialogPanelClass} z-50 md:max-w-xl`}>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2.5 pr-3 pl-5">
            <Dialog.Title className="text-xl font-semibold tracking-tight">How routines work</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label="Close routine guide" className="icon-button">
                <X aria-hidden="true" className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-sm">
            <Dialog.Description className="leading-relaxed text-muted-foreground">
              A routine is a repeating schedule. An occurrence is one session, drink, or payment you mark complete.
              Choose when it repeats, when it ends, and what happens if you skip.
            </Dialog.Description>
            <section aria-label="Routine examples">
              <h2 className="mb-1 font-medium">Choose an example like yours</h2>
              <ol className="divide-y divide-border">
                {examples.map(example => (
                  <li key={example.name} className="space-y-2 py-4 first:pt-3 last:pb-0">
                    <div>
                      <h3 className="font-medium">{example.name}</h3>
                      <p className="mt-0.5 text-muted-foreground">{example.goal}</p>
                    </div>
                    <p className="leading-relaxed"><span className="font-medium">Set it up: </span><span className="text-muted-foreground">{example.setup}</span></p>
                    <p className="leading-relaxed"><span className="font-medium">Use it: </span><span className="text-muted-foreground">{example.usage}</span></p>
                  </li>
                ))}
              </ol>
            </section>
            <section aria-label="Using your routine list" className="space-y-2 border-t border-border pt-4">
              <h2 className="font-medium">Where to find everything</h2>
              <p className="leading-relaxed text-muted-foreground">Today shows due and overdue occurrences. Upcoming shows future dates; flexible dates are estimates. History shows past occurrences and their results. In Schedules, open Calendar to see completed and missed days with monthly stats, or Edit to change the repeating rule.</p>
              <p className="leading-relaxed text-muted-foreground">All day means one occurrence without a set time. Completion is manual, so walks and study sessions can use the gym pattern too.</p>
              <p className="leading-relaxed text-muted-foreground">Keep flexible reading goals and finite courses in your task lists. For routines, only completed occurrences count toward a completion target.</p>
            </section>
          </div>
          <div className={dialogFooterClass}>
            <Dialog.Close asChild>
              <button type="button" className="button-primary">Got it</button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
