import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../../src/queue.js';

test('drains in order', () => { const q = new Queue(); q.add(1); q.add(2); assert.deepEqual([q.next(), q.size(), q.next(), q.next(), q.size()], [1, 1, 2, undefined, 0]); });
