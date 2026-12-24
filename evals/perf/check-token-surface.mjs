#!/usr/bin/env node
/**
 * Context-cost check (evals/perf, item 7): is the "plugin surface" figure of `emberdoor tokens` right?
 *
 * `emberdoor tokens` estimates the always-loaded plugin surface from each agent's and skill's
 * `description:` using the regex /^description:\s*(.+)$/m and ~4 characters per token. This script
 * parses every frontmatter itself, including YAML block scalars (`>`, `|`, `>-`) and plain multi-line
 * continuations, and compares character counts per file and per plugin.
 *
 * Only characters are verified here. Characters / 4 as a token count is Emberdoor's own heuristic and
 * stays unverified without a tokenizer or a model call, which this benchmark does not make.
 *
 * Usage: node evals/perf/check-token-surface.mjs [--scratch <dir>]
 * Writes evals/perf/results/token-surface.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { REPO, CLI, timeNode, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const PLUGINS = path.join(REPO, 'plugins');

/** The full `description` value from a YAML frontmatter block, folded the way YAML folds it. */
function fullDescription(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) return '';
  const lines = fm[1].split(/\r?\n/);
  const i = lines.findIndex((l) => /^description:/.test(l));
  if (i < 0) return '';
  const head = lines[i].replace(/^description:\s*/, '');
  const rest = [];
  for (let j = i + 1; j < lines.length && (/^\s+\S/.test(lines[j]) || lines[j].trim() === ''); j += 1) rest.push(lines[j]);
  while (rest.length && rest[rest.length - 1].trim() === '') rest.pop();
  if (/^[>|][+-]?\s*$/.test(head)) {
    const body = rest.map((l) => l.trim());
    return head.startsWith('|') ? body.join('\n') : body.join(' ').replace(/\s+/g, ' ').trim();
  }
  const joined = [head, ...rest.map((l) => l.trim())].join(' ').trim();
  return joined.replace(/^(['"])([\s\S]*)\1$/, '$2');
}
const regexDescription = (text) => (text.match(/^description:\s*(.+)$/m) || [])[1] || '';

const rows = [];
for (const plugin of pluginFolders(PLUGINS)) {
  const dir = path.join(PLUGINS, plugin);
  const files = [];
  const agents = path.join(dir, 'agents');
  if (fs.existsSync(agents)) for (const a of fs.readdirSync(agents).filter((x) => x.endsWith('.md'))) files.push(['agent', path.join(agents, a)]);
  const skills = path.join(dir, 'skills');
  if (fs.existsSync(skills)) for (const s of fs.readdirSync(skills)) { const p = path.join(skills, s, 'SKILL.md'); if (fs.existsSync(p)) files.push(['skill', p]); }
  for (const [kind, file] of files) {
    const text = fs.readFileSync(file, 'utf8');
    const full = fullDescription(text); const rx = regexDescription(text);
    rows.push({ plugin, kind, file: path.relative(REPO, file), fullChars: full.length, regexChars: rx.length, regexCapture: rx.slice(0, 40) });
  }
}
const byPlugin = {};
for (const r of rows) {
  const b = (byPlugin[r.plugin] ||= { files: 0, fullChars: 0, regexChars: 0, undercounted: 0 });
  b.files += 1; b.fullChars += r.fullChars; b.regexChars += r.regexChars; if (r.fullChars - r.regexChars > 8) b.undercounted += 1;
}
const total = rows.reduce((a, r) => ({ fullChars: a.fullChars + r.fullChars, regexChars: a.regexChars + r.regexChars }), { fullChars: 0, regexChars: 0 });
const undercounted = rows.filter((r) => r.fullChars - r.regexChars > 8).sort((a, b) => (b.fullChars - b.regexChars) - (a.fullChars - a.regexChars));
// Emberdoor's own estimate rounds up per file: Math.ceil(chars / 4).
const ceil4 = (k) => rows.reduce((n, r) => n + Math.ceil(r[k] / 4), 0);

const proj = freshProject(scratchRoot(f), 'tokens');
const r = timeNode([CLI, 'tokens'], { cwd: proj, env: { CLAUDE_PROJECT_DIR: proj, HOME: proj } });
const surfaceLine = r.stdout.split('\n').find((l) => /plugin surface/.test(l)) || '';
const reported = Number((/~(\d+) tokens/.exec(surfaceLine) || [])[1]);

console.log(writeResult('token-surface', {
  machine: machineInfo(), files: rows.length, total,
  estimateFromRegex: ceil4('regexChars'), estimateFromFullDescriptions: ceil4('fullChars'),
  emberdoorTokensReported: reported, emberdoorTokensLine: surfaceLine.trim(), emberdoorTokensExit: r.status,
  byPlugin, undercountedFiles: undercounted.length, worst: undercounted.slice(0, 15), rows,
}));
