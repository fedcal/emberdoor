#!/usr/bin/env node
/**
 * No sentence may say the project graph saves tokens until a measured run exists, and then only with
 * a link to it. A sentence is a claim when it holds "graph", a saving word and "token"; on the graph's own
 * pages, where "it" is the graph, the word is not needed. This is a list of words in two languages: a claim in other
 * words passes it, so a clean result is no proof that nobody makes one.
 *
 *   node claims.mjs [--root <repository>]     exit 0 none · 1 claims named by file:line · 2 nothing read
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../lib/entry.mjs';

const NAMES_GRAPH = /\bgraph|\bgrafo/i;
const OWN_PAGE = /(?:^|\/)emberdoor-graph\/|\/plugins\/graph\.mdx?$/;
// `\b` knows no accented letter, so the ends of a word are written out.
const SAVES = [
  'fewer|less|smaller|lighter|cheaper|thrift\\w*|frugal\\w*|sav(?:e|es|ed|ing|ings)|spar(?:e|es|ed|ing)|half|halv\\w*|third|quarter|tenth|fraction|few|low',
  '(?:reduc|decreas|shrink|shrank|minimi[sz]|lower|trim|slash|drop|cut|econom|conserv|optimi[sz]|efficien)\\w*',
  'meno|minor\\w*|metà|terzo|quarto|decimo|poch[io]|basso|cal(?:a|ano|are|ato|ati)|legger\\w*|(?:risparmi|riduc|ridu[rz]|ridott|dimezz|abbass|tagli|diminu|allegger|contien|ottimizz|minimizz|accorci)\\w*',
].join('|');
const TOKENS = /(?<!\p{L})tokens?(?!\p{L})/iu;
const SAVING = new RegExp(`(?<!\\p{L})(?:${SAVES})(?!\\p{L})|\\d\\s?%|(?<![\\p{L}\\d])\\d+(?:x|×)`, 'iu');
/** The two sentences that say the opposite, whole and in these words only: anything added to one is judged as any other. */
const DENIAL = /^(?:No token saving has been measured|Nessun risparmio di token è stato misurato)\.$/;
const RUN = /evals\/runs\/graph-[A-Za-z0-9._-]+\.json/;

/** A run backs a claim only when both arms reported usage for at least nine items in ten. */
function measured(file) {
  try {
    const { items } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return items.length > 0 && items.filter((i) => i.A0?.usage && i.A1?.usage).length >= items.length * 0.9;
  } catch {
    return false;
  }
}

/**
 * Sentences with the line each starts on. Pages here wrap at about a hundred characters, so a claim
 * is judged by sentence, not by line: wrapped lines are joined; a blank line, a heading, a list item
 * and a table row end one. In JSON every line is on its own.
 */
function sentences(text, json) {
  const units = [];
  let unit = null;
  text.split('\n').forEach((line, n) => {
    const alone = json || /^\s*(?:#|\|)/.test(line);
    if (!line.trim() || alone || /^\s*(?:[-*+]|\d+\.)\s/.test(line)) unit = null;
    if (!line.trim()) return;
    if (!unit) units.push(unit = []);
    unit.push({ line, n: n + 1 });
    if (alone) unit = null;
  });
  return units.flatMap((lines) => {
    const out = [];
    let open = null;
    for (const { line, n } of lines) {
      for (const [i, part] of line.split(/(?<=[.!?])\s+/).entries()) {
        if (i > 0) open = null;
        if (!part.trim()) continue;
        if (!open) out.push(open = { text: part, n });
        else open.text += ` ${part}`;
      }
      if (/[.!?]\s*$/.test(line)) open = null;
    }
    return out;
  });
}

export function unbackedClaims(root, files) {
  const out = [];
  for (const rel of files) {
    for (const s of sentences(fs.readFileSync(path.join(root, rel), 'utf8'), rel.endsWith('.json'))) {
      if (DENIAL.test(s.text.trim()) || !TOKENS.test(s.text) || !SAVING.test(s.text) || !(OWN_PAGE.test(rel) || NAMES_GRAPH.test(s.text))) continue;
      const run = RUN.exec(s.text)?.[0];
      if (!run || !measured(path.join(root, run))) out.push(`${rel}:${s.n}`);
    }
  }
  return out;
}

/**
 * Every README of the repository, the marketplace, every page, component, text and data file of the site, and the
 * Markdown, data, profiles and manifest of every plugin. The roadmap, changelog and decisions pages are left out: they quote the rule itself.
 */
export function repositoryTexts(root) {
  const skipped = (name) => ['node_modules', 'dist', 'test'].includes(name) || (name.startsWith('.') && name !== '.claude-plugin');
  const walk = (dir) => (fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }) : []).flatMap((e) => {
    const rel = dir === '' ? e.name : `${dir}/${e.name}`;
    if (e.isDirectory()) return skipped(e.name) ? [] : walk(rel);
    return e.isFile() ? [rel] : [];
  });
  const read = (f) => /(?:^|\/)README[^/]*\.md$/i.test(f) || (/^plugins\//.test(f) && /\.mdx?$/.test(f)) || (/^plugins\/[^/]+\/(?:data|profiles|\.claude-plugin)\/.*\.json$/.test(f))
    || (/^(?:site\/src\/|scripts\/data\/|site\/astro\.config\.)/.test(f) && /\.(?:mdx?|astro|[cm]?[jt]s|json)$/.test(f) && !/\/project\/(?:roadmap|changelog|decisions)\.mdx?$/.test(f));
  return walk('').filter((f) => read(f) || f === '.claude-plugin/marketplace.json');
}

if (startedDirectly(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const root = path.resolve(i === -1 ? '.' : process.argv[i + 1]);
  const files = repositoryTexts(root);
  const found = unbackedClaims(root, files);
  process.stdout.write(files.length ? `${found.join('\n') || 'no unbacked claim'}\n` : 'nothing to read\n');
  process.exitCode = files.length ? (found.length ? 1 : 0) : 2;
}
