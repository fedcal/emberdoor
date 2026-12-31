/** Throwaway projects for the tests of emberdoor-industry, and the command run the way the kernel runs it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { runPluginCommand } from '../../emberdoor-core/lib/plugin-commands.mjs';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const roots = [];
export const cleanUp = () => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true }));
export const put = (root, name, body) => { const f = path.join(root, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body)); };
export const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20_000 }).trim();
export const commit = (root, message = 'x') => { git(root, 'add', '-A'); git(root, 'commit', '-q', '-m', message); return git(root, 'rev-parse', 'HEAD'); };

export function project(packs, files = {}, { repo = true, industry = {}, extra = {} } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-industry-')));
  roots.push(root);
  put(root, '.emberdoor/config.json', { industry: { packs, ...industry }, ...extra });
  // Every plugin found counts as enabled only when no settings file names one: this names the two of the line.
  put(root, '.claude/settings.json', { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-industry@emberdoor': true, 'emberdoor-robotics@emberdoor': true } });
  for (const [name, body] of Object.entries(files)) put(root, name, body);
  if (repo) { git(root, 'init', '-q'); commit(root); }
  return root;
}

/** { code, out }: the command of a plugin of the line, with its two outputs together. */
export async function run(root, args, plugin = 'emberdoor-industry') {
  const lines = [];
  const log = console.log;
  const error = console.error;
  console.log = (...a) => lines.push(a.join(' '));
  console.error = (...a) => lines.push(a.join(' '));
  try { const code = await runPluginCommand({ plugin, module: 'lib/cli.mjs', args, root }); return { code, out: lines.join('\n') }; } finally { console.log = log; console.error = error; }
}
export const BY = { decidedBy: 'Ada Rossi', decidedOn: '2026-12-01', reason: 'Read in the project notes.' };
export const decision = (pack, id, answer, about = '') => ({ [`.emberdoor/industry/decisions/${pack}.${id}${about ? `.${about}` : ''}.json`]: { pack, decision: id, answer, decidedBy: BY.decidedBy, decidedOn: BY.decidedOn, basis: ['docs/notes.md'] } });
export const fact = (facts, by = BY) => ({ '.emberdoor/compliance/profile.json': { ...facts, provenance: Object.fromEntries(Object.keys(facts).map((k) => [k, by])) } });
