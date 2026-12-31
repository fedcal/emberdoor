#!/usr/bin/env node
/**
 * No sentence may say the project graph saves tokens until a measured run exists, and then only with
 * a link to it. A sentence is a claim when it holds "graph", a saving word and "token"; on the graph's own
 * pages, where "it" is the graph, the word is not needed.
 *
 *   node claims.mjs [--root <repository>]     exit 0 none · 1 claims named by file:line · 2 nothing read
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAMES_GRAPH = /\bgraph|\bgrafo/i;
const OWN_PAGE = /(?:^|\/)emberdoor-graph\/|\/plugins\/graph\.mdx?$/;
const SAVING = /(?=.*\btokens?\b)(?=.*(?:\b(?:fewer|less|sav\w*|reduc\w*|cheaper|cuts?|lowers?|smaller|half|halv\w*|third|quarter|meno|met[àa]|risparmi\w*|riduc\w*|dimezz\w*)\b|\d\s?%|\b\d+x\b))/i;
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
 * and a table row end one.
 */
function sentences(text) {
  const units = [];
  let unit = null;
  text.split('\n').forEach((line, n) => {
    const alone = /^\s*(?:#|\|)/.test(line);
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
    for (const s of sentences(fs.readFileSync(path.join(root, rel), 'utf8'))) {
      if (!SAVING.test(s.text) || !(OWN_PAGE.test(rel) || NAMES_GRAPH.test(s.text))) continue;
      const run = RUN.exec(s.text)?.[0];
      if (!run || !measured(path.join(root, run))) out.push(`${rel}:${s.n}`);
    }
  }
  return out;
}

/**
 * Every README of the repository, the marketplace, every site page, the Markdown of every plugin and the data
 * of this one. The roadmap, changelog and decisions pages are left out: they quote the rule itself.
 */
export function repositoryTexts(root) {
  const skipped = (name) => ['node_modules', 'dist', 'test'].includes(name) || name.startsWith('.');
  const walk = (dir) => (fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }) : []).flatMap((e) => {
    const rel = dir === '' ? e.name : `${dir}/${e.name}`;
    if (e.isDirectory()) return skipped(e.name) ? [] : walk(rel);
    return e.isFile() ? [rel] : [];
  });
  const read = (f) => /(?:^|\/)README[^/]*\.md$/i.test(f) || (/^plugins\//.test(f) && /\.mdx?$/.test(f)) || (/^plugins\/emberdoor-graph\//.test(f) && f.endsWith('.json'))
    || (/^site\/src\/content\/docs\//.test(f) && /\.mdx?$/.test(f) && !/\/project\/(?:roadmap|changelog|decisions)\.mdx?$/.test(f));
  return ['.claude-plugin/marketplace.json'].filter((f) => fs.existsSync(path.join(root, f))).concat(walk('').filter(read));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const root = path.resolve(i === -1 ? '.' : process.argv[i + 1]);
  const files = repositoryTexts(root);
  const found = unbackedClaims(root, files);
  process.stdout.write(files.length ? `${found.join('\n') || 'no unbacked claim'}\n` : 'nothing to read\n');
  process.exitCode = files.length ? (found.length ? 1 : 0) : 2;
}
