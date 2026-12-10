import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { calendarMonth, calendarStats, type RoutineCalendarData } from '../../lib/routineCalendar';
import { occurrenceDate, occurrenceTime, routineToday, weekdays, type RoutineRule, type RoutineSummary } from '../../lib/routineSchedule';
import { calendarSwipe } from './calendarSwipe';
import { api } from './api';
import { ErrorMessage, IconButton, Panel, Txt, s, useTheme } from './ui';

const styles = StyleSheet.create({
  cell: { width: '14.2857%', minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, gap: 2 },
  placeholder: { borderRadius: 4 },
  legendSwatch: { width: 8, height: 8, borderRadius: 2 },
});

export default function RoutineCalendar({ routine, rule }: { routine: RoutineSummary; rule?: RoutineRule }) {
  const { colors } = useTheme();
  const [month, setMonth] = useState(() => routineToday(routine.rule.timeZone).slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; data?: RoutineCalendarData; error?: string } | null>(null);
  const [reload, setReload] = useState(0);
  const query = JSON.stringify({ month, ...(rule ? { rule } : {}) });
  const requestKey = JSON.stringify([routine.id, query, reload]);
  useEffect(() => {
    const controller = new AbortController();
    api<RoutineCalendarData>(`/api/routines/${routine.id}/preview`, 'POST', JSON.parse(query), controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ key: requestKey, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message }); });
    return () => controller.abort();
  }, [routine.id, query, requestKey]);
  function changeMonth(next: string | null) {
    if (!next) return;
    setMonth(next);
    setSelected(null);
    setResult(null);
  }
  const calendar = calendarMonth(month);
  const cells = [...calendar.cells, ...Array<null>(42 - calendar.cells.length).fill(null)];
  const current = result?.key === requestKey ? result : null;
  const { data, error } = current ?? {};
  const loading = !data && !error;
  const stats = data ? calendarStats(data.occurrences, data.today, routine.rule.timeZone) : null;
  const selectedRows = data?.occurrences.filter(row => occurrenceDate(row, routine.rule.timeZone) === selected) ?? [];
  return <View style={{ gap: 12 }}>
    <View style={s.between}><IconButton icon={ChevronLeft} label="Previous month" disabled={!calendar.previous} onPress={() => changeMonth(calendar.previous)} />
      <Txt mono accessibilityLiveRegion="polite">{new Date(month + '-01T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Txt>
      <IconButton icon={ChevronRight} label="Next month" disabled={!calendar.next} onPress={() => changeMonth(calendar.next)} /></View>
    {error && <ErrorMessage message={error} retry={() => setReload(v => v + 1)} />}
    {!error && <>
      <View {...calendarSwipe(calendar.previous, calendar.next, changeMonth)} accessibilityRole={loading ? 'progressbar' : undefined} accessibilityLabel={loading ? 'Loading calendar' : undefined}
        accessibilityState={{ busy: loading }} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {weekdays.map(day => <View key={day} style={{ width: '14.2857%', alignItems: 'center', paddingVertical: 8 }}><Txt muted size={12}>{day}</Txt></View>)}
        {cells.map((date, i) => {
          if (!data || !date) return <View key={i} style={[styles.cell, { borderColor: loading ? 'transparent' : colors.border }]}>
            {loading && <View style={[styles.placeholder, { width: '82%', height: 36, backgroundColor: colors.muted }]} />}
          </View>;
          const rows = data.occurrences.filter(row => occurrenceDate(row, routine.rule.timeZone) === date);
          return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`${date}, ${rows.length} occurrences`}
            accessibilityState={{ selected: selected === date }} onPress={() => setSelected(date)} style={[styles.cell, { borderColor: selected === date ? colors.accent : colors.border, backgroundColor: date === data.today ? colors.muted : 'transparent' }]}>
            <Txt mono size={12}>{Number(date.slice(-2))}</Txt>
            <View style={{ height: 4, flexDirection: 'row', gap: 2 }}>{rows.slice(0, 3).map((row, index) => <View key={index} style={{ height: 4, width: 4, borderRadius: 2, backgroundColor: row.status === 'completed' ? colors.success : ['missed', 'overdue', 'skipped'].includes(row.status) ? colors.destructive : colors.secondary }} />)}</View>
          </Pressable>;
        })}
      </View>
      <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>
        {[
          { label: 'Completed', color: colors.success },
          { label: 'Missed / late', color: colors.destructive },
          { label: 'Scheduled', color: colors.secondary },
        ].map(({ label, color }, index) => <View key={label} style={[s.row, { gap: 5 }, index > 0 && { borderLeftWidth: 1, borderColor: colors.border, paddingLeft: 8 }]}>
          <View style={[styles.legendSwatch, { backgroundColor: color }]} />
          <Txt muted size={12}>{label}</Txt>
        </View>)}
      </View>
      <Panel style={{ padding: 12, gap: 8 }}><Txt bold>Monthly activity</Txt>
        {stats ? <>
          <Txt mono size={12}>{stats.completed} completed · {stats.missed} missed · {stats.upcoming} upcoming</Txt>
          <Txt muted>Completion rate: {stats.completionRate === null ? '—' : stats.completionRate + '%'}</Txt>
        </> : <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 8 }}>
          <View style={[styles.placeholder, { height: 17.4, width: '75%', backgroundColor: colors.muted }]} />
          <View style={[styles.placeholder, { height: 20.3, width: '45%', backgroundColor: colors.muted }]} />
        </View>}
      </Panel>
      {selected && data && <Panel style={{ padding: 12, gap: 8 }}><Txt mono>{selected}</Txt>
        {selectedRows.length === 0 ? <Txt muted>Rest day</Txt> : selectedRows.map(row => <Txt key={row.date + row.time} muted>{occurrenceTime(row, routine.rule.timeZone)} · {row.status}</Txt>)}
      </Panel>}
    </>}
  </View>;
}
