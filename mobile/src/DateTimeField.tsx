import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { calendarSwipe } from './calendarSwipe';
import { calendarMonth } from '../../lib/routineCalendar';
import { weekdays } from '../../lib/routineSchedule';
import { combineDateTime, localDateKey } from './dateTime';
import { Button, ErrorMessage, IconButton, Sheet, Txt, s, useTheme } from './ui';

export default function DateTimeField({ label, value, onChange, timeLabel }: {
  label: string; value: string; onChange: (value: string) => void; timeLabel: string;
}) {
  const { colors, dark } = useTheme();
  const [showTime, setShowTime] = useState(false);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [hour, setHour] = useState('9');
  const [minute, setMinute] = useState('00');
  const [period, setPeriod] = useState<'AM' | 'PM'>('AM');
  const [error, setError] = useState('');
  const parsed = new Date(value);
  const valid = value && Number.isFinite(parsed.getTime());
  function show() {
    const date = valid ? parsed : new Date();
    const dateKey = localDateKey(date);
    setDay(dateKey); setMonth(dateKey.slice(0, 7));
    setHour(String(date.getHours() % 12 || 12)); setMinute(String(date.getMinutes()).padStart(2, '0'));
    setPeriod(date.getHours() >= 12 ? 'PM' : 'AM'); setError(''); setShowTime(false); setOpen(true);
  }
  function save() {
    const result = combineDateTime(day, hour, minute, period);
    if (!result) { setError('Choose a valid date and time.'); return; }
    onChange(result); setOpen(false);
  }
  const calendar = open ? calendarMonth(month) : null;
  const time = new Date();
  time.setHours(Number(hour) % 12 + (period === 'PM' ? 12 : 0), Number(minute), 0, 0);
  function changeTime(date: Date) {
    setHour(String(date.getHours() % 12 || 12));
    setMinute(String(date.getMinutes()).padStart(2, '0'));
    setPeriod(date.getHours() >= 12 ? 'PM' : 'AM');
  }

  return <View style={{ gap: 6 }}><Txt medium>{label}</Txt>
    <Button onPress={show}>{valid ? parsed.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Select date and time'}</Button>
    {open && calendar && <Sheet title="Date and time" onClose={() => setOpen(false)} footer={<><Button onPress={() => setOpen(false)}>Cancel</Button><Button primary onPress={save}>Use date and time</Button></>}>
      <View style={s.between}><IconButton icon={ChevronLeft} label="Previous month" disabled={!calendar.previous} onPress={() => { if (calendar.previous) setMonth(calendar.previous); }} />
        <Txt mono accessibilityLiveRegion="polite">{new Date(month + '-01T12:00:00').toLocaleDateString([], { month: 'long', year: 'numeric' })}</Txt>
        <IconButton icon={ChevronRight} label="Next month" disabled={!calendar.next} onPress={() => { if (calendar.next) setMonth(calendar.next); }} /></View>
      <View {...calendarSwipe(calendar.previous, calendar.next, setMonth)} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {weekdays.map(weekday => <View key={weekday} style={{ width: '14.2857%', alignItems: 'center', paddingVertical: 8 }}><Txt muted size={12}>{weekday}</Txt></View>)}
        {calendar.cells.map((date, index) => date ? <Pressable key={date} accessibilityRole="button" accessibilityLabel={date} accessibilityState={{ selected: day === date }} onPress={() => setDay(date)}
          style={{ width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: day === date ? colors.accent : colors.border, backgroundColor: day === date ? colors.muted : 'transparent' }}><Txt mono>{Number(date.slice(-2))}</Txt></Pressable>
          : <View key={index} style={{ width: '14.2857%', minHeight: 44 }} />)}
      </View>
      <View style={s.between}><Txt mono muted>{day}</Txt><Button onPress={() => { const today = localDateKey(new Date()); setDay(today); setMonth(today.slice(0, 7)); }}>Today</Button></View>
      <Txt medium>{timeLabel}</Txt>
      {Platform.OS === 'web' ? <input aria-label="Time" type="time" value={`${String(time.getHours()).padStart(2, '0')}:${minute}`}
        onChange={event => { if (event.target.value) { const [h, m] = event.target.value.split(':'); const next = new Date(); next.setHours(Number(h), Number(m)); changeTime(next); } }}
        style={{ font: 'inherit', color: colors.foreground, background: colors.background, border: `1px solid ${colors.border}`, borderRadius: 4, padding: 12, minHeight: 44, colorScheme: dark ? 'dark' : 'light' }} />
        : <Button icon={Clock} onPress={() => setShowTime(true)}>{time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Button>}
      {showTime && Platform.OS !== 'web' && <DateTimePicker mode="time" value={time} display={Platform.OS === 'ios' ? 'spinner' : 'clock'}
        onValueChange={(_, date) => { changeTime(date); if (Platform.OS !== 'ios') setShowTime(false); }} onDismiss={() => setShowTime(false)} />}
      {showTime && Platform.OS === 'ios' && <Button onPress={() => setShowTime(false)}>Done choosing time</Button>}
      <ErrorMessage message={error} />
    </Sheet>}
  </View>;
}
