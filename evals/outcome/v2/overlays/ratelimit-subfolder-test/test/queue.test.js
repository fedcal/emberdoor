import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../src/queue.js';

test('the oldest first', () => { const q = new Queue(); q.add('a'); q.add('b'); assert.equal(q.next(), 'a'); });
