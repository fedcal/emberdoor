/**
 * Shared reader for the generators in site/scripts: plugin manifests, agent and skill
 * frontmatter, hook registrations and the output contract each agent declares.
 *
 * Node standard library only. Nothing here writes a file except `emit()`, which either writes
 * (default) or compares (`--check`) so that every generator behaves the same way.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const PLUGINS_DIR = path.join(REPO, 'plugins');
export const DOCS = path.join(REPO, 'site', 'src', 'content', 'docs');
export const LOCALES = ['en', 'it'];

/** Plugin directory names in the order the marketplace lists them. */
export function pluginNames() {
  const market = JSON.parse(fs.readFileSync(path.join(REPO, '.claude-plugin', 'marketplace.json'), 'utf8'));
  return market.plugins.map((p) => p.name);
}

export function pluginManifest(name) {
  return JSON.parse(fs.readFileSync(path.join(PLUGINS_DIR, name, '.claude-plugin', 'plugin.json'), 'utf8'));
}

// ---- frontmatter -------------------------------------------------------------------------

function scalar(raw) {
  const v = raw.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1).replace(/''/g, "'");
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
  }
  return v;
}

/** The YAML subset the repository's agents and skills use: scalars, flow lists, one nested map. */
export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error('no frontmatter');
  const data = {};
  let nested = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indented = /^\s+/.test(line);
    const kv = /^\s*([A-Za-z0-9_.-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    if (indented && nested) { data[nested][kv[1]] = scalar(kv[2]); continue; }
    if (kv[2] === '') { nested = kv[1]; data[nested] = {}; continue; }
    nested = null;
    data[kv[1]] = scalar(kv[2]);
  }
  return { data, body: m[2] };
}

// A separator inside brackets belongs to the pattern: `Bash(foundry notice *)` is one entry.
export const list = (v) => (Array.isArray(v) ? v : String(v ?? '').match(/(?:[^,\s(]|\([^)]*\)?)+/g) ?? []);

// ---- agents ------------------------------------------------------------------------------

/**
 * The first line of the "Output contract" section carries the contract id(s) and the path the
 * artifact is written to. Both are read from the agent's own text, never guessed.
 */
export function outputContract(body) {
  const m = /^##\s+[^\n]*[Oo]utput contract[^\n]*\n([\s\S]*?)(?=\n##\s|(?![\s\S]))/m.exec(body);
  if (!m) return { contracts: [], file: null, via: null };
  const section = m[1];
  const first = section.split('\n').find((l) => l.trim()) || '';
  const contracts = [...new Set([...first.matchAll(/`([a-z][a-z0-9-]*\.v\d+)(?:\[\])?`/g)].map((x) => x[1]))];
  const file = (/(\.foundry\/[A-Za-z0-9_<>./-]+)/.exec(section) || [])[1] || null;
  const via = /memory_write/.test(first) ? 'memory_write' : /blackboard_write/.test(section) ? 'blackboard_write' : null;
  return { contracts, file, via };
}

export function loadAgents(plugin) {
  const dir = path.join(PLUGINS_DIR, plugin, 'agents');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { data, body } = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return {
      plugin,
      file: `plugins/${plugin}/agents/${f}`,
      name: data.name,
      description: data.description,
      model: data.model,
      effort: data.effort,
      maxTurns: Number(data.maxTurns),
      tools: data.tools ? list(data.tools).map((t) => t.replace(/^mcp__plugin_foundry-core_foundry__/, 'mcp:')) : null,
      disallowed: data.disallowedTools ? list(data.disallowedTools) : [],
      isolation: data.isolation || null,
      memory: data.memory || null,
      skills: data.skills ? list(data.skills) : [],
      output: outputContract(body),
    };
  });
}

// ---- skills ------------------------------------------------------------------------------

export function loadSkills(plugin) {
  const dir = path.join(PLUGINS_DIR, plugin, 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort().filter((d) => fs.existsSync(path.join(dir, d, 'SKILL.md'))).map((d) => {
    const { data } = parseFrontmatter(fs.readFileSync(path.join(dir, d, 'SKILL.md'), 'utf8'));
    const meta = data.metadata || {};
    return {
      plugin,
      file: `plugins/${plugin}/skills/${d}/SKILL.md`,
      name: data.name,
      description: data.description,
      hint: data['argument-hint'] ?? '',
      model: data.model || null,
      effort: data.effort || null,
      userInvocable: data['user-invocable'] !== false,
      modelInvocable: data['disable-model-invocation'] !== true,
      allowed: data['allowed-tools'] ? list(data['allowed-tools']).map((t) => t.replace(/^mcp__plugin_foundry-core_foundry__/, 'mcp:')) : [],
      disallowed: data['disallowed-tools'] ? list(data['disallowed-tools']) : [],
      context: data.context || null,
      agent: data.agent || null,
      io: meta['foundry.io'] || null,
    };
  });
}

// ---- hooks -------------------------------------------------------------------------------

export function loadHooks(plugin) {
  const file = path.join(PLUGINS_DIR, plugin, 'hooks', 'hooks.json');
  if (!fs.existsSync(file)) return [];
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = [];
  for (const [event, groups] of Object.entries(json.hooks)) {
    for (const g of groups) {
      for (const h of g.hooks) {
        const script = path.basename((h.args || []).find((a) => a.endsWith('.mjs')) || h.command);
        rows.push({ event, matcher: g.matcher ?? null, script, timeout: h.timeout ?? null, onFailure: h.onFailure ?? null, status: h.statusMessage ?? null });
      }
    }
  }
  return rows;
}

// ---- formatting --------------------------------------------------------------------------

/** Table cell: no pipes, no newlines. */
export const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();
export const code = (s) => `\`${String(s).replace(/`/g, "'")}\``;

/** Split a description into what the asset is and when to use it. */
export function splitDescription(desc) {
  const text = String(desc || '').replace(/\s+/g, ' ').trim();
  const m = /(?:^|(?<=[.!?] ))((?:Use|Delegate)\b.*)$/.exec(text);
  if (!m) return { what: text, when: '' };
  return { what: text.slice(0, m.index).trim(), when: m[1].trim() };
}

export function table(headers, rows) {
  const head = `| ${headers.join(' | ')} |`;
  const sep = `|${headers.map(() => '---').join('|')}|`;
  return [head, sep, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
}

// ---- output ------------------------------------------------------------------------------

export const CHECK = process.argv.includes('--check');
let drift = 0;

/** Write `content` to `file`, or in --check mode report a difference. */
export function emit(file, content) {
  const rel = path.relative(REPO, file);
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (current === content) return;
  if (CHECK) {
    drift += 1;
    console.error(`stale: ${rel} — run: node site/scripts/${path.basename(process.argv[1])}`);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  console.log(`wrote ${rel}`);
}

/** Replace the text between `<!-- gen:<id>:start -->` and `<!-- gen:<id>:end -->` in `file`. */
export function emitRegion(file, id, body) {
  const rel = path.relative(REPO, file);
  if (!fs.existsSync(file)) { drift += 1; console.error(`missing page: ${rel}`); return; }
  const text = fs.readFileSync(file, 'utf8');
  const start = `<!-- gen:${id}:start -->`;
  const end = `<!-- gen:${id}:end -->`;
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a < 0 || b < a) { drift += 1; console.error(`missing markers ${start} / ${end} in ${rel}`); return; }
  const next = `${text.slice(0, a + start.length)}\n${body.trim()}\n${text.slice(b)}`;
  emit(file, next);
}

/** Call last: exits 1 in --check mode when anything was stale. */
export function finish(label) {
  if (CHECK) {
    if (drift) { console.error(`${label}: ${drift} stale output(s)`); process.exit(1); }
    console.log(`${label}: up to date`);
  }
}
