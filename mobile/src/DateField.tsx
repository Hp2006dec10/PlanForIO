import { useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { X } from 'lucide-react-native';
import { Button, Field, IconButton, Txt, s } from './ui';

export default function DateField({ label, value, onChange, time = false, optional = false, dateOnly = false }: {
  label: string; value: string; onChange: (value: string) => void; time?: boolean; optional?: boolean; dateOnly?: boolean;
}) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  const parsed = value ? new Date(dateOnly ? value + 'T12:00:00' : value) : new Date();
  const valid = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  if (Platform.OS === 'web' && time) {
    const local = value.endsWith('Z') && Number.isFinite(parsed.getTime())
      ? new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
      : value;
    const [day, clock = ''] = local.split('T');
    return <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <View style={s.flex}><Field label={label} value={day} placeholder="YYYY-MM-DD" onChangeText={next => onChange(next ? `${next}T${clock}` : '')} /></View>
      <View style={s.flex}><Field label="Due time" value={clock} placeholder="HH:mm" editable={!!day} onChangeText={next => onChange(`${day}T${next}`)} /></View>
      {optional && !!value && <IconButton icon={X} compact label="Clear date" onPress={() => onChange('')} />}
    </View>;
  }
  if (Platform.OS === 'web') return <Field label={label + ' (YYYY-MM-DD)'}
    value={value} onChangeText={onChange} placeholder={optional ? 'Optional' : 'YYYY-MM-DD'} />;
  return <View style={{ gap: 6 }}><Txt bold>{label}</Txt>
    <View style={[s.row, { gap: 8 }]}>
      <View style={s.flex}><Button onPress={() => setMode('date')}>{value ? valid.toLocaleDateString() : 'Select date'}</Button></View>
      {time && <View style={s.flex}><Button disabled={!value} onPress={() => setMode('time')}>{value ? valid.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Select time'}</Button></View>}
      {optional && !!value && <IconButton icon={X} compact label="Clear date" onPress={() => { setMode(null); onChange(''); }} />}
    </View>
    {mode && <DateTimePicker value={valid} mode={mode} display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      onValueChange={(_, date) => {
        if (Platform.OS !== 'ios') setMode(null);
        onChange(dateOnly
          ? `${date.getFullYear().toString().padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : date.toISOString());
      }}
      onDismiss={() => setMode(null)} />}
    {mode && Platform.OS === 'ios' && <Button onPress={() => setMode(null)}>Done</Button>}
  </View>;
}
