'use client';

import { useState, useEffect, useRef } from 'react';
import { X, Loader2, Calendar, Bell, AlignLeft, Clock } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { Anniversary } from '../types';

interface AnniversaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAnniversary: Anniversary | null;
  onSave: (data: {
    name: string;
    description: string | null;
    date: string;
    isImportant: boolean;
    reminderTime: '12 AM' | '8 AM';
  }) => Promise<boolean>;
  isLoading: boolean;
  userRemindersEnabled: boolean;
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

function formatAnniversaryDate(dateStr: string | Date | null | undefined): string {
  if (dateStr) {
    const dateObj = new Date(dateStr);
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface AnniversaryModalFormProps {
  editingAnniversary: Anniversary | null;
  onClose: () => void;
  onSave: AnniversaryModalProps['onSave'];
  isLoading: boolean;
  userRemindersEnabled: boolean;
}

function AnniversaryModalForm({
  editingAnniversary,
  onClose,
  onSave,
  isLoading,
  userRemindersEnabled,
}: AnniversaryModalFormProps) {
  const [modalName, setModalName] = useState(editingAnniversary?.name || '');
  const [modalDesc, setModalDesc] = useState(editingAnniversary?.description || '');
  const [modalDate, setModalDate] = useState(() => formatAnniversaryDate(editingAnniversary?.date));
  const [modalIsImportant, setModalIsImportant] = useState(editingAnniversary ? editingAnniversary.isImportant : true);
  const [modalReminderTime, setModalReminderTime] = useState<'12 AM' | '8 AM'>(
    editingAnniversary?.reminderTime as '12 AM' | '8 AM'|| '8 AM'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalName.trim() || !modalDate) return;

    const payload = {
      name: modalName.trim(),
      description: modalDesc.trim() || null,
      date: modalDate,
      isImportant: modalIsImportant,
      reminderTime: modalReminderTime,
    };

    await onSave(payload);
  };

  return (
    <>
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0 bg-muted/40 font-mono text-xs">
        <span id="anniversary-modal-title" className="font-semibold text-foreground">
          {editingAnniversary ? 'Edit Special Date' : 'New Special Date'}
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
              Event Title *
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. Birthday, Anniversary, License Renewal"
              value={modalName}
              onChange={(e) => setModalName(e.target.value)}
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
              <AlignLeft className="h-3 w-3" />
              Notes
            </label>
            <textarea
              placeholder="Gift ideas, plans, reminders..."
              value={modalDesc}
              onChange={(e) => setModalDesc(e.target.value)}
              rows={2}
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors resize-none leading-relaxed"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
              <Calendar className="h-3 w-3" />
              Date *
            </label>
            <input
              type="date"
              required
              value={modalDate}
              onChange={(e) => setModalDate(e.target.value)}
              className="w-full bg-background border border-border rounded px-2.5 py-1 text-xs text-foreground focus:outline-none focus:border-accent cursor-pointer font-mono"
            />
          </div>

          {/* Email reminder fields */}
          <div className="pt-1 border-t border-border space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                id="modalIsImportant"
                checked={modalIsImportant}
                onChange={(e) => setModalIsImportant(e.target.checked)}
                className="rounded border-border text-accent focus:ring-accent h-3.5 w-3.5 cursor-pointer"
              />
              <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Bell className="h-3.5 w-3.5 text-accent" />
                <span>Send Automated Email Reminder</span>
              </div>
            </label>

            {!userRemindersEnabled && modalIsImportant && (
              <p className="text-[11px] font-mono text-amber-500 ml-5.5">
                Note: Email alerts are muted in your profile settings.
              </p>
            )}

            <AnimatePresence>
              {modalIsImportant && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: motionTokens.duration.fast }}
                  className="ml-5.5 space-y-1"
                >
                  <label className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    Alert Time
                  </label>
                  <div className="flex bg-muted/60 border border-border rounded p-0.5 gap-0.5 max-w-[180px] font-mono text-[11px]">
                    {(['12 AM', '8 AM'] as const).map((time) => {
                      const isSelected = modalReminderTime === time;
                      return (
                        <button
                          key={time}
                          type="button"
                          onClick={() => setModalReminderTime(time)}
                          className={`
                            flex-1 py-0.5 rounded transition-colors cursor-pointer
                            ${isSelected
                              ? 'bg-background text-foreground font-semibold shadow-xs border border-border'
                              : 'text-muted-foreground hover:text-foreground'}
                          `}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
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
            <span>{editingAnniversary ? 'Save Changes' : 'Create Special Date'}</span>
          </button>
        </div>
      </form>
    </>
  );
}

export default function AnniversaryModal({
  isOpen,
  onClose,
  editingAnniversary,
  onSave,
  isLoading,
  userRemindersEnabled,
}: AnniversaryModalProps) {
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
          key="anniversary-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="anniversary-modal-title"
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
            key="anniversary-modal-card"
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
            <AnniversaryModalForm
              key={editingAnniversary ? editingAnniversary.id : 'new-anniversary'}
              editingAnniversary={editingAnniversary}
              onClose={onClose}
              onSave={onSave}
              isLoading={isLoading}
              userRemindersEnabled={userRemindersEnabled}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
