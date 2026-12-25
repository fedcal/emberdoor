/** The opaque metadata part that Google Sheets and Slides write in their exports. */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectDocument } from '../lib/documents/inspect.mjs';
import { report } from '../lib/documents/report.mjs';
import { xlsx, pptx } from './document-fixtures.mjs';

const BINARY = 'application/binary';
const data = Buffer.from([0x0a, 0x07, 0x08, 0x01, 0x12, 0x03, 0x61, 0x62, 0x63]);

const sheets = (path, type, link, content) => xlsx({
  parts: { [path]: [type, content] },
  extraRels: {
    'xl/_rels/workbook.xml.rels': [['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'sharedStrings', 'sharedStrings.xml'],
      ...(link ? [['rId9', link, path.slice('xl/'.length)]] : [])],
  },
});
const slides = (path, type, link, content) => pptx({
  parts: { [path]: [type, content] },
  extraRels: { 'ppt/_rels/presentation.xml.rels': [['rId1', 'slide', 'slides/slide1.xml'], ['rId9', link, path.slice('ppt/'.length)]] },
});

test('the metadata part of a Google export is named as not looked at', () => {
  for (const [bytes, part] of [
    [sheets('xl/metadata', BINARY, 'workbookmetadata', data), 'xl/metadata'],
    [slides('ppt/metadata', BINARY, 'presentationmetadata', data), 'ppt/metadata'],
  ]) {
    const r = inspectDocument(bytes);
    assert.equal(r.ok, true, r.detail);
    assert.deepEqual(r.value.findings, []);
    assert.match(report(r.value), new RegExp(`Parts not looked at: ${part}\\.`));
  }
});

test('anything else of that type stays unread', () => {
  const cases = {
    'XML under the disguise': sheets('xl/metadata', BINARY, 'workbookmetadata', '<w>TBD</w>'),
    'another path': sheets('xl/other', BINARY, 'workbookmetadata', data),
    'another link': sheets('xl/metadata', BINARY, 'image', data),
    'the link of the other format': sheets('xl/metadata', BINARY, 'presentationmetadata', data),
    'not linked': sheets('xl/metadata', BINARY, null, data),
    'another type': sheets('xl/metadata', 'application/x-unknown', 'workbookmetadata', data),
  };
  for (const [label, bytes] of Object.entries(cases)) assert.equal(inspectDocument(bytes).reason, 'unread-part', label);
});
