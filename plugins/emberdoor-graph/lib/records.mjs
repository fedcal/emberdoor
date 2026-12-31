/**
 * The written records of a project and the paths they name: facts and runbooks of the state folder, decision
 * records, requirements. A record is found by where it lies and what it is called; its text stays in it, and the
 * graph keeps its id, its title and the lines that name a path. Reading a record never writes one.
 *
 * "names" is all that is proven. Whether the record still holds, or rules the file it names, is for a reader.
 */
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';
import { outsideComments } from './comments.mjs';
import { join, resolveLink } from './resolve.mjs';

export const RECORD_KINDS = Object.freeze(['fact', 'runbook', 'adr', 'requirement']);
const MAX_MENTIONS = 5000;
const MAX_LINE = 4000;
const MAX_WORD = 300;

const inState = (rel, folder) => STATE_DIRS.some((dir) => rel.startsWith(`${dir}/${folder}/`));
const ADR = /(?:^|\/)(?:adrs?|decisions|decision-records)\/((?:adr[-_ ]?)?\d{1,5})(?:[-_. ][^/]*)?$/i;
const REQUIREMENT = /^(REQ(?:-[A-Z0-9]{1,20}){0,5}-\d{1,6})(?![\w-])/;

/** `{ kind, rid }` of a file that is one record, or null. */
function whole(rel, front) {
  const base = path.posix.basename(rel).replace(/\.[^.]*$/, '');
  if (inState(rel, 'memory/facts')) return { kind: 'fact', rid: front.id ?? base };
  if (inState(rel, 'runbooks')) return { kind: 'runbook', rid: base };
  const adr = ADR.exec(rel.replace(/\.[^./]*$/, ''));
  if (adr) return { kind: 'adr', rid: adr[1] };
  const asked = REQUIREMENT.exec(front.id ?? '');
  return asked ? { kind: 'requirement', rid: asked[1] } : null;
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*)$/;
/** The title of a decision without the number its id already says: `3. One API` of `0003` is `One API`. */
const unnumbered = (title, rid) => {
  const m = /^(?:ADR[- ]?)?(\d{1,6})\s*[.:)\u2013\u2014-]\s*(?=\S)/i.exec(title);
  return m && Number(m[1]) === Number(/\d+$/.exec(rid)?.[0]) ? title.slice(m[0].length) : title;
};
const ends = (s) => s.replace(/^["']|["']$/g, '').trim();
/** Words of a line that can be a path. Quotes, brackets of a link and the marks of a sentence end them. */
const wordsOf = (line) => line.slice(0, MAX_LINE).split(/[\s`"'<>|,;=*]+|\]\(/)
  .map((w) => w.replace(/^[([{]+/, '').replace(/[)\]}.:!?]+$/, '')).filter((w) => w.length > 1 && w.length <= MAX_WORD && /[./]/.test(w));

/** The records of one Markdown file, each with the words of its lines that may be a path. */
export function records(text, rel, check) {
  const lines = text.split('\n');
  const close = /^---[ \t\r]*$/.test(lines[0]) ? lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)[ \t\r]*$/.test(l)) : -1;
  const front = {};
  for (const l of lines.slice(1, Math.max(1, close))) { const m = /^(id|title):[ \t]*(.*)$/.exec(l.slice(0, MAX_LINE).trimEnd()); if (m && m[2]) front[m[1]] ??= ends(m[2]); }
  const one = whole(rel, front);
  const found = one ? [{ ...one, name: front.title ?? '', line: 1, mentions: [] }] : [];
  let at = found[0] ?? null;
  let level = 0;
  let comment = false;
  let fence = false;
  let count = 0;
  for (let n = one ? 0 : close + 1; n < lines.length; n += 1) {
    if (n % 256 === 0) check?.();
    const seen = outsideComments(lines[n].slice(0, MAX_LINE).trimEnd(), comment);
    comment = seen.open;
    if (/^\s*(?:```|~~~)/.test(seen.text)) fence = !fence;
    const h = fence ? null : HEADING.exec(seen.text);
    if (h && one) at.name ||= one.kind === 'adr' ? unnumbered(h[2], one.rid) : h[2];
    else if (h) {
      const id = REQUIREMENT.exec(h[2])?.[1];
      if (id) { at = { kind: 'requirement', rid: id, name: h[2].slice(id.length).replace(/^[\s:\u00b7\u2013\u2014-]+/, ''), line: n + 1, mentions: [] }; level = h[1].length; found.push(at); } else if (at && h[1].length <= level) at = null;
    }
    if (!at) continue;
    for (const target of new Set(wordsOf(seen.text))) { at.mentions.push({ target, line: n + 1 }); count += 1; }
    if (count > MAX_MENTIONS) return { records: found, partial: `more than ${MAX_MENTIONS} words that may be a path` };
  }
  return { records: found };
}

/** The file or folder of the tree a word of a record names, or null. */
export function named(rel, word, files, folders) {
  const file = resolveLink(rel, word, files);
  if (file !== null) return { file };
  if (!word.includes('/') || word.startsWith('/') || word.includes('://')) return null;
  const folder = [word.startsWith('.') ? join(path.posix.dirname(rel), word) : null, join('.', word)].find((p) => p && folders.has(p));
  return folder ? { folder } : null;
}

/**
 * The path a record names that is not in the tree, or null. Only a word with a file ending below a folder that is there:
 * any other may be of another project, a web address or no path at all.
 */
export function missing(rel, word, files, folders) {
  if (!/^[^*?[\]{}$:]+\/[^/*?[\]{}$:]*[^/.*?[\]{}$:]\.[a-z][a-z0-9]{0,7}(?::\d+(?:-\d+)?)?$/i.test(word) || word.startsWith('/') || word.startsWith('~')) return null;
  const target = word.replace(/:[\d-]+$/, '');
  const to = target.startsWith('.') && !STATE_DIRS.some((d) => target.startsWith(`${d}/`)) ? join(path.posix.dirname(rel), target) : target;
  return to !== null && !files.has(to) && folders.has(path.posix.dirname(to)) ? to : null;
}
