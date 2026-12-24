/**
 * An Office Open XML package: what kind of document it is, its parts with their content types, and
 * the relationships between them. Anything that cannot be read is could-not-measure.
 */
import { ok, cnm } from '../parse/result.mjs';
import { openZip } from './zip.mjs';
import { parseTree, walk, attr, newBudget, MAX_PART_BYTES } from './tree.mjs';
import { linkedKinds, classifyPart, isOpaqueMetadata, beginsAs } from './parts.mjs';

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

const RELS_PLACE = /(^|\/)_rels\/[^/]*\.rels$/i;
const relsSource = (name) => name.replace(/(^|\/)_rels\/([^/]*)\.rels$/i, '$1$2');

/** Elements that name another part by id, and that the reader of the file sees. */
const NAMES_A_PART = Object.freeze({ sheet: 'excel', sldId: 'powerpoint', headerReference: 'word', footerReference: 'word' });

/**
 * Two things that no list of parts shows: a file imported by an element, whatever its link is
 * typed as, and a sheet, slide, header or footer that is named and was not read.
 */
function unreadReference(parts, treeOf, main, byId) {
  const read = new Set(parts);
  for (const name of new Set([main, ...parts])) {
    for (const node of walk(treeOf(name))) {
      if (node.local === 'altChunk' && NS.word.includes(node.uri)) {
        return cnm('imported-content', 'the document imports another file into its text, which is not read');
      }
      const kind = NAMES_A_PART[node.local];
      if (!kind || !NS[kind].includes(node.uri)) continue;
      const link = byId.get(`${name}\n${relationshipId(node)}`);
      if (!link || link.external || !read.has(link.target)) {
        return cnm('missing-part', 'a sheet, slide, header or footer that the file names was not read');
      }
    }
  }
  return null;
}

export function openPackage(buf, limits) {
  const early = sniff(buf);
  if (early) return early;
  const zip = openZip(buf, limits);
  if (!zip.ok) return zip;
  const { names, read } = zip.value;
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const cache = new Map();
  const budget = newBudget();
  const xml = (name) => {
    if (cache.has(name)) return cache.get(name);
    const bytes = read(name, MAX_PART_BYTES);
    const tree = bytes.ok ? parseTree(bytes.value, budget) : bytes;
    const out = tree.ok ? tree : cnm(tree.reason, `${tree.detail} (${name})`);
    cache.set(name, out);
    return out;
  };

  if (!lower.has('[content_types].xml')) return cnm('not-office', 'the archive has no [Content_Types].xml: it is not a Word, Excel or PowerPoint file');
  const types = xml(lower.get('[content_types].xml'));
  if (!types.ok) return types;
  const byExtension = new Map();
  const byName = new Map();
  for (const node of types.value.children.filter((n) => n.uri === types.value.uri)) {
    if (node.local === 'Default') byExtension.set(String(attr(node, 'Extension')).toLowerCase(), attr(node, 'ContentType') ?? '');
    if (node.local === 'Override') byName.set(String(attr(node, 'PartName')).replace(/^\//, '').toLowerCase(), attr(node, 'ContentType') ?? '');
  }
  // Compared without parameters and in lower case, as media types are.
  const typeOf = (name) => (byName.get(name.toLowerCase()) ?? byExtension.get(name.split('.').pop().toLowerCase()) ?? '')
    .split(';')[0].trim().toLowerCase();

  const relationships = [];
  // Read as relationships and needing no other reading: in the place of a relationship part of
  // something that is there, and holding relationships. Every other name ending in .rels is a part.
  const relationshipParts = new Set();
  for (const name of names.filter((n) => RELS_PLACE.test(n))) {
    const tree = xml(name);
    if (!tree.ok) return tree;
    const source = relsSource(name);
    if (tree.value.local === 'Relationships' && (source === '' || lower.has(source.toLowerCase()))) {
      relationshipParts.add(name);
    }
    for (const node of tree.value.children.filter((n) => n.uri === tree.value.uri)) {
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

  const links = linkedKinds(relationships, names);
  if (!links.ok) return links;
  // Every part that can hold what is looked for is read now, so that one damaged part makes the
  // whole answer could-not-measure; so does a part whose kind nobody knows.
  const parts = [];
  const embedded = [];
  const opaque = [];
  // Refused after the reading, so that a file also imported by an element is reported as that.
  let unread = false;
  for (const name of names) {
    // The table of types itself has no type to be judged by, and has been read.
    if (name.toLowerCase() === '[content_types].xml') continue;
    // A part that something links to is read whatever its place, a relationship part or not.
    if (relationshipParts.has(name) && name !== main && !links.value.has(name.toLowerCase())) continue;
    let damaged = null;
    const content = () => {
      const bytes = read(name);
      if (!bytes.ok) damaged = bytes;
      return bytes.ok ? beginsAs(bytes.value) : { xml: false };
    };
    const linkedTo = links.value.get(name.toLowerCase());
    const closed = name !== main && isOpaqueMetadata(name, typeOf(name), content, linkedTo);
    const what = closed ? 'opaque' : classifyPart(typeOf(name), content, linkedTo, name === main);
    if (damaged) return damaged;
    if (closed) opaque.push(name);
    if (what === 'unknown') unread = true;
    if (what === 'embedded') embedded.push(name);
    if (what !== 'read') continue;
    const tree = xml(name);
    if (!tree.ok) return tree;
    parts.push(name);
  }
  const root = xml(main);
  if (!root.ok) return root;
  if (root.value.local !== ROOT_ELEMENT[kind] || !NS[kind].includes(root.value.uri)) {
    return cnm('unknown-structure', 'the main part uses a namespace or a root element that is not known');
  }
  const bySource = new Map();
  for (const r of relationships) {
    if (!bySource.has(r.source)) bySource.set(r.source, []);
    bySource.get(r.source).push(r);
  }
  const byId = new Map(relationships.map((r) => [`${r.source}\n${r.id}`, r]));
  const lost = unreadReference(parts, (name) => xml(name).value, main, byId);
  if (lost) return lost;
  if (unread) return cnm('unread-part', 'the file holds a part of a kind that is not read');
  return ok({
    kind, main, names, parts, typeOf, relationships, embedded, opaque,
    tree: (name) => xml(name).value,
    rel: (source, id) => byId.get(`${source}\n${id}`),
    relsOf: (source) => bySource.get(source) ?? [],
  });
}
