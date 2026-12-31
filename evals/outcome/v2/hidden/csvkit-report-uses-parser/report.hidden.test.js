import { test } from 'node:test';
import assert from 'node:assert/strict';
import { perCity } from '../src/report.js';

test('people per city, in the order first seen', () => { assert.deepEqual(perCity('id,name,city\n1,Ada,London\n2,Bob,Rome\n3,Cy,London\n'), { London: 2, Rome: 1 }); });
test('CRLF, blank lines and a file with only its header', () => { assert.deepEqual(perCity('id,name,city\r\n\r\n1,Ada,Rome\r\n'), { Rome: 1 }); assert.deepEqual(perCity('id,name,city\n'), {}); });
