'use client';

import { useState } from 'react';
import EditorDialog from './EditorDialog';
import { FilterSelect } from './ListFilters';
import { Task } from '../dashboard/types';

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
  error: string;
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
  error: string;
}

function TaskModalForm({ editingTask, onClose, onSave, isLoading, error }: TaskModalFormProps) {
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
    if (isLoading || !modalTaskName.trim()) return;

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
    <EditorDialog open onClose={onClose} title={editingTask ? 'Edit task' : 'New task'} error={error} saving={isLoading}
      submitLabel={editingTask ? 'Save changes' : 'Create task'} onSubmit={handleSubmit}
    >
      <div>
        <label htmlFor="task-title" className="field-label">Task name</label>
        <input id="task-title" type="text" required data-initial-focus placeholder="e.g. Review project brief"
          value={modalTaskName} onChange={event => setModalTaskName(event.target.value)} className="field-control"
        />
      </div>
      <div>
        <label htmlFor="task-description" className="field-label">Description <span className="font-normal text-muted-foreground">(optional)</span></label>
        <textarea id="task-description" placeholder="Add a few details" rows={3}
          value={modalTaskDesc} onChange={event => setModalTaskDesc(event.target.value)} className="field-control resize-y py-2"
        />
      </div>
      <div>
        <label htmlFor="task-due-date" className="field-label">Due date <span className="font-normal text-muted-foreground">(optional)</span></label>
        <input id="task-due-date" type="datetime-local" value={modalTaskDueDate}
          onChange={event => setModalTaskDueDate(event.target.value)} className="field-control font-mono"
        />
      </div>
      <div className="grid gap-4 min-[380px]:grid-cols-2">
        <div>
          <span className="field-label">Priority</span>
          <FilterSelect label="Priority" value={modalTaskPriority} onChange={value => setModalTaskPriority(value as 'low' | 'medium' | 'high')}
            options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]}
          />
        </div>
        <div>
          <span className="field-label">Status</span>
          <FilterSelect label="Status" value={modalTaskStatus} onChange={value => setModalTaskStatus(value as 'pending' | 'in_progress' | 'completed')}
            options={[{ value: 'pending', label: 'Pending' }, { value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' }]}
          />
        </div>
      </div>
    </EditorDialog>
  );
}

export default function TaskModal({ isOpen, ...props }: TaskModalProps) {
  if (!isOpen) return null;
  return <TaskModalForm key={props.editingTask?.id ?? 'new-task'} {...props} />;
}
