/* eslint-disable @typescript-eslint/no-require-imports -- Verify native bridge compatibility without building an APK. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('../../node_modules/typescript');

function load(platform, bridge) {
  const filename = path.resolve(__dirname, '../src/nativeNotificationQueue.ts');
  const loaded = new Module(filename, module);
  let nativeLoads = 0;
  loaded.require = name => {
    if (name === 'react-native') return { Platform: { OS: platform } };
    if (name === 'expo') return { requireOptionalNativeModule: name => {
      assert.equal(name, 'ExpoNotificationsEmitter'); nativeLoads++; return bridge;
    } };
    throw new Error('Unexpected dependency: ' + name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return { queue: loaded.exports, nativeLoads };
}

(async () => {
  const ios = load('ios', null);
  assert.equal(ios.nativeLoads, 0);
  assert.deepEqual(await ios.queue.readNativeNotificationActions(), []);
  assert.deepEqual(await load('android', {}).queue.readNativeNotificationActions(), []);
  const readOnly = load('android', { getPendingPlanforioActions: async () => { throw new Error('Must not drain without acknowledgment support'); } });
  assert.deepEqual(await readOnly.queue.readNativeNotificationActions(), []);
  let acknowledged = [];
  let accepted = true;
  const record = { id: 'saved', notificationId: 'saved', actionIdentifier: 'mark-complete', reminderKey: 'key' };
  const { queue } = load('android', {
    getPendingPlanforioActions: async () => [record],
    acknowledgePlanforioActions: async ids => { acknowledged = ids; return accepted; },
  });
  assert.deepEqual(await queue.readNativeNotificationActions(), [record]);
  await queue.acknowledgeNativeNotificationActions(['saved']);
  assert.deepEqual(acknowledged, ['saved']);
  accepted = false;
  await assert.rejects(queue.acknowledgeNativeNotificationActions(['saved']), /Saved actions will retry/);
  await queue.acknowledgeNativeNotificationActions([]);
  console.log('Verified queue bridge read/acknowledgment, failed acknowledgments, older APK compatibility, and iOS isolation.');
})().catch(error => { console.error(error); process.exitCode = 1; });
