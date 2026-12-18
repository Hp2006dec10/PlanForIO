/* eslint-disable @typescript-eslint/no-require-imports -- Verify startup module loading without a device. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('../../node_modules/typescript');

const filename = path.resolve(__dirname, '../index.ts');
const entry = new Module(filename, module);
const events = [];
let root;
let appLoads = 0;
const App = () => null;
entry.require = name => {
  if (name === './src/taskNotificationActions') { events.push('tasks'); return {}; }
  if (name === 'react') return { createElement: type => ({ type }) };
  if (name === 'expo') return { registerRootComponent: component => { events.push('root'); root = component; } };
  if (name === './App') { appLoads++; return { default: App }; }
  throw new Error('Unexpected startup dependency: ' + name);
};
entry._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

assert.deepEqual(events, ['tasks', 'root']);
assert.equal(appLoads, 0, 'Headless startup must not load the foreground UI.');
assert.equal(root().type, App);
assert.equal(appLoads, 1, 'Opening the app must load and render its normal UI.');
console.log('Verified headless startup registers notification handlers without loading the UI; foreground startup still renders App.');
