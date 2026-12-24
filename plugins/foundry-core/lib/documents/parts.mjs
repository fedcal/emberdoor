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
const MEDIA_NAME = /\.(png|jpe?g|jfif|gif|bmp|tiff?|emf|wmf|wdp|svg|ico|wav|mp3|mp4|m4a|mov|avi)$/i;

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

/** 'read', 'skip', 'embedded' (skipped and counted) or 'unknown'. */
export function classifyPart(name, type, links = new Set(), isMain = false) {
  const kinds = [...links];
  if (isMain || kinds.some((k) => RELIED_ON.has(k))) return 'read';
  if (/\/embeddings\//i.test(name) || links.has('package') || links.has('oleObject')) return 'embedded';
  if (/vml/i.test(type) || /\.vml$/i.test(name)) return 'skip';
  const isXml = /[+/]xml$/.test(type) || /\.xml$/i.test(name);
  // A type that says text is not believed to be a picture or a font because of what links it.
  if (!isXml && /^text\/|\/rtf$/.test(type)) return 'unknown';
  if (/^image\//.test(type) ||MEDIA_NAME.test(name) || (!isXml && (BINARY_TYPE.test(type) || kinds.some((k) => BINARY_LINKS.has(k))))) return 'skip';
  if (!isXml) return 'unknown';
  // Data another program keeps inside the file, linked only as such.
  const data = /^customxml\//i.test(name) && type === 'application/xml' && kinds.length > 0 && kinds.every((k) => /^customXml/.test(k));
  return data ? 'skip' : 'read';
}
