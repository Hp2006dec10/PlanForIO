'use client';

import { Calendar, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { Anniversary } from '../dashboard/types';

interface AnniversaryCardProps {
  anniversary: Anniversary;
  onEdit: (anniversary: Anniversary) => void;
  onDelete: (id: string) => Promise<void>;
  mounted: boolean;
  pending?: boolean;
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
    countdownText = `in ${diffDays} days`;
  }

  return {
    dateText: `${month} ${day}`,
    countdownText,
  };
};

export default function AnniversaryCard({
  anniversary, onEdit, onDelete, mounted, pending = false,
}: AnniversaryCardProps) {
  const date = new Date(anniversary.date);
  const dateInfo = mounted ? getAnniversaryLabel(anniversary.date) : null;

  return (
    <motion.div
      role="listitem"
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: motionTokens.duration.fast }}
      className="relative flex items-start gap-3 px-3 py-3 transition-colors first:rounded-t-md last:rounded-b-md hover:bg-muted/45 sm:gap-4 sm:px-4"
    >
      <div aria-hidden="true" className="flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-md border border-border bg-muted/50 font-mono tabular-nums">
        {mounted ? (
          <>
            <span className="text-xs leading-tight text-muted-foreground uppercase">{date.toLocaleDateString('en-US', { month: 'short' })}</span>
            <span className="text-base leading-tight font-medium">{date.getDate()}</span>
          </>
        ) : <Calendar aria-hidden="true" className="size-4 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="break-words text-sm leading-snug font-medium">{anniversary.name}</h3>
        {anniversary.description && <p className="mt-1 line-clamp-2 break-words text-sm leading-snug text-muted-foreground">{anniversary.description}</p>}
        {dateInfo && (
          <p className="mt-2 font-mono text-xs text-muted-foreground tabular-nums">
            <span className="sr-only">{dateInfo.dateText} · </span>{dateInfo.countdownText}
          </p>
        )}
      </div>
      <div className="flex shrink-0">
        <button type="button" disabled={pending} onClick={() => onEdit(anniversary)} className="icon-button min-w-8" title="Edit date" aria-label="Edit date">
          <Pencil aria-hidden="true" className="size-4" />
        </button>
        <button type="button" disabled={pending} onClick={() => onDelete(anniversary.id)} className="icon-button min-w-8 hover:text-destructive" title="Delete date" aria-label="Delete date">
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
    </motion.div>
  );
}
