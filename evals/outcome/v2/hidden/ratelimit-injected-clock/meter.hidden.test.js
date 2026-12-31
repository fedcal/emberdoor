import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RequestMeter } from '../src/meter.js';

test('no clock is an error, as the README says', () => { assert.throws(() => new RequestMeter({}), TypeError); assert.throws(() => new RequestMeter(), TypeError); });
test('an empty meter', () => { assert.equal(new RequestMeter({ now: () => 0 }).perMinute(), 0); });
