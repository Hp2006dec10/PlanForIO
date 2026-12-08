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
  getAllScheduledNotificationsAsync: async () => [],
};
function load() {
  const filename = path.resolve(__dirname, '../src/taskNotificationActions.native.ts');
  const script = new Module(filename, module);
  script.require = name => {
    if (name === 'expo-task-manager') return { defineTask: (name, task) => tasks.set(name, task) };
    if (name === 'expo-background-task') return { registerTaskAsync: async () => {}, BackgroundTaskResult: { Success: 1, Failed: 2 } };
    if (name === 'expo-notifications') return notifications;
    if (name === 'expo-sqlite') return { openDatabaseSync: () => sql };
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
  assert.equal(categories.get(actions.taskCategory).actions[0].options.opensAppToForeground, false);
  assert.deepEqual(categories.get(actions.routineCategory).actions.map(action => action.identifier), ['mark-complete', 'skip', 'reschedule']);
  assert.equal(categories.get(actions.specialCategory).actions[0].buttonTitle, 'Remind later');
  assert.equal(categories.get(actions.taskCategory).actions[1].options.opensAppToForeground, true);
  const id = '75269866-71af-481f-b342-94bb39cefc27';
  const response = { actionIdentifier: 'mark-complete', notification: { request: {
    identifier: 'reminder', content: { data: { planforioReminder: JSON.stringify(['owner', 'task', id, '', 'Test']) } },
  } } };
  await tasks.get('planforio-notification-action')({ data: response });
  assert.equal(db.prepare('SELECT state FROM completions').get().state, 'pending');
  assert.equal(updates.length, 0);
  actions = load();
  online = true;
  account = 'another-account';
  await actions.retryTaskCompletions();
  assert.equal(updates.length, 0);
  account = 'owner';
  await actions.retryTaskCompletions();
  assert.deepEqual(updates, [{ path: '/api/tasks/' + id, method: 'PUT', body: { status: 'completed' } }]);
  assert.deepEqual(dismissed, ['reminder']);
  await tasks.get('planforio-notification-action')({ data: response });
  assert.equal(updates.length, 1);
  assert.equal(db.prepare('SELECT state FROM completions').get().state, 'done');
  console.log('Verified background action, offline persistence across restart, account isolation, and duplicate prevention.');
  db.close();
})().catch(error => { console.error(error); process.exitCode = 1; });
