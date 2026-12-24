/**
 * Renders plugins/<name>/README.md. Node standard library only.
 *
 * Generated from the plugin's own files: manifest, agents, skills, hooks, and (for emberdoor-core)
 * the kernel's config defaults. The hand-written part lives in scripts/data/plugin-readmes.json.
 * Every function takes the repository root so tests can point it at a throwaway tree.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseFrontmatter, outputContract, splitDescription, table, code } from '../../site/scripts/lib/catalog.mjs';

export const SITE = 'https://emberdoor.federicocalo.dev/en';
export const REPO_URL = 'https://github.com/fedcal/emberdoor';

const readJson = (root, ...p) => JSON.parse(fs.readFileSync(path.join(root, ...p), 'utf8'));
const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[,\s]+/).filter(Boolean));
const MCP = /^mcp__plugin_emberdoor-core_emberdoor__/;

export function pluginNames(root) {
  return readJson(root, '.claude-plugin', 'marketplace.json').plugins.map((p) => p.name);
}

export function loadAgents(root, plugin) {
  const dir = path.join(root, 'plugins', plugin, 'agents');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { data, body } = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return {
      name: data.name,
      description: data.description,
      model: data.model,
      effort: data.effort,
      tools: data.tools ? list(data.tools).map((t) => t.replace(MCP, 'mcp:')) : null,
      disallowed: data.disallowedTools ? list(data.disallowedTools) : [],
      output: outputContract(body),
    };
  });
}

export function loadSkills(root, plugin) {
  const dir = path.join(root, 'plugins', plugin, 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort().filter((d) => fs.existsSync(path.join(dir, d, 'SKILL.md'))).map((d) => {
    const { data } = parseFrontmatter(fs.readFileSync(path.join(dir, d, 'SKILL.md'), 'utf8'));
    const meta = data.metadata || {};
    return { plugin, name: data.name, description: data.description, hint: data['argument-hint'] ?? '', io: meta['emberdoor.io'] || null };
  });
}

export function loadHooks(root, plugin) {
  const file = path.join(root, 'plugins', plugin, 'hooks', 'hooks.json');
  if (!fs.existsSync(file)) return [];
  const rows = [];
  for (const [event, groups] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).hooks)) {
    for (const g of groups) {
      for (const h of g.hooks) {
        const script = path.basename((h.args || []).find((a) => a.endsWith('.mjs')) || h.command);
        rows.push({ event, matcher: g.matcher ?? null, script });
      }
    }
  }
  return rows;
}

/** Sentences of an agent description that say what the agent is not for. */
export function notForSentences(description) {
  return String(description || '').replace(/\s+/g, ' ').trim()
    .split(/(?<=[.!?])\s+/)
    .filter((s) => /^(Do not use|Not for|Not a\b|Not legal)/.test(s));
}

const invocation = (s) => `/${s.plugin}:${s.name}${String(s.hint).trim() ? ` ${String(s.hint).trim()}` : ''}`;

function toolsCell(a) {
  if (a.tools && a.disallowed.length) return `only ${a.tools.map(code).join(', ')}; disallowed ${a.disallowed.map(code).join(', ')}`;
  if (a.tools) return `only ${a.tools.map(code).join(', ')}`;
  if (a.disallowed.length) return `all tools except ${a.disallowed.map(code).join(', ')}`;
  return 'all tools';
}

function writesCell(a) {
  const { contracts, file, via } = a.output;
  const c = contracts.map(code).join(', ');
  if (file) return `${c ? `${c} → ` : ''}${code(file)}`;
  if (via === 'memory_write') return `${c} through \`memory_write\``;
  return c || 'none';
}

const region = (id, body) => `<!-- gen:${id}:start -->\n${body.trim()}\n<!-- gen:${id}:end -->`;
const bullets = (items) => items.map((i) => `- ${i}`).join('\n');

export function renderAgents(agents) {
  if (!agents.length) return 'This plugin ships no agents.';
  return table(
    ['Agent', 'Use it when', 'Model', 'Effort', 'Tools', 'Writes'],
    agents.map((a) => [code(a.name), splitDescription(a.description).when || splitDescription(a.description).what, code(a.model), code(a.effort), toolsCell(a), writesCell(a)]),
  );
}

export function renderSkills(skills) {
  if (!skills.length) return 'This plugin ships no skills.';
  return table(
    ['Invocation', 'What it does', 'Input → output'],
    skills.map((s) => [code(invocation(s)), splitDescription(s.description).what, s.io || '']),
  );
}

export function renderHooks(rows, purposes, plugin) {
  if (!rows.length) return 'This plugin registers no hooks.';
  return table(
    ['Event', 'Matcher', 'Script', 'What it does'],
    rows.map((h) => {
      const p = purposes[h.script];
      if (!p) throw new Error(`no purpose for ${plugin} hook ${h.script} in site/scripts/data/hook-purposes.json`);
      return [code(h.event), h.matcher ? code(h.matcher) : '(every occurrence)', code(h.script), p.en];
    }),
  );
}

export function renderInstall(plugin, manifest) {
  const lines = ['/plugin marketplace add fedcal/emberdoor', `/plugin install ${plugin}@emberdoor`];
  if (manifest.defaultEnabled !== true) lines.push(`/plugin enable ${plugin}@emberdoor`);
  const dep = (manifest.dependencies || []).map((d) => d.name).join(', ');
  const intro = manifest.defaultEnabled === true
    ? 'Run these in Claude Code. The plugin ships `defaultEnabled: true`, so no `/plugin enable` is needed. Restart Claude Code or run `/reload-plugins` afterwards.'
    : `Run these in Claude Code. The plugin ships \`defaultEnabled: false\`, so nothing loads until \`/plugin enable\` runs. It depends on \`${dep || 'emberdoor-core'}\`, which the install pulls in. Restart Claude Code or run \`/reload-plugins\` afterwards.`;
  return `${intro}\n\n\`\`\`text\n${lines.join('\n')}\n\`\`\``;
}

async function coreConfig(root) {
  const keys = readJson(root, 'site', 'scripts', 'data', 'config-keys.json');
  const { config } = await import(pathToFileURL(path.join(root, 'plugins', 'emberdoor-core', 'lib', 'emberdoor.mjs')).href);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-readme-'));
  try {
    const defaults = config(empty);
    const names = [...Object.keys(defaults), 'scale', 'connectors'].filter((k, i, a) => a.indexOf(k) === i);
    const missing = names.filter((k) => !keys[k]);
    if (missing.length) throw new Error(`config-keys.json lacks: ${missing.join(', ')}`);
    const show = (k) => {
      if (k === 'scale') return '—';
      if (k === 'connectors') return code('{}');
      if (k === 'protectedPaths') return `${defaults[k].length} globs`;
      return code(JSON.stringify(defaults[k]));
    };
    return table(['Key', 'Type', 'Default', 'Effect'], names.map((k) => [code(k), keys[k].type, show(k), keys[k].en]));
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
}

async function renderConfig(root, plugin, spec) {
  if (spec.config.core) {
    return `\`emberdoor init\` writes the project config file under \`.emberdoor/\`. The kernel reads these keys, with these defaults.\n\n${await coreConfig(root)}`;
  }
  const keys = spec.config.keys || [];
  const lead = keys.length
    ? `${plugin} has no configuration file of its own. It reads ${keys.map(code).join(', ')} from the project config under \`.emberdoor/\`.`
    : `${plugin} reads no key of its own from the project config under \`.emberdoor/\`.`;
  return `${lead}${spec.config.note ? ` ${spec.config.note}` : ''} Key reference: [Configuration](${SITE}/reference/configuration/).`;
}

/** The whole README for one plugin, as a string. */
export async function renderReadme(root, plugin, spec, purposes, examples) {
  const manifest = readJson(root, 'plugins', plugin, '.claude-plugin', 'plugin.json');
  const short = plugin.replace('emberdoor-', '');
  const agents = loadAgents(root, plugin);
  const skills = loadSkills(root, plugin);
  const exKey = spec.example.skill;
  if (!(exKey in examples)) throw new Error(`no example arguments for ${exKey} in site/scripts/data/skill-examples.json`);
  const exSkill = skills.find((s) => `${s.plugin}:${s.name}` === exKey);
  if (!exSkill) throw new Error(`${plugin}: example skill ${exKey} does not exist`);
  const exCmd = `/${exKey}${examples[exKey] ? ` ${examples[exKey]}` : ''}`;
  const notFor = [];
  for (const a of agents) for (const s of notForSentences(a.description)) notFor.push(`\`${a.name}\`: ${s}`);
  const status = manifest.metadata?.emberdoor?.status ?? 'unspecified';

  const out = [];
  out.push(`# ${plugin}`, '', spec.summary, '');
  out.push(`<!-- generated by scripts/gen-plugin-readmes.mjs from plugins/${plugin}/ and scripts/data/plugin-readmes.json; edit those, not the regions between gen markers -->`, '');
  out.push(region('version', `Version ${manifest.version} (from \`.claude-plugin/plugin.json\`). Status: ${status}. Licence: ${manifest.license}.`), '');
  out.push('## Who it is for', '', bullets(spec.forWho), '');
  out.push('## Not for', '', bullets(spec.notFor), '');
  if (notFor.length) out.push('What the agents themselves say they are not for:', '', region('notfor', bullets(notFor)), '');
  out.push('## Install', '', region('install', renderInstall(plugin, manifest)), '');
  out.push(`Prerequisites and the other install paths are on the [installation page](${SITE}/start/installation/).`, '');
  out.push('## Worked example', '', spec.example.text, '', region('example', `\`\`\`text\n${exCmd}\n\`\`\`\n\nDeclared input → output: ${exSkill.io ? code(exSkill.io) : 'see the skill'}.`), '');
  out.push('## Agents', '', region('agents', renderAgents(agents)), '');
  out.push('## Skills', '', region('skills', renderSkills(skills)), '');
  out.push('## Hooks', '', region('hooks', renderHooks(loadHooks(root, plugin), purposes, plugin)), '');
  out.push('## Configuration', '', region('config', await renderConfig(root, plugin, spec)), '');
  out.push('## Limits', '', bullets(spec.limits), '');
  out.push('## Documentation', '', `- [${plugin} on the documentation site](${SITE}/plugins/${short}/): when to install it, per-agent guidance, worked examples.`, `- [Installation](${SITE}/start/installation/): prerequisites and profiles.`, `- [Repository root](${REPO_URL}#readme): the other plugins and the project overview.`, '');
  out.push('## Status and support', '', `Maturity: ${status}. Licence: ${manifest.license} (see [LICENSE](LICENSE)). Report a vulnerability as described in [SECURITY.md](${REPO_URL}/blob/main/SECURITY.md). Questions and bugs go to [GitHub issues](${REPO_URL}/issues); there is no support contract.`, '');
  // The site's own pages use addresses without a host; in an installed plugin those are dead.
  return out.join('\n').replace(/\]\(\/(?=(?:en|it)\/)/g, `](${new URL(SITE).origin}/`);
}

/** Map of plugin name to README text for every plugin in the marketplace. */
export async function renderAll(root) {
  const data = readJson(root, 'scripts', 'data', 'plugin-readmes.json');
  const purposes = readJson(root, 'site', 'scripts', 'data', 'hook-purposes.json');
  const examples = readJson(root, 'site', 'scripts', 'data', 'skill-examples.json');
  const names = pluginNames(root);
  const missing = names.filter((n) => !data[n]);
  if (missing.length) throw new Error(`scripts/data/plugin-readmes.json lacks: ${missing.join(', ')}`);
  const out = new Map();
  for (const n of names) out.set(n, await renderReadme(root, n, data[n], purposes, examples));
  return out;
}

/** Write each README, or in check mode only list the ones that differ. Returns the stale plugin names. */
export async function run(root, { check = false } = {}) {
  const stale = [];
  for (const [plugin, text] of await renderAll(root)) {
    const file = path.join(root, 'plugins', plugin, 'README.md');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === text) continue;
    stale.push(plugin);
    if (!check) fs.writeFileSync(file, text);
  }
  return stale;
}
