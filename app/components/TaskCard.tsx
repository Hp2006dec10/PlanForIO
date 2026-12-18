'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { Calendar, Check, Clock, Flag, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import type { Task } from '../dashboard/types';

interface TaskCardProps {
  task: Task;
  onToggleStatus: (task: Task) => Promise<void>;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => Promise<void>;
  mounted: boolean;
  pending?: boolean;
}

const MAX_TIMEOUT_MS = 2_147_483_647;

function getDueDateLabel(due: Date) {
  const dueMidnight = new Date(due);
  dueMidnight.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (due.getFullYear() !== today.getFullYear()) options.year = '2-digit';
  let day = due.toLocaleDateString('en-US', options);

  if (dueMidnight.getTime() === today.getTime()) day = 'Today';
  else if (dueMidnight.getTime() === tomorrow.getTime()) day = 'Tomorrow';
  else if (dueMidnight.getTime() === yesterday.getTime()) day = 'Yesterday';

  const time = due.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

export default function TaskCard({ task, onToggleStatus, onEdit, onDelete, mounted, pending = false }: TaskCardProps) {
  const isCompleted = task.status === 'completed';
  const isInProgress = task.status === 'in_progress';
  const date = mounted && task.dueDate ? new Date(task.dueDate) : null;
  const dueDate = date && Number.isFinite(date.getTime()) ? date : null;
  const deadline = isCompleted || !dueDate ? null : dueDate.getTime();

  const subscribeToDeadline = useCallback((notify: () => void) => {
    if (deadline === null) return () => {};

    let timer: number | undefined;
    function schedule(at: number) {
      const remaining = at - Date.now();
      if (remaining <= 0) {
        notify();
      } else {
        timer = window.setTimeout(() => schedule(at), Math.min(remaining, MAX_TIMEOUT_MS));
      }
    }

    schedule(deadline);
    return () => window.clearTimeout(timer);
  }, [deadline]);

  const isOverdue = useSyncExternalStore(
    subscribeToDeadline,
    () => deadline !== null && Date.now() >= deadline,
    () => false,
  );
  const DueIcon = isOverdue ? Clock : Calendar;

  return (
    <motion.div
      role="listitem"
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: motionTokens.duration.slow }}
      className="group relative flex items-start gap-2 px-2 py-3 transition-colors first:rounded-t-md last:rounded-b-md hover:bg-muted/45 sm:gap-3 sm:px-3"
    >
      <button
        type="button"
        aria-label={isCompleted ? 'Mark task incomplete' : 'Mark task complete'}
        aria-pressed={isCompleted}
        disabled={pending}
        onClick={() => onToggleStatus(task)}
        className="icon-button"
      >
        <span className={`grid size-[18px] place-items-center rounded-full border ${isCompleted ? 'border-accent bg-accent text-accent-foreground' : isInProgress ? 'border-accent text-accent' : 'border-muted-foreground/60'}`}>
          {isCompleted && <Check aria-hidden="true" className="size-3.5" />}
          {isInProgress && <Clock aria-hidden="true" className="size-3" />}
        </span>
      </button>
      <div className="min-w-0 flex-1 pt-1.5">
        <h3 className={`break-words text-sm leading-snug font-medium ${isCompleted ? 'text-muted-foreground line-through' : ''}`}>{task.name}</h3>
        {task.description && <p className="mt-1 line-clamp-2 break-words text-sm leading-snug text-muted-foreground">{task.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Flag aria-hidden="true" className={`size-3.5 ${task.priority === 'high' && !isCompleted ? 'text-warning' : ''}`} />
            {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} <span className='hidden md:inline'>priority</span>
          </span>
          {isInProgress && <span className="font-medium text-foreground dark:text-accent">In progress</span>}
          {dueDate && (
            <time dateTime={dueDate.toISOString()} className={`inline-flex items-start gap-1 font-mono tabular-nums ${isOverdue ? 'text-destructive' : ''}`}>
              <DueIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
              <span>
                {getDueDateLabel(dueDate)}
              </span>
            </time>
          )}
        </div>
      </div>
      <div className="flex shrink-0">
        <button type="button" disabled={pending} onClick={() => onEdit(task)} className="icon-button min-w-8" title="Edit task" aria-label="Edit task">
          <Pencil aria-hidden="true" className="size-4" />
        </button>
        <button type="button" disabled={pending} onClick={() => onDelete(task.id)} className="icon-button min-w-8 hover:text-destructive" title="Delete task" aria-label="Delete task">
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
    </motion.div>
  );
}
