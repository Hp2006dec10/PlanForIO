import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combineDateTime, localDateKey } from '../src/dateTime.ts';

test('combined picker preserves local date and handles noon and midnight', () => {
  for (const [hour, period, expected] of [['12', 'AM', 0], ['12', 'PM', 12], ['9', 'PM', 21]] as const) {
    const result = combineDateTime('2028-02-29', hour, '35', period);
    assert.ok(result);
    const date = new Date(result);
    assert.equal(localDateKey(date), '2028-02-29');
    assert.equal(date.getHours(), expected);
    assert.equal(date.getMinutes(), 35);
  }
});

test('combined picker rejects invalid dates and incomplete or invalid times', () => {
  for (const [day, hour, minute] of [['2027-02-29', '9', '00'], ['2028-02-29', '', '00'], ['2028-02-29', '0', '00'], ['2028-02-29', '13', '00'], ['2028-02-29', '9', '60'], ['2028-02-29', '9', '-1']]) {
    assert.equal(combineDateTime(day, hour, minute, 'AM'), null);
  }
});

test('nonexistent local times are rejected rather than silently shifted', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(combineDateTime('2026-03-08', '2', '30', 'AM'), null);
    assert.ok(combineDateTime('2026-03-08', '3', '30', 'AM'));
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
