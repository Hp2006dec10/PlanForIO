/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS loads the TypeScript helpers through the installed compiler. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const ts = require('typescript');

// Use the installed compiler so these pure TypeScript helpers need no test dependency.
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { routineRuleSchema, scheduledDays, routineToday, formatRoutineDelay, firstRoutineDate, lastRoutineDate } = require('../lib/routineSchedule.ts');
const { routineOccurrences } = require('../lib/routineOccurrences.ts');
const { calendarMonth, calendarStats } = require('../lib/routineCalendar.ts');
const { planReminderChanges, reminderIdentifier, routineReminderClock } = require('../lib/reminderSchedule.ts');

const rule = overrides => routineRuleSchema.parse({
  startDate: '2026-12-01', endDate: lastRoutineDate, timeZone: 'Asia/Kolkata', frequency: 'daily',
  interval: 1, slots: [{ day: 0, times: [''] }], ...overrides,
});
const revisions = value => [{ effectiveFrom: firstRoutineDate, rule: value }];
const outcome = (date, status = 'completed', completedOn = date, time = '') => ({ date, status, completedOn, time });
const rows = (value, outcomes = [], from = '2026-12-01', through = '2026-12-20', today = '2026-12-04', limit = 15, reverse = false) =>
  routineOccurrences('routine', revisions(value), outcomes, from, through, today, limit, reverse);

test('routine reminders use the schedule timezone through daylight saving changes', () => {
  const ny = routineReminderClock('America/New_York');
  assert.equal(ny('2026-03-08', '02:30').toISOString(), '2026-03-08T07:30:00.000Z');
  assert.equal(ny('2026-11-01', '01:30').toISOString(), '2026-11-01T05:30:00.000Z');
  assert.equal(routineReminderClock('Asia/Kolkata')('2026-12-07', '00:15').toISOString(), '2026-12-06T18:45:00.000Z');
});

test('rescheduled routine rows use the destination day and 12-hour time', () => {
  assert.deepEqual(formatRoutineDelay('2026-12-10T18:30:00Z', 'Asia/Kolkata'), { date: '2026-12-11', time: '12:00 AM' });
  assert.deepEqual(formatRoutineDelay('2026-12-10T18:30:00Z', 'America/New_York'), { date: '2026-12-10', time: '1:30 PM' });
});

test('the device queue keeps matching alerts and cancels stale, duplicate, and signed-out alerts', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  const task = { id: 'task', name: 'Project', kind: 'task', at: '2026-12-08T09:00:00Z' };
  const date = { id: 'date', name: 'Birthday', kind: 'special', at: '2026-12-09T08:00:00Z' };
  const desired = { userId: 'owner', reminders: [task, date] };
  const confirmed = planReminderChanges(desired, [], now);
  const [taskKey, dateKey] = confirmed.schedule.keys();
  const scheduled = [
    { identifier: 'keep', reminderKey: taskKey },
    { identifier: 'duplicate', reminderKey: taskKey },
    { identifier: 'outdated', reminderKey: dateKey },
    { identifier: 'other-feature' },
  ];
  const edited = { ...date, at: '2026-12-09T10:00:00Z' };
  const next = planReminderChanges({ ...desired, reminders: [task, edited] }, scheduled, now);
  assert.deepEqual(next.cancel, ['duplicate', 'outdated']);
  assert.deepEqual([...next.schedule.values()], [edited]);
  assert.deepEqual(planReminderChanges(null, scheduled, now).cancel, ['keep', 'duplicate', 'outdated']);
  assert.equal(planReminderChanges(desired, [], Date.parse('2026-12-10')).schedule.size, 0);
});

test('refreshing the same occurrence uses one device notification identifier', () => {
  const reminder = { id: 'routine/2026-12-07/09:00', kind: 'routine', name: 'Walk', at: '2026-12-07T03:30:00Z' };
  const id = reminderIdentifier('owner', reminder);
  assert.equal(reminderIdentifier('owner', { ...reminder }), id);
  assert.equal(reminderIdentifier('owner', { ...reminder, name: 'Morning walk' }), id);
  assert.notEqual(reminderIdentifier('owner', { ...reminder, at: '2026-12-07T03:35:00Z' }), id);
  assert.notEqual(reminderIdentifier('other-owner', reminder), id);
});

test('a refresh preserves delayed delivery and replaces a rescheduled deadline', () => {
  const before = Date.parse('2026-12-07T12:00:00Z');
  const reminder = { id: 'task', name: 'Work', kind: 'task', at: new Date(before + 60_000).toISOString() };
  const desired = { userId: 'owner', reminders: [reminder] };
  const [key] = planReminderChanges(desired, [], before).schedule.keys();
  const scheduled = [{ identifier: 'original', reminderKey: key }];
  const afterDeadline = before + 90_000;
  assert.deepEqual(planReminderChanges(desired, scheduled, afterDeadline).cancel, []);
  assert.equal(planReminderChanges(desired, [], afterDeadline).schedule.size, 0);
  const moved = { ...reminder, at: new Date(before + 180_000).toISOString() };
  const changed = planReminderChanges({ ...desired, reminders: [moved] }, scheduled, afterDeadline);
  assert.deepEqual(changed.cancel, ['original']);
  assert.deepEqual([...changed.schedule.values()], [moved]);
  assert.deepEqual(planReminderChanges({ ...desired, reminders: [] }, scheduled, afterDeadline).cancel, ['original']);
});

test('legacy rules retain fixed missed behavior', () => {
  const value = rule();
  assert.equal(value.skipBehavior, 'missed');
  assert.equal(value.totalOccurrences, null);
  assert.equal(rows(value)[0].status, 'missed');
  assert.equal(rows(value, [outcome('2026-12-01', 'skipped')])[0].status, 'missed');
});

test('gym supports six weekdays with one daily occurrence', () => {
  const value = rule({ frequency: 'weekly', slots: [0, 1, 2, 3, 4, 5].map(day => ({ day, times: [''] })) });
  const dates = scheduledDays(value, '2026-12-07', '2026-12-13', 10);
  assert.equal(dates.length, 6);
  assert.equal(dates.at(-1).date, '2026-12-12');
});

test('multiple daily occurrences have independent outcomes', () => {
  const value = rule({ slots: [{ day: 0, times: ['08:00', '12:00', '18:00'] }] });
  const result = rows(value, [outcome('2026-12-04', 'completed', '2026-12-04', '08:00')], '2026-12-04', '2026-12-04');
  assert.deepEqual(result.map(row => row.status), ['completed', 'pending', 'pending']);
});

test('monthly rent clamps short months and returns to its original day', () => {
  const value = rule({ startDate: '2028-01-31', frequency: 'monthly', skipBehavior: 'overdue' });
  const result = scheduledDays(value, '2028-01-01', '2028-04-30', 10);
  assert.deepEqual(result.map(row => row.date), ['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
  assert.deepEqual(scheduledDays(value, '2028-01-01', '2028-04-30', 10, true).map(row => row.date), result.map(row => row.date).reverse());
});

test('calendar intervals and low years work without date drift', () => {
  const value = rule({ startDate: '0001-01-31', frequency: 'monthly', interval: 2 });
  assert.deepEqual(scheduledDays(value, '0001-02-01', '0001-07-31', 10).map(row => row.date), ['0001-03-31', '0001-05-31', '0001-07-31']);
});

test('rent remains overdue while future due dates stay fixed', () => {
  const value = rule({ startDate: '2026-10-01', frequency: 'monthly', skipBehavior: 'overdue' });
  assert.deepEqual(rows(value, [], '2026-10-01', '2027-01-01').map(row => [row.date, row.status]), [
    ['2026-10-01', 'overdue'], ['2026-11-01', 'overdue'], ['2026-12-01', 'overdue'], ['2027-01-01', 'pending'],
  ]);
});

test('driving lessons postpone without consuming the target', () => {
  const value = rule({ skipBehavior: 'postpone', totalOccurrences: 10 });
  const result = rows(value, [outcome('2026-12-01', 'skipped', '2026-12-04')], '2026-12-01', '2026-12-31');
  assert.equal(result[0].status, 'postponed');
  assert.equal(result[1].date, '2026-12-05');
  assert.equal(result.filter(row => row.status === 'pending').length, 10);
});

test('a late watering moves the next interval from actual completion', () => {
  const value = rule({ skipBehavior: 'postpone', interval: 3 });
  assert.equal(rows(value, [outcome('2026-12-01', 'completed', '2026-12-04')])[1].date, '2026-12-07');
  assert.deepEqual(rows(value, [], '2026-12-01', '2026-12-04').map(row => [row.date, row.status]), [['2026-12-01', 'overdue']]);
});

test('completed finite routines stop and undo restores the outstanding occurrence', () => {
  const value = rule({ skipBehavior: 'postpone', totalOccurrences: 2 });
  const outcomes = [outcome('2026-12-01'), outcome('2026-12-02')];
  assert.equal(rows(value, outcomes).filter(row => row.status === 'pending' || row.status === 'overdue').length, 0);
  assert.equal(rows(value, outcomes.slice(0, -1))[1].date, '2026-12-02');
  assert.equal(rows(value, outcomes)[0].canUndo, false);
  assert.equal(rows(value, outcomes)[1].canUndo, true);
});

test('finite forecasts retain their target when paging forward', () => {
  for (const skipBehavior of ['missed', 'postpone']) {
    const value = rule({ totalOccurrences: 3, skipBehavior });
    assert.equal(rows(value, [], '2026-12-07', '2026-12-20').length, 0);
    assert.equal(rows(value, [], '2026-12-05', '2026-12-20').length, 2);
  }
});

test('flexible forecasts can page beyond the first fifteen days', () => {
  const value = rule({ skipBehavior: 'postpone' });
  assert.equal(rows(value, [], '2027-03-01', '2027-03-20')[0].date, '2027-03-01');
});

test('history uses the rule effective on each date', () => {
  const previous = rule({ endDate: '2026-12-31' });
  const current = rule({ interval: 2 });
  const result = routineOccurrences('routine', [...revisions(previous), { effectiveFrom: '2026-12-05', rule: current }], [],
    '2026-12-03', '2026-12-09', '2026-12-09', 20);
  assert.deepEqual(result.map(row => row.date), ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-09']);
});

test('editing a flexible routine preserves one outstanding occurrence', () => {
  const previous = rule({ skipBehavior: 'postpone', interval: 3 });
  const current = rule({ skipBehavior: 'postpone', interval: 2 });
  const changes = [...revisions(previous), { effectiveFrom: '2026-12-05', rule: current }];
  const result = routineOccurrences('routine', changes, [], '2026-12-01', '2026-12-06', '2026-12-06', 20);
  assert.deepEqual(result.filter(row => row.status === 'overdue' || row.date === '2026-12-06').map(row => row.date), ['2026-12-01']);
  const completed = routineOccurrences('routine', changes, [outcome('2026-12-01', 'completed', '2026-12-06')],
    '2026-12-01', '2026-12-15', '2026-12-06', 20);
  assert.equal(completed.filter(row => row.status === 'pending')[0].date, '2026-12-08');
});

test('validation rejects duplicate times and ambiguous flexible schedules', () => {
  assert.throws(() => rule({ slots: [{ day: 0, times: ['08:00', '08:00'] }] }));
  assert.throws(() => rule({ skipBehavior: 'postpone', frequency: 'weekly' }));
  assert.throws(() => rule({ skipBehavior: 'postpone', slots: [{ day: 0, times: ['08:00', '12:00'] }] }));
  assert.throws(() => rule({ totalOccurrences: 0 }));
  assert.throws(() => rule({ endDate: '2026-11-01' }));
});

test('today follows the routine timezone at midnight and across DST', () => {
  assert.equal(routineToday('Asia/Kolkata', new Date('2026-12-03T19:00:00Z')), '2026-12-04');
  assert.equal(routineToday('America/New_York', new Date('2026-12-04T01:00:00Z')), '2026-12-03');
  assert.equal(routineToday('America/New_York', new Date('2026-03-08T07:00:00Z')), '2026-03-08');
});

test('calendar lays out complete Monday-first weeks and leap months', () => {
  const month = calendarMonth('2028-02');
  assert.equal(month.cells.filter(Boolean).length, 29);
  assert.equal(month.cells[1], '2028-02-01');
  assert.equal(month.cells.length % 7, 0);
  assert.equal(month.previous, '2028-01');
  assert.equal(month.next, '2028-03');
  assert.equal(calendarMonth('0001-01').previous, null);
  assert.equal(calendarMonth('9998-12').next, null);
  assert.throws(() => calendarMonth('2026-13'));
  assert.throws(() => calendarMonth('0000-01'));
});

test('calendar rate excludes future and pending sessions and keeps rest days out', () => {
  const occurrences = rows(rule({ slots: [{ day: 0, times: ['08:00', '18:00'] }] }),
    [outcome('2026-12-01', 'completed', '2026-12-01', '08:00')], '2026-12-01', '2026-12-05');
  const stats = calendarStats(occurrences, '2026-12-04');
  assert.equal(stats.completed, 1);
  assert.equal(stats.missed, 5);
  assert.equal(stats.due, 2);
  assert.equal(stats.upcoming, 2);
  assert.equal(stats.completionRate, 17);
  assert.equal(calendarStats([], '2026-12-04').completionRate, null);
  assert.equal(calendarStats([...occurrences, { ...occurrences[0], date: '2026-12-10', status: 'missed' }], '2026-12-04').completionRate, 17);
});
