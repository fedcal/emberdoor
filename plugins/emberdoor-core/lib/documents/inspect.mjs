/**
 * DOC-1: what an office file would show a recipient that its author may not have
 * meant to send. A heuristic check: finding nothing is never a pass.
 *
 *   inspectDocument(bytes, options)  { ok, value: { kind, findings, allowed, embedded, opaque } } or
 *                                    a could-not-measure value. Never writes and never changes a file.
 */
import { ok, guard } from '../parse/result.mjs';
import { openPackage } from './package.mjs';
import { commonFindings, commonBlocks, placeholderFindings, DEFAULT_PLACEHOLDERS } from './common.mjs';
import { wordFindings } from './word.mjs';
import { excelFindings } from './excel.mjs';
import { powerpointFindings } from './powerpoint.mjs';

export const CLASSES = Object.freeze({
  author: 'author, last editor, company or manager',
  'custom-properties': 'custom properties',
  comments: 'comments',
  'local-links': 'links to a file or a private network',
  macros: 'macros',
  placeholders: 'leftover placeholders',
  'tracked-changes': 'tracked changes (Word)',
  'hidden-text': 'text formatted as hidden (Word)',
  'hidden-sheets': 'hidden sheets (Excel)',
  'hidden-rows-columns': 'hidden rows and columns (Excel)',
  'speaker-notes': 'speaker notes (PowerPoint)',
  'hidden-slides': 'hidden slides (PowerPoint)',
});
/** What the check leaves unread and names. Not a finding: it is could-not-measure until a person allows it by name. */
export const NOTES = Object.freeze({ 'embedded-files': 'files embedded in the document, not opened' });
const COMMON = ['author', 'custom-properties', 'comments', 'local-links', 'macros', 'placeholders'];
export const CLASSES_OF = Object.freeze({
  word: [...COMMON, 'tracked-changes', 'hidden-text'],
  excel: [...COMMON, 'hidden-sheets', 'hidden-rows-columns'],
  powerpoint: [...COMMON, 'speaker-notes', 'hidden-slides'],
});
export const NOT_LOOKED_AT = Object.freeze([
  'white text on white', 'text inside pictures', 'data inside embedded objects', 'picture metadata', 'anything covered by another shape',
  'VML drawings', 'custom XML data', 'values cached by charts and pivot tables', 'XML comments, comments and extra fields of ZIP entries',
]);

const SPECIFIC = { word: wordFindings, excel: excelFindings, powerpoint: powerpointFindings };

export function inspectDocument(bytes, { placeholders = DEFAULT_PLACEHOLDERS, allow = [], allowNames = [], limits } = {}) {
  return guard(() => {
    const pkg = openPackage(bytes, limits);
    if (!pkg.ok) return pkg;
    const specific = SPECIFIC[pkg.value.kind](pkg.value);
    const names = new Set(allowNames.map((n) => n.trim().toLowerCase()));
    const everything = [...commonFindings(pkg.value), ...specific.findings, ...placeholderFindings([...specific.blocks, ...commonBlocks(pkg.value)], placeholders)]
      .filter((f) => !(f.class === 'author' && names.has(f.value.toLowerCase())));
    return ok({
      kind: pkg.value.kind,
      findings: everything.filter((f) => !allow.includes(f.class)),
      allowed: everything.filter((f) => allow.includes(f.class)),
      embedded: pkg.value.embedded,
      opaque: pkg.value.opaque,
    });
  });
}
