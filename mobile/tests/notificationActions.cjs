/* eslint-disable @typescript-eslint/no-require-imports -- Verify native actions with SQLite and a mocked device boundary. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('../../node_modules/typescript');
const db = new DatabaseSync(':memory:');
const tasks = new Map();
const updates = [];
const dismissed = [];
const scheduled = [];
const canceled = [];
const secure = new Map();
let online = false;
let account = 'owner';
let category;
const categories = new Map();
const sql = {
  execSync: sql => db.exec(sql),
  runSync: (sql, ...args) => db.prepare(sql).run(...args),
  getFirstSync: (sql, ...args) => db.prepare(sql).get(...args),
  getAllSync: (sql, ...args) => db.prepare(sql).all(...args),
};
class ApiError extends Error {}
const notifications = {
  BackgroundNotificationTaskResult: { NewData: 0, Failed: 2 },
  setNotificationCategoryAsync: async (id, actions) => { category = { id, actions }; categories.set(id, category); },
  registerTaskAsync: async () => {},
  addNotificationResponseReceivedListener: () => {},
  dismissNotificationAsync: async id => dismissed.push(id),
  getAllScheduledNotificationsAsync: async () => scheduled,
  cancelScheduledNotificationAsync: async id => { canceled.push(id); const index = scheduled.findIndex(row => row.identifier === id); if (index >= 0) scheduled.splice(index, 1); },
};
function load() {
  const filename = path.resolve(__dirname, '../src/taskNotificationActions.native.ts');
  const script = new Module(filename, module);
  script.require = name => {
    if (name === 'expo-task-manager') return { defineTask: (name, task) => tasks.set(name, task) };
    if (name === 'expo-background-task') return { registerTaskAsync: async () => {}, BackgroundTaskResult: { Success: 1, Failed: 2 } };
    if (name === 'expo-notifications') return notifications;
    if (name === 'expo-sqlite') return { openDatabaseSync: () => sql };
    if (name === 'expo-secure-store') return { getItemAsync: async key => secure.get(key) ?? null, setItemAsync: async (key, value) => secure.set(key, value) };
    if (name === 'react-native') return { Platform: { OS: 'android' } };
    if (name === 'zod') return require('../node_modules/zod');
    if (name === './api') return {
      ApiError, restoreSession: async () => 'session',
      api: async (path, method, body) => {
        if (!online) throw new Error('offline');
        if (path === '/api/auth/me') return { user: { id: account } };
        updates.push({ path, method, body });
      },
    };
    return require(name);
  };
  script._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return script.exports;
}

(async () => {
  let actions = load();
  await actions.registerTaskNotificationActions();
  assert.ok([actions.taskCategory, actions.routineCategory, actions.specialCategory].every(id => id.startsWith('planforio-')));
  assert.equal(categories.get(actions.taskCategory).actions[0].options.opensAppToForeground, false);
  assert.deepEqual(categories.get(actions.taskCategory).actions.map(action => action.options.opensAppToForeground), [false, true]);
  assert.deepEqual(categories.get(actions.routineCategory).actions.map(action => action.identifier), ['mark-complete', 'skip', 'reschedule']);
  assert.deepEqual(categories.get(actions.routineCategory).actions.map(action => action.options.opensAppToForeground), [false, false, true]);
  assert.equal(categories.get(actions.specialCategory).actions[0].buttonTitle, 'Remind later');
  assert.equal(categories.get(actions.specialCategory).actions[0].identifier, 'reschedule');
  assert.equal(categories.get(actions.specialCategory).actions[0].options.opensAppToForeground, true);
  assert.equal(categories.get(actions.taskCategory).actions[1].options.opensAppToForeground, true);
  const id = '75269866-71af-481f-b342-94bb39cefc27';
  scheduled.push({ identifier: 'task-later', content: { data: { planforioReminder: JSON.stringify(['owner', 'task', id, '2026-12-11T18:00:00Z', 'Test']) } } });
  scheduled.push({ identifier: 'other-task', content: { data: { planforioReminder: JSON.stringify(['owner', 'task', 'b49b9a6f-edb0-4f28-a802-17f4a5bb7189', '2026-12-11T18:00:00Z', 'Other']) } } });
  const response = { actionIdentifier: 'mark-complete', notification: { request: {
    identifier: 'reminder', content: { data: { planforioReminder: JSON.stringify(['owner', 'task', id, '', 'Test']) } },
  } } };
  await tasks.get('planforio-notification-action')({ data: response });
  assert.equal(db.prepare('SELECT state FROM completions').get().state, 'pending');
  assert.equal(updates.length, 0);
  assert.deepEqual(dismissed, ['reminder']);
  assert.deepEqual(canceled, ['task-later']);
  actions = load();
  online = true;
  account = 'another-account';
  await actions.retryTaskCompletions();
  assert.equal(updates.length, 0);
  account = 'owner';
  await actions.retryTaskCompletions();
  assert.deepEqual(updates, [{ path: '/api/tasks/' + id, method: 'PUT', body: { status: 'completed' } }]);
  assert.deepEqual(dismissed, ['reminder', 'reminder']);
  await tasks.get('planforio-notification-action')({ data: response });
  assert.equal(updates.length, 1);
  assert.equal(db.prepare('SELECT state FROM completions').get().state, 'done');
  const routineId = 'routine-1';
  const occurrence = routineId + '/2026-12-10/18:00';
  scheduled.push({ identifier: 'routine-later', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', occurrence, '2026-12-11T18:00:00Z', 'Walk']) } } });
  scheduled.push({ identifier: 'other-iteration', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', routineId + '/2026-12-11/18:00', '2026-12-11T18:00:00Z', 'Walk']) } } });
  secure.set('routine-delays-owner', JSON.stringify({ [occurrence]: { id: occurrence } }));
  const routineResponse = { actionIdentifier: 'skip', notification: { request: {
    identifier: 'routine-reminder', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', occurrence, '', 'Walk']) } },
  } } };
  online = false;
  await tasks.get('planforio-notification-action')({ data: routineResponse });
  assert.equal(db.prepare('SELECT state FROM routine_actions').get().state, 'pending');
  assert.ok(dismissed.includes('routine-reminder'));
  assert.deepEqual(canceled, ['task-later', 'routine-later']);
  scheduled.push({ identifier: 'routine-requeued', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', occurrence, '2026-12-11T19:00:00Z', 'Walk']) } } });
  online = true;
  await actions.retryTaskCompletions();
  assert.ok(canceled.includes('routine-requeued'));
  assert.deepEqual(updates.at(-1), { path: '/api/routines/' + routineId, method: 'PATCH', body: { date: '2026-12-10', time: '18:00', status: 'skipped' } });
  assert.equal(db.prepare('SELECT state FROM routine_actions').get().state, 'done');
  assert.deepEqual(JSON.parse(secure.get('routine-delays-owner')), {});
  await tasks.get('planforio-notification-action')({ data: routineResponse });
  assert.equal(updates.filter(item => item.path === '/api/routines/' + routineId).length, 1);
  const doneOccurrence = routineId + '/2026-12-12/18:00';
  scheduled.push({ identifier: 'routine-done-later', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', doneOccurrence, '2026-12-12T19:00:00Z', 'Walk']) } } });
  const doneResponse = { actionIdentifier: 'mark-complete', notification: { request: {
    identifier: 'routine-done', content: { data: { planforioReminder: JSON.stringify(['owner', 'routine', doneOccurrence, '', 'Walk']) } },
  } } };
  await tasks.get('planforio-notification-action')({ data: doneResponse });
  assert.ok(canceled.includes('routine-done-later'));
  assert.ok(scheduled.some(row => row.identifier === 'other-iteration'));
  assert.deepEqual(updates.at(-1), { path: '/api/routines/' + routineId, method: 'PATCH', body: { date: '2026-12-12', time: '18:00', status: 'completed' } });
  console.log('Verified background action, offline persistence across restart, account isolation, and duplicate prevention.');
  db.close();
})().catch(error => { console.error(error); process.exitCode = 1; });
