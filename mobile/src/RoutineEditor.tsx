import { useRef, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import { Plus, Trash2, X } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { lastRoutineDate, routineDetailsSchema, routineToday, weekdays, type RoutineDetails, type RoutineRule, type RoutineSummary } from '../../lib/routineSchedule';
import { Button, ErrorMessage, Field, IconButton, Select, Txt, options, s, useTheme } from './ui';
import EditorPage from './EditorPage';
import DateField from './DateField';
import RoutineCalendar from './RoutineCalendar';

const hourOptions = Array.from({ length: 24 }, (_, index) => `${String((index + 9) % 24).padStart(2, '0')}:00`);

export default function RoutineEditor({ routine, onSave, onClose, onDelete }: {
  routine: RoutineSummary | null; onSave: (details: RoutineDetails) => Promise<void>; onClose: () => void; onDelete?: () => void;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState(routine?.name ?? '');
  const [rule, setRule] = useState<RoutineRule>(() => {
    if (routine) return { ...routine.rule, slots: routine.rule.slots.map(slot => slot.times[0] === '' ? { ...slot, times: [] } : slot) };
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { startDate: routineToday(timeZone), endDate: lastRoutineDate, timeZone, frequency: 'daily', interval: 1,
      slots: [{ day: 0, times: [] }], skipBehavior: 'missed', totalOccurrences: null };
  });
  const [ending, setEnding] = useState(rule.totalOccurrences ? 'count' : rule.endDate !== lastRoutineDate ? 'date' : 'never');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  // An empty list is all-day in the editor so an unfinished time can stay visible.
  const hasBlankTime = rule.slots.some(slot => slot.times.some(time => !time.trim()));
  const details = routineDetailsSchema.safeParse({ name, notes: routine?.notes ?? null, rule: {
    ...rule, slots: rule.slots.map(slot => slot.times.length ? slot : { ...slot, times: [''] }),
  } });
  function field<K extends keyof RoutineRule>(key: K, value: RoutineRule[K]) { setRule(prev => ({ ...prev, [key]: value })); }
  function setTimes(times: string[]) { field('slots', rule.slots.map(slot => ({ ...slot, times }))); }
  const [editingTime, setEditingTime] = useState<number | null>(null);
  const timeDate = (time: string) => {
    const [hour = '09', minute = '00'] = time.split(':');
    const date = new Date(); date.setHours(Number(hour), Number(minute), 0, 0); return date;
  };
  const setTime = (index: number, date: Date) => setTimes((rule.slots[0]?.times ?? []).map((time, i) => i === index
    ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : time));
  async function save() {
    if (pending.current) return;
    if (hasBlankTime) return setError('Enter a time or turn on All day.');
    if (!details.success) return setError(details.error.issues[0].message);
    pending.current = true; setBusy(true); setError('');
    try { await onSave(details.data); } catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setBusy(false); }
  }
  const close = () => { if (!pending.current) onClose(); };
  return <EditorPage title={routine ? 'Edit routine' : 'Add routine'} onClose={close}
    headerAction={routine && onDelete ? <IconButton icon={Trash2} label="Delete routine" color={colors.destructive} disabled={busy} onPress={onDelete} /> : undefined}
    footer={<><Button disabled={busy} onPress={close}>Cancel</Button><Button primary disabled={busy} onPress={() => void save()}>{busy ? 'Saving…' : routine ? 'Save changes' : 'Add routine'}</Button></>}>
    <ErrorMessage message={error} />
    <Field label="Routine name" value={name} onChangeText={setName} maxLength={100} placeholder="e.g. Evening walk" />
    <DateField label="Start date" dateOnly value={rule.startDate} onChange={value => field('startDate', value)} />
    <Select label="Ends" value={ending} options={[{ value: 'never', label: 'Never' }, { value: 'date', label: 'On a date' }, { value: 'count', label: 'After completions' }]} onChange={value => {
      setEnding(value); setRule(prev => ({ ...prev, endDate: value === 'date' ? prev.startDate : lastRoutineDate, totalOccurrences: value === 'count' ? 10 : null }));
    }} />
    {ending === 'date' && <DateField label="End date" dateOnly value={rule.endDate} onChange={value => field('endDate', value)} />}
    {ending === 'count' && <Field label="Total completions" keyboardType="number-pad" value={String(rule.totalOccurrences ?? '')} onChangeText={value => field('totalOccurrences', Number(value))} />}
    <Field label="Time zone" value={rule.timeZone} onChangeText={value => field('timeZone', value)} autoCapitalize="none" autoCorrect={false} />
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={s.flex}><Field label="Repeat every" keyboardType="number-pad" value={String(rule.interval || '')} onChangeText={value => field('interval', Number(value))} /></View>
      <View style={s.flex}><Select label="Frequency" value={rule.frequency} options={options('daily', 'weekly', 'monthly')} style={{ minHeight: 40 }} onChange={value => {
        setRule(prev => ({ ...prev, frequency: value as RoutineRule['frequency'], slots: [{ day: 0, times: prev.slots[0]?.times ?? [] }],
          skipBehavior: value !== 'daily' && prev.skipBehavior === 'postpone' ? 'missed' : prev.skipBehavior }));
      }} /></View>
    </View>
    {rule.frequency === 'weekly' && <View style={{ gap: 8 }}><Txt bold>Repeat on</Txt><View style={[s.row, { gap: 4 }]}>{weekdays.map((day, index) => {
      const selected = rule.slots.some(slot => slot.day === index);
      return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={day} accessibilityState={{ checked: selected }} onPress={() => field('slots', selected ? rule.slots.filter(slot => slot.day !== index) : [...rule.slots, { day: index, times: rule.slots[0]?.times ?? [] }].sort((a, b) => a.day - b.day))}
        style={[s.flex, { minHeight: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 4, borderColor: selected ? colors.accent : colors.border }]}><Txt size={12} numberOfLines={1}>{day}</Txt></Pressable>;
    })}</View></View>}
    {rule.frequency === 'weekly' && rule.slots.some(slot => JSON.stringify(slot.times) !== JSON.stringify(rule.slots[0]?.times)) &&
      <Txt muted size={12}>This routine has different times by day. Changing All day or the times below applies the new setting to every selected day.</Txt>}
    {rule.slots.slice(0, 1).map(slot => {
      const allDay = slot.times.length === 0;
      return <View key={slot.day} style={{ gap: 8 }}>
        <View style={s.between}><Txt medium>All day</Txt>
          <Switch accessibilityLabel="All day" value={allDay}
            trackColor={{ false: colors.border, true: colors.accent }} thumbColor={allDay ? colors.background : colors.foreground}
            {...(Platform.OS === 'web' ? { activeThumbColor: colors.background } : {})}
            ios_backgroundColor={colors.border} onValueChange={value => setTimes(value ? [] : ['09:00'])} />
        </View>
        {slot.times.map((time, index) => <View key={index} style={s.row}><View style={s.flex}><Txt medium>Time {index + 1}</Txt>
          {Platform.OS === 'web' ? <input aria-label={`Time ${index + 1}`} type="time" value={time} onChange={event => setTimes(slot.times.map((t, i) => i === index ? event.target.value : t))}
            style={{ color: colors.foreground, background: colors.background, border: `1px solid ${colors.border}`, borderRadius: 4, padding: 10, minHeight: 40, font: 'inherit' }} />
            : <Pressable accessibilityRole="button" accessibilityLabel={`Time ${index + 1}: ${time}`} onPress={() => setEditingTime(index)} style={[s.button, { minHeight: 40, backgroundColor: colors.background, borderColor: colors.border }]}><Txt>{timeDate(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Txt></Pressable>}
          {editingTime === index && Platform.OS !== 'web' && <DateTimePicker mode="time" value={timeDate(time)} display={Platform.OS === 'ios' ? 'spinner' : 'clock'}
            onValueChange={(_, date) => { if (date) setTime(index, date); if (Platform.OS !== 'ios') setEditingTime(null); }} onDismiss={() => setEditingTime(null)} />}
          {editingTime === index && Platform.OS === 'ios' && <Button onPress={() => setEditingTime(null)}>Done</Button>}
        </View>
          {slot.times.length > 1 && <IconButton icon={X} label="Remove time" onPress={() => setTimes(slot.times.filter((_, i) => i !== index))} />}</View>)}
        {!allDay && slot.times.length < 12 && rule.skipBehavior !== 'postpone' && <Button icon={Plus} onPress={() => {
          const next = hourOptions.find(time => !slot.times.includes(time));
          if (next) setTimes([...slot.times, next]);
        }}>Add time</Button>}
      </View>;
    })}
    <Select label="When not completed" value={rule.skipBehavior} onChange={value => field('skipBehavior', value as RoutineRule['skipBehavior'])}
      options={[{ value: 'missed', label: 'Mark missed' }, { value: 'postpone', label: 'Postpone to tomorrow' }, { value: 'overdue', label: 'Keep overdue' }]} />
    {routine && !hasBlankTime && details.success && <RoutineCalendar routine={routine} rule={details.data.rule} />}
  </EditorPage>;
}
