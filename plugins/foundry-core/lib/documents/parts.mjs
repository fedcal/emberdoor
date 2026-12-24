/**
 * What to do with each part of a package: read it, leave it because it is a known kind that holds no
 * text looked for, or say that it was not read, which forbids a clean answer.
 */
import { ok, cnm } from '../parse/result.mjs';

/** Relationships whose target the check relies on: always read, whatever its path or type. */
const RELIED_ON = new Set([
  'officeDocument', 'header', 'footer', 'footnotes', 'endnotes', 'comments', 'threadedComment', 'commentAuthors', 'authors', 'person',
  'styles', 'numbering', 'settings', 'glossaryDocument', 'worksheet', 'chartsheet', 'dialogsheet', 'sharedStrings', 'drawing', 'chart',
  'chartEx', 'diagramData', 'diagramDrawing', 'slide', 'notesSlide', 'connections', 'pivotCacheDefinition', 'revisionHeaders',
  'custom-properties', 'core-properties', 'extended-properties',
]);
/** Relationships to things that are not text of the document. */
const BINARY_LINKS = new Set([
  'image', 'hdphoto', 'vbaProject', 'oleObject', 'package', 'printerSettings', 'font', 'audio', 'video', 'media', 'thumbnail',
  'attachedToolbars', 'activeXControlBinary', 'customProperty', 'vbaProjectSignature', 'signature', 'origin',
]);
const BINARY_TYPE = /^(image|audio|video|font)\/|font|vbaproject|printersettings|oleobject|activex$|customproperty$|digital-signature|attachedtoolbars/;
const HEAD_BYTES = 64 * 1024;
/** What may stand before the first element. */
const PROLOG = /\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^[>]*(?:\[[\s\S]*?\]\s*)?>/y;

/** Whether the content of a part begins as XML, and the name of its first element. */
export function beginsAs(bytes) {
  const head = bytes.subarray(0, HEAD_BYTES);
  const wide = (head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff);
  const text = new TextDecoder(wide ? (head[0] === 0xff ? 'utf-16le' : 'utf-16be') : 'utf-8').decode(head).replace(/^\s+/, '');
  if (!/^<[?!A-Za-z_]/.test(text)) return { xml: false };
  let at = 0;
  for (PROLOG.lastIndex = 0; PROLOG.test(text);) at = PROLOG.lastIndex;
  const root = /^<([A-Za-z_][\w.-]*)(?::([A-Za-z_][\w.-]*))?[\s/>]/.exec(text.slice(at, at + 200));
  return { xml: true, prefix: root?.[2] ? root[1] : '', root: root?.[2] ?? root?.[1] };
}

/**
 * Lower-cased target -> the set of relationship types that point at it. A relied-on target that is
 * not in the archive, or an imported document, is could-not-measure.
 */
export function linkedKinds(relationships, names) {
  const present = new Set(names.map((n) => n.toLowerCase()));
  const links = new Map();
  for (const r of relationships) {
    if (r.type === 'aFChunk') return cnm('imported-content', 'the document imports another file into its text, which is not read');
    if (r.external) {
      // What the check relies on has to be in the file: an external one cannot be read.
      if (RELIED_ON.has(r.type)) return cnm('missing-part', 'a part the document refers to is outside the file');
      continue;
    }
    const key = r.target.toLowerCase();
    if (RELIED_ON.has(r.type) && !present.has(key)) return cnm('missing-part', 'a part the document refers to is not there');
    if (!links.has(key)) links.set(key, new Set());
    links.get(key).add(r.type);
  }
  return ok(links);
}

/** The binary part that Google Sheets and Slides write: its place and the one link it may have. */
const OPAQUE = new Map([['xl/metadata', 'workbookmetadata'], ['ppt/metadata', 'presentationmetadata']]);

/** True for that part only. It is left closed and named in the output. */
export function isOpaqueMetadata(name, type, content, links = new Set()) {
  return type === 'application/binary' && links.size === 1 && links.has(OPAQUE.get(name)) && !content().xml;
}

/**
 * 'read', 'skip', 'embedded' (skipped and counted) or 'unknown'. The proof is the declared content
 * type, then what the part holds (`content()`, the result of beginsAs). Its name proves nothing, and
 * a part whose content is not what its type says is 'unknown'.
 */
export function classifyPart(type, content, links = new Set(), isMain = false) {
  const kinds = [...links];
  if (isMain || kinds.some((k) => RELIED_ON.has(k))) return 'read';
  // The two kinds written as XML that are not read: each has to be what its type says.
  if (type === 'image/svg+xml') return content().root === 'svg' ? 'skip' : 'unknown';
  if (/vml/.test(type)) {
    const { xml, root, prefix } = content();
    return xml && (root === 'xml' || prefix === 'v') ? 'skip' : 'unknown';
  }
  if (/[+/]xml$/.test(type)) {
    // Data another program keeps inside the file, linked only as such.
    const data = type === 'application/xml' && kinds.length > 0 && kinds.every((k) => /^customXml/.test(k));
    return data ? 'skip' : 'read';
  }
  // Says nothing about what it holds, so no link makes it a known kind: see isOpaqueMetadata.
  if (type === 'application/binary') return 'unknown';
  const binaryLink = kinds.some((k) => BINARY_LINKS.has(k));
  // XML under a type that is not XML, or under none: nobody says what it is.
  if (content().xml) return 'unknown';
  if (links.has('package') || links.has('oleObject') || /oleobject/.test(type)) return 'embedded';
  if (/^text\/|\/rtf$/.test(type)) return 'unknown';
  return BINARY_TYPE.test(type) || binaryLink ? 'skip' : 'unknown';
}
