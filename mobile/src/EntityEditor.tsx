import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import type { Anniversary, Task } from '../../app/dashboard/types';
import { Button, ErrorMessage, Field, IconButton, Select, Sheet, options, useTheme } from './ui';
import DateField from './DateField';

export type Editor = { kind: 'task'; item?: Task } | { kind: 'anniversary'; item?: Anniversary }
  | { kind: 'collection'; item?: { id: string; name: string } };
export default function EntityEditor({ editor, onClose, onSave, onDelete }: {
  editor: Editor; onClose: () => void; onSave: (body: Record<string, unknown>) => Promise<void>; onDelete?: () => void;
}) {
  const item = editor.item;
  const { colors } = useTheme();
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(editor.kind !== 'collection' ? editor.item?.description ?? '' : '');
  const [date, setDate] = useState(editor.kind === 'task' ? String(editor.item?.dueDate ?? '') : editor.kind === 'anniversary' ? String(editor.item?.date ?? '') : '');
  const [priority, setPriority] = useState(editor.kind === 'task' ? editor.item?.priority ?? 'medium' : 'medium');
  const [status, setStatus] = useState(editor.kind === 'task' ? editor.item?.status ?? 'pending' : 'pending');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function save() {
    if (pending.current) return;
    if (!name.trim()) return setError('Enter a name.');
    const timestamp = new Date(editor.kind === 'task' && date.endsWith('T') ? date + '00:00' : date);
    if ((date && !Number.isFinite(timestamp.getTime())) || (editor.kind === 'anniversary' && !date)) return setError('Select a valid date.');
    pending.current = true; setBusy(true); setError('');
    try {
      await onSave({ name: name.trim(), ...(editor.kind !== 'collection' ? { description: description.trim() || null } : {}),
        ...(editor.kind === 'task' ? { priority, status, dueDate: date ? timestamp.toISOString() : null } : {}),
        ...(editor.kind === 'anniversary' ? { date: timestamp.toISOString() } : {}) });
    } catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setBusy(false); }
  }
  const noun = editor.kind === 'anniversary' ? 'special date' : editor.kind;
  const close = () => { if (!pending.current) onClose(); };
  return <Sheet title={`${item ? 'Edit' : editor.kind === 'anniversary' ? 'Add' : 'New'} ${noun}`} onClose={close}
    headerAction={item && onDelete ? <IconButton icon={Trash2} label={`Delete ${noun}`} color={colors.destructive} disabled={busy} onPress={onDelete} /> : undefined}
    footer={<><Button disabled={busy} onPress={close}>Cancel</Button><Button primary disabled={busy} onPress={() => void save()}>{busy ? 'Saving…' : item ? 'Save changes' : editor.kind === 'task' ? 'Create task' : editor.kind === 'anniversary' ? 'Add date' : 'Create collection'}</Button></>}>
    <ErrorMessage message={error} />
    <Field label={editor.kind === 'task' ? 'Task name' : editor.kind === 'anniversary' ? 'Event name' : 'Collection name'} value={name} onChangeText={setName} autoFocus maxLength={editor.kind === 'collection' ? 100 : 200} />
    {editor.kind !== 'collection' && <Field label={editor.kind === 'anniversary' ? 'Notes (optional)' : 'Description (optional)'} value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="Add a few details" />}
    {editor.kind !== 'collection' && <DateField label={editor.kind === 'task' ? 'Due date' : 'Date'} value={date} onChange={setDate} time={editor.kind === 'task'} optional={editor.kind === 'task'} />}
    {editor.kind === 'task' && <View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1 }}><Select label="Priority" value={priority} onChange={setPriority} options={options('low', 'medium', 'high')} /></View>
      <View style={{ flex: 1 }}><Select label="Status" value={status} onChange={setStatus} options={options('pending', 'in_progress', 'completed')} /></View></View>}
  </Sheet>;
}
