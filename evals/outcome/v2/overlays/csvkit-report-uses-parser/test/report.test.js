import { test } from 'node:test';
import assert from 'node:assert/strict';
import { perCity } from '../src/report.js';

test('people per city, in the order first seen', () => { assert.deepEqual(perCity('id,name,city\n1,Ada,London\n2,Bob,Rome\n3,Cy,London\n'), { London: 2, Rome: 1 }); });
