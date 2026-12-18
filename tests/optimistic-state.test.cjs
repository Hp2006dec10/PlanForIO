/* eslint-disable @typescript-eslint/no-require-imports -- Exercise state transitions with an isolated hook boundary. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (loaded, filename) => loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

function resource(initial) {
  const slots = [];
  let index = 0;
  const react = {
    useState: value => {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = value;
      return [slots[slot], update => { slots[slot] = typeof update === 'function' ? update(slots[slot]) : update; }];
    },
    useRef: value => {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = { current: value };
      return slots[slot];
    },
    useCallback: callback => {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = callback;
      return slots[slot];
    },
  };
  const filename = path.resolve(__dirname, '../lib/useOptimisticResource.ts');
  const loaded = new Module(filename, module);
  loaded.require = name => name === 'react' ? react : require(name);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return () => { index = 0; return loaded.exports.useOptimisticResource(initial); };
}

test('pending edits are immediate, server values reconcile, and failed edits roll back independently', () => {
  const render = resource({ first: 'old', second: 'old' });
  const original = render();
  const first = original.mutate(value => ({ ...value, first: 'local' }));
  const second = render().mutate(value => ({ ...value, second: 'local' }));
  assert.deepEqual(render().data, { first: 'local', second: 'local' });
  first.rollback();
  assert.deepEqual(render().data, { first: 'old', second: 'local' });
  second.commit(value => ({ ...value, second: 'server-normalized' }));
  assert.deepEqual(render().data, { first: 'old', second: 'server-normalized' });
});

test('old reads and reads during pending writes cannot overwrite a local change', () => {
  const render = resource('original');
  const oldRead = render().capture();
  const edit = render().mutate(() => 'local');
  const duringWrite = render().capture();
  assert.equal(oldRead(), false);
  assert.equal(duringWrite(), false);
  edit.commit();
  assert.equal(oldRead(), false);
  assert.equal(duringWrite(), false);
  assert.equal(render().data, 'local');
  const freshRead = render().capture();
  assert.equal(freshRead(), true);
  render().setData('authoritative');
  assert.equal(render().data, 'authoritative');
});

const { applyRoutineAction, applyRoutineReschedule } = require('../lib/routineState.ts');
const { routineToday, shiftDate } = require('../lib/routineSchedule.ts');
const today = routineToday('UTC');
const row = { routineId: 'walk', date: today, time: '18:00', status: 'pending', recorded: false, canUndo: false, skipBehavior: 'missed' };
const data = { routines: [{ id: 'walk', completedCount: 0, rule: { skipBehavior: 'missed', timeZone: 'UTC' } }], occurrences: [row] };

test('local routine completion, undo and skip respect counts and skip rules', () => {
  const completed = applyRoutineAction(data, row, 'completed');
  assert.equal(completed.occurrences[0].status, 'completed');
  assert.equal(completed.routines[0].completedCount, 1);
  assert.equal(applyRoutineAction(completed, row, 'completed').routines[0].completedCount, 1);
  assert.equal(applyRoutineAction(completed, row, 'pending').routines[0].completedCount, 0);
  const overdue = { ...data, routines: [{ ...data.routines[0], rule: { skipBehavior: 'overdue', timeZone: 'UTC' } }] };
  assert.deepEqual(applyRoutineAction(overdue, row, 'skipped'), overdue);
  const flexible = { ...data, routines: [{ ...data.routines[0], rule: { skipBehavior: 'postpone', timeZone: 'UTC' } }] };
  assert.equal(applyRoutineAction(flexible, row, 'skipped').occurrences[0].status, 'postponed');
});

test('rescheduling makes unrecorded future occurrences pending and preserves completed outcomes', () => {
  const past = { ...row, date: shiftDate(today, -1), status: 'missed' };
  const at = today + 'T19:00:00Z';
  const changed = applyRoutineReschedule({ ...data, occurrences: [past] }, past, at);
  assert.equal(changed.occurrences[0].status, 'pending');
  assert.equal(changed.occurrences[0].rescheduledAt, at);
  const completed = applyRoutineAction(changed, past, 'completed');
  assert.equal(applyRoutineAction(completed, past, 'pending').occurrences[0].status, 'pending');
  assert.equal(applyRoutineReschedule(completed, past, at).occurrences[0].status, 'completed');
});
