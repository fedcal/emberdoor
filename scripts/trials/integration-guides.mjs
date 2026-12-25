#!/usr/bin/env node
/**
 * Try the integration guides as far as they can be tried with no account.
 *
 *   node scripts/trials/integration-guides.mjs [--offline] [--no-claude] [--file <integrations.json>]
 *
 * In a temporary folder, with a temporary home: the files a guide names, the skills and plugins its
 * commands name, the shell lines that only set or clear a variable, change folder or ask a version,
 * the plugin commands of Claude Code, the addresses of its sources, and the `mcp__` tool names it
 * writes, against the connector gate. Only those shapes are ever run; every other step is listed with
 * the reason it was not tried.
 *
 * Exit 0: nothing tried failed. 1: a step failed, or a guide says Emberdoor asks first about a tool
 * (named by its `mcp__` name in the same text) that the gate lets through. 2: nothing of a guide
 * could be tried, or the file cannot be read.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyTool, compileToolClasses, loadOutwardTools } from '../../plugins/emberdoor-core/lib/outward-tools.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CORE = path.join(REPO, 'plugins', 'emberdoor-core');
const ASKS = /Emberdoor[^.]*\b(asks? (you )?(first|to confirm|before)|chiede (prima|conferma))/i;
const PLACEHOLDER = /your-site|YOUR[-_]|example\.com/;

const value = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};
const offline = process.argv.includes('--offline');
const noClaude = process.argv.includes('--no-claude');

const ok = () => ({ state: 'tried' });
const fail = (why) => ({ state: 'failed', why });
const skip = (why) => ({ state: 'not tried', why });

const has = (program) => spawnSync(program, ['--version'], { stdio: 'ignore', timeout: 30000 }).status === 0;

function run(box, program, args, input = '') {
  const env = { PATH: process.env.PATH, HOME: box, USERPROFILE: box, CLAUDE_CONFIG_DIR: path.join(box, 'claude') };
  const r = spawnSync(program, args, { cwd: box, env, input, encoding: 'utf8', timeout: 120000 });
  return r.status === 0 ? ok() : fail(`exit ${r.status}: ${String(r.stderr || r.stdout || r.error).trim().split('\n')[0]}`);
}

function shellStep(box, { run: line, where }) {
  if (where === 'powershell') return skip('a PowerShell line: it is not run by this script');
  const version = /^([a-z]+) --version$/.exec(line);
  if (version) return has(version[1]) ? ok() : skip(`${version[1]} is not installed here`);
  const harmless = /^cd "\/path\/to\/your\/project"$|^read -rs ([A-Z_]+) && export \1$|^export [A-Z_]+="[^"$`\\]*"$|^unset [A-Z_]+$/;
  if (!harmless.test(line)) return skip('needs an account or a signed-in program');
  if (!has('bash')) return skip('bash is not installed here');
  return run(box, 'bash', ['-c', line.replace('/path/to/your/project', box)], 'not-a-token\n');
}

function claudeStep(box, { run: line }, market, claude) {
  const skill = /^\/(emberdoor-[a-z]+):([a-z0-9-]+)/.exec(line);
  if (skill) {
    const file = path.join(REPO, 'plugins', skill[1], 'skills', skill[2], 'SKILL.md');
    return fs.existsSync(file) ? skip('the skill exists; running it needs a signed-in session') : fail(`no skill ${skill[1]}:${skill[2]}`);
  }
  const plugin = /^\/plugin (install|enable|uninstall) ([a-z0-9-]+)@emberdoor$/.exec(line);
  if (plugin && !market.includes(plugin[2])) return fail(`${plugin[2]} is not in the marketplace`);
  if (!line.startsWith('/plugin ')) return skip('typed inside a session, which needs a sign-in');
  if (!claude) return skip('Claude Code is not used here');
  const args = line.slice(1).split(' ');
  // The published marketplace is this repository: it is added from the folder, with no network.
  if (args[1] === 'marketplace' && args[2] === 'add') args[3] = REPO;
  return run(box, 'claude', args);
}

async function addressStep(url) {
  if (PLACEHOLDER.test(url)) return skip('the address holds a value of your own');
  if (offline) return skip('--offline');
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (r.status === 404 || r.status === 410) return fail(`${r.status}`);
    return r.ok ? ok() : skip(`the server answered ${r.status}`);
  } catch (e) {
    return skip(`no answer (${e.cause?.code ?? e.name})`);
  }
}

/** Every English and Italian text of a guide. */
function texts(node) {
  if (typeof node === 'string') return [node];
  return node && typeof node === 'object' ? Object.values(node).flatMap(texts) : [];
}

function cited(node, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  for (const [k, v] of Object.entries(node)) {
    if ((k === 'sources' || k === 'secretSources') && Array.isArray(v)) v.forEach((id) => out.add(id));
    else cited(v, out);
  }
  return out;
}

function gateSteps(guide, table) {
  return texts(guide).flatMap((text) => (text.match(/\bmcp__[A-Za-z0-9_-]+/g) ?? []).map((tool) => {
    const { class: found } = classifyTool(tool, table, compileToolClasses(undefined));
    const step = `tool ${tool}`;
    return found === 'read' && ASKS.test(text) ? { step, ...fail('the guide says Emberdoor asks first, and the gate lets it through') } : { step, ...ok() };
  }));
}

async function tryGuide(guide, doc, { box, market, claude, table }) {
  const results = [];
  for (const asset of guide.assets ?? []) {
    results.push({ step: `file ${asset}`, ...(fs.existsSync(path.join(REPO, asset)) ? ok() : fail('it does not exist')) });
  }
  // The guides are for a Claude Code that already has the marketplace: it is added from this folder.
  if (claude) results.push({ step: 'the marketplace, from this folder', ...run(box, 'claude', ['plugin', 'marketplace', 'add', REPO]) });
  const commands = [
    ...(guide.plugins ?? []).flatMap((p) => p.commands),
    ...[...(guide.steps ?? []), ...(guide.disconnect ?? [])].flatMap((s) => s.commands ?? []),
    ...(guide.verify?.commands ?? []),
  ];
  for (const c of commands) {
    let found;
    if (c.where === 'claude') found = claudeStep(box, c, market, claude);
    else if (c.where === 'browser') found = await addressStep(c.run);
    else found = shellStep(box, c);
    results.push({ step: `${c.where}: ${c.run.length > 90 ? `${c.run.slice(0, 90)}...` : c.run}`, ...found });
  }
  for (const id of cited(guide)) {
    const url = doc.sources?.[id]?.url;
    results.push({ step: `source ${id}`, ...(url ? await addressStep(url) : fail('no such source')) });
  }
  return [...results, ...gateSteps(guide, table)];
}

async function main() {
  const file = value('--file') ?? path.join(CORE, 'data', 'integrations.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const market = JSON.parse(fs.readFileSync(path.join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8')).plugins.map((p) => p.name);
  const table = loadOutwardTools(path.join(CORE, 'data', 'outward-tools.json')).table;
  const claude = !noClaude && has('claude');
  let failed = 0;
  let untried = 0;
  const guides = [...(doc.platforms ?? [])];
  if (!guides.length) throw new Error('no guide in the file');
  for (const guide of guides) {
    const box = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-'));
    try {
      const results = await tryGuide(guide, doc, { box, market, claude, table });
      const count = (state) => results.filter((r) => r.state === state);
      console.log(`${guide.id}: ${count('tried').length} tried, ${count('failed').length} failed, ${count('not tried').length} not tried`);
      for (const r of [...count('failed'), ...count('not tried')]) console.log(`  ${r.state}: ${r.step}: ${r.why}`);
      failed += count('failed').length;
      if (!count('tried').length && !count('failed').length) untried += 1;
    } finally {
      fs.rmSync(box, { recursive: true, force: true });
    }
  }
  if (failed) return 1;
  return untried ? 2 : 0;
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(`could not try the guides: ${e.message}`);
  process.exitCode = 2;
}
