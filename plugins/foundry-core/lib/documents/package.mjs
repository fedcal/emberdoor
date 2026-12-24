/**
 * An Office Open XML package: what kind of document it is, its parts with their content types, and
 * the relationships between them. Anything that cannot be read is could-not-measure.
 */
import { ok, cnm } from '../parse/result.mjs';
import { openZip } from './zip.mjs';
import { parseTree, attr, MAX_PART_BYTES } from './tree.mjs';

const REL_NS = [
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  'http://purl.oclc.org/ooxml/officeDocument/relationships',
];
export const NS = Object.freeze({
  word: ['http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'http://purl.oclc.org/ooxml/wordprocessingml/main'],
  excel: ['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main'],
  powerpoint: ['http://schemas.openxmlformats.org/presentationml/2006/main', 'http://purl.oclc.org/ooxml/presentationml/main'],
});
const ROOT_ELEMENT = Object.freeze({ word: 'document', excel: 'workbook', powerpoint: 'presentation' });
export const relationshipId = (node) => node.attrs.find((a) => a.local === 'id' && REL_NS.includes(a.uri))?.value;

const COMPOUND = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

/** What the first bytes say, before any ZIP reading. */
function sniff(buf) {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return cnm('pdf', 'PDF files are not checked');
  if (buf.subarray(0, 8).equals(COMPOUND)) {
    return cnm('compound-file', 'this is an old .doc, .xls or .ppt file, or an office file locked with a password');
  }
  if (buf.subarray(0, 2).toString('latin1') !== 'PK') return cnm('not-office', 'this is not a Word, Excel or PowerPoint file');
  return null;
}

const resolveTarget = (source, target) => {
  const parts = target.startsWith('/') ? [] : source.split('/').slice(0, -1);
  for (const step of target.split('/')) {
    if (step === '' || step === '.') continue;
    if (step === '..') parts.pop();
    else parts.push(step);
  }
  return parts.join('/');
};

const relsSource = (name) => name.replace(/(^|\/)_rels\/([^/]*)\.rels$/, '$1$2');

export function openPackage(buf, limits) {
  const early = sniff(buf);
  if (early) return early;
  const zip = openZip(buf, limits);
  if (!zip.ok) return zip;
  const { names, read } = zip.value;
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const cache = new Map();
  const xml = (name) => {
    if (cache.has(name)) return cache.get(name);
    const bytes = read(name, MAX_PART_BYTES);
    const tree = bytes.ok ? parseTree(bytes.value) : bytes;
    const out = tree.ok ? tree : cnm(tree.reason, `${tree.detail} (${name})`);
    cache.set(name, out);
    return out;
  };

  if (!lower.has('[content_types].xml')) return cnm('not-office', 'the archive has no [Content_Types].xml: it is not a Word, Excel or PowerPoint file');
  const types = xml(lower.get('[content_types].xml'));
  if (!types.ok) return types;
  const byExtension = new Map();
  const byName = new Map();
  for (const node of types.value.children) {
    if (node.local === 'Default') byExtension.set(String(attr(node, 'Extension')).toLowerCase(), attr(node, 'ContentType') ?? '');
    if (node.local === 'Override') byName.set(String(attr(node, 'PartName')).replace(/^\//, '').toLowerCase(), attr(node, 'ContentType') ?? '');
  }
  const typeOf = (name) => byName.get(name.toLowerCase()) ?? byExtension.get(name.split('.').pop().toLowerCase()) ?? '';

  const relationships = [];
  for (const name of names.filter((n) => /(^|\/)_rels\/[^/]*\.rels$/i.test(n))) {
    const tree = xml(name);
    if (!tree.ok) return tree;
    const source = relsSource(name);
    for (const node of tree.value.children) {
      const external = attr(node, 'TargetMode') === 'External';
      const target = attr(node, 'Target') ?? '';
      let resolved = target;
      if (!external) {
        const plain = resolveTarget(source, target);
        resolved = lower.get(plain.toLowerCase()) ?? plain;
      }
      relationships.push({ part: name, source, id: attr(node, 'Id'), type: (attr(node, 'Type') ?? '').split('/').pop(), external, target: resolved });
    }
  }

  const main = relationships.find((r) => r.source === '' && r.type === 'officeDocument' && !r.external)?.target;
  if (!main || !lower.has(main.toLowerCase())) return cnm('not-office', 'the package names no main document');
  const mainType = typeOf(main);
  const kind = /wordprocessingml|ms-word/.test(mainType) ? 'word'
    : /spreadsheetml|ms-excel/.test(mainType) ? 'excel'
      : /presentationml|ms-powerpoint/.test(mainType) ? 'powerpoint' : null;
  if (!kind || mainType.includes('binary')) return cnm('unknown-format', 'the main part is not a Word, Excel or PowerPoint document that can be read');

  // Every XML part is read now, so that one damaged part makes the whole answer could-not-measure.
  // customXml holds data of other programs, and VML drawings are not always well-formed XML.
  const parts = names.filter((n) => !/^customxml\//i.test(n) && !/\.(rels|vml)$/i.test(n) && !/vmlDrawing/i.test(typeOf(n))
    && (/\.xml$/i.test(n) || /\+xml$/.test(typeOf(n))));
  for (const name of parts) {
    const tree = xml(name);
    if (!tree.ok) return tree;
  }
  const root = xml(main);
  if (!root.ok) return root;
  if (root.value.local !== ROOT_ELEMENT[kind] || !NS[kind].includes(root.value.uri)) {
    return cnm('unknown-structure', 'the main part uses a namespace or a root element that is not known');
  }
  for (const r of relationships) {
    if (!r.external && r.source === main && ['worksheet', 'slide', 'header', 'footer', 'comments'].includes(r.type) && !lower.has(r.target.toLowerCase())) {
      return cnm('missing-part', 'a part the document refers to is not there');
    }
  }
  return ok({
    kind, main, names, parts, typeOf, relationships,
    tree: (name) => xml(name).value,
  });
}
