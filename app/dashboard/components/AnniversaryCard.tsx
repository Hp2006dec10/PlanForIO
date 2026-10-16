'use client';

import { Edit2, Trash2, Bell, BellOff, Calendar, Clock } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { Anniversary } from '../types';

interface AnniversaryCardProps {
  anniversary: Anniversary;
  onEdit: (anniversary: Anniversary) => void;
  onDelete: (id: string) => Promise<void>;
  mounted: boolean;
  userRemindersEnabled: boolean;
}

const getAnniversaryLabel = (dateStr: string | Date | null) => {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[date.getMonth()];
  const day = date.getDate();

  // Calculate next occurrence countdown
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const nextOccurrence = new Date(today.getFullYear(), date.getMonth(), date.getDate());
  if (nextOccurrence < today) {
    nextOccurrence.setFullYear(today.getFullYear() + 1);
  }

  const diffTime = nextOccurrence.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  let countdownText = '';
  if (diffDays === 0) {
    countdownText = 'Today';
  } else if (diffDays === 1) {
    countdownText = 'Tomorrow';
  } else {
    countdownText = `in ${diffDays}d`;
  }

  return {
    dateText: `${month} ${day}`,
    countdownText,
    colorClass:
      diffDays === 0
        ? 'text-accent border-accent/40 bg-accent/10 font-semibold'
        : 'text-muted-foreground border-border bg-card',
  };
};

export default function AnniversaryCard({
  anniversary,
  onEdit,
  onDelete,
  mounted,
  userRemindersEnabled,
}: AnniversaryCardProps) {
  const dateInfo = getAnniversaryLabel(anniversary.date);
  const reduce = useReducedMotion();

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
      className="group relative rounded-md border border-border bg-card p-3 sm:p-3.5 flex items-start gap-3 shadow-xs hover:border-muted-foreground/40 transition-colors"
    >
      {/* Event Indicator */}
      <div className="mt-0.5 shrink-0 flex items-center justify-center h-7 w-7 rounded border border-border bg-muted/40 text-accent">
        <Calendar className="h-3.5 w-3.5" />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <h3 className="text-xs sm:text-sm font-semibold tracking-tight text-foreground truncate">
            {anniversary.name}
          </h3>
          {anniversary.isImportant && (
            <span className="text-[10px] font-mono px-1 py-0.2 rounded border border-accent/40 text-accent">
              Priority
            </span>
          )}
        </div>

        {anniversary.description && (
          <p className="text-xs text-muted-foreground mb-2 leading-relaxed break-words line-clamp-2">
            {anniversary.description}
          </p>
        )}

        {/* Date / Countdown & Reminder Indicators */}
        {mounted && dateInfo && (
          <div className="flex items-center flex-wrap gap-2 mt-1">
            <div
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums shrink-0 ${dateInfo.colorClass}`}
            >
              <Clock className="h-3 w-3" />
              <span>
                {dateInfo.dateText}{' '}
                <span className="text-foreground font-semibold">({dateInfo.countdownText})</span>
              </span>
            </div>

            {/* Email reminder status badge */}
            {anniversary.isImportant && userRemindersEnabled ? (
              <div
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border text-[11px] font-mono text-muted-foreground shrink-0"
                title={`Reminder set at ${anniversary.reminderTime}`}
              >
                <Bell className="h-3 w-3 text-accent" />
                <span>{anniversary.reminderTime}</span>
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border text-[11px] font-mono text-muted-foreground/60 shrink-0"
                title={anniversary.isImportant ? 'Reminders disabled globally' : 'Reminders muted for this event'}
              >
                <BellOff className="h-3 w-3" />
                <span>Muted</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => onEdit(anniversary)}
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title="Edit date"
        >
          <Edit2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(anniversary.id)}
          className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          title="Delete date"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
