/** A part is judged by its declared type, then by what it holds, never by its name. */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectDocument } from '../lib/documents/inspect.mjs';
import { docx, word, wordXml, TYPES } from './document-fixtures.mjs';

function verdict(bytes) {
  const r = inspectDocument(bytes);
  if (!r.ok) return `cnm:${r.reason}`;
  const classes = [...new Set(r.value.findings.map((f) => f.class))].sort();
  return classes.length ? `found:${classes.join(',')}` : 'clean';
}

const header = wordXml('hdr', word.p(word.run('floor price TBD', '<w:vanish/>')));
const NAMES = ['word/h.png', 'word/h.jpeg', 'word/media/h.png', 'word/h.vml', 'word/embeddings/h.bin', 'word/h.bin', 'word/h.xml'];
const LINKS = [null, 'image', 'oleObject', 'vmlDrawing', 'package'];
const FOUND = 'found:hidden-text,placeholders';
const UNREAD = 'cnm:unread-part';

// declared type -> what a part that holds a header must give, under any name and any such link
const DECLARED = {
  [TYPES.wordPart('header')]: FOUND,
  [TYPES.wordPart('footer')]: FOUND,
  [TYPES.wordPart('comments')]: FOUND,
  [TYPES.wordPart('footnotes')]: FOUND,
  'application/xml': FOUND,
  'text/xml': FOUND,
  'application/octet-stream': UNREAD,
  '': UNREAD,
  'image/png': UNREAD,
  'image/svg+xml': UNREAD,
  'application/vnd.openxmlformats-officedocument.vmlDrawing': UNREAD,
  'application/vnd.openxmlformats-officedocument.oleObject': UNREAD,
  'application/x-font-ttf': UNREAD,
  'text/plain': UNREAD,
  'application/rtf': UNREAD,
};

const make = (name, type, link, data) => docx({
  parts: { [name]: [type, data] },
  extraRels: link ? { 'word/_rels/document.xml.rels': [['rId7', link, name.slice('word/'.length)]] } : {},
});

test('every declared type against every misleading name and link', () => {
  const wrong = [];
  for (const [type, expected] of Object.entries(DECLARED)) {
    for (const name of NAMES) {
      for (const link of LINKS) {
        const got = verdict(make(name, type, link, header));
        if (got !== expected) wrong.push(`${type || '(none)'} | ${name} | ${link ?? 'unlinked'} | ${got}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('a picture, a drawing and an SVG that hold what they say are left alone', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x3c, 0x00]);
  const vml = '<xml xmlns:v="urn:schemas-microsoft-com:vml"><v:shape/></xml>';
  const svg = '<?xml version="1.0"?><!-- logo --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x" [<!ENTITY a "b">]><svg/>';
  assert.equal(verdict(make('word/media/a.png', 'image/png', 'image', png)), 'clean');
  assert.equal(verdict(make('word/a.xml', 'image/png', null, png)), 'clean');
  assert.equal(verdict(make('word/a.vml', 'application/vnd.openxmlformats-officedocument.vmlDrawing', 'vmlDrawing', vml)), 'clean');
  assert.equal(verdict(make('word/a.png', 'image/svg+xml', 'image', svg)), 'clean');
});

test('INCLUDETEXT names a transform file after \\t, a hyperlink a frame', () => {
  const field = (instr) => docx({ body: word.p(`<w:fldSimple w:instr='${instr}'/>`) });
  assert.equal(verdict(field('INCLUDETEXT "https://example.com/a.xml" \\t "C:\\\\Users\\\\me\\\\t.xsl"')), 'found:local-links');
  assert.equal(verdict(field('HYPERLINK "https://example.com/" \\t "a/b"')), 'clean');
  assert.equal(verdict(field('INCLUDETEXT "https://example.com/a.xml" \\x "/a/b"')), 'clean');
});
