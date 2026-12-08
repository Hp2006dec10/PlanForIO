import { useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimeField from './DateTimeField';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Field, Txt, s } from './ui';

export default function DateField({ label, value, onChange, time = false, timeLabel = 'Due time', optional = false, dateOnly = false }: {
  label: string; value: string; onChange: (value: string) => void; time?: boolean; timeLabel?: string; optional?: boolean; dateOnly?: boolean;
}) {
  const [mode, setMode] = useState<'date' | null>(null);
  const parsed = value ? new Date(dateOnly ? value + 'T12:00:00' : value) : new Date();
  const valid = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  if (time) return <DateTimeField label={label} value={value} onChange={onChange} timeLabel={timeLabel} />;
  if (Platform.OS === 'web') return <Field label={label + ' (YYYY-MM-DD)'}
    value={value} onChangeText={onChange} placeholder={optional ? 'Optional' : 'YYYY-MM-DD'} />;
  return <View style={{ gap: 6 }}><Txt bold>{label}</Txt>
    <View style={[s.row, { gap: 8 }]}>
      <View style={s.flex}><Button onPress={() => setMode('date')}>{value ? valid.toLocaleDateString() : 'Select date'}</Button></View>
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
