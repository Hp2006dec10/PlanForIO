'use client';

import { CircleHelp, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogPanelClass } from '@/app/components/dialogStyles';

const examples = [
  {
    name: 'Gym',
    goal: 'Once a day, six days a week.',
    setup: 'Repeat every 1 week → select Monday–Saturday → All day → Ends: Never → Mark missed.',
    usage: 'Complete each visit. If you skip Monday, it is missed; Tuesday stays on the schedule. An unfinished day also becomes missed after that day ends.',
  },
  {
    name: 'Driving school',
    goal: 'Ten lessons in total, at most one a day.',
    setup: 'Repeat every 1 day → All day → Ends: After completions → Total completions: 10 → Postpone.',
    usage: 'Complete each lesson to advance the count. Postpone to tomorrow moves the outstanding lesson without using up a completion. The routine ends after ten completed lessons.',
  },
  {
    name: 'Drink water or take medication',
    goal: 'Several separate occurrences each day.',
    setup: 'Repeat every 1 day → turn off All day → Add time for each occurrence, such as 08:00, 12:00, and 18:00 → Ends: Never → Mark missed.',
    usage: 'Complete each occurrence separately. Completing the morning one leaves the others pending. Skipping one marks only that occurrence missed; tomorrow starts fresh.',
  },
  {
    name: 'Water plants',
    goal: 'Every three days, with flexible dates.',
    setup: 'Repeat every 3 days → All day → Ends: Never → Postpone.',
    usage: 'If watering is due Monday and you complete it Wednesday, the next watering is Saturday. Postpone moves the outstanding watering to tomorrow. Only one occurrence stays outstanding.',
  },
  {
    name: 'Pay rent',
    goal: 'Due on the first of every month until paid.',
    setup: 'Choose a start date on the 1st → Repeat every 1 month → All day → Ends: Never → Keep overdue.',
    usage: 'An unpaid month stays overdue until you complete it. Paying late does not move next month’s due date. For dates such as the 31st, shorter months use their last day.',
  },
  {
    name: 'Practice guitar',
    goal: 'On selected weekdays until an exam.',
    setup: 'Repeat every 1 week → select your practice days → Ends: On a date → choose the exam date → Mark missed.',
    usage: 'Complete each practice session. Skipped sessions are missed, later sessions keep their dates, and nothing new is scheduled after the end date.',
  },
];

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
