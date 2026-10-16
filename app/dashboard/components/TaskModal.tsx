'use client';

import { useState, useEffect, useRef } from 'react';
import { X, Loader2, Calendar, AlignLeft, Tag } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { Task } from '../types';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTask: Task | null;
  onSave: (taskData: {
    name: string;
    description: string | null;
    dueDate: string | null;
    priority: 'low' | 'medium' | 'high';
    status: 'pending' | 'in_progress' | 'completed';
  }) => Promise<boolean>;
  isLoading: boolean;
}

function useFocusTrap(ref: React.RefObject<HTMLDivElement | null>, active: boolean) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current;
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    function handleKey(e: KeyboardEvent) {
      if (e.key !== 'Tab') return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }

    el.addEventListener('keydown', handleKey);
    first?.focus();
    return () => el.removeEventListener('keydown', handleKey);
  }, [active, ref]);
}

function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

function formatDueDateForInput(dueDate: string | Date | null | undefined): string {
  if (!dueDate) return '';
  const date = new Date(dueDate);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

interface TaskModalFormProps {
  editingTask: Task | null;
  onClose: () => void;
  onSave: TaskModalProps['onSave'];
  isLoading: boolean;
}

function TaskModalForm({ editingTask, onClose, onSave, isLoading }: TaskModalFormProps) {
  const [modalTaskName, setModalTaskName] = useState(editingTask?.name || '');
  const [modalTaskDesc, setModalTaskDesc] = useState(editingTask?.description || '');
  const [modalTaskDueDate, setModalTaskDueDate] = useState(() => formatDueDateForInput(editingTask?.dueDate));
  const [modalTaskPriority, setModalTaskPriority] = useState<'low' | 'medium' | 'high'>(
    (editingTask?.priority as 'low' | 'medium' | 'high') || 'medium'
  );
  const [modalTaskStatus, setModalTaskStatus] = useState<'pending' | 'in_progress' | 'completed'>(
    (editingTask?.status as 'pending' | 'in_progress' | 'completed') || 'pending'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTaskName.trim()) return;

    const payload = {
      name: modalTaskName.trim(),
      description: modalTaskDesc.trim() || null,
      dueDate: modalTaskDueDate ? new Date(modalTaskDueDate).toISOString() : null,
      priority: modalTaskPriority,
      status: modalTaskStatus,
    };

    await onSave(payload);
  };

  return (
    <>
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0 bg-muted/40 font-mono text-xs">
        <span id="task-modal-title" className="font-semibold text-foreground">
          {editingTask ? 'Edit Task' : 'New Task'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          aria-label="Close dialog"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
        <div className="p-4 space-y-3.5 overflow-y-auto flex-1 font-sans">
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="Task summary..."
              value={modalTaskName}
              onChange={(e) => setModalTaskName(e.target.value)}
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
              <AlignLeft className="h-3 w-3" />
              Description
            </label>
            <textarea
              placeholder="Technical details, acceptance criteria..."
              value={modalTaskDesc}
              onChange={(e) => setModalTaskDesc(e.target.value)}
              rows={2}
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors resize-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
                <Calendar className="h-3 w-3" />
                Due Date
              </label>
              <input
                type="datetime-local"
                value={modalTaskDueDate}
                onChange={(e) => setModalTaskDueDate(e.target.value)}
                className="w-full bg-background border border-border rounded px-2.5 py-1 text-xs text-foreground focus:outline-none focus:border-accent cursor-pointer font-mono"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
                <Tag className="h-3 w-3" />
                Priority
              </label>
              <div className="flex bg-muted/60 border border-border rounded p-0.5 gap-0.5 font-mono text-[11px]">
                {(['low', 'medium', 'high'] as const).map((p) => {
                  const isSelected = modalTaskPriority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setModalTaskPriority(p)}
                      className={`
                        flex-1 py-1 rounded capitalize transition-colors cursor-pointer
                        ${isSelected
                          ? 'bg-background text-foreground font-semibold shadow-xs border border-border'
                          : 'text-muted-foreground hover:text-foreground'}
                      `}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
              Status
            </label>
            <div className="flex bg-muted/60 border border-border rounded p-0.5 gap-0.5 font-mono text-[11px]">
              {(['pending', 'in_progress', 'completed'] as const).map((s) => {
                const isSelected = modalTaskStatus === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setModalTaskStatus(s)}
                    className={`
                      flex-1 py-1 rounded capitalize transition-colors cursor-pointer
                      ${isSelected
                        ? 'bg-background text-foreground font-semibold shadow-xs border border-border'
                        : 'text-muted-foreground hover:text-foreground'}
                    `}
                  >
                    {s.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="px-4 py-2.5 border-t border-border bg-card flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-1 px-3 rounded border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 py-1 px-3.5 rounded bg-primary text-primary-foreground hover:opacity-90 text-xs font-medium disabled:opacity-50 transition-opacity cursor-pointer pressable"
          >
            {isLoading && <Loader2 className="h-3 w-3 animate-spin shrink-0" />}
            <span>{editingTask ? 'Save Changes' : 'Create Task'}</span>
          </button>
        </div>
      </form>
    </>
  );
}

export default function TaskModal({
  isOpen,
  onClose,
  editingTask,
  onSave,
  isLoading,
}: TaskModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useFocusTrap(modalRef, isOpen);
  useScrollLock(isOpen);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (isOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence mode="wait">
      {isOpen && (
        <motion.div
          key="task-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: motionTokens.duration.fast }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <motion.div
            key="task-modal-card"
            ref={modalRef}
            initial={{
              opacity: 0,
              scale: reduce ? 1 : 0.98,
              y: reduce ? 0 : 8,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              scale: reduce ? 1 : 0.98,
              y: reduce ? 0 : 4,
            }}
            transition={{
              duration: motionTokens.duration.normal,
              ease: motionTokens.easing.smooth,
            }}
            className="bg-card border border-border rounded-md w-full max-w-md overflow-hidden shadow-lg flex flex-col max-h-[calc(100dvh-2rem)] text-foreground"
          >
            <TaskModalForm
              key={editingTask ? editingTask.id : 'new-task'}
              editingTask={editingTask}
              onClose={onClose}
              onSave={onSave}
              isLoading={isLoading}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
