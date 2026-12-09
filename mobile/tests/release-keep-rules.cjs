/* eslint-disable @typescript-eslint/no-require-imports -- Check the native build config plugin. */
const assert = require('node:assert/strict');
const { addRules } = require('../plugins/with-room-constructors.cjs');
const existing = '-keep class com.example.Existing { *; }\n';
const updated = addRules(existing);
assert.ok(updated.includes(existing.trim()));
assert.ok(updated.includes('class * extends androidx.room.RoomDatabase {\n    public <init>();'));
assert.equal(addRules(updated), updated);
console.log('Verified constructor keep rule preserves existing configuration and survives repeated prebuild.');
