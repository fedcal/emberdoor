import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../src/queue.js';

test('an item added while draining comes last, and a falsy item counts', () => { const q = new Queue(); q.add(0); q.add('b'); assert.equal(q.next(), 0); q.add('c'); assert.deepEqual([q.next(), q.next(), q.next()], ['b', 'c', undefined]); });
