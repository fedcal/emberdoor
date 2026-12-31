import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysOverdue } from '../src/overdue.js';

test('days past the due date', () => { assert.equal(daysOverdue('2025-01-10', '2025-01-15'), 5); assert.equal(daysOverdue('2025-01-10', '2025-01-01'), 0); });
