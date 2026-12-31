import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reader } from '../../src/stream.js';

test('pieces, and a line of spaces', () => { const r = reader(); assert.deepEqual([...r.push('a,'), ...r.push('b\n  \nc'), ...r.end()], [['a', 'b'], ['c']]); });
