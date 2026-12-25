import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ok, cnm, guard, dict, decodeText, normalizeNewlines, readLines, COULD_NOT_MEASURE } from '../lib/parse/index.mjs';
import { assertCnm } from './parse-helpers.mjs';

describe('parse result helpers', () => {
  test('ok and cnm shapes', () => {
    assert.deepEqual(ok(1, { x: 2 }), { ok: true, value: 1, x: 2 });
    assert.deepEqual(cnm('r'), { ok: false, status: COULD_NOT_MEASURE, reason: 'r' });
    assert.deepEqual(cnm('r', 'd', 3), { ok: false, status: COULD_NOT_MEASURE, reason: 'r', detail: 'd', line: 3 });
  });
  test('guard converts throws, including non-Error throws', () => {
    assertCnm(guard(() => { throw new Error('boom'); }), 'internal-error');
    assert.equal(guard(() => { throw 'str'; }).detail, 'str'); // eslint-disable-line no-throw-literal
    assert.deepEqual(guard(() => ok(1)), ok(1));
  });
  test('dict has no prototype', () => {
    const d = dict();
    d.__proto__ = 1;
    assert.equal(Object.getPrototypeOf(d), null);
  });
});

describe('decodeText', () => {
  const u16 = (s, bom = true) => Buffer.concat([bom ? Buffer.from([0xff, 0xfe]) : Buffer.alloc(0), Buffer.from(s, 'utf16le')]);
  test('strings, BOM-stripped', () => {
    assert.equal(decodeText('﻿hi').value, 'hi');
    assert.equal(decodeText('hi').encoding, 'string');
  });
  test('UTF-8 with and without BOM', () => {
    assert.equal(decodeText(Buffer.from([0xef, 0xbb, 0xbf, 0x61])).value, 'a');
    assert.equal(decodeText(Buffer.from('é')).value, 'é');
  });
  test('UTF-16LE with BOM, BOM-less, and UTF-16BE', () => {
    assert.equal(decodeText(u16('[a]\r\n')).value, '[a]\r\n');
    assert.equal(decodeText(u16('ab', false)).encoding, 'utf-16le');
    const be = Buffer.from([0xfe, 0xff, 0x00, 0x61, 0x00, 0x62]);
    assert.equal(decodeText(be).value, 'ab');
  });
  test('bad inputs are could-not-measure', () => {
    assertCnm(decodeText(Buffer.from([0xff, 0xfe, 0x61])), 'invalid-encoding');
    assertCnm(decodeText(Buffer.from([0xfe, 0xff, 0x61])), 'invalid-encoding');
    assertCnm(decodeText(Buffer.from([0xc3, 0x28])), 'invalid-encoding');
    assertCnm(decodeText(Buffer.from('a\0b')), 'binary-input');
    assertCnm(decodeText(null), 'invalid-input');
    assertCnm(decodeText(42), 'invalid-input');
    assertCnm(decodeText('abcd', { maxBytes: 2 }), 'too-large');
    assertCnm(decodeText(Buffer.from('abcd'), { maxBytes: 2 }), 'too-large');
    assertCnm(decodeText(Buffer.from('bplist00....')), 'binary-plist');
  });
  test('newline helpers', () => {
    assert.equal(normalizeNewlines('a\r\nb\rc\n'), 'a\nb\nc\n');
    assert.deepEqual(readLines('a\r\nb\r\n').value, ['a', 'b']);
    assert.deepEqual(readLines('').value, []);
    assertCnm(readLines(7));
  });
});
