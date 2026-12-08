/* eslint-disable @typescript-eslint/no-require-imports -- Node regression check. */
const assert = require('node:assert/strict');
const { patch, anchor, marker } = require('../scripts/patch-notification-dismissal.cjs');
const source = anchor + '\n      context.startActivity(intent)\n    }';
const updated = patch(source);
assert.ok(updated.indexOf('dismissNotifications') < updated.indexOf('context.startActivity'));
assert.ok(updated.includes('actionIdentifier == "reschedule"'));
assert.ok(updated.includes('startsWith("planforio-")'));
assert.equal(patch(updated), updated);
assert.equal(updated.split(marker).length, 2);
assert.throws(() => patch('changed upstream launcher'), /review the Planforio dismissal patch/);
console.log('Verified native dismissal ordering, action scope, and repeat installation.');
