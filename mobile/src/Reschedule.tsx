import { useState } from 'react';
import { View } from 'react-native';
import DateField from './DateField';
import { Button, ErrorMessage, Sheet, Txt } from './ui';

export type ScheduleTarget = { id: string; kind: 'task' | 'routine' | 'special'; name: string };
export default function Reschedule({ target, onClose, onSave }: { target: ScheduleTarget; onClose: () => void; onSave: (at: string) => Promise<void> }) {
  const [custom, setCustom] = useState(() => new Date().toISOString());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = target.kind === 'special' ? 'Remind later' : 'Reschedule';
  async function save(date: Date) {
    if (busy) return;
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) { setError('Choose a time in the future.'); return; }
    setBusy(true); setError('');
    try { await onSave(date.toISOString()); onClose(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <Sheet title={title} onClose={onClose}>
    <Txt bold>{target.name}</Txt><ErrorMessage message={error} />
    <Txt muted>After</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[5, 10, 30].map(minutes => <Button key={minutes} disabled={busy} onPress={() => void save(new Date(Date.now() + minutes * 60000))}>{minutes} min</Button>)}</View>
    <Txt muted>At</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[[9, 'Morning 9'], [18, 'Evening 6'], [21, 'Night 9']].map(([hour, label]) => <Button key={hour} disabled={busy} onPress={() => { const date = new Date(); date.setHours(Number(hour), 0, 0, 0); if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1); void save(date); }}>{label}</Button>)}</View>
    <Txt muted>Custom</Txt><DateField label="Date and time" time timeLabel="Time" value={custom} onChange={setCustom} />
    <Button primary disabled={busy} onPress={() => void save(new Date(custom))}>{busy ? 'Saving…' : title}</Button>
  </Sheet>;
}
