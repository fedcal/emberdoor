/** Round two of the review of the document check: each case here gave a wrong answer. */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectDocument } from '../lib/documents/inspect.mjs';
import { documentCommand } from '../lib/documents/cli.mjs';
import {
  officeFile, docx, xlsx, pptx, word, wordDocument, wordXml, TYPES, HEADER, NAMESPACES,
} from './document-fixtures.mjs';

const { W, S } = NAMESPACES;
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-doc2-')); made.push(d); return d; };
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function verdict(bytes) {
  const r = inspectDocument(bytes);
  if (!r.ok) return `cnm:${r.reason}`;
  const classes = [...new Set(r.value.findings.map((f) => f.class))].sort();
  return classes.length ? `found:${classes.join(',')}` : 'clean';
}
const is = (bytes, expected, label = expected) => assert.equal(verdict(bytes), expected, label);

const paragraph = (text) => word.p(word.run(text));
const hidden = wordDocument(word.p(word.run('floor price TBD', '<w:vanish/>')));
const comment = wordXml('comments', `<w:comment w:id="0">${paragraph('note')}</w:comment>`);
const linked = (type, target, external) => ({ 'word/_rels/document.xml.rels': [['rId7', type, target, external]] });

test('a part whose name ends in .rels is read unless it is a relationship part', () => {
  is(officeFile('word/document.rels', { 'word/document.rels': [TYPES.wordMain, hidden] }), 'found:hidden-text,placeholders', 'main part');
  is(docx({ parts: { 'word/comments.rels': [TYPES.wordPart('comments'), comment] }, extraRels: linked('comments', 'comments.rels') }), 'found:comments', 'linked part');
  is(officeFile('word/_rels/main.rels', { 'word/_rels/main.rels': [TYPES.wordMain, hidden], 'word/main': ['application/xml', '<a/>'] }), 'found:hidden-text,placeholders', 'main part placed as a relationship part');
  is(docx({ parts: { 'word/data.rels': ['application/octet-stream', 'TBD'] } }), 'cnm:unread-part');
});

test('an imported file is refused on the element, whatever the link type', () => {
  const body = `${paragraph('Offer.')}<w:altChunk r:id="rId7"/>`;
  is(docx({ body, parts: { 'word/a.html': ['text/html', 'TBD'] }, extraRels: linked('image', 'a.html') }), 'cnm:imported-content');
  is(docx({ body, parts: { 'word/embeddings/a.bin': ['application/x-unknown', 'TBD'] }, extraRels: linked('other', 'embeddings/a.bin') }), 'cnm:imported-content');
});

test('a text part is not skipped because it is linked as a picture or a font', () => {
  for (const [type, link] of [['text/plain', 'font'], ['application/rtf', 'image']]) {
    is(docx({ parts: { 'word/a.bin': [type, 'TBD'] }, extraRels: linked(link, 'a.bin') }), 'cnm:unread-part', type);
  }
});

const workbook = (sheets) => `${HEADER}<workbook xmlns="${S}" xmlns:r="${R}">${sheets}</workbook>`;
const sheet = (id, attrs = '') => `<sheet name="n${id}" sheetId="1" r:id="${id}"${attrs}/>`;
const book = (sheets, rels = [['rId1', 'worksheet', 'worksheets/sheet1.xml']]) => officeFile('xl/workbook.xml', {
  'xl/workbook.xml': [TYPES.sheetMain, workbook(sheets)],
  'xl/worksheets/sheet1.xml': [TYPES.sheet, `${HEADER}<worksheet xmlns="${S}"/>`],
}, { 'xl/_rels/workbook.xml.rels': rels });

test('a listed sheet, slide or header that was not read is missing', () => {
  is(book(`<sheets>${sheet('rId9')}</sheets>`), 'cnm:missing-part', 'id that leads nowhere');
  is(book(`<sheets>${sheet('rId1')}</sheets>`, [['rId1', 'other', 'worksheets/gone.xml']]), 'cnm:missing-part', 'missing under another type');
  is(book(`<sheets>${sheet('rId1')}</sheets>`, [['rId1', 'worksheet', 'https://example.com/s.xml', true]]), 'cnm:missing-part', 'external');
  is(docx({ extraRels: linked('header', 'https://example.com/h.xml', true) }), 'cnm:missing-part', 'external header');
  is(docx({ body: `${paragraph('x')}<w:sectPr><w:headerReference w:type="default" r:id="rId9"/></w:sectPr>` }), 'cnm:missing-part', 'header id that leads nowhere');
  is(pptx({ extraRels: { 'ppt/_rels/presentation.xml.rels': [] } }), 'cnm:missing-part', 'slide');
});

test('a hidden sheet in a second list is found', () => {
  is(book(`<sheets>${sheet('rId1')}</sheets><sheets>${sheet('rId1', ' state="hidden"')}</sheets>`), 'found:hidden-sheets');
});

const field = (...runs) => word.p(...runs);
const begin = '<w:r><w:fldChar w:fldCharType="begin"/></w:r>';
const end = '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
const code = (t) => `<w:r><w:instrText xml:space="preserve">${t}</w:instrText></w:r>`;

test('a field inside a field does not cut the path from its keyword', () => {
  is(docx({ body: field(begin, code('INCLUDEPICTURE '), begin, code('IF'), end, code(' "C:\\\\Users\\\\me\\\\a.png"'), end) }), 'found:local-links');
});

test('the text of a field switch is not taken for a path', () => {
  const one = (instr) => docx({ body: field(begin, code(instr), end) });
  is(one('HYPERLINK "https://example.com/" \\o "N/A"'), 'clean');
  is(one('HYPERLINK "https://example.com/" \\l "a/b"'), 'clean');
  is(one('HYPERLINK \\n "C:\\\\a.docx"'), 'found:local-links', 'a switch with no argument hides nothing');
});

test('utf8 without the hyphen is read', () => {
  const body = wordDocument(paragraph('Offer.')).replace('encoding="UTF-8"', 'encoding="utf8"');
  is(officeFile('word/document.xml', { 'word/document.xml': [TYPES.wordMain, body] }), 'clean');
  assert.ok(body.includes(W));
});

test('--record never leaves an earlier result standing when a run is stopped', async () => {
  const root = tmp();
  const file = path.join(root, 'same.docx');
  fs.writeFileSync(file, docx());
  const quiet = { root, log: () => {} };
  const record = () => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'blackboard', 'checks', 'emberdoor-core.document-check.json'), 'utf8'));
  const script = (source) => { const f = path.join(tmp(), 's.mjs'); fs.writeFileSync(f, source); return f; };
  for (const [source, reason] of [['setTimeout(() => {}, 20000);', 'timeout'], ['process.kill(process.pid, "SIGKILL");', process.platform === 'win32' ? 'crash' : 'signal'], // Windows gives exit 1 and no signal
    ['process.exit(1);', 'crash'], ['process.exit(0);', 'crash'], ['console.log("document check: Word document"); process.exit(1);', 'crash'],
    ['console.log("Result: review. Nothing found. Exit 0."); process.exit(1);', 'crash'], ['process.exit(134);', 'unexpected-exit-code']]) {
    assert.equal(await documentCommand(['check', file, '--record'], quiet), 0);
    assert.equal(record().status, 'review');
    assert.equal(await documentCommand(['check', file, '--record'], { ...quiet, script: script(source), timeoutMs: 3000 }), 2);
    assert.equal(record().status, 'could-not-measure', reason);
    assert.equal(record().reason, reason);
  }
});
