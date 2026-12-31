/** DOC-1: the check before sending, on files built here. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectDocument, CLASSES } from '../lib/documents/inspect.mjs';
import { isLocalTarget } from '../lib/documents/common.mjs';
import { MAX_PART_BYTES } from '../lib/documents/tree.mjs';
import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { checkResultProblems } from '../lib/checks.mjs';
import {
  zip, docx, xlsx, pptx, word, wordXml, TYPES, coreProps, appProps, customProps, HEADER, NAMESPACES,
} from './document-fixtures.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(CORE, 'scripts', 'document-check.mjs');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-doc-')); made.push(d); return d; };
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function onDisk(bytes, name = 'file.docx') {
  const file = path.join(tmp(), name);
  fs.writeFileSync(file, bytes);
  return file;
}
const check = (bytes, ...args) => spawnSync(process.execPath, [SCRIPT, onDisk(bytes), ...args], { encoding: 'utf8' });
const classesOf = (bytes, options) => {
  const r = inspectDocument(bytes, options);
  assert.equal(r.ok, true, JSON.stringify(r));
  return [...new Set(r.value.findings.map((f) => f.class))];
};

const custom = { 'docProps/custom.xml': [TYPES.custom, customProps('MatterNumber', 'ACME-7781')] };
const commentsPart = {
  'word/comments.xml': [TYPES.wordPart('comments'), wordXml('comments', `<w:comment w:id="0">${word.p(word.run('Do we really give 40 percent?'))}</w:comment>`)],
};

/** class -> [file that holds it, the same file without it, the part it is in] */
const PAIRS = {
  author: [docx({ parts: { 'docProps/core.xml': [TYPES.core, coreProps('<dc:creator>Nadia Verdi</dc:creator>')] } }), docx({ parts: { 'docProps/core.xml': [TYPES.core, coreProps('<dc:creator></dc:creator>')] } }), 'docProps/core.xml'],
  'custom-properties': [docx({ parts: custom }), docx(), 'docProps/custom.xml'],
  comments: [docx({ parts: commentsPart }), docx({ parts: { 'word/comments.xml': [TYPES.wordPart('comments'), wordXml('comments', '')] } }), 'word/comments.xml'],
  'local-links': [
    docx({ extraRels: { 'word/_rels/document.xml.rels': [['rId9', 'hyperlink', 'file:///Users/nadia/prices.xlsx', true]] } }),
    docx({ extraRels: { 'word/_rels/document.xml.rels': [['rId9', 'hyperlink', 'https://example.com/prices', true]] } }),
    'word/_rels/document.xml.rels',
  ],
  macros: [docx({ parts: { 'word/vbaProject.bin': [TYPES.vba, 'x'] } }), docx(), 'word/vbaProject.bin'],
  placeholders: [docx({ body: word.p(word.run('Price: TBD')) }), docx({ body: word.p(word.run('Price: 40')) }), 'word/document.xml'],
  'tracked-changes': [docx({ body: word.p(`<w:ins w:id="1" w:author="">${word.run('new')}</w:ins>`) }), docx({ body: word.p(word.run('new')) }), 'word/document.xml'],
  'hidden-text': [docx({ body: word.p(word.run('floor price', '<w:vanish/>')) }), docx({ body: word.p(word.run('floor price', '<w:vanish w:val="0"/>')) }), 'word/document.xml'],
  'hidden-sheets': [xlsx({ sheetAttrs: ' state="veryHidden"' }), xlsx({ sheetAttrs: ' state="visible"' }), 'xl/workbook.xml'],
  'hidden-rows-columns': [xlsx({ sheetData: '<row r="4" hidden="1"/>' }), xlsx({ sheetData: '<row r="4" hidden="0"/>' }), 'xl/worksheets/sheet1.xml'],
  'speaker-notes': [pptx({ notes: 'Do not mention the delay' }), pptx({ notes: '' }), 'ppt/notesSlides/notesSlide1.xml'],
  'hidden-slides': [pptx({ show: ' show="0"' }), pptx({ show: ' show="1"' }), 'ppt/slides/slide1.xml'],
};

test('there is a fixture pair for each of the 12 classes', () => {
  assert.deepEqual(Object.keys(PAIRS).sort(), Object.keys(CLASSES).sort());
});

for (const [cls, [holding, without, part]] of Object.entries(PAIRS)) {
  test(`${cls}: exit 1 naming the class, the part and the position; exit 0 without it`, () => {
    const found = check(holding);
    assert.equal(found.status, 1, found.stdout);
    const line = found.stdout.split('\n').find((l) => l.startsWith(`  ${cls}  `));
    assert.ok(line?.startsWith(`  ${cls}  ${part}, `), found.stdout);
    assert.deepEqual(classesOf(holding), [cls]);
    const clean = check(without);
    assert.equal(clean.status, 0, clean.stdout);
    assert.match(clean.stdout, /Result: review/);
  });
}

test('other places a class hides in', () => {
  const col = xlsx({ cols: '<cols><col min="3" max="4" hidden="true"/></cols>' });
  assert.deepEqual(classesOf(col), ['hidden-rows-columns']);
  const styled = docx({
    body: `<w:p><w:pPr><w:pStyle w:val="Internal"/></w:pPr>${word.run('margin 62')}</w:p>`,
    parts: { 'word/styles.xml': [TYPES.wordPart('styles'), wordXml('styles', '<w:style w:type="paragraph" w:styleId="Base"><w:rPr><w:vanish/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Internal"><w:basedOn w:val="Base"/></w:style>')] },
  });
  assert.deepEqual(classesOf(styled), ['hidden-text']);
  const formatting = docx({ body: `<w:p><w:pPr><w:pPrChange w:id="2"><w:pPr/></w:pPrChange></w:pPr>${word.run('x')}</w:p>` });
  assert.deepEqual(classesOf(formatting), ['tracked-changes']);
  const header = docx({ parts: { 'word/header1.xml': [TYPES.wordPart('header'), wordXml('hdr', word.p(word.run('TODO client name')))] } });
  assert.deepEqual(classesOf(header), ['placeholders']);
  const company = docx({ parts: { 'docProps/app.xml': [TYPES.app, appProps('<Company>Rossi</Company>')] } });
  assert.deepEqual(classesOf(company), ['author']);
  const cellComment = xlsx({
    parts: { 'xl/comments1.xml': [TYPES.sheetComments, `${HEADER}<comments xmlns="${NAMESPACES.S}"><authors><author></author></authors><commentList><comment ref="B2" authorId="0"><text><r><t>check this</t></r></text></comment></commentList></comments>`] },
    extraRels: { 'xl/worksheets/_rels/sheet1.xml.rels': [['rId1', 'comments', '../comments1.xml']] },
  });
  assert.deepEqual(classesOf(cellComment), ['comments']);
});

test('a placeholder split over several pieces of text is found, in the three formats', () => {
  for (const file of [
    docx({ body: word.p(word.run('Lorem'), word.run(' ip', '<w:b/>'), word.run('sum dolor')) }),
    xlsx({ strings: '<si><r><t>Lorem ip</t></r><r><t>sum</t></r></si>' }),
    pptx({ runs: ['Lo', 'rem ipsum'] }),
  ]) assert.deepEqual(classesOf(file), ['placeholders']);
});

test('a word that only contains a placeholder is not one, and the list can be replaced', () => {
  assert.deepEqual(classesOf(docx({ body: word.p(word.run('Autodesk methodology: todos')) })), []);
  const file = onDisk('ACME\n', 'list.txt');
  const r = check(docx({ body: word.p(word.run('Dear ACME')) }), '--placeholders', file);
  assert.equal(r.status, 1, r.stdout);
});

test('an allowed name and an allowed class do not fail the run', () => {
  const [holding] = PAIRS.author;
  assert.equal(check(holding, '--allow-name', 'nadia verdi').status, 0);
  const [tracked] = PAIRS['tracked-changes'];
  const r = check(tracked, '--allow', 'tracked-changes');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /Allowed for this run:\n {2}tracked-changes/);
  assert.match(r.stdout, /Allowed: tracked-changes\./);
  assert.equal(check(tracked, '--allow', 'nothing-like-this').status, 2);
});

test('names, addresses and comment text are masked unless --show', () => {
  for (const [cls, secret] of [['author', 'Nadia Verdi'], ['custom-properties', 'ACME-7781'], ['comments', '40 percent'], ['local-links', 'nadia/prices'], ['speaker-notes', 'the delay']]) {
    const [holding] = PAIRS[cls];
    assert.ok(!check(holding).stdout.includes(secret), cls);
    assert.ok(check(holding, '--show').stdout.includes(secret), cls);
  }
});

test('text from the file cannot send control characters to the terminal', () => {
  const r = check(docx({ parts: { 'docProps/custom.xml': [TYPES.custom, customProps('a&#x1b;[2J', 'b&#x202e;c')] } }), '--show');
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stdout, /[\u001b\u202e]/);
});

test('exit 0 says what was and was not looked at, and no output calls a file safe', () => {
  const clean = check(docx()).stdout;
  assert.match(clean, /Looked at: author, .*hidden-text\./);
  assert.match(clean, /Not looked at: white text on white, text inside pictures/);
  for (const [holding, without] of Object.values(PAIRS)) {
    for (const bytes of [holding, without]) assert.doesNotMatch(check(bytes).stdout, /\bsafe\b|clean to send|compliant|\bpass(ed)?\b/i);
  }
});

test('an embedded workbook that nobody opened is not measured, unless that is allowed by name', () => {
  const book = (name, more = {}) => pptx({
    ...more,
    parts: { [`ppt/embeddings/${name}`]: [`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, xlsx()] },
    extraRels: { 'ppt/slides/_rels/slide1.xml.rels': [['rId5', 'package', `../embeddings/${name}`]] },
  });
  const r = check(book('Sheet1.xlsx'));
  assert.equal(r.status, 2, r.stdout);
  assert.match(r.stdout, /Embedded files not checked: 1 \(ppt\/embeddings\/Sheet1\.xlsx\)\./);
  assert.match(r.stdout, /Result: could not measure: 1 embedded file\(s\) not checked\..*--allow embedded-files.*Exit 2\.$/m);
  const notes = book('Sheet1.xlsx', { notes: 'Do not mention the delay' });
  assert.equal(check(notes, '--allow', 'speaker-notes').status, 2, 'another note allowed does not cover it');
  const both = check(notes);
  assert.equal(both.status, 1, 'something found beside something not opened is a fault (ROADMAP 5.26)');
  assert.match(both.stdout, /Result: 1 item\(s\).*could not measure: 1 embedded file\(s\) not checked.*--allow embedded-files.*Exit 1\.$/m);
  assert.match(both.stdout, /speaker-notes {2}ppt.*1 item\(s\) in 1 class/s, 'what was found is still printed');
  assert.equal(check(notes, '--allow', 'embedded-files').status, 1);
  const allowed = check(notes, '--allow', 'speaker-notes,embedded-files');
  assert.equal(allowed.status, 0, allowed.stdout);
  assert.match(allowed.stdout, /Embedded files not checked: 1 .*Result: review\. .*1 embedded file\(s\) not checked.*Exit 0\.$/sm);
  assert.doesNotMatch(check(book('a\u202eb\u001bc.xlsx')).stdout, /[\u001b\u202e]/);
  assert.doesNotMatch(check(pptx()).stdout, /mbedded file/);
});

const PART = '[Content_Types].xml';
const bomb = Buffer.alloc(8 * 1024 * 1024, 0x20);
const whole = docx();
const patched = (bytes, at, value) => { const copy = Buffer.from(bytes); copy.writeUInt16LE(value, copy.length - 22 + at); return copy; };
const HOSTILE = {
  'a PDF': ['pdf', Buffer.from('%PDF-1.7\n%...')],
  'an old or password-locked file': ['compound-file', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0])],
  'a text file': ['not-office', Buffer.from('hello')],
  'another kind of ZIP': ['not-office', zip([{ name: 'a.txt', data: 'a' }])],
  'a truncated archive': ['truncated-archive', whole.subarray(0, whole.length - 30)],
  'a ZIP64 archive': ['unsupported-zip64', patched(whole, 10, 0xffff)],
  'a multi-disk archive': ['unsupported-multi-disk', patched(whole, 4, 1)],
  'a path that climbs out': ['unsafe-name', zip([{ name: '../../evil.xml', data: 'a' }])],
  'an absolute path': ['unsafe-name', zip([{ name: '/etc/passwd', data: 'a' }])],
  'two entries with one name': ['duplicate-name', zip([{ name: PART, data: 'a' }, { name: PART.toUpperCase(), data: 'b' }])],
  'a part that grows past its declared size': ['grows-past-limit', zip([{ name: PART, data: bomb, declaredSize: 100 }])],
  'a part that claims an enormous ratio': ['suspicious-ratio', zip([{ name: PART, data: bomb }])],
  'a part above the size limit': ['too-large', zip([{ name: PART, data: 'a', declaredSize: 0x7fffffff }])],
  'an unknown compression method': ['unknown-compression', zip([{ name: PART, data: 'a', method: 12 }])],
  'an encrypted entry': ['encrypted', zip([{ name: PART, data: 'a', flags: 1 }])],
  'a local header that disagrees': ['header-mismatch', zip([{ name: PART, data: 'a', localName: '[Content_Types].xmm' }])],
  'a wrong CRC': ['broken-entry', zip([{ name: PART, data: 'abc', declaredCrc: 1 }])],
  'a DOCTYPE': ['doctype', docx({ body: '', parts: { 'word/header1.xml': [TYPES.wordPart('header'), `${HEADER}<!DOCTYPE x><w:hdr xmlns:w="${NAMESPACES.W}"/>`] } })],
  'an external entity': ['unknown-entity', docx({ body: '', parts: { 'word/header1.xml': [TYPES.wordPart('header'), `${HEADER}<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><w:hdr xmlns:w="${NAMESPACES.W}">&a;</w:hdr>`] } })],
  'a damaged part': ['bad-xml', docx({ body: '<w:p></w:r>' })],
  'a main part in an unknown namespace': ['unknown-structure', zip([
    { name: PART, data: `<Types><Override PartName="/word/document.xml" ContentType="${TYPES.wordMain}"/></Types>` },
    { name: '_rels/.rels', data: '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', data: '<document xmlns="urn:other"/>' },
  ])],
};

for (const [label, [reason, bytes]] of Object.entries(HOSTILE)) {
  test(`could not measure: ${label}`, () => {
    const r = check(bytes);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, new RegExp(`could not measure \\(${reason}\\)`), r.stdout);
  });
}

test('could not measure wins over a finding: one damaged part gives 2, not 1', () => {
  const bytes = docx({ body: word.p(word.run('TBD')), parts: { 'word/footer1.xml': [TYPES.wordPart('footer'), '<w:ftr'] } });
  assert.equal(check(bytes).status, 2);
});

test('no random damage turns into an answer other than 0, 1 or 2', () => {
  const [holding] = PAIRS.comments;
  for (let i = 0; i < holding.length; i += 7) {
    const broken = Buffer.from(holding);
    broken[i] ^= 0xff;
    const r = inspectDocument(broken);
    assert.ok(r.ok || r.status === 'could-not-measure', `byte ${i}`);
    assert.notEqual(r.reason, 'internal-error', `byte ${i}: ${r.detail}`);
  }
});

test('the check changes nothing and writes nothing', () => {
  const [holding] = PAIRS.comments;
  const file = onDisk(holding);
  const hash = () => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const before = [hash(), fs.readdirSync(path.dirname(file))];
  const r = spawnSync(process.execPath, [SCRIPT, file], { cwd: path.dirname(file), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.deepEqual([hash(), fs.readdirSync(path.dirname(file))], before);
});

test('the check imports nothing that writes, starts a program or opens a connection', () => {
  const sources = [SCRIPT, ...['zip', 'tree', 'package', 'parts', 'common', 'word', 'excel', 'powerpoint', 'inspect', 'report'].map((n) => path.join(CORE, 'lib', 'documents', `${n}.mjs`))];
  for (const file of sources) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /node:(child_process|net|http|https|dgram|tls|dns|worker_threads)|\bfetch\(/, file);
    assert.doesNotMatch(text, /\.(write|append|mkdir|rm|unlink|rename|copy|createWrite)\w*\(/, file);
  }
});

test('emberdoor document check: exit codes, and a record that validates and holds no names', () => {
  const root = tmp();
  const env = { ...process.env, EMBERDOOR_PROJECT_DIR: root };
  const cli = (...args) => spawnSync(process.execPath, [CLI, 'document', ...args], { cwd: root, env, encoding: 'utf8' });
  fs.writeFileSync(path.join(root, 'offer.docx'), PAIRS.comments[0]);
  fs.writeFileSync(path.join(root, 'clean.docx'), docx());
  assert.equal(cli('check', 'offer.docx').status, 1);
  assert.equal(cli('check', 'missing.docx').status, 2);
  assert.equal(cli('check').status, 2);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false, 'without --record nothing is written');
  const record = () => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'blackboard', 'checks', 'emberdoor-core.document-check.json'), 'utf8'));
  assert.equal(cli('check', 'offer.docx', '--show', '--record').status, 1);
  assert.equal(record().status, 'fail');
  assert.doesNotMatch(JSON.stringify(record()), /40 percent/);
  assert.equal(cli('check', 'clean.docx', '--allow', 'comments', '--record').status, 0);
  const kept = record();
  assert.equal(kept.status, 'review');
  assert.equal(kept.heuristic, true);
  assert.ok(kept.args.includes('--allow') && kept.args.includes('comments'));
  const schema = loadSchema('check-result.v1', path.join(CORE, 'schemas'));
  assert.deepEqual([...validate(schema.schema, kept, { schemaDir: schema.dir }), ...checkResultProblems(kept)], []);
});

test('which link targets count as the author\'s own computer or network', () => {
  for (const t of ['file:///C:/x', 'C:\\a\\b.xlsx', '\\\\server\\share', '/Users/x/a', '../other.xlsx', 'http://intranet/page', 'http://192.168.1.2/a', 'https://files.acme.local/x']) assert.equal(isLocalTarget(t), true, t);
  for (const t of ['https://example.com/a', 'mailto:a@b.it', '#bookmark', 'http://172.217.0.1/']) assert.equal(isLocalTarget(t), false, t);
});

test('two entries that share their bytes, and too many entries, are refused', () => {
  const bytes = zip([{ name: 'a.xml', data: 'aaaa' }, { name: 'b.xml', data: 'aaaa' }]);
  const first = bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  const second = bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2]), first + 4);
  bytes.writeUInt32LE(0, second + 42); // the second entry now points at the first one's local header
  assert.ok(['header-mismatch', 'overlapping-entries'].includes(inspectDocument(bytes).reason));
  assert.equal(inspectDocument(docx(), { limits: { entries: 2 } }).reason, 'too-many-entries');
  assert.equal(inspectDocument(docx(), { limits: { totalBytes: 100 } }).reason, 'too-large');
});

test('a part above the size the XML reader accepts is could-not-measure', () => {
  const text = randomBytes(14 * 1024 * 1024).toString('base64');
  assert.ok(text.length > MAX_PART_BYTES);
  const r = check(docx({ body: word.p(word.run(text)) }));
  assert.equal(r.status, 2, r.stdout);
  assert.match(r.stdout, /could not measure \(too-large\)/);
});
