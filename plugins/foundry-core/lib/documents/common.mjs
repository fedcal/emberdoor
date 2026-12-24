/** What all three formats can leave behind: names, custom properties, comments, links, macros. */
import { walk, attr } from './tree.mjs';

export const found = (cls, part, position, value) => ({ class: cls, part, position, ...(value === undefined ? {} : { value }) });

/** A value of the file used as part of a position: printed only when it looks like an id. */
export const safeId = (v) => (/^[A-Za-z0-9$:_-]{1,24}$/.test(v ?? '') ? v : '?');

const linkedAs = (pkg, re) => new Set(pkg.relationships.filter((r) => !r.external && re.test(r.type)).map((r) => r.target.toLowerCase()));

/** 'core', 'app', 'custom' or null: by content type, by relationship, by path or by the root element. */
function propertiesKind(pkg, name) {
  const type = pkg.typeOf(name);
  const { uri } = pkg.tree(name);
  for (const [kind, re, file] of [['core', /core-?properties/i, 'core'], ['app', /extended-?properties/i, 'app'], ['custom', /custom-?properties/i, 'custom']]) {
    if (re.test(type) || re.test(uri) || name.toLowerCase() === `docprops/${file}.xml` || linkedAs(pkg, re).has(name.toLowerCase())) return kind;
  }
  return null;
}

const textOf = (node) => [...walk(node)].filter((n) => ['t', 'text'].includes(n.local)).map((n) => n.text).join('');

/** Who a node of a comment, people, sharing or history part names. */
function namedBy(node) {
  if (node.local === 'person') return attr(node, 'displayName') ?? attr(node, 'author');
  if (node.local === 'cmAuthor' || node.local === 'author') return attr(node, 'name') ?? node.text;
  if (node.local === 'comment') return attr(node, 'author');
  if (node.local === 'fileSharing' || node.local === 'header') return attr(node, 'userName');
  if (node.local === 'userInfo') return attr(node, 'name');
  return attr(node, 'refreshedBy');
}

const PROPERTY_LABELS = Object.freeze({ creator: 'author', lastModifiedBy: 'last editor', Company: 'company', Manager: 'manager' });

/** Author, last editor, company, manager, and the names kept for comments and history. */
function authors(pkg) {
  const out = [];
  for (const name of pkg.parts) {
    const root = pkg.tree(name);
    const kind = propertiesKind(pkg, name);
    if (kind === 'core' || kind === 'app') {
      for (const node of root.children) {
        const label = PROPERTY_LABELS[node.local];
        if (label && node.text.trim()) out.push(found('author', name, label, node.text.trim()));
      }
    } else if (kind === null) {
      const people = new Set();
      for (const node of walk(root)) people.add(namedBy(node) ?? '');
      for (const who of people) if (who.trim()) out.push(found('author', name, 'comment, sharing or history author', who.trim()));
    }
  }
  return out;
}

function customProperties(pkg) {
  return pkg.parts
    .filter((n) => propertiesKind(pkg, n) === 'custom')
    .flatMap((n) => pkg.tree(n).children.filter((p) => p.local === 'property')
      .map((p, i) => found('custom-properties', n, `property ${i + 1}`, `${attr(p, 'name') ?? ''}=${[...walk(p)].map((x) => x.text).join('')}`)));
}

/** Parts that hold comments: by content type, or by being the target of a comments relationship. */
function commentParts(pkg) {
  const linked = linkedAs(pkg, /^(comments|threadedComment)$/i);
  return pkg.parts.filter((n) => linked.has(n.toLowerCase()) || /(comments|threadedcomments)\+xml$/i.test(pkg.typeOf(n)));
}

function comments(pkg) {
  return commentParts(pkg).flatMap((name) => [...walk(pkg.tree(name))]
    .filter((n) => ['comment', 'cm', 'threadedComment'].includes(n.local))
    .map((n, i) => found('comments', name, `comment ${i + 1}${attr(n, 'ref') ? ` at cell ${safeId(attr(n, 'ref'))}` : ''}`, textOf(n))));
}

/** A host that only answers on the author's network. A public name that starts like one does not. */
function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h.startsWith('[')) return /^\[(::1\]|f[cd]|fe80)/.test(h);
  const ip = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (ip) {
    const [first, second] = [Number(ip[1]), Number(ip[2])];
    return first === 10 || first === 127 || (first === 192 && second === 168) || (first === 169 && second === 254) || (first === 172 && second >= 16 && second <= 31);
  }
  return !h.includes('.') || /\.(localhost|local|internal|lan|corp|intranet|home\.arpa)$/.test(h);
}

/** True for an address that only works on the author's computer or private network. */
export function isLocalTarget(target) {
  const t = target.trim().replace(/^ms-[a-z]+:(?:ofe|ofv|nft)\|u\|/i, '');
  if (/^(file:|smb:|afp:|[A-Za-z]:[\\/]|\\\\|\/|~\/)/i.test(t)) return true;
  const web = /^(?:https?|ftp):\/\/(?:[^/@]*@)?(\[[^\]]*\]|[^/:?#]+)/i.exec(t);
  if (web) return isPrivateHost(web[1]);
  // No scheme at all: a path to a file next to the author's copy.
  return !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(t) && !t.startsWith('#') && t !== '';
}

/** Every program adds the Normal template by its bare name: that names nobody's folder. */
const isStockTemplate = (r) => r.type === 'attachedTemplate' && /^normal(\.dot[mx]?)?$/i.test(r.target);

/** The author's folder, the template and the data sources that a part writes down. */
function writtenPaths(pkg) {
  const out = [];
  for (const name of pkg.parts) {
    const root = pkg.tree(name);
    if (propertiesKind(pkg, name) === 'app') {
      for (const node of root.children) {
        const value = node.text.trim();
        if (['Template', 'HyperlinkBase'].includes(node.local) && /[\\/]/.test(value) && isLocalTarget(value)) out.push(found('local-links', name, node.local, value));
      }
    }
    for (const node of walk(root)) {
      if (node.local === 'absPath' && attr(node, 'url') && isLocalTarget(attr(node, 'url'))) out.push(found('local-links', name, "the folder the file was saved in", attr(node, 'url')));
      if (node.local !== 'connection') continue;
      const server = node.children.map((c) => attr(c, 'connection') ?? '').find((v) => /\b(Data Source|Server|DBQ|Address)\s*=/i.test(v));
      const file = attr(node, 'sourceFile') ?? attr(node, 'odcFile') ?? node.children.map((c) => attr(c, 'sourceFile') ?? attr(c, 'url')).find((v) => v && isLocalTarget(v));
      if (server || file) out.push(found('local-links', name, 'data connection', server ?? file));
    }
  }
  return out;
}

function localLinks(pkg) {
  const linked = pkg.relationships.filter((r) => r.external && !isStockTemplate(r) && isLocalTarget(r.target))
    .map((r) => found('local-links', r.part, `${safeId(r.type)} ${safeId(r.id)}`, r.target));
  return [...linked, ...writtenPaths(pkg)];
}

function macros(pkg) {
  const linked = linkedAs(pkg, /^(vbaProject|xlMacrosheet|xlIntlMacrosheet)$/i);
  return pkg.names
    .filter((n) => linked.has(n.toLowerCase()) || /vbaproject|macrosheet/i.test(pkg.typeOf(n)) || /(^|\/)vbaProject\.bin$/i.test(n) || /^xl\/macrosheets\//i.test(n))
    .map((n) => found('macros', n, 'macro project'));
}

export function commonFindings(pkg) {
  return [...authors(pkg), ...customProperties(pkg), ...comments(pkg), ...localLinks(pkg), ...macros(pkg)];
}

/** Pages that hold a template's own prompts, which the reader of a deck does not see as text. */
const TEMPLATE_PAGES = new Set(['sld', 'notes', 'sldLayout', 'sldMaster', 'notesMaster', 'handoutMaster']);

/** Text boxes, charts and diagrams of the three formats, and the title and subject of the file. */
export function commonBlocks(pkg) {
  const blocks = [];
  for (const name of pkg.parts) {
    const root = pkg.tree(name);
    if (propertiesKind(pkg, name) === 'core') {
      for (const node of root.children) {
        if (['title', 'subject', 'keywords', 'description'].includes(node.local)) blocks.push({ part: name, position: node.local, text: node.text });
      }
    } else if (!TEMPLATE_PAGES.has(root.local)) {
      let n = 0;
      for (const p of walk(root)) {
        if (p.local !== 'p' || !/drawingml/.test(p.uri)) continue;
        n += 1;
        blocks.push({ part: name, position: `drawing paragraph ${n}`, text: [...walk(p)].filter((x) => x.local === 't').map((x) => x.text).join('') });
      }
    }
  }
  return blocks;
}

export const DEFAULT_PLACEHOLDERS = Object.freeze(['TODO', 'TBD', 'FIXME', 'XXX', 'Lorem ipsum', '[insert', '<insert', '{{']);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Text as a person reads it: no invisible joiners, and every kind of space is one space. */
const readable = (s) => s.replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ');

/** A term written as one letter three times or more also matches a longer run of it. */
function source(term) {
  const run = /^(\p{L})\1{2,}$/u.exec(term);
  return run ? `${run[1]}{${term.length},}` : escape(term);
}

/** blocks: [{ part, position, text }] where each text is already joined from its runs. */
export function placeholderFindings(blocks, list) {
  const patterns = list.map(readable).filter((term) => term.trim()).map((term) => ({
    term,
    re: new RegExp(`${/^\w/.test(term) ? '(?<![\\p{L}\\p{N}_])' : ''}${source(term)}${/\w$/.test(term) ? '(?![\\p{L}\\p{N}_])' : ''}`, 'iu'),
  }));
  return blocks.flatMap((block) => {
    const text = readable(block.text);
    return patterns.filter((p) => p.re.test(text)).map((p) => found('placeholders', block.part, `${block.position}: "${p.term}"`));
  });
}
