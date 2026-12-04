'use client';

import { useState } from 'react';
import EditorDialog from './EditorDialog';
import { Anniversary } from '../dashboard/types';

interface AnniversaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAnniversary: Anniversary | null;
  onSave: (data: {
    name: string;
    description: string | null;
    date: string;
  }) => Promise<boolean>;
  isLoading: boolean;
  error: string;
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
  error: string;
}

function AnniversaryModalForm({
  editingAnniversary,
  onClose,
  onSave,
  isLoading,
  error,
}: AnniversaryModalFormProps) {
  const [modalName, setModalName] = useState(editingAnniversary?.name || '');
  const [modalDesc, setModalDesc] = useState(editingAnniversary?.description || '');
  const [modalDate, setModalDate] = useState(() => formatAnniversaryDate(editingAnniversary?.date));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || !modalName.trim() || !modalDate) return;

    const payload = {
      name: modalName.trim(),
      description: modalDesc.trim() || null,
      date: modalDate,
    };

    await onSave(payload);
  };

  return (
    <EditorDialog open onClose={onClose} title={editingAnniversary ? 'Edit special date' : 'Add special date'} error={error} saving={isLoading}
      submitLabel={editingAnniversary ? 'Save changes' : 'Add date'} onSubmit={handleSubmit}
    >
      <div>
        <label htmlFor="event-title" className="field-label">Event name</label>
        <input id="event-title" type="text" required data-initial-focus placeholder="e.g. Team anniversary"
          value={modalName} onChange={event => setModalName(event.target.value)} className="field-control"
        />
      </div>
      <div>
        <label htmlFor="event-notes" className="field-label">Notes <span className="font-normal text-muted-foreground">(optional)</span></label>
        <textarea id="event-notes" placeholder="Add a few details" rows={2}
          value={modalDesc} onChange={event => setModalDesc(event.target.value)} className="field-control resize-y py-2"
        />
      </div>
      <div>
        <label htmlFor="event-date" className="field-label">Date</label>
        <input id="event-date" type="date" required value={modalDate}
          onChange={event => setModalDate(event.target.value)} className="field-control font-mono"
        />
      </div>
    </EditorDialog>
  );
}

export default function AnniversaryModal({ isOpen, ...props }: AnniversaryModalProps) {
  if (!isOpen) return null;
  return <AnniversaryModalForm key={props.editingAnniversary?.id ?? 'new-date'} {...props} />;
}
