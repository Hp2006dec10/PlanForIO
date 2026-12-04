'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import EditorDialog from '@/app/components/EditorDialog';
import { FilterSelect } from '@/app/components/ListFilters';
import {
  firstRoutineDate, lastRoutineDate, routineDetailsSchema, routineRuleSchema,
  routineToday, weekdayIndex, weekdays,
  type RoutineDetails, type RoutineRule, type RoutineSummary,
} from '@/lib/routineSchedule';
import RoutineCalendar from './RoutineCalendar';

const frequencyOptions = [{ value: 'daily', label: 'Days' }, { value: 'weekly', label: 'Weeks' }, { value: 'monthly', label: 'Months' }];
const buttonState = (active: boolean) => active ? 'border-accent bg-accent/10 text-foreground' : 'text-muted-foreground';

export default function RoutineEditor({ routine, saving, error, onSave, onClose }: {
  routine: RoutineSummary | null;
  saving: boolean;
  error: string;
  onSave: (details: RoutineDetails) => Promise<void>;
  onClose: () => void;
}) {
  const [localZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [rule, setRule] = useState<RoutineRule>(() => routine?.rule ?? {
    timeZone: localZone, startDate: routineToday(localZone), endDate: lastRoutineDate, frequency: 'daily',
    interval: 1, slots: [{ day: 0, times: [''] }], skipBehavior: 'missed', totalOccurrences: null,
  });
  const [ending, setEnding] = useState(() => routine?.rule.totalOccurrences ? 'count' : routine && routine.rule.endDate !== lastRoutineDate ? 'date' : 'never');
  const [name, setName] = useState(routine?.name ?? '');
  const [notes, setNotes] = useState(routine?.notes ?? '');
  const [localError, setLocalError] = useState('');
  const [selectedDay, setSelectedDay] = useState<number>();
  const day = rule.slots.find(slot => slot.day === selectedDay) ?? rule.slots[0];
  const zones = [...new Set(['UTC', localZone, rule.timeZone, ...Intl.supportedValuesOf('timeZone')])];
  const parsedRule = routineRuleSchema.safeParse(rule);

  function setField<K extends keyof RoutineRule>(field: K, value: RoutineRule[K]) {
    setLocalError('');
    setRule(previous => ({ ...previous, [field]: value }));
  }

  function changeFrequency(frequency: RoutineRule['frequency']) {
    const index = frequency !== 'weekly' ? 0 : (rule.startDate ? weekdayIndex(rule.startDate) : 0);
    setSelectedDay(index);
    setLocalError('');
    setRule(previous => ({
      ...previous, frequency, interval: Math.min(previous.interval, frequency === 'daily' ? 365 : 52),
      slots: [{ day: index, times: day?.times ?? [''] }],
      skipBehavior: frequency !== 'daily' && previous.skipBehavior === 'postpone' ? 'missed' : previous.skipBehavior,
    }));
  }

  function toggleDay(index: number) {
    if (rule.slots.some(slot => slot.day === index)) {
      setField('slots', rule.slots.filter(slot => slot.day !== index));
    } else {
      setSelectedDay(index);
      setField('slots', [...rule.slots, { day: index, times: [''] }].sort((a, b) => a.day - b.day));
    }
  }

  function setTimes(times: string[]) {
    setField('slots', rule.slots.map(slot => slot.day === day?.day ? { ...slot, times } : slot));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const result = routineDetailsSchema.safeParse({ name, notes: notes.trim() || null, rule });
    if (!result.success) {
      setLocalError(result.error.issues[0].message);
      return;
    }
    setLocalError('');
    await onSave(result.data);
  }

  return (
    <EditorDialog open onClose={onClose} title={routine ? 'Edit routine' : 'Add routine'} error={localError || error}
      saving={saving} submitLabel={routine ? 'Save changes' : 'Add routine'} onSubmit={submit}>
      <div>
        <label htmlFor="routine-name" className="field-label">Routine name</label>
        <input id="routine-name" className="field-control" data-initial-focus required maxLength={100} value={name}
          onChange={event => { setName(event.target.value); setLocalError(''); }} placeholder="e.g. Evening walk" />
      </div>
      <div>
        <label htmlFor="routine-notes" className="field-label">Notes <span className="font-normal text-muted-foreground">(optional)</span></label>
        <textarea id="routine-notes" className="field-control resize-y py-2" rows={2} maxLength={1000}
          value={notes} onChange={event => setNotes(event.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="routine-start" className="field-label">Start date</label>
          <input id="routine-start" className="field-control min-w-0 font-mono" type="date" required min={firstRoutineDate}
            max={lastRoutineDate} value={rule.startDate} onChange={event => setField('startDate', event.target.value)} />
        </div>
        <div className="min-w-0">
          <label htmlFor="routine-ending" className="field-label">Ends</label>
          <select id="routine-ending" className="field-control" value={ending} onChange={event => {
            const value = event.target.value;
            setEnding(value);
            setRule(previous => ({ ...previous, endDate: value === 'date' ? (previous.endDate === lastRoutineDate ? previous.startDate : previous.endDate) : lastRoutineDate,
              totalOccurrences: value === 'count' ? previous.totalOccurrences ?? 10 : null }));
          }}>
            <option value="never">Never</option><option value="date">On a date</option><option value="count">After completions</option>
          </select>
        </div>
      </div>
      {ending === 'date' && <div>
        <label htmlFor="routine-end" className="field-label">End date</label>
        <input id="routine-end" className="field-control font-mono" type="date" required min={rule.startDate || firstRoutineDate}
          max={lastRoutineDate} value={rule.endDate} onChange={event => setField('endDate', event.target.value)} />
      </div>}
      {ending === 'count' && <div>
        <label htmlFor="routine-total" className="field-label">Total completions</label>
        <input id="routine-total" className="field-control font-mono" type="number" required min={1} max={10000}
          value={rule.totalOccurrences ?? ''} onChange={event => setField('totalOccurrences', Number(event.target.value))} />
        <p className="mt-1 text-xs text-muted-foreground">Only completed occurrences count. Misses and postponements do not.</p>
      </div>}
      <div>
        <label htmlFor="routine-zone" className="field-label">Time zone</label>
        {routine ? (
          <p id="routine-zone" className="text-sm text-muted-foreground">{rule.timeZone}</p>
        ) : (
          <select id="routine-zone" className="field-control" value={rule.timeZone} onChange={event => setField('timeZone', event.target.value)}>
            {zones.map(zone => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}
          </select>
        )}
      </div>
      <div>
        <label htmlFor="routine-interval" className="field-label">Repeat every</label>
        <div className="flex gap-2">
          <input id="routine-interval" className="field-control min-w-0 flex-1 font-mono" type="number" required min={1}
            max={rule.frequency === 'daily' ? 365 : 52} value={rule.interval || ''} onChange={event => setField('interval', Number(event.target.value))} />
          <FilterSelect label="Repeat unit" value={rule.frequency} onChange={value => changeFrequency(value as RoutineRule['frequency'])}
            options={frequencyOptions} />
        </div>
      </div>
      {rule.frequency === 'monthly' && <p className="text-xs text-muted-foreground">Repeats on the start date’s day of the month. Shorter months use their last day.</p>}
      <div>
        <label htmlFor="routine-skip" className="field-label">When an occurrence is skipped</label>
        <select id="routine-skip" className="field-control" value={rule.skipBehavior} onChange={event => {
          const skipBehavior = event.target.value as RoutineRule['skipBehavior'];
          setRule(previous => ({ ...previous, skipBehavior,
            ...(skipBehavior === 'postpone' ? { frequency: 'daily' as const, slots: [{ day: 0, times: [day?.times[0] ?? ''] }] } : {}) }));
        }}>
          <option value="missed">Mark missed · keep the schedule</option>
          <option value="postpone">Postpone · move the next date</option>
          <option value="overdue">Keep overdue · until completed</option>
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{rule.skipBehavior === 'postpone'
          ? 'Driving: move today’s lesson to tomorrow.'
          : rule.skipBehavior === 'overdue' ? 'Rent: stays overdue until you mark it paid.'
            : 'Gym: miss today; tomorrow stays scheduled.'}</p>
      </div>
      {rule.frequency === 'weekly' && (
        <fieldset>
          <legend className="field-label">Repeat on</legend>
          <div className="flex flex-wrap gap-1">
            {weekdays.map((label, index) => {
              const active = rule.slots.some(slot => slot.day === index);
              return (
                <button key={label} type="button" aria-pressed={active} onClick={() => toggleDay(index)}
                  className={'button-secondary min-h-9 px-2 ' + buttonState(active)}>{label}</button>
              );
            })}
          </div>
          {!day && <p className="mt-2 text-sm text-muted-foreground">Choose at least one day.</p>}
        </fieldset>
      )}
      {day && (
        <fieldset className="space-y-2">
          <legend className="field-label">Occurrence times</legend>
          {rule.frequency === 'weekly' && rule.slots.length > 1 && (
            <FilterSelect label="Day to edit times for" value={String(day.day)} onChange={value => setSelectedDay(Number(value))}
              options={rule.slots.map(slot => ({ value: String(slot.day), label: weekdays[slot.day] }))} />
          )}
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={day.times[0] === ''} onChange={event => setTimes([event.target.checked ? '' : '09:00'])} />
            All day
          </label>
          {day.times[0] !== '' && (
            <div className="flex flex-col gap-2">
              {day.times.map((time, index) => (
                <div key={index} className="flex gap-2">
                  <input type="time" aria-label={'Occurrence time ' + (index + 1)} required value={time}
                    className="field-control min-w-0 flex-1 font-mono"
                    onChange={event => {
                      const value = event.target.value;
                      if (!value) return;
                      setTimes(day.times.map((current, position) => position === index ? value : current));
                    }} />
                  {day.times.length > 1 && (
                    <button type="button" aria-label={'Remove occurrence time ' + (index + 1)} className="icon-button border border-border"
                      onClick={() => setTimes(day.times.filter((_, position) => position !== index))}><X aria-hidden="true" className="size-4" /></button>
                  )}
                </div>
              ))}
              {day.times.length < 12 && rule.skipBehavior !== 'postpone' && (
                <button type="button" className="button-secondary self-start"
                  onClick={() => {
                    const time = ['18:00', '12:00', '09:00', '15:00', '07:00', '20:00', '10:00', '13:00', '16:00', '08:00', '11:00', '17:00'].find(time => !day.times.includes(time));
                    if (time) setTimes([...day.times, time]);
                  }}>
                  <Plus aria-hidden="true" className="size-4" /> Add time
                </button>
              )}
            </div>
          )}
        </fieldset>
      )}
      <section aria-label="Schedule preview" className="space-y-2 border-t border-border pt-3">
        <h3 className="text-sm font-medium">Schedule preview</h3>
        {rule.skipBehavior === 'postpone' && <p className="text-xs text-muted-foreground">Estimated dates. Completing late or postponing moves later dates.</p>}
        {ending === 'count' && <p className="text-xs text-muted-foreground">Stops after {rule.totalOccurrences} completions{routine ? ` (${routine.completedCount} already completed)` : ''}.</p>}
        {routine && <p className="text-xs text-muted-foreground">Schedule changes take effect tomorrow in {rule.timeZone}.</p>}
        {parsedRule.success ? <RoutineCalendar routineId={routine?.id} rule={parsedRule.data} timeZone={rule.timeZone} />
          : <p className="text-xs text-muted-foreground">Choose a valid date range and repeat schedule to see the calendar.</p>}
      </section>
    </EditorDialog>
  );
}
