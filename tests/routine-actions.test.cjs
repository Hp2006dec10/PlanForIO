/* eslint-disable @typescript-eslint/no-require-imports -- Exercise server actions with an isolated in-memory database boundary. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { firstRoutineDate, lastRoutineDate, occurrenceDate, routineRuleSchema, routineToday, shiftDate } = require('../lib/routineSchedule.ts');
const today = routineToday('UTC');
let saved;
const db = {
  $transaction: operation => operation(db),
  $queryRaw: (_strings, id, userId) => userId === 'owner' && id === saved.id ? [{ id }] : [],
  routine: {
    findFirst: async ({ where }) => where.list.userId === 'owner' && where.id === saved.id ? saved : null,
    findUniqueOrThrow: async () => saved,
    findMany: async ({ where }) => where.list.userId === 'owner' ? [saved] : [],
    update: async ({ data }) => { saved = { ...saved, name: data.name, notes: data.notes, version: saved.version + 1 }; },
    delete: async ({ where }) => { assert.equal(where.id, saved.id); saved = null; },
  },
  routineSchedule: {
    upsert: async ({ create }) => { saved.schedules.push(create); },
  },
  routineOutcome: {
    upsert: async ({ create, update }) => {
      const existing = saved.outcomes.find(row => row.date === create.date && row.time === create.time);
      if (existing) Object.assign(existing, update); else saved.outcomes.push(create);
    },
    deleteMany: async ({ where }) => { saved.outcomes = saved.outcomes.filter(row => row.date !== where.date || row.time !== where.time); },
  },
  routineOccurrenceOverride: {
    findMany: async () => saved.overrides,
    upsert: async ({ create, update }) => {
      const existing = saved.overrides.find(row => row.date === create.date && row.time === create.time);
      if (existing) Object.assign(existing, update); else saved.overrides.push(create);
    },
  },
};
const load = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('routines.ts')) {
    if (request === 'server-only') return {};
    if (request === './db') return { prisma: db };
  }
  return load.call(this, request, parent, isMain);
};
const { recordRoutineOutcome, rescheduleRoutineOccurrence, getRoutineView, editRoutine, getRoutineCalendar, deleteRoutine, getRoutineReminders } = require('../lib/routines.ts');
Module._load = load;

function setup(overrides = {}) {
  const rule = routineRuleSchema.parse({ startDate: shiftDate(today, -3), endDate: lastRoutineDate, timeZone: 'UTC',
    frequency: 'daily', interval: 1, slots: [{ day: 0, times: [''] }], ...overrides });
  saved = { id: 'test', name: 'Test routine', notes: null, version: 1, timeZone: 'UTC',
    schedules: [{ ...rule, effectiveFrom: firstRoutineDate }], outcomes: [], overrides: [] };
  return rule;
}
const action = (date, status) => ({ date, status, time: '' });

test('routine reminders omit past, completed, and untimed occurrences', async () => {
  setup({ slots: [{ day: 0, times: ['08:00', '18:00'] }] });
  saved.outcomes = [{ date: today, time: '18:00', status: 'completed', completedOn: today }];
  const now = new Date(today + 'T12:00:00Z');
  const reminders = await getRoutineReminders('owner', now, 2);
  assert.deepEqual(reminders.slice(0, 2).map(({ at }) => at), [
    shiftDate(today, 1) + 'T08:00:00.000Z', shiftDate(today, 1) + 'T18:00:00.000Z',
  ]);
  assert.deepEqual(await getRoutineReminders('stranger', now, 2), []);
  setup();
  assert.deepEqual(await getRoutineReminders('owner', now, 2), []);
});

test('flexible routines only remind for their next actual occurrence', async () => {
  const now = new Date(today + 'T12:00:00Z');
  setup({ startDate: today, slots: [{ day: 0, times: ['18:00'] }], skipBehavior: 'postpone', interval: 2 });
  assert.deepEqual((await getRoutineReminders('owner', now, 5)).map(({ at }) => at), [today + 'T18:00:00.000Z']);
  const tomorrow = shiftDate(today, 1);
  assert.deepEqual(await getRoutineReminders('owner', new Date(tomorrow + 'T12:00:00Z'), 5), []);
  saved.outcomes = [{ date: today, time: '18:00', status: 'skipped', completedOn: today }];
  assert.deepEqual((await getRoutineReminders('owner', new Date(tomorrow + 'T12:00:00Z'), 5)).map(({ at }) => at),
    [tomorrow + 'T18:00:00.000Z']);
});

test('one iteration can move repeatedly without changing its status or repeat rule', async () => {
  setup({ slots: [{ day: 0, times: ['18:00'] }] });
  const original = { date: today, time: '18:00' };
  const tomorrow = shiftDate(today, 1);
  await assert.rejects(rescheduleRoutineOccurrence('stranger', 'test', { ...original, targetAt: tomorrow + 'T09:00:00Z' }), /not found/);
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: tomorrow + 'T09:00:00Z' });
  assert.equal((await getRoutineView('owner', 'today')).occurrences.some(row => row.date === today && row.time === '18:00'), false);
  let moved = (await getRoutineView('owner', 'upcoming', undefined, 3)).occurrences.find(row => row.date === today && row.time === '18:00');
  assert.equal(moved.rescheduledAt, tomorrow + 'T09:00:00.000Z');
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: shiftDate(today, 2) + 'T10:00:00Z' });
  assert.equal(saved.overrides.length, 1);
  moved = (await getRoutineView('owner', 'upcoming', undefined, 3)).occurrences.find(row => row.date === today && row.time === '18:00');
  assert.equal(moved.rescheduledAt, shiftDate(today, 2) + 'T10:00:00.000Z');
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: today + 'T18:00:00Z' });
  await recordRoutineOutcome('owner', 'test', { ...original, status: 'completed' });
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: shiftDate(today, 2) + 'T10:00:00Z' });
  moved = (await getRoutineView('owner', 'upcoming', undefined, 3)).occurrences.find(row => row.date === today && row.time === '18:00');
  assert.equal(moved.status, 'completed');
  assert.equal((await getRoutineReminders('owner', new Date(today + 'T12:00:00Z'), 3)).some(row => row.id === 'test/' + today + '/18:00'), false);
  assert.equal(saved.schedules.length, 1);
});

test('missed historical iterations can be moved more than once', async () => {
  setup({ slots: [{ day: 0, times: ['18:00'] }] });
  const original = { date: shiftDate(today, -2), time: '18:00' };
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: shiftDate(today, -1) + 'T10:00:00Z' });
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: today + 'T10:00:00Z' });
  const moved = (await getRoutineView('owner', 'today')).occurrences.find(row => row.date === original.date && row.time === original.time);
  assert.equal(moved.status, 'pending');
  assert.equal(moved.rescheduledAt, today + 'T10:00:00.000Z');
});

test('a recorded missed iteration becomes pending when moved forward', async () => {
  setup({ slots: [{ day: 0, times: ['18:00'] }] });
  const original = { date: shiftDate(today, -1), time: '18:00' };
  saved.outcomes.push({ ...original, status: 'skipped', completedOn: original.date });
  await rescheduleRoutineOccurrence('owner', 'test', { ...original, targetAt: shiftDate(today, 1) + 'T10:00:00Z' });
  assert.equal(saved.outcomes.length, 0);
  const moved = (await getRoutineView('owner', 'upcoming')).occurrences.find(row => row.date === original.date && row.time === original.time);
  assert.equal(moved.status, 'pending');
});

test('iteration date and time are interpreted in the routine time zone', async () => {
  setup({ slots: [{ day: 0, times: ['18:00'] }] });
  saved.timeZone = 'Asia/Kolkata';
  const date = shiftDate(today, 1);
  await rescheduleRoutineOccurrence('owner', 'test', { date, time: '18:00', targetDate: date, targetTime: '18:30' });
  assert.equal(saved.overrides[0].targetAt.toISOString(), date + 'T13:00:00.000Z');
});

test('upcoming pagination continues past iterations moved out of its first page', async () => {
  setup({ slots: [{ day: 0, times: ['18:00'] }] });
  for (let day = 1; day <= 4; day++) {
    await rescheduleRoutineOccurrence('owner', 'test', { date: shiftDate(today, day), time: '18:00',
      targetDate: shiftDate(today, day + 100), targetTime: '09:00' });
  }
  const page = await getRoutineView('owner', 'upcoming', undefined, 3);
  assert.deepEqual([...new Set(page.occurrences.map(row => occurrenceDate(row, 'UTC')))],
    [5, 6, 7].map(day => shiftDate(today, day)));
  assert.equal(page.nextCursor, shiftDate(today, 8));
});

test('routine deletion checks ownership before removing the routine', async () => {
  setup();
  await assert.rejects(deleteRoutine('stranger', 'test'), /not found/);
  assert.equal(saved.id, 'test');
  await deleteRoutine('owner', 'test');
  assert.equal(saved, null);
});

test('outcome mutations reject another owner and future occurrences', async () => {
  setup();
  await assert.rejects(recordRoutineOutcome('stranger', 'test', action(today, 'completed')), /not found/);
  await assert.rejects(recordRoutineOutcome('owner', 'test', action(shiftDate(today, 1), 'completed')), /on or after/);
  assert.equal(saved.outcomes.length, 0);
});

test('legacy future skips can still be undone', async () => {
  setup();
  const date = shiftDate(today, 1);
  saved.outcomes = [{ date, time: '', status: 'skipped', completedOn: null }];
  await recordRoutineOutcome('owner', 'test', action(date, 'pending'));
  assert.equal(saved.outcomes.length, 0);
});

test('postponement is idempotent and preserves the completion target', async () => {
  setup({ skipBehavior: 'postpone', totalOccurrences: 10 });
  const due = saved.schedules[0].startDate;
  await recordRoutineOutcome('owner', 'test', action(due, 'skipped'));
  await recordRoutineOutcome('owner', 'test', action(due, 'skipped'));
  const result = await getRoutineView('owner', 'schedules');
  assert.equal(saved.outcomes.length, 1);
  assert.equal(result.routines[0].completedCount, 0);
  assert.equal(result.routines[0].nextDate, shiftDate(today, 1));
});

test('late completion saves the actual date and moves the next watering', async () => {
  setup({ skipBehavior: 'postpone', interval: 3 });
  await recordRoutineOutcome('owner', 'test', action(saved.schedules[0].startDate, 'completed'));
  assert.equal(saved.outcomes[0].completedOn, today);
  const result = await getRoutineView('owner', 'schedules');
  assert.equal(result.routines[0].nextDate, shiftDate(today, 3));
});

test('skipping overdue occurrences preserves the missed behavior', async () => {
  setup({ skipBehavior: 'overdue', frequency: 'monthly' });
  const due = saved.schedules[0].startDate;
  await recordRoutineOutcome('owner', 'test', action(due, 'skipped'));
  assert.equal((await getRoutineView('owner', 'today')).occurrences[0].status, 'overdue');
  await recordRoutineOutcome('owner', 'test', action(due, 'completed'));
  assert.equal((await getRoutineView('owner', 'today')).occurrences.length, 0);
});

test('a finite routine ends after its final completion and undo reopens it', async () => {
  setup({ skipBehavior: 'postpone', totalOccurrences: 1 });
  const due = saved.schedules[0].startDate;
  await recordRoutineOutcome('owner', 'test', action(due, 'completed'));
  assert.equal((await getRoutineView('owner', 'schedules')).routines[0].nextDate, null);
  await recordRoutineOutcome('owner', 'test', action(due, 'pending'));
  assert.equal((await getRoutineView('owner', 'schedules')).routines[0].nextDate, due);
});

test('undo refuses to invalidate later flexible outcomes', async () => {
  setup({ skipBehavior: 'postpone' });
  const first = saved.schedules[0].startDate;
  saved.outcomes = [first, shiftDate(first, 1)].map(date => ({ date, time: '', status: 'completed', completedOn: date }));
  await assert.rejects(recordRoutineOutcome('owner', 'test', action(first, 'pending')), /Undo later/);
  assert.equal(saved.outcomes.length, 2);
});

test('schedule edits preserve previous revisions and enforce optimistic version checks', async () => {
  const rule = setup();
  const details = { name: 'Updated', notes: null, rule: { ...rule, frequency: 'monthly', skipBehavior: 'overdue' } };
  await assert.rejects(editRoutine('owner', 'test', 9, details), /another session/);
  await editRoutine('owner', 'test', 1, details);
  assert.equal(saved.schedules.length, 2);
  assert.equal(saved.schedules[0].skipBehavior, 'missed');
  assert.equal(saved.schedules[1].effectiveFrom, shiftDate(today, 1));
  assert.equal(saved.version, 2);
});

test('overdue pagination moves forward without repeating occurrences', async () => {
  setup({ skipBehavior: 'overdue', startDate: shiftDate(today, -30) });
  const first = await getRoutineView('owner', 'today');
  const second = await getRoutineView('owner', 'today', first.nextCursor);
  assert.equal(first.occurrences.length, 14);
  assert.equal(second.occurrences.length, 14);
  assert(second.occurrences[0].date > first.occurrences.at(-1).date);
});

test('calendar loads a full month rather than a history page and enforces ownership', async () => {
  setup({ startDate: today.slice(0, 7) + '-01' });
  await assert.rejects(getRoutineCalendar('stranger', 'test', today.slice(0, 7)), /not found/);
  const result = await getRoutineCalendar('owner', 'test', today.slice(0, 7));
  assert(result.occurrences.length >= 28);
  assert.equal(result.today, today);
  assert(result.occurrences.every(row => row.date.startsWith(today.slice(0, 7))));
});

test('draft calendar previews preserve recorded history without saving changes', async () => {
  const rule = setup({ startDate: today.slice(0, 7) + '-01' });
  saved.outcomes = [{ date: today, time: '', status: 'completed', completedOn: today }];
  const preview = await getRoutineCalendar('owner', 'test', today.slice(0, 7), { ...rule, interval: 3 });
  assert.equal(preview.occurrences.find(row => row.date === today).status, 'completed');
  assert.equal(saved.schedules.length, 1);
  assert.equal(saved.version, 1);
  await assert.rejects(getRoutineCalendar('owner', 'test', today.slice(0, 7), { ...rule, timeZone: 'Asia/Kolkata' }), /time zone/);
});
