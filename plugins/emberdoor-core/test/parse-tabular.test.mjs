import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseIni, parseProperties } from '../lib/parse/index.mjs';
import { fixture, assertCnm, plain } from './parse-helpers.mjs';

describe('RFC 4180 CSV', () => {
  const expected = [['id', 'name', 'note'], ['1', 'Alice', 'said "hi", left'], ['2', 'Bob', 'two\nlines']];
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf', 'bom']) {
      const r = parseCsv(fixture('csv', `${f}.csv`));
      assert.equal(r.ok, true, f);
      const rows = plain(r.value);
      if (f === 'crlf') rows[2][2] = rows[2][2].replace('\r\n', '\n'); // CRLF inside a quoted field is preserved
      assert.deepEqual(rows, expected, f);
    }
  });
  test('quoted CRLF is preserved byte for byte', () => {
    assert.equal(parseCsv('a\r\n"x\r\ny"\r\n').value[1][0], 'x\r\ny');
  });
  test('empty input is no rows', () => assert.deepEqual(parseCsv(fixture('csv', 'empty.csv')).value, []));
  test('malformed fixture is could-not-measure', () => assertCnm(parseCsv(fixture('csv', 'malformed.csv')), 'unterminated-quote'));
  test('other malformed shapes', () => {
    assertCnm(parseCsv('a,b"c\n'), 'stray-quote');
    assertCnm(parseCsv('"a"x,b\n'), 'text-after-quote');
    assertCnm(parseCsv(null), 'invalid-input');
  });
  test('no trailing newline, trailing comma, bare CR and LF', () => {
    assert.deepEqual(parseCsv('a,b').value, [['a', 'b']]);
    assert.deepEqual(parseCsv('a,\n').value, [['a', '']]);
    assert.deepEqual(parseCsv('a\rb\n').value, [['a'], ['b']]);
    assert.deepEqual(parseCsv('"a"\n').value, [['a']]);
    assert.deepEqual(parseCsv('a;b\n', { delimiter: ';' }).value, [['a', 'b']]);
  });
  test('header mode builds records and rejects ragged rows', () => {
    const r = parseCsv(fixture('csv', 'basic.csv'), { header: true });
    assert.deepEqual(r.header, ['id', 'name', 'note']);
    assert.equal(r.value[0].name, 'Alice');
    assert.deepEqual(parseCsv('', { header: true }).value, []);
    assertCnm(parseCsv('a,b\n1\n', { header: true }), 'ragged-row');
  });
  test('a __proto__ header cannot pollute', () => {
    const r = parseCsv('__proto__\nx\n', { header: true });
    assert.equal(Object.getPrototypeOf(r.value[0]), null);
    assert.equal({}.x, undefined);
  });
});

describe('INI / .inf', () => {
  const expected = {
    'System Access': { MinimumPasswordAge: '0', PasswordComplexity: '1', 'MACHINE\\Foo': '4,1' },
    'Registry Values': { Key: 'Value with spaces' },
  };
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf', 'bom']) assert.deepEqual(plain(parseIni(fixture('ini', `${f}.ini`)).value), expected, f);
  });
  test('UTF-16LE with BOM, as secedit writes it', () => {
    const buf = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('[A]\r\nk = v\r\n', 'utf16le')]);
    assert.deepEqual(plain(parseIni(buf).value), { A: { k: 'v' } });
  });
  test('empty input', () => assert.deepEqual(plain(parseIni(fixture('ini', 'empty.ini')).value), {}));
  test('malformed', () => {
    assertCnm(parseIni(fixture('ini', 'malformed.ini')), 'bad-section');
    assertCnm(parseIni('[a]\nnot a pair\n'), 'bad-line');
    assertCnm(parseIni('[a]\n""=1\n'), 'bad-line');
    assertCnm(parseIni(5), 'invalid-input');
  });
  test('keys before a section, duplicates', () => {
    const r = parseIni('k=1\n[s]\na=1\na=2\n# c\n');
    assert.equal(r.value[''].k, '1');
    assert.equal(r.value.s.a, '2');
    assert.deepEqual(r.duplicates, [{ section: 's', key: 'a', line: 4 }]);
  });
  test('repeated section merges', () => {
    assert.deepEqual(plain(parseIni('[s]\na=1\n[s]\nb=2\n').value), { s: { a: '1', b: '2' } });
  });
});

describe('properties', () => {
  const expected = { name: 'emberdoor', long: 'a b', key: 'value', spaced: 'key  v', uni: 'é\n' };
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf', 'bom']) {
      const r = parseProperties(fixture('properties', `${f}.properties`));
      assert.deepEqual(plain(r.value), { ...expected, 'spaced': 'key  v' }, f);
    }
  });
  test('empty and malformed', () => {
    assert.deepEqual(plain(parseProperties(fixture('properties', 'empty.properties')).value), {});
    assertCnm(parseProperties(fixture('properties', 'malformed.properties')), 'bad-unicode-escape');
    assertCnm(parseProperties('a\\u12G4=1\n'), 'bad-unicode-escape');
    assertCnm(parseProperties(null), 'invalid-input');
  });
  test('escapes, separators, duplicates', () => {
    const r = parseProperties('a\\ b=1\nk = \\t\\\\x\nk2:2\nk2=3\nkey\nend=\\\n');
    assert.equal(r.value['a b'], '1');
    assert.equal(r.value.k, '\t\\x');
    assert.equal(r.value.k2, '3');
    assert.equal(r.value.key, '');
    assert.equal(r.value.end, '');
  });
  test('even trailing backslashes do not continue', () => {
    const r = parseProperties('a=x\\\\\nb=y\n');
    assert.equal(r.value.a, 'x\\');
    assert.equal(r.value.b, 'y');
  });
  test('__proto__ key is data', () => {
    const r = parseProperties('__proto__=1\n');
    assert.equal(Object.getPrototypeOf(r.value), null);
    assert.equal({}.polluted, undefined);
  });
});
