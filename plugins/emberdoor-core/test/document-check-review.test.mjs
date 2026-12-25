/** DOC-1: the cases of the independent review of a1081b70, each seen failing before its fix. */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectDocument } from '../lib/documents/inspect.mjs';
import { tokenizeXml } from '../lib/parse/xml.mjs';
import { newBudget, parseTree } from '../lib/documents/tree.mjs';
import {
  zip, officeFile, officeEntries, docx, xlsx, pptx, rels, word, wordDocument, wordXml, TYPES, coreProps, appProps, customProps, HEADER, NAMESPACES,
} from './document-fixtures.mjs';

const { W, S, P, A } = NAMESPACES;
const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(CORE, 'scripts', 'document-check.mjs');
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-doc-')); made.push(d); return d; };
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const onDisk = (data, name = 'file.docx') => { const f = path.join(tmp(), name); fs.writeFileSync(f, data); return f; };

/** 'found:<classes>', 'clean' or 'cnm:<reason>'. */
function verdict(bytes, options) {
  const r = inspectDocument(bytes, options);
  if (!r.ok) return `cnm:${r.reason}`;
  const classes = [...new Set(r.value.findings.map((f) => f.class))].sort();
  return classes.length ? `found:${classes.join(',')}` : 'clean';
}
const is = (bytes, expected, label) => assert.equal(verdict(bytes), expected, label);

const hidden = wordDocument(word.p(word.run('floor price TBD', '<w:vanish/>')));
const comment = wordXml('comments', `<w:comment w:id="0">${word.p(word.run('note'))}</w:comment>`);
const COMMENTS = TYPES.wordPart('comments');
const linked = (type, target) => ({ 'word/_rels/document.xml.rels': [['rId7', type, target]] });
const sheetComments = `${HEADER}<comments xmlns="${S}"><authors><author></author></authors><commentList><comment ref="A1" authorId="0"><text><t>x</t></text></comment></commentList></comments>`;
const paragraph = (text) => word.p(word.run(text));
const plain = paragraph('Offer.');

/* ------------------------------------------------------------------- H1 */

test('H1: the main part is read wherever it is and however its type is written', () => {
  is(officeFile('customXml/document.xml', { 'customXml/document.xml': [TYPES.wordMain, hidden] }), 'found:hidden-text,placeholders');
  is(officeFile('word/document.dat', { 'word/document.dat': [`${TYPES.wordMain}; charset=utf-8`, hidden] }), 'found:hidden-text,placeholders');
});

test('H1: a linked part is read wherever it is and however its type is written', () => {
  is(docx({ parts: { 'customXml/comments.xml': [COMMENTS, comment] }, extraRels: linked('comments', '../customXml/comments.xml') }), 'found:comments');
  is(docx({ parts: { 'word/comments.dat': [COMMENTS.replace('+xml', '+XML'), comment] }, extraRels: linked('comments', 'comments.dat') }), 'found:comments');
  is(xlsx({ parts: { 'customXml/c.xml': [TYPES.sheetComments, sheetComments] }, extraRels: { 'xl/worksheets/_rels/sheet1.xml.rels': [['rId1', 'comments', '../../customXml/c.xml']] } }), 'found:comments');
  const slide = `${HEADER}<p:sld xmlns:p="${P}" xmlns:a="${A}" show="0"/>`;
  is(officeFile('ppt/presentation.xml', {
    'ppt/presentation.xml': [TYPES.slidesMain, `${HEADER}<p:presentation xmlns:p="${P}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>`],
    'customXml/s.xml': [TYPES.slide, slide],
  }, { 'ppt/_rels/presentation.xml.rels': [['rId1', 'slide', '../customXml/s.xml']] }), 'found:hidden-slides');
});

test('H1: a linked part that is not there is could-not-measure, from any source', () => {
  is(docx({ extraRels: linked('comments', 'comments.xml') }), 'cnm:missing-part');
  is(xlsx({ extraRels: { 'xl/worksheets/_rels/sheet1.xml.rels': [['rId1', 'comments', '../comments1.xml']] } }), 'cnm:missing-part');
});

test('H1: custom properties and macros are found by what they are linked as', () => {
  is(docx({ parts: { 'word/p.xml': ['application/xml', customProps('Matter', 'x')] }, extraRels: { '_rels/x.rels': [] } }), 'found:custom-properties');
  is(docx({ parts: { 'word/m.bin': ['application/octet-stream', 'x'] }, extraRels: linked('vbaProject', 'm.bin') }), 'found:macros');
});

/* ------------------------------------------------------------------- H2 */

test('H2: a document imported into the text is could-not-measure', () => {
  const html = { 'word/afchunk.htm': ['text/html', '<p style="display:none">TBD</p>'] };
  is(docx({ parts: html, extraRels: linked('aFChunk', 'afchunk.htm') }), 'cnm:imported-content');
});

const base = () => officeEntries('word/document.xml', { 'word/document.xml': [TYPES.wordMain, wordDocument(plain)] });
const extra = { name: 'word/comments.xml', data: comment };

test('H2: bytes that no listed entry accounts for are could-not-measure', () => {
  is(zip([...base(), { ...extra, unlisted: true }]), 'cnm:unlisted-bytes', 'entry the directory does not list');
  is(zip([{ ...extra, unlisted: true }, ...base()]), 'cnm:unlisted-bytes', 'before the first entry');
  is(zip(base(), { comment: 'Price: TBD' }), 'cnm:unlisted-bytes', 'archive comment');
  is(zip([...base(), { name: 'word/x.xml', data: '<a/>', trailing: 'hidden words' }]), 'cnm:unlisted-bytes', 'after the deflate stream');
  is(zip([...base(), { name: 'word/folder/', data: 'hidden words' }]), 'cnm:unlisted-bytes', 'folder with data');
  is(zip([...base(), { name: 'word/comments.xml/[0].last.piece', data: comment }]), 'cnm:unread-part', 'interleaved piece');
  is(zip([...base(), { name: 'word/blob.xyz', data: 'words' }]), 'cnm:unread-part', 'a part of no known kind');
});

test('H2: genuine data descriptors are still read, and a wrong one is not', () => {
  is(zip(base().map((e) => ({ ...e, descriptor: 'signed' }))), 'clean');
  is(zip(base().map((e) => ({ ...e, descriptor: 'bare' }))), 'clean');
  is(zip(base().map((e) => ({ ...e, descriptor: 'signed', descriptorCrc: 1 }))), 'cnm:header-mismatch');
});

/* ------------------------------------------------------------------- H3 */

/** Run the script with a small heap; it must answer quickly and never crash. */
function bounded(bytes, seconds = 30) {
  const r = spawnSync(process.execPath, ['--max-old-space-size=700', SCRIPT, onDisk(bytes)], { encoding: 'utf8', timeout: seconds * 1000 });
  assert.equal(r.signal, null, `signal ${r.signal}`);
  assert.ok([0, 1, 2].includes(r.status), `status ${r.status}: ${r.stderr.slice(0, 200)}`);
  return r;
}

test('H3: thousands of namespace declarations cost little', () => {
  // Under the attribute bound on the root, so that only chaining the namespaces keeps this cheap.
  const root = Array.from({ length: 999 }, (_, i) => `xmlns:n${i}="urn:n${i}"`).join(' ');
  const children = Array.from({ length: 40_000 }, (_, i) => `<a xmlns:m="urn:m${i}"/>`).join('');
  assert.equal(bounded(docx({ parts: { 'word/x.xml': ['application/xml', `<x ${root}>${children}</x>`] } }), 20).status, 0);
});

test('H3: thousands of sheets and relationships cost little', () => {
  // Large enough that a search of every relationship for every sheet passes the bound.
  const n = 60_000;
  const sheets = Array.from({ length: n }, (_, i) => `<sheet name="s${i}" sheetId="${i + 1}" r:id="r${i}"/>`).join('');
  bounded(officeFile('xl/workbook.xml', {
    'xl/workbook.xml': [TYPES.sheetMain, `<workbook xmlns="${S}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>`],
    'xl/worksheets/sheet1.xml': [TYPES.sheet, `<worksheet xmlns="${S}"/>`],
  }, { 'xl/_rels/workbook.xml.rels': Array.from({ length: n }, (_, i) => [`r${i}`, 'worksheet', 'worksheets/sheet1.xml']) }), 20);
});

test('H3: thousands of slides and relationships cost little', () => {
  const n = 60_000;
  const ids = Array.from({ length: n }, (_, i) => `<p:sldId id="${i + 256}" r:id="r${i}"/>`).join('');
  const r = bounded(officeFile('ppt/presentation.xml', {
    'ppt/presentation.xml': [TYPES.slidesMain, `<p:presentation xmlns:p="${P}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst>${ids}</p:sldIdLst></p:presentation>`],
    'ppt/slides/slide1.xml': [TYPES.slide, `<p:sld xmlns:p="${P}"/>`],
  }, { 'ppt/_rels/presentation.xml.rels': Array.from({ length: n }, (_, i) => [`r${i}`, 'slide', 'slides/slide1.xml']) }), 20);
  assert.doesNotMatch(r.stdout, /could not measure/);
});

test('H3: what one part used is not available to the next', () => {
  const budget = { ...newBudget(), elements: 2 };
  assert.equal(parseTree(Buffer.from(`<a>${'<!---->'.repeat(20)}</a>`), budget).reason, 'too-many-elements');
});

test('H3: many elements spread over many parts are refused before memory runs out', () => {
  const part = `<x>${'<a/>'.repeat(970_000)}</x>`;
  const parts = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`word/x${i}.xml`, ['application/xml', part]]));
  const r = bounded(docx({ parts }));
  assert.equal(r.status, 2);
  assert.match(r.stdout, /could not measure \((suspicious-ratio|too-many-elements|too-large)\)/);
  assert.equal(verdict(docx({ parts }), { limits: { ratio: 100_000 } }), 'cnm:too-many-elements');
});

test('H3: the tokenizer bounds tokens and attributes, and refuses a repeated attribute', () => {
  assert.equal(tokenizeXml('<a/><a/><a/>', { maxTokens: 2 }).reason, 'too-many-tokens');
  assert.equal(tokenizeXml(`<a ${Array.from({ length: 2000 }, (_, i) => `k${i}="1"`).join(' ')}/>`).reason, 'too-many-attributes');
  assert.equal(tokenizeXml('<a k="1" k="0"/>').reason, 'duplicate-attribute');
});

test('the tokenizer refuses a declared encoding that the bytes are not in', () => {
  const bytes = (s) => Buffer.from(s, 'utf8');
  assert.equal(tokenizeXml(bytes('<?xml version="1.0" encoding="UTF-7"?><a/>')).reason, 'encoding-mismatch');
  assert.equal(tokenizeXml(bytes('<?xml version="1.0" encoding="UTF-16"?><a/>')).reason, 'encoding-mismatch');
  assert.equal(tokenizeXml(bytes('<?xml version="1.0" encoding="ISO-8859-1"?><a>caffè</a>')).reason, 'encoding-mismatch');
  assert.equal(tokenizeXml(bytes('<?xml version="1.0" encoding="ISO-8859-1"?><a>plain</a>')).ok, true);
  assert.equal(tokenizeXml(bytes('<?xml version="1.0" encoding="utf-8"?><a>caffè</a>')).ok, true);
});

test('H3: the command stops a run that does not end, and says it was not checked', async () => {
  const { documentCommand } = await import('../lib/documents/cli.mjs');
  const root = tmp();
  for (const body of ['setInterval(() => {}, 1000);', 'process.abort();']) {
    const script = onDisk(body, 'stuck.mjs');
    const lines = [];
    const code = await documentCommand(['check', 'x.docx'], { root, script, timeoutMs: 1000, log: (l) => lines.push(l) });
    assert.equal(code, 2, body);
    assert.match(lines.join('\n'), /could not measure[\s\S]*was not checked/);
  }
});

/* ------------------------------------------------------------------- M1 */

const field = (...pieces) => word.p('<w:r><w:fldChar w:fldCharType="begin"/></w:r>', ...pieces.map((t) => `<w:r><w:instrText xml:space="preserve">${t}</w:instrText></w:r>`), '<w:r><w:fldChar w:fldCharType="end"/></w:r>');

test('M1: field codes, however they are written', () => {
  for (const [label, body] of Object.entries({
    split: field(' HYPERLINK "fi', 'le:///C:/Users/n/a.docx" '),
    'lower case': field(' includepicture "C:\\\\Users\\\\n\\\\a.png" '),
    unquoted: field(' INCLUDETEXT C:\\\\Users\\\\n\\\\a.docx \\* MERGEFORMAT '),
    intranet: field(' HYPERLINK "http://intranet/page" '),
    excel: field(' HYPERLINK "ms-excel:ofe|u|file:///C:/a.xlsx" '),
  })) is(docx({ body }), 'found:local-links', label);
  is(docx({ body: field(' HYPERLINK "https://example.com/a" \\o "tip" ') }), 'clean');
});

test('M1: what a workbook says about the author\'s disk and servers', () => {
  const withWorkbook = (inner) => officeFile('xl/workbook.xml', { 'xl/workbook.xml': [TYPES.sheetMain, `<workbook xmlns="${S}" xmlns:x15ac="urn:ac">${inner}<sheets/></workbook>`] });
  is(withWorkbook('<x15ac:absPath url="C:\\Users\\nadia\\Offers\\"/>'), 'found:local-links');
  is(xlsx({ sheetData: '<row r="1"><c r="A1"><f>HYPERLINK("file:///C:/a.xlsx","x")</f></c></row>' }), 'found:local-links');
  is(xlsx({ parts: { 'xl/connections.xml': ['application/vnd.openxmlformats-officedocument.spreadsheetml.connections+xml', `<connections xmlns="${S}"><connection id="1"><dbPr connection="Provider=x;Data Source=SRV01;"/></connection></connections>`] } }), 'found:local-links');
  is(docx({ parts: { 'docProps/app.xml': [TYPES.app, appProps('<Template>C:\\Users\\nadia\\offer.dotx</Template>')] } }), 'found:local-links');
});

test('M1: public names that only look private, and the Normal template, are not findings', () => {
  for (const target of ['https://10.example.com/a', 'https://localhost-news.com/', 'https://192.168.example.org/']) {
    is(docx({ extraRels: { 'word/_rels/document.xml.rels': [['r1', 'hyperlink', target, true]] } }), 'clean', target);
  }
  for (const target of ['Normal', 'Normal.dotm']) is(docx({ extraRels: { 'word/_rels/settings.xml.rels': [['r1', 'attachedTemplate', target, true]] } }), 'clean', target);
});

/* ------------------------------------------------------------- M2 to M5 */

test('M2: names that a workbook keeps', () => {
  const withWorkbook = (inner) => officeFile('xl/workbook.xml', { 'xl/workbook.xml': [TYPES.sheetMain, `<workbook xmlns="${S}">${inner}<sheets/></workbook>`] });
  is(withWorkbook('<fileSharing userName="Nadia"/>'), 'found:author');
  is(xlsx({ parts: { 'xl/pivotCache/pivotCacheDefinition1.xml': ['application/xml', `<pivotCacheDefinition xmlns="${S}" refreshedBy="Nadia"/>`] } }), 'found:author');
  is(xlsx({ parts: { 'xl/revisions/revisionHeaders.xml': ['application/xml', `<headers xmlns="${S}"><header userName="Nadia"/></headers>`] } }), 'found:author');
});

test('M3: placeholders in the places and spellings that were missed', () => {
  for (const text of ['XXXXX', 'XXX', 'Lorem\u00a0ipsum', 'Lo\u00adrem ipsum']) is(docx({ body: paragraph(text) }), 'found:placeholders', text);
  const box = `<d xmlns:a="${A}"><a:p><a:r><a:t>TBD</a:t></a:r></a:p></d>`;
  for (const [file, part] of [[xlsx, 'xl/drawings/drawing1.xml'], [docx, 'word/diagrams/data1.xml'], [docx, 'word/charts/chart1.xml']]) {
    is(file({ parts: { [part]: ['application/xml', box] } }), 'found:placeholders', part);
  }
  is(docx({ parts: { 'docProps/core.xml': [TYPES.core, coreProps('<dc:title>TBD proposal</dc:title>')] } }), 'found:placeholders');
});

test('M3: an empty placeholder list is refused, and a UTF-16 one is read', () => {
  const run = (list) => spawnSync(process.execPath, [SCRIPT, onDisk(docx({ body: paragraph('Dear ACME') })), '--placeholders', onDisk(list, 'l.txt')], { encoding: 'utf8' });
  assert.equal(run('\n \n').status, 2);
  assert.equal(run(Buffer.from('﻿ACME\r\n', 'utf16le')).status, 1);
  assert.equal(run(Buffer.from([0xff, 0xfe, 0x00])).status, 2);
});

test('M4: an element or attribute of another namespace does not win over the real one', () => {
  const X = 'xmlns:x="urn:other"';
  is(docx({ body: `<w:p><w:r><x:rPr ${X}/><w:rPr><w:vanish/></w:rPr><w:t>a</w:t></w:r></w:p>` }), 'found:hidden-text');
  is(docx({ body: `<w:p><w:r><w:rPr><w:vanish x:val="0" ${X}/></w:rPr><w:t>a</w:t></w:r></w:p>` }), 'found:hidden-text');
  is(xlsx({ sheetData: `<row r="1" x:hidden="0" ${X} hidden="1"/>` }), 'found:hidden-rows-columns');
  is(xlsx({ sheetData: '<row r="1" hidden="1" hidden="0"/>' }), 'cnm:duplicate-attribute');
  is(xlsx({ sheetData: `<row r="1" xmlns:a="urn:same" xmlns:b="urn:same" a:hidden="1" b:hidden="0"/>` }), 'cnm:bad-xml');
});

test('M5: an image that is XML is not read as a part of the document', () => {
  const svg = '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x"><svg/>';
  is(docx({ parts: { 'word/media/logo.svg': ['image/svg+xml', svg] } }), 'clean');
});

test('ids taken from the file are not printed when they are not ids', () => {
  const r = inspectDocument(xlsx({ sheetData: '<row r="Mario Rossi 333" hidden="1"/>' }));
  assert.doesNotMatch(r.value.findings[0].position, /Mario/);
});

/* ------------------------------------------------------------------- M6 */

const CENTRAL = Buffer.from([0x50, 0x4b, 1, 2]);
const reasonOf = (bytes, options) => inspectDocument(bytes, options).reason;
const word1 = () => officeEntries('word/document.xml', { 'word/document.xml': [TYPES.wordMain, wordDocument(plain)] });

test('M6: entries that overlap', () => {
  const inner = zip([{ name: 'b.xml', data: '<b/>', method: 0 }]);
  const innerEntry = inner.subarray(0, inner.indexOf(CENTRAL));
  const bytes = zip([{ name: 'a.xml', data: innerEntry, method: 0 }, { name: 'b.xml', data: '<b/>', method: 0 }], {});
  const second = bytes.indexOf(CENTRAL, bytes.lastIndexOf('a.xml'));
  bytes.writeUInt32LE(30 + 'a.xml'.length, second + 42);
  assert.equal(reasonOf(bytes), 'overlapping-entries');
});

test('M6: the directory, the names and the flags of an archive', () => {
  const good = zip(word1());
  const moved = Buffer.from(good);
  moved.writeUInt32LE(moved.readUInt32LE(moved.length - 6) - 1, moved.length - 6);
  assert.equal(reasonOf(moved), 'broken-archive');
  const long = Buffer.from(good);
  const first = long.indexOf(CENTRAL);
  long.writeUInt32LE(0x00100000, first + 20);
  long.writeUInt32LE(0x00100000, 18);
  assert.equal(reasonOf(long), 'truncated-archive');
  assert.equal(reasonOf(zip([{ name: 'a\u0001.xml', data: 'a' }])), 'unsafe-name');
  assert.equal(reasonOf(zip([{ name: 'a\\b.xml', data: 'a' }])), 'unsafe-name');
  assert.equal(reasonOf(zip([{ name: 'a.xml', data: 'a', flags: 0x40 }])), 'encrypted');
  assert.equal(reasonOf(zip([{ name: 'a.xml', data: 'a', localFlags: 1 }])), 'encrypted');
  assert.equal(reasonOf(good, { limits: { fileBytes: 100 } }), 'too-large');
});

test('M6: the limit that zlib itself enforces', () => {
  const r = inspectDocument(zip([{ name: 'a.xml', data: Buffer.alloc(100_000, 32), declaredSize: 10 }]));
  assert.equal(r.reason, 'grows-past-limit');
  assert.match(r.detail, /grows beyond/);
});

test('M6: XML that is not a tree', () => {
  const withPart = (xml) => verdict(docx({ parts: { 'word/x.xml': ['application/xml', xml] } }));
  assert.equal(withPart(`${'<a>'.repeat(300)}${'</a>'.repeat(300)}`), 'cnm:too-deep');
  assert.equal(withPart('<q:a/>'), 'cnm:bad-xml');
  assert.equal(withPart('<a/><b/>'), 'cnm:bad-xml');
  assert.equal(withPart('<a><b></b>'), 'cnm:truncated-part');
});

test('M6: a binary workbook, and the Strict namespaces', () => {
  is(officeFile('xl/workbook.bin', { 'xl/workbook.bin': ['application/vnd.ms-excel.sheet.binary.macroEnabled.main', 'x'] }), 'cnm:unknown-format');
  const strict = 'http://purl.oclc.org/ooxml/wordprocessingml/main';
  is(officeFile('word/document.xml', { 'word/document.xml': [TYPES.wordMain, wordDocument(word.p(word.run('a', '<w:vanish/>'))).replace(W, strict)] }), 'found:hidden-text');
});

test('M6: what the script refuses to open, and what it cleans before printing', () => {
  const folder = spawnSync(process.execPath, [SCRIPT, tmp()], { encoding: 'utf8' });
  assert.equal(folder.status, 2);
  assert.match(folder.stdout, /not a regular file/);
  const bytes = docx({ parts: { 'word/h‮x.xml': [TYPES.wordPart('header'), wordXml('hdr', paragraph('TBD'))] } });
  const r = spawnSync(process.execPath, [SCRIPT, onDisk(bytes)], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stdout, /‮/);
});

test('M6: the classes in the forms that had no test', () => {
  is(xlsx({ sheetAttrs: ' state="hidden"' }), 'found:hidden-sheets');
  is(xlsx({ sheetData: '<row r="1" ht="0" customHeight="1"/>' }), 'found:hidden-rows-columns');
  is(xlsx({ cols: '<cols><col min="1" max="1" width="0"/></cols>' }), 'found:hidden-rows-columns');
  is(xlsx({ parts: { 'xl/worksheets/sheet3.xml': [TYPES.sheet, `<worksheet xmlns="${S}"><sheetFormatPr zeroHeight="1"/></worksheet>`] } }), 'found:hidden-rows-columns');
  is(xlsx({ parts: { 'xl/worksheets/sheet3.xml': [TYPES.sheet, `<worksheet xmlns="${S}"><headerFooter><oddFooter>TBD</oddFooter></headerFooter></worksheet>`] } }), 'found:placeholders');
  const styles = (inner) => ({ 'word/styles.xml': [TYPES.wordPart('styles'), wordXml('styles', inner)] });
  is(docx({ parts: styles('<w:docDefaults><w:rPrDefault><w:rPr><w:vanish/></w:rPr></w:rPrDefault></w:docDefaults>') }), 'found:hidden-text');
  is(docx({ body: word.p(word.run('a', '<w:rStyle w:val="Secret"/>')), parts: styles('<w:style w:type="character" w:styleId="Secret"><w:rPr><w:vanish/></w:rPr></w:style>') }), 'found:hidden-text');
  const chain = Array.from({ length: 30 }, (_, i) => `<w:style w:styleId="s${i}">${i === 29 ? '<w:rPr><w:vanish/></w:rPr>' : `<w:basedOn w:val="s${i + 1}"/>`}</w:style>`).join('');
  is(docx({ body: word.p(word.run('a', '<w:rStyle w:val="s0"/>')), parts: styles(chain) }), 'found:hidden-text');
  is(docx({ body: '<w:sdt><w:sdtPr><w:showingPlcHdr/></w:sdtPr></w:sdt>' }), 'found:placeholders');
  is(docx({ body: word.p(`<w:customXmlInsRangeStart w:id="1"/>${word.run('a')}`) }), 'found:tracked-changes');
  is(xlsx({ parts: { 'xl/macrosheets/sheet1.xml': ['application/vnd.ms-excel.macrosheet+xml', '<xm/>'] } }), 'found:macros');
  is(pptx({ parts: { 'ppt/commentAuthors.xml': ['application/xml', `<p:cmAuthorLst xmlns:p="${P}"><p:cmAuthor id="0" name="Nadia"/></p:cmAuthorLst>`] } }), 'found:author');
  is(pptx({ parts: { 'ppt/diagrams/data1.xml': ['application/xml', `<dgm:dataModel xmlns:dgm="urn:d" xmlns:a="${A}"><a:p><a:r><a:t>TBD</a:t></a:r></a:p></dgm:dataModel>`] } }), 'found:placeholders');
});

// Protections that a removal run showed to be covered by nothing, or only by a second protection.
test('M6: each of these fails when its protection is taken out', () => {
  const good = zip(word1());
  const padded = Buffer.concat([good.subarray(0, good.length - 22), Buffer.from('junk'), good.subarray(good.length - 22)]);
  assert.match(inspectDocument(padded).detail, /not where the end record says/);
  for (const flags of [1, 0x40, 0x2000]) assert.equal(reasonOf(zip([{ name: 'a.xml', data: 'a', flags, localFlags: 0 }])), 'encrypted', `flags ${flags}`);
  assert.equal(reasonOf(zip([{ name: 'a.xml', data: 'a', localFlags: 1 }])), 'encrypted', 'local header only');
  for (const localFlags of [0x40, 0x2000]) assert.equal(reasonOf(zip([{ name: 'a.xml', data: 'a', localFlags }])), 'encrypted', `local ${localFlags}`);
  const many = docx({ parts: { 'word/x.xml': ['application/xml', `<x>${'<a/>'.repeat(1_100_000)}</x>`] } });
  assert.equal(verdict(many, { limits: { ratio: 100_000 } }), 'cnm:too-many-elements');
  is(docx({ parts: { 'word/c.dat': ['application/octet-stream', comment] }, extraRels: linked('comments', 'c.dat') }), 'found:comments');
  is(xlsx({ parts: { 'xl/other/m1.xml': ['application/vnd.ms-excel.macrosheet+xml', '<xm/>'] } }), 'found:macros');
});
