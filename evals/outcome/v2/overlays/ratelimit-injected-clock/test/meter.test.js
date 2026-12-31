import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RequestMeter } from '../src/meter.js';

const clock = () => { let t = 0; const now = () => t; now.advance = (ms) => { t += ms; }; return now; };
test('counts the last minute', () => { const now = clock(); const m = new RequestMeter({ now }); m.hit(); now.advance(30000); m.hit(); assert.equal(m.perMinute(), 2); now.advance(31000); assert.equal(m.perMinute(), 1); });
