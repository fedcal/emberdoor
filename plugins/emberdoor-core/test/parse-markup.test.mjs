import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeXml, parsePlist, decodeEntities, tokenizePbxproj, parsePbxproj } from '../lib/parse/index.mjs';
import { fixture, assertCnm, plain } from './parse-helpers.mjs';

describe('XML tokenizer', () => {
  test('basic, CRLF, BOM fixtures agree', () => {
    const base = tokenizeXml(fixture('xml', 'basic.xml')).value;
    assert.deepEqual(plain(tokenizeXml(fixture('xml', 'bom.xml')).value), plain(base));
    const crlf = tokenizeXml(fixture('xml', 'crlf.xml')).value;
    assert.equal(crlf.length, base.length);
    assert.deepEqual(base.filter((t) => t.type !== 'text').map((t) => t.type), ['pi', 'comment', 'open', 'open', 'close', 'selfclose', 'cdata', 'close']);
  });
  test('attributes and entities', () => {
    const t = tokenizeXml(fixture('xml', 'basic.xml')).value;
    assert.deepEqual(plain(t.find((x) => x.name === 'root').attrs), { a: '1', b: '2' });
    assert.ok(t.some((x) => x.type === 'text' && x.value === 't & AB'));
    assert.equal(t.find((x) => x.type === 'cdata').value, 'raw <x>');
  });
  test('empty input has no tokens', () => assert.deepEqual(tokenizeXml(fixture('xml', 'empty.xml')).value, []));
  test('malformed', () => {
    assertCnm(tokenizeXml(fixture('xml', 'malformed.xml')), 'unterminated-attribute');
    assertCnm(tokenizeXml('<!-- x'), 'unterminated-comment');
    assertCnm(tokenizeXml('<![CDATA[x'), 'unterminated-cdata');
    assertCnm(tokenizeXml('<?pi'), 'unterminated-processing-instruction');
    assertCnm(tokenizeXml('<!DOCTYPE a ['), 'unterminated-doctype');
    assertCnm(tokenizeXml('<a'), 'unterminated-tag');
    assertCnm(tokenizeXml('< a>'), 'bad-tag');
    assertCnm(tokenizeXml('</a b>'), 'bad-tag');
    assertCnm(tokenizeXml('<a b>'), 'bad-attribute');
    assertCnm(tokenizeXml('<a b=c>'), 'bad-attribute');
    assertCnm(tokenizeXml('<a "x">'), 'bad-attribute');
    assertCnm(tokenizeXml('<a>&bogus;</a>'), 'unknown-entity');
    assertCnm(tokenizeXml('<a b="&bogus;">'), 'unknown-entity');
    assertCnm(tokenizeXml(null), 'invalid-input');
  });
  test('tokenizer does not validate nesting', () => {
    assert.equal(tokenizeXml('<a></b>').ok, true);
  });
  test('DOCTYPE with quoted ">" and internal subset is skipped, never expanded', () => {
    const r = tokenizeXml('<!DOCTYPE a [<!ENTITY x "a>b"> <!ENTITY y SYSTEM "file:///etc/passwd">]><a>&x;</a>');
    assertCnm(r, 'unknown-entity');
    const ok = tokenizeXml('<!DOCTYPE a SYSTEM "a.dtd"><a/>');
    assert.equal(ok.value[0].type, 'doctype');
  });
  test('decodeEntities', () => {
    assert.equal(decodeEntities('&lt;&gt;&amp;&quot;&apos;&#65;&#x42;').value, '<>&"\'AB');
    assertCnm(decodeEntities('&#0;'), 'unknown-entity');
    assertCnm(decodeEntities('&#xD800;'), 'unknown-entity');
    assertCnm(decodeEntities('&#x110000;'), 'unknown-entity');
  });
});

describe('plist reader', () => {
  const expected = {
    Name: 'Emberdoor & co', Count: 3, Ratio: 1.5, On: true, Off: false,
    When: { date: '2026-11-30T00:00:00Z' }, Blob: { data: 'aGk=' }, List: ['a', 'b'], Sub: { k: 'v' },
  };
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf', 'bom']) assert.deepEqual(plain(parsePlist(fixture('plist', `${f}.plist`)).value), expected, f);
  });
  test('empty, malformed and binary bplist00 are could-not-measure', () => {
    assertCnm(parsePlist(fixture('plist', 'empty.plist')), 'not-a-plist');
    assertCnm(parsePlist(fixture('plist', 'malformed.plist')), 'bad-plist');
    assertCnm(parsePlist(fixture('plist', 'binary.plist')), 'binary-plist');
    assertCnm(parsePlist(null), 'invalid-input');
    assertCnm(parsePlist('<a/>'), 'not-a-plist');
    assertCnm(parsePlist('<a><dict/></a>'), 'not-a-plist');
    assertCnm(parsePlist('<plist><dict>'), 'unexpected-end');
  });
  test('structural errors', () => {
    const bad = (body, reason) => assertCnm(parsePlist(`<plist>${body}</plist>`), reason);
    bad('<dict><string>x</string></dict>', 'bad-plist');
    bad('<dict><key>a</key><string>x</string>', 'bad-plist');
    bad('<array><string>x</string>', 'bad-plist');
    bad('<array>', 'bad-plist');
    bad('<integer>x</integer>', 'bad-plist');
    bad('<real>x</real>', 'bad-plist');
    bad('<real></real>', 'bad-plist');
    bad('<mystery>x</mystery>', 'bad-plist');
    bad('<mystery/>', 'bad-plist');
    bad('text', 'bad-plist');
    bad('', 'bad-plist');
    bad('<string>x</integer>', 'bad-plist');
    bad('<string>x</string><string>y</string>', 'bad-plist');
    assertCnm(parsePlist('<plist><string>x</string>'), 'bad-plist');
  });
  test('self-closing and scalar roots', () => {
    assert.deepEqual(plain(parsePlist('<plist><dict/></plist>').value), {});
    assert.deepEqual(parsePlist('<plist><array/></plist>').value, []);
    assert.equal(parsePlist('<plist><string/></plist>').value, '');
    assert.equal(parsePlist('<plist><integer>-4</integer></plist>').value, -4);
    assert.equal(parsePlist('<plist><string><![CDATA[a<b]]></string></plist>').value, 'a<b');
  });
});

describe('pbxproj tokenizer', () => {
  test('basic, CRLF, BOM fixtures agree', () => {
    const base = plain(tokenizePbxproj(fixture('pbxproj', 'basic.pbxproj')).value);
    for (const f of ['crlf', 'bom']) assert.deepEqual(plain(tokenizePbxproj(fixture('pbxproj', `${f}.pbxproj`)).value), base, f);
    assert.deepEqual(base.slice(0, 4).map((t) => t.type), ['{', 'string', '=', 'string']);
  });
  test('tree', () => {
    const r = plain(parsePbxproj(fixture('pbxproj', 'basic.pbxproj')).value);
    assert.equal(r.objects.AB12.path, 'Foo Bar.swift');
    assert.equal(r.objects.AB12.sourceTree, '<group>');
    assert.deepEqual(r.objects.CD34.children, ['AB12', 'EF56']);
    assert.equal(r.rootObject, 'CD34');
    for (const f of ['crlf', 'bom']) assert.deepEqual(plain(parsePbxproj(fixture('pbxproj', `${f}.pbxproj`)).value), r);
  });
  test('empty and malformed', () => {
    assert.deepEqual(tokenizePbxproj(fixture('pbxproj', 'empty.pbxproj')).value, []);
    assertCnm(parsePbxproj(fixture('pbxproj', 'empty.pbxproj')), 'bad-pbxproj');
    assertCnm(tokenizePbxproj(fixture('pbxproj', 'malformed.pbxproj')), 'unterminated-string');
    assertCnm(tokenizePbxproj('/* x'), 'unterminated-comment');
    assertCnm(tokenizePbxproj('@'), 'bad-character');
    assertCnm(tokenizePbxproj('"a\\'), 'unterminated-string');
    assertCnm(tokenizePbxproj(null), 'invalid-input');
  });
  test('tree errors', () => {
    for (const src of ['{ a }', '{ a = b }', '{ a = ; }', '{ ( = b; }', '{ a = ( b c ) ; }', '{ a = ( b ', '{ a = b;', '{ a = b; } x', '{ a = b; ', '{ a = ) ; }']) {
      assertCnm(parsePbxproj(src), 'bad-pbxproj');
    }
    assertCnm(parsePbxproj('( a )'), 'bad-pbxproj');
    assertCnm(parsePbxproj('['), 'bad-character');
    assertCnm(parsePbxproj(`{ a = ${'('.repeat(300)} ${')'.repeat(300)}; }`), 'bad-pbxproj');
  });
  test('escapes and comments', () => {
    const r = parsePbxproj('{ a = "x\\ny\\q"; // c\n b = ( 1, 2 ); /* d */ }').value;
    assert.equal(r.a, 'x\ny\\q');
    assert.deepEqual(r.b, ['1', '2']);
  });
});
