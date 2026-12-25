/** Office files built by the tests themselves: a small ZIP writer, honest or lying on request. */
import zlib from 'node:zlib';
import { crc32 } from '../lib/documents/zip.mjs';

/**
 * entries: [{ name, data, method = 8, flags, declaredSize, declaredCrc, localName }]. The overrides
 * write a value that does not match the data, to build a hostile archive.
 */
export function zip(entries, { comment = '' } = {}) {
  const locals = [];
  const central = [];
  let offset = 0;
  let listed = entries.length;
  for (const e of entries) {
    const data = Buffer.from(e.data ?? '');
    const method = e.method ?? 8;
    let packed = method === 8 ? zlib.deflateRawSync(data) : data;
    if (e.trailing) packed = Buffer.concat([packed, Buffer.from(e.trailing)]);
    const name = Buffer.from(e.name);
    const localName = Buffer.from(e.localName ?? e.name);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    const flags = (e.flags ?? 0) | (e.descriptor ? 8 : 0);
    common.writeUInt16LE(flags, 2);
    common.writeUInt16LE(method, 4);
    common.writeUInt32LE(e.declaredCrc ?? crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(e.declaredSize ?? data.length, 18);
    common.writeUInt16LE(localName.length, 22);
    const local = Buffer.alloc(4);
    local.writeUInt32LE(0x04034b50, 0);
    const inLocal = Buffer.from(common);
    if (e.localFlags !== undefined) inLocal.writeUInt16LE(e.localFlags, 2);
    // A streamed entry leaves CRC and sizes empty in front and writes them after the data.
    let after = Buffer.alloc(0);
    if (e.descriptor) {
      inLocal.fill(0, 10, 22);
      after = Buffer.alloc(16);
      after.writeUInt32LE(0x08074b50, 0);
      common.copy(after, 4, 10, 22);
      if (e.descriptorCrc !== undefined) after.writeUInt32LE(e.descriptorCrc, 4);
      if (e.descriptor === 'bare') after = after.subarray(4);
    }
    locals.push(local, inLocal, localName, packed, after);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    common.copy(head, 6, 0, 22);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    if (e.unlisted) listed -= 1;
    else central.push(head, name);
    offset += 30 + localName.length + packed.length + after.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(listed, 8);
  end.writeUInt16LE(listed, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(Buffer.byteLength(comment), 20);
  return Buffer.concat([...locals, directory, end, Buffer.from(comment)]);
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OFFICE = 'application/vnd.openxmlformats-officedocument';
export const TYPES = {
  wordMain: `${OFFICE}.wordprocessingml.document.main+xml`,
  wordPart: (kind) => `${OFFICE}.wordprocessingml.${kind}+xml`,
  sheetMain: `${OFFICE}.spreadsheetml.sheet.main+xml`,
  sheet: `${OFFICE}.spreadsheetml.worksheet+xml`,
  strings: `${OFFICE}.spreadsheetml.sharedStrings+xml`,
  sheetComments: `${OFFICE}.spreadsheetml.comments+xml`,
  slidesMain: `${OFFICE}.presentationml.presentation.main+xml`,
  slide: `${OFFICE}.presentationml.slide+xml`,
  notes: `${OFFICE}.presentationml.notesSlide+xml`,
  slideComments: `${OFFICE}.presentationml.comments+xml`,
  core: 'application/vnd.openxmlformats-package.core-properties+xml',
  app: `${OFFICE}.extended-properties+xml`,
  custom: `${OFFICE}.custom-properties+xml`,
  vba: 'application/vnd.ms-office.vbaProject',
};

export const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
  .map(([id, type, target, external]) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

/** parts: { path: [contentType, data] }; extraRels: { relsPath: list }. A null type gives no Override. */
export function officeEntries(main, parts, extraRels = {}) {
  const overrides = Object.entries(parts).filter(([, [type]]) => type !== null)
    .map(([name, [type]]) => `<Override PartName="/${name}" ContentType="${type}"/>`).join('');
  const types = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides}</Types>`;
  return [
    { name: '[Content_Types].xml', data: types },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', main]]) },
    ...Object.entries(parts).map(([name, [, data]]) => ({ name, data })),
    ...Object.entries(extraRels).map(([name, list]) => ({ name, data: rels(list) })),
  ];
}

export function officeFile(main, parts, extraRels = {}) {
  return zip(officeEntries(main, parts, extraRels));
}

const run = (text, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
export const word = { run, p: (...runs) => `<w:p>${runs.join('')}</w:p>` };
export const wordDocument = (body) => `${HEAD}<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body}</w:body></w:document>`;
export const wordXml = (root, body) => `${HEAD}<w:${root} xmlns:w="${W}">${body}</w:${root}>`;

export function docx({ body = word.p(run('Offer for the client.')), parts = {}, extraRels = {} } = {}) {
  return officeFile('word/document.xml', { 'word/document.xml': [TYPES.wordMain, wordDocument(body)], ...parts }, extraRels);
}

export function xlsx({ sheetAttrs = '', sheetData = '<row r="1"><c r="A1" t="s"><v>0</v></c></row>', cols = '', strings = '<si><t>Budget</t></si>', parts = {}, extraRels = {} } = {}) {
  return officeFile('xl/workbook.xml', {
    'xl/workbook.xml': [TYPES.sheetMain, `${HEAD}<workbook xmlns="${S}" xmlns:r="${R}"><sheets><sheet name="Totals" sheetId="1" r:id="rId1"/><sheet name="Margins" sheetId="2" r:id="rId2"${sheetAttrs}/></sheets></workbook>`],
    'xl/worksheets/sheet1.xml': [TYPES.sheet, `${HEAD}<worksheet xmlns="${S}">${cols}<sheetData>${sheetData}</sheetData></worksheet>`],
    'xl/worksheets/sheet2.xml': [TYPES.sheet, `${HEAD}<worksheet xmlns="${S}"><sheetData/></worksheet>`],
    'xl/sharedStrings.xml': [TYPES.strings, `${HEAD}<sst xmlns="${S}">${strings}</sst>`],
    ...parts,
  }, {
    'xl/_rels/workbook.xml.rels': [['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'sharedStrings', 'sharedStrings.xml']],
    ...extraRels,
  });
}

const shape = (text, ph = '') => `<p:sp><p:nvSpPr><p:nvPr>${ph ? `<p:ph type="${ph}"/>` : ''}</p:nvPr></p:nvSpPr><p:txBody><a:p>${text.map((t) => `<a:r><a:t>${t}</a:t></a:r>`).join('')}</a:p></p:txBody></p:sp>`;
const page = (root, body, extra = '') => `${HEAD}<p:${root} xmlns:p="${P}" xmlns:a="${A}"${extra}><p:cSld><p:spTree>${body}</p:spTree></p:cSld></p:${root}>`;

export function pptx({ show = '', runs = ['Quarterly plan'], notes = null, parts = {}, extraRels = {} } = {}) {
  return officeFile('ppt/presentation.xml', {
    'ppt/presentation.xml': [TYPES.slidesMain, `${HEAD}<p:presentation xmlns:p="${P}" xmlns:r="${R}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>`],
    'ppt/slides/slide1.xml': [TYPES.slide, page('sld', shape(runs), show)],
    ...(notes === null ? {} : { 'ppt/notesSlides/notesSlide1.xml': [TYPES.notes, page('notes', shape(['7'], 'sldNum') + shape([notes], 'body'))] }),
    ...parts,
  }, {
    'ppt/_rels/presentation.xml.rels': [['rId1', 'slide', 'slides/slide1.xml']],
    ...(notes === null ? {} : {
      'ppt/slides/_rels/slide1.xml.rels': [['rId2', 'notesSlide', '../notesSlides/notesSlide1.xml']],
      'ppt/notesSlides/_rels/notesSlide1.xml.rels': [['rId1', 'slide', '../slides/slide1.xml']],
    }),
    ...extraRels,
  });
}

export const coreProps = (inner) => `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">${inner}</cp:coreProperties>`;
export const appProps = (inner) => `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${inner}</Properties>`;
export const customProps = (name, value) => `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="${name}"><vt:lpwstr>${value}</vt:lpwstr></property></Properties>`;
export const HEADER = HEAD;
export const NAMESPACES = { W, S, P, A };
