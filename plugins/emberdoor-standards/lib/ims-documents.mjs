/**
 * The written documents of the management system: Markdown files with a header that says who owns them, who approved them,
 * when, and when somebody looks at them again. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDay } from './catalogue.mjs';
import { textOf } from './files.mjs';
import { runGit } from './safe-git.mjs';

const HEADER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const NEEDED = ['owner', 'approvedBy', 'approvedOn', 'reviewBy'];
/** What a template leaves for a person to fill in. */
const TO_FILL = /<[^<>\n]{3,}>/;

/** The Markdown files below a folder, without the README. */
export function markdownIn(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return entries.sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) return markdownIn(at);
    return e.isFile() && e.name.endsWith('.md') && e.name !== 'README.md' ? [at] : [];
  });
}

/** { head, body } of a document, or { why }. */
export function readDocument(kernel, file) {
  const { text, why } = textOf(file);
  if (why) return { why: `${file} ${why}` };
  const found = HEADER.exec(text);
  if (!found) return { head: null, body: text };
  const head = kernel.parse.parseYaml(found[1]);
  if (!head.ok) return { why: `${file}: its header cannot be read (${head.reason})` };
  return { head: head.value ?? {}, body: text.slice(found[0].length) };
}

/** The day a review was held, or null when its header does not say it as a day. */
export const heldOn = (head) => { const day = String(head?.heldOn ?? '').trim(); return isDay(day) ? day : null; };

/** What is wrong with the header of a document on a day. */
export function wrongHeader(head, on) {
  if (!head) return [`has no header with ${NEEDED.join(', ')}`];
  const text = (v) => (v === undefined || v === null ? '' : String(v).trim());
  const wrong = NEEDED.filter((k) => !text(head[k]) || TO_FILL.test(text(head[k]))).map((k) => `does not say ${k}`);
  for (const k of ['approvedOn', 'reviewBy']) if (text(head[k]) && !TO_FILL.test(text(head[k])) && !isDay(text(head[k]))) wrong.push(`${k} is not a day as YYYY-MM-DD`);
  if (isDay(text(head.approvedOn)) && text(head.approvedOn) > on) wrong.push(`is approved on ${head.approvedOn}, which has not come yet`);
  if (isDay(text(head.reviewBy)) && text(head.reviewBy) < on) wrong.push(`had to be looked at again by ${head.reviewBy}`);
  return wrong;
}

/** Map of heading to what stands below it, for the headings of the second level. */
export function sections(body) {
  const parts = body.replace(/<!--[\s\S]*?-->/g, '').split(/^## +/m).slice(1);
  return new Map(parts.map((p) => { const [name, ...rest] = p.split(/\r?\n/); return [name.trim(), rest.join('\n').trim()]; }));
}
export const isFilledIn = (text) => Boolean(text) && !TO_FILL.test(text);
export const bullets = (text) => text.split(/\r?\n/).filter((l) => /^\s*[-*] +\S/.test(l)).map((l) => l.replace(/^\s*[-*] +/, '').trim());

/** The files that git does not keep, or { why }. History is what shows the versions of a document. */
export function notTracked(root, files) {
  if (!files.length) return { files: [] };
  let out;
  try { out = runGit(root, ['ls-files', '-z', '--', ...files]); } catch { return { why: 'git does not answer here, so nothing shows the versions of the documents' }; }
  const kept = new Set(out.split('\0').filter(Boolean).map((f) => path.resolve(root, f)));
  return { files: files.filter((f) => !kept.has(path.resolve(f))) };
}
