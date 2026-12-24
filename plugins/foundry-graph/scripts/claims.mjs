#!/usr/bin/env node
/**
 * No sentence may say the project graph saves tokens until a measured run exists, and then only with
 * a link to it. A sentence is judged line by line: "graph" with a saving word and "token".
 *
 *   node claims.mjs [--root <repository>]     exit 0 none · 1 claims named by file:line · 2 nothing read
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLAIM = /(?=.*\bgraph|.*\bgrafo)(?=.*\btokens?\b)(?=.*\b(?:fewer|less|sav\w*|reduc\w*|cheaper|cuts?|lowers?|meno|risparmi\w*|riduc\w*)\b)/i;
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

export function unbackedClaims(root, files) {
  const out = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').split('\n');
    lines.forEach((line, n) => {
      if (!CLAIM.test(line)) return;
      const run = RUN.exec(line)?.[0];
      if (!run || !measured(path.join(root, run))) out.push(`${rel}:${n + 1}`);
    });
  }
  return out;
}

/**
 * READMEs, the marketplace, every hand-written site page and every file of this plugin that a user
 * reads. The roadmap, changelog and decisions pages are left out: they quote the rule itself.
 */
export function repositoryTexts(root) {
  const walk = (dir) => (fs.existsSync(path.join(root, dir))
    ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    : []);
  return [
    ...['README.md', 'README.it.md', '.claude-plugin/marketplace.json'].filter((f) => fs.existsSync(path.join(root, f))),
    ...walk('site/src/content/docs').filter((f) => /\.mdx?$/.test(f) && !/\/project\/(roadmap|changelog|decisions)\.md$/.test(f)),
    ...walk('plugins/foundry-graph').filter((f) => /\.(md|json)$/.test(f) && !f.includes('/test/')),
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const root = path.resolve(i === -1 ? '.' : process.argv[i + 1]);
  const files = repositoryTexts(root);
  const found = unbackedClaims(root, files);
  process.stdout.write(files.length ? `${found.join('\n') || 'no unbacked claim'}\n` : 'nothing to read\n');
  process.exitCode = files.length ? (found.length ? 1 : 0) : 2;
}
