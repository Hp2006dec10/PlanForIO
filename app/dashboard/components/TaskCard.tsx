'use client';

import { Check, Clock, Calendar, AlertTriangle, Edit2, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { Task } from '../types';

interface TaskCardProps {
  task: Task;
  onToggleStatus: (task: Task) => Promise<void>;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => Promise<void>;
  mounted: boolean;
}

const getDueDateLabel = (dueDateStr: string | Date | null) => {
  if (!dueDateStr) return null;
  const due = new Date(dueDateStr);

  const dueMidnight = new Date(due);
  dueMidnight.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const isOverdue = dueMidnight < today;

  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (due.getFullYear() !== today.getFullYear()) {
    options.year = '2-digit';
  }

  const formattedDate = due.toLocaleDateString('en-US', options);

  const timeOptions: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  const formattedTime = due.toLocaleTimeString('en-US', timeOptions);
  const timeStr = ` · ${formattedTime}`;

  if (dueMidnight.getTime() === today.getTime()) {
    return {
      text: `Today${timeStr}`,
      colorClass: 'text-amber-500 border-amber-500/30 bg-amber-500/10',
      isOverdue: false,
    };
  } else if (dueMidnight.getTime() === tomorrow.getTime()) {
    return {
      text: `Tomorrow${timeStr}`,
      colorClass: 'text-foreground border-border bg-muted/60',
      isOverdue: false,
    };
  } else if (dueMidnight.getTime() === yesterday.getTime()) {
    return {
      text: `Yesterday${timeStr}`,
      colorClass: 'text-rose-500 border-rose-500/30 bg-rose-500/10',
      isOverdue: true,
    };
  } else {
    return {
      text: `${formattedDate}${timeStr}`,
      colorClass: isOverdue
        ? 'text-rose-500 border-rose-500/30 bg-rose-500/10'
        : 'text-muted-foreground border-border bg-card',
      isOverdue,
    };
  }
};

export default function TaskCard({
  task,
  onToggleStatus,
  onEdit,
  onDelete,
  mounted,
}: TaskCardProps) {
  const isCompleted = task.status === 'completed';
  const isInProgress = task.status === 'in_progress';
  const dueDateInfo = getDueDateLabel(task.dueDate);
  const reduce = useReducedMotion();

  const priorityConfigs: Record<string, { label: string; badge: string; dot: string }> = {
    high: {
      label: 'High',
      badge: 'text-rose-500 border-rose-500/30 bg-rose-500/10',
      dot: 'bg-rose-500',
    },
    medium: {
      label: 'Medium',
      badge: 'text-amber-500 border-amber-500/30 bg-amber-500/10',
      dot: 'bg-amber-500',
    },
    low: {
      label: 'Low',
      badge: 'text-muted-foreground border-border bg-muted/40',
      dot: 'bg-muted-foreground',
    },
  };

  const priorityConfig = priorityConfigs[task.priority] || priorityConfigs.medium;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: reduce ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: motionTokens.duration.fast } }}
      transition={{
        duration: motionTokens.duration.fast,
        ease: motionTokens.easing.smooth,
      }}
      className={`
        group relative rounded-md border border-border bg-card p-3 sm:p-3.5 flex items-start gap-3 shadow-xs hover:border-muted-foreground/40 transition-colors
        ${isCompleted ? 'bg-muted/30 opacity-60' : ''}
      `}
    >
      {/* Check Toggle Button */}
      <button
        type="button"
        onClick={() => onToggleStatus(task)}
        className="mt-0.5 shrink-0 cursor-pointer p-0.5 rounded focus:outline-none"
        aria-label={isCompleted ? 'Mark task incomplete' : 'Mark task completed'}
      >
        {isCompleted ? (
          <div className="h-4.5 w-4.5 rounded bg-emerald-600 text-white flex items-center justify-center">
            <Check className="h-3 w-3 stroke-[3]" />
          </div>
        ) : isInProgress ? (
          <div className="h-4.5 w-4.5 rounded border border-accent text-accent flex items-center justify-center hover:bg-accent/10 transition-colors">
            <Clock className="h-2.5 w-2.5" />
          </div>
        ) : (
          <div className="h-4.5 w-4.5 rounded border border-border hover:border-accent hover:bg-muted/40 transition-colors" />
        )}
      </button>

      {/* Task Content */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <h3
            className={`
              text-xs sm:text-sm font-medium tracking-tight text-foreground truncate max-w-full
              ${isCompleted ? 'line-through text-muted-foreground' : ''}
            `}
          >
            {task.name}
          </h3>

          {/* Priority Pill */}
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded border text-[10px] font-mono select-none shrink-0 ${priorityConfig.badge}`}
          >
            <span className={`h-1 w-1 rounded-full ${priorityConfig.dot}`} />
            {priorityConfig.label}
          </span>

          {/* Status Label (when in progress) */}
          {isInProgress && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-accent/10 border border-accent/30 text-accent text-[10px] font-mono shrink-0">
              <span className="h-1 w-1 rounded-full bg-accent animate-pulse" />
              In Progress
            </span>
          )}
        </div>

        {task.description && (
          <p
            className={`
              text-xs text-muted-foreground mb-2 leading-relaxed break-words line-clamp-2
              ${isCompleted ? 'line-through' : ''}
            `}
          >
            {task.description}
          </p>
        )}

        {/* Due Date Indicator */}
        {mounted && dueDateInfo && (
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums shrink-0 ${dueDateInfo.colorClass}`}
            >
              <Calendar className="h-3 w-3" />
              <span>{dueDateInfo.text}</span>
            </div>
            {dueDateInfo.isOverdue && !isCompleted && (
              <span className="text-[11px] font-mono text-rose-500 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Overdue
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => onEdit(task)}
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title="Edit task"
        >
          <Edit2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(task.id)}
          className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          title="Delete task"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
