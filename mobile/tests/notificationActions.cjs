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
let lastResponse = null;
let updateHook;
const nativePending = new Map();
const retryRegistrations = [];
let nativeAckFails = false;
let rejectedInsert;
const categories = new Map();
const sql = {
  execSync: sql => db.exec(sql),
  runSync: (sql, ...args) => {
    if (sql.startsWith('INSERT') && args[0] === rejectedInsert) throw new Error('SQLite write failed');
    return db.prepare(sql).run(...args);
  },
  getFirstSync: (sql, ...args) => db.prepare(sql).get(...args),
  getAllSync: (sql, ...args) => db.prepare(sql).all(...args),
};
class ApiError extends Error {}
const notifications = {
  BackgroundNotificationTaskResult: { NewData: 0, Failed: 2 },
  setNotificationCategoryAsync: async (id, actions) => { category = { id, actions }; categories.set(id, category); },
  registerTaskAsync: async () => {},
  addNotificationResponseReceivedListener: () => {},
  getLastNotificationResponse: () => lastResponse,
  dismissNotificationAsync: async id => dismissed.push(id),
  getAllScheduledNotificationsAsync: async () => scheduled,
  cancelScheduledNotificationAsync: async id => { canceled.push(id); const index = scheduled.findIndex(row => row.identifier === id); if (index >= 0) scheduled.splice(index, 1); },
};
function load() {
  const filename = path.resolve(__dirname, '../src/taskNotificationActions.native.ts');
  const script = new Module(filename, module);
  script.require = name => {
    if (name === 'expo-task-manager') return { defineTask: (name, task) => tasks.set(name, task) };
    if (name === 'expo-background-task') return { registerTaskAsync: async (name, options) => { retryRegistrations.push({ name, options }); }, BackgroundTaskResult: { Success: 1, Failed: 2 } };
    if (name === 'expo-notifications') return notifications;
    if (name === 'expo-sqlite') return { openDatabaseSync: () => sql };
    if (name === 'expo-secure-store') return { getItemAsync: async key => secure.get(key) ?? null, setItemAsync: async (key, value) => secure.set(key, value) };
    if (name === 'react-native') return { Platform: { OS: 'android' } };
    if (name === 'zod') return require('../node_modules/zod');
    if (name === './nativeNotificationQueue') return {
      readNativeNotificationActions: async () => [...nativePending.values()],
      acknowledgeNativeNotificationActions: async ids => {
        for (const id of ids) {
          const item = nativePending.get(id);
          assert.ok(db.prepare('SELECT 1 FROM completions WHERE response_id = ? UNION SELECT 1 FROM routine_actions WHERE response_id = ?').get(item.notificationId, item.notificationId), 'SQLite must contain the action before native acknowledgment.');
        }
        if (nativeAckFails && ids.length) throw new Error('Native acknowledgment failed');
        ids.forEach(id => nativePending.delete(id));
      },
    };
    if (name === './api') return {
      ApiError, restoreSession: async () => 'session',
      api: async (path, method, body) => {
        if (!online) throw new Error('offline');
        if (path === '/api/auth/me') return { user: { id: account } };
        updates.push({ path, method, body });
        if (updateHook) await updateHook(path);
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
  assert.deepEqual(retryRegistrations[0], { name: 'planforio-completion-retry', options: { minimumInterval: 15 } });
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
  const responseFor = (identifier, kind, id, raw = false) => {
    const data = { planforioReminder: JSON.stringify(['owner', kind, id, '', 'Test']) };
    return { actionIdentifier: 'mark-complete', notification: { request: {
      identifier, content: raw ? { dataString: JSON.stringify(data) } : { data },
    } } };
  };
  const rawRoutine = responseFor('raw-routine', 'routine', 'routine-raw/2026-12-18/18:00', true);
  // A cold-start task must keep running until its API update finishes, without a live listener.
  let resumeUpdate;
  const blockedUpdate = new Promise(resolve => { resumeUpdate = resolve; });
  let updateStarted = false;
  let backgroundFinished = false;
  updateHook = async path => {
    if (path === '/api/routines/routine-raw') { updateStarted = true; await blockedUpdate; }
  };
  const background = tasks.get('planforio-notification-action')({ data: rawRoutine }).then(result => {
    backgroundFinished = true;
    return result;
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(updateStarted, true);
  assert.equal(backgroundFinished, false, 'Do not let Android tear down the runtime before completion sync finishes.');
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'raw-routine'").get().state, 'pending');
  resumeUpdate();
  assert.equal(await background, notifications.BackgroundNotificationTaskResult.NewData);
  updateHook = undefined;
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'raw-routine'").get().state, 'done');
  assert.ok(dismissed.includes('raw-routine'));
  assert.deepEqual(updates.at(-1), { path: '/api/routines/routine-raw', method: 'PATCH', body: { date: '2026-12-18', time: '18:00', status: 'completed' } });
  const rawTaskId = '11111111-1111-4111-8111-111111111111';
  await tasks.get('planforio-notification-action')({ data: responseFor('raw-task', 'task', rawTaskId, true) });
  assert.equal(db.prepare("SELECT state FROM completions WHERE response_id = 'raw-task'").get().state, 'done');
  assert.ok(dismissed.includes('raw-task'));
  const beforeMalformed = updates.length;
  await tasks.get('planforio-notification-action')({ data: { ...rawRoutine, notification: { request: { identifier: 'malformed', content: { dataString: '{' } } } } });
  assert.equal(updates.length, beforeMalformed);

  // Replay a cold-start response whose live event was missed.
  lastResponse = responseFor('saved-routine', 'routine', 'routine-saved/2026-12-18/18:00');
  actions = load();
  await actions.registerTaskNotificationActions();
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'saved-routine'").get().state, 'done');
  const beforeDuplicate = updates.length;
  await actions.handleNotificationAction(lastResponse);
  assert.equal(updates.length, beforeDuplicate);
  lastResponse = null;

  // Enqueue another task after an active sync has already read pending tasks.
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  updateHook = async path => { if (path === '/api/tasks/' + rawTaskId) { entered(); await held; } };
  const first = actions.handleNotificationAction(responseFor('held-task', 'task', rawTaskId));
  await started;
  const second = actions.handleNotificationAction(responseFor('late-task', 'task', '22222222-2222-4222-8222-222222222222'));
  await new Promise(resolve => setImmediate(resolve));
  release();
  await Promise.all([first, second]);
  updateHook = undefined;
  assert.equal(db.prepare("SELECT state FROM completions WHERE response_id = 'late-task'").get().state, 'done');
  assert.equal(db.prepare("SELECT count(*) AS count FROM completions WHERE state = 'pending'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM routine_actions WHERE state = 'pending'").get().count, 0);
  const nativeAction = (id, owner = 'owner') => ({ id, notificationId: id, actionIdentifier: 'mark-complete',
    reminderKey: JSON.stringify([owner, 'routine', id + '/2026-12-18/18:00', '', '']) });
  // Android has already dismissed the notification; no live response ever reaches this JS instance.
  nativePending.set('native-offline', nativeAction('native-offline'));
  online = false;
  actions = load();
  await actions.registerTaskNotificationActions();
  assert.equal(nativePending.size, 0);
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-offline'").get().state, 'pending');
  actions = load();
  online = true;
  await actions.registerTaskNotificationActions();
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-offline'").get().state, 'done');
  const beforeReplay = updates.length;
  nativePending.set('native-offline', nativeAction('native-offline'));
  await actions.retryTaskCompletions();
  assert.equal(updates.length, beforeReplay);

  nativePending.set('native-ack-failure', nativeAction('native-ack-failure'));
  nativeAckFails = true;
  await actions.retryTaskCompletions();
  assert.equal(nativePending.size, 1);
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-ack-failure'").get().state, 'done');
  const afterAckFailure = updates.length;
  nativeAckFails = false;
  await actions.retryTaskCompletions();
  assert.equal(nativePending.size, 0);
  assert.equal(updates.length, afterAckFailure, 'Retrying native cleanup must not repeat the server write.');
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-ack-failure'").get().state, 'done');

  nativePending.set('native-disk-failure', nativeAction('native-disk-failure'));
  rejectedInsert = 'native-disk-failure';
  await assert.rejects(actions.retryTaskCompletions(), /SQLite write failed/);
  assert.equal(nativePending.size, 1, 'A failed SQLite handoff must retain the native action.');
  rejectedInsert = undefined;
  await actions.retryTaskCompletions();
  assert.equal(nativePending.size, 0);

  nativePending.set('native-other-user', nativeAction('native-other-user', 'another-account'));
  const beforeOtherUser = updates.length;
  await actions.retryTaskCompletions();
  assert.equal(updates.length, beforeOtherUser);
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-other-user'").get().state, 'pending');
  account = 'another-account';
  await actions.retryTaskCompletions();
  account = 'owner';
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-other-user'").get().state, 'done');
  assert.equal(nativePending.size, 0);
  nativePending.set('native-event-recovery', nativeAction('native-event-recovery'));
  await tasks.get('planforio-notification-action')({ data: { notification: null, data: {} } });
  assert.equal(db.prepare("SELECT state FROM routine_actions WHERE response_id = 'native-event-recovery'").get().state, 'done');
  console.log('Verified native queue recovery, durable handoff, failed acknowledgments/writes, offline restart, account isolation, raw Android payloads, and duplicate prevention.');
  db.close();
})().catch(error => { console.error(error); process.exitCode = 1; });
