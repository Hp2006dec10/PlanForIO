'use client';

import { CalendarDays, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { dialogFooterClass, dialogOverlayClass, dialogPanelClass } from '@/app/components/dialogStyles';
import type { RoutineSummary } from '@/lib/routineSchedule';
import RoutineCalendar from './RoutineCalendar';

export default function RoutineCalendarDialog({ routine }: { routine: RoutineSummary }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button type="button" className="button-secondary" aria-label={'View calendar for ' + routine.name}>
          <CalendarDays aria-hidden="true" className="size-3.5" /> Calendar
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={`${dialogOverlayClass} z-50`} />
        <Dialog.Content className={`${dialogPanelClass} z-50 h-[calc(100dvh-1rem)] md:h-[min(56rem,calc(100dvh-2rem))]`}>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2.5 pr-3 pl-5">
            <Dialog.Title className="min-w-0 break-words text-xl font-semibold tracking-tight">{routine.name}</Dialog.Title>
            <Dialog.Close asChild><button type="button" aria-label="Close calendar" className="icon-button shrink-0"><X aria-hidden="true" className="size-4" /></button></Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
            <RoutineCalendar routineId={routine.id} timeZone={routine.rule.timeZone} />
          </div>
          <div className={dialogFooterClass}><Dialog.Close asChild><button type="button" className="button-primary">Done</button></Dialog.Close></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
