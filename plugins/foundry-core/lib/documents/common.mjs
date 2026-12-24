/** What all three formats can leave behind: names, custom properties, comments, links, macros. */
import { walk, attr } from './tree.mjs';

export const found = (cls, part, position, value) => ({ class: cls, part, position, ...(value === undefined ? {} : { value }) });

const textOf = (node) => [...walk(node)].filter((n) => ['t', 'text'].includes(n.local)).map((n) => n.text).join('');

/** Author, last editor, company, manager, and the names kept for comments. */
function authors(pkg) {
  const out = [];
  for (const name of pkg.parts) {
    const type = pkg.typeOf(name);
    const root = pkg.tree(name);
    if (/core-properties/.test(type) || /^docprops\/core\.xml$/i.test(name)) {
      for (const node of root.children) {
        if (node.local === 'creator' && node.text.trim()) out.push(found('author', name, 'author', node.text.trim()));
        if (node.local === 'lastModifiedBy' && node.text.trim()) out.push(found('author', name, 'last editor', node.text.trim()));
      }
    } else if (/extended-properties/.test(type) || /^docprops\/app\.xml$/i.test(name)) {
      for (const node of root.children) {
        if (['Company', 'Manager'].includes(node.local) && node.text.trim()) out.push(found('author', name, node.local.toLowerCase(), node.text.trim()));
      }
    } else {
      // Comment author lists and the authors written on comments themselves.
      const people = new Set();
      for (const node of walk(root)) {
        if (node.local === 'person') people.add(attr(node, 'displayName') ?? attr(node, 'author') ?? '');
        else if (node.local === 'cmAuthor' || node.local === 'author') people.add(attr(node, 'name') ?? node.text);
        else if (node.local === 'comment') people.add(attr(node, 'author') ?? '');
      }
      for (const who of people) if (who.trim()) out.push(found('author', name, 'comment author', who.trim()));
    }
  }
  return out;
}

function customProperties(pkg) {
  return pkg.parts
    .filter((n) => /custom-properties/.test(pkg.typeOf(n)) || /^docprops\/custom\.xml$/i.test(n))
    .flatMap((n) => pkg.tree(n).children.filter((p) => p.local === 'property')
      .map((p, i) => found('custom-properties', n, `property ${i + 1}`, `${attr(p, 'name') ?? ''}=${[...walk(p)].map((x) => x.text).join('')}`)));
}

/** Parts that hold comments: by content type, or by being the target of a comments relationship. */
function commentParts(pkg) {
  const linked = new Set(pkg.relationships.filter((r) => !r.external && /^(comments|threadedComment)$/i.test(r.type)).map((r) => r.target.toLowerCase()));
  return pkg.parts.filter((n) => linked.has(n.toLowerCase()) || /(comments|threadedcomments)\+xml$/i.test(pkg.typeOf(n)));
}

function comments(pkg) {
  return commentParts(pkg).flatMap((name) => [...walk(pkg.tree(name))]
    .filter((n) => ['comment', 'cm', 'threadedComment'].includes(n.local))
    .map((n, i) => found('comments', name, `comment ${i + 1}${attr(n, 'ref') ? ` at cell ${attr(n, 'ref')}` : ''}`, textOf(n))));
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[(::1|f[cd]|fe80))|\.(local|internal|lan|corp|intranet|home\.arpa)$/i;

/** True for an address that only works on the author's computer or private network. */
export function isLocalTarget(target) {
  const t = target.trim();
  if (/^(file:|smb:|afp:|[A-Za-z]:[\\/]|\\\\|\/|~\/)/i.test(t)) return true;
  const web = /^(?:https?|ftp):\/\/(?:[^/@]*@)?([^/:?#]+|\[[^\]]*\])/i.exec(t);
  if (web) return PRIVATE_HOST.test(web[1]) || (!web[1].includes('.') && !web[1].startsWith('['));
  // No scheme at all: a path to a file next to the author's copy.
  return !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(t) && !t.startsWith('#') && t !== '';
}

function localLinks(pkg) {
  return pkg.relationships.filter((r) => r.external && isLocalTarget(r.target))
    .map((r) => found('local-links', r.part, `${r.type} ${r.id}`, r.target));
}

function macros(pkg) {
  return pkg.names
    .filter((n) => /vbaproject|macrosheet/i.test(pkg.typeOf(n)) || /(^|\/)vbaProject\.bin$/i.test(n) || /^xl\/macrosheets\//i.test(n))
    .map((n) => found('macros', n, 'macro project'));
}

export function commonFindings(pkg) {
  return [...authors(pkg), ...customProperties(pkg), ...comments(pkg), ...localLinks(pkg), ...macros(pkg)];
}

export const DEFAULT_PLACEHOLDERS = Object.freeze(['TODO', 'TBD', 'FIXME', 'XXXX', 'Lorem ipsum', '[insert', '<insert', '{{']);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** blocks: [{ part, position, text }] where each text is already joined from its runs. */
export function placeholderFindings(blocks, list) {
  const patterns = list.filter(Boolean).map((term) => ({
    term,
    re: new RegExp(`${/^\w/.test(term) ? '(?<![\\p{L}\\p{N}_])' : ''}${escape(term)}${/\w$/.test(term) ? '(?![\\p{L}\\p{N}_])' : ''}`, 'iu'),
  }));
  return blocks.flatMap((block) => patterns.filter((p) => p.re.test(block.text))
    .map((p) => found('placeholders', block.part, `${block.position}: "${p.term}"`)));
}
