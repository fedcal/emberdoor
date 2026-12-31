/**
 * Model registry and routing audit (ROADMAP M68, section 4.12).
 *
 * `auditModels` compares what every agent DECLARES (`model:`, `effort:`) with the registry in
 * data/models.json and the work class in data/agent-classes.json. It reads data files only: no
 * model name, alias, retirement date or effort level is a constant in this module (AUTHORING.md section 2.3:
 * https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md).
 *
 * Exit convention (2.3): 1 when anything failed, else 2 when anything could not be measured, else 0.
 * A missing, unparseable or expired registry, an agent with no class and a root with no agents are
 * `could-not-measure`, never a pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPlain } from './safe-write.mjs';
import { ownPlugin } from './names.mjs';
import { enabledPluginNames, pluginFolders, sameRelease, unreadSettings } from './plugins.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(HERE, '..', 'data');
export const REGISTRY_FILE = path.join(DATA_DIR, 'models.json');
export const CLASSES_FILE = path.join(DATA_DIR, 'agent-classes.json');

/** The class that no override may weaken (ROADMAP 4.12 invariant 1). */
export const ADVERSARIAL_CLASS = 'adversarial-verification';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function readJsonFile(file, label) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    return { error: `${label} is missing or unreadable (${file}): ${e.code || e.message}` };
  }
  try { return { data: JSON.parse(raw) }; } catch (e) {
    return { error: `${label} is not valid JSON (${file}): ${e.message}` };
  }
}

/** Load and sanity-check the registry. `expired` is judged against `today` (ISO date). */
export function loadRegistry(file = REGISTRY_FILE, today = isoToday()) {
  const r = readJsonFile(file, 'model registry');
  if (r.error) return r;
  const reg = r.data;
  if (!reg || !Array.isArray(reg.models) || typeof reg.aliases !== 'object' || reg.aliases === null) {
    return { error: `model registry ${file} has no "models" array or no "aliases" object` };
  }
  if (!ISO.test(reg.checkedOn || '') || !ISO.test(reg.expires || '')) {
    return { error: `model registry ${file} lacks an ISO "checkedOn" or "expires"` };
  }
  if (reg.expires < today) {
    return { error: `model registry expired on ${reg.expires} (checked ${reg.checkedOn}); re-read the sources it cites and bump both dates` };
  }
  return { registry: reg };
}

export function loadClasses(file = CLASSES_FILE) {
  const r = readJsonFile(file, 'agent classes');
  if (r.error) return r;
  const c = r.data;
  if (!c || typeof c.classes !== 'object' || typeof c.agents !== 'object' || c.classes === null || c.agents === null) {
    return { error: `agent classes ${file} has no "classes" or "agents" object` };
  }
  return { classes: c };
}

export function isoToday(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** Minimal frontmatter reader: flat `key: value` lines, CRLF and BOM tolerant. */
export function parseAgent(source, file = '') {
  const text = source.replace(/^\uFEFF/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { file, name: path.basename(file, '.md'), model: null, effort: null, body: text, malformed: true };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { file, name: data.name || path.basename(file, '.md'), model: data.model || null, effort: data.effort || null, body: m[2], malformed: false };
}

/**
 * The one-line justification (AUTHORING 2): a body line naming the declared model and effort in
 * backticks, joined by a slash, on a line that cites AUTHORING. A stale line (naming other values
 * than the declared ones) does not count.
 */
export function hasJustification(agent) {
  if (!agent.model || !agent.effort) return false;
  const re = /`(?:model:\s*)?([\w.-]+)`\s*\/\s*`(?:effort:\s*)?([a-z]+)`[^\n]*AUTHORING/;
  for (const line of agent.body.split(/\r?\n/)) {
    const m = re.exec(line);
    if (m && m[1] === agent.model && m[2] === agent.effort) return true;
  }
  return false;
}

/** Resolve a declared model to a registry entry. Returns { kind, entry, alias } or { kind: 'unknown' }. */
export function resolveModel(reg, declared) {
  if (declared === 'inherit') return { kind: 'inherit' };
  const alias = reg.aliases[declared];
  if (alias && !declared.startsWith('_')) {
    if (!alias.resolvesTo) return { kind: 'alias-no-model', alias: declared };
    const entry = reg.models.find((m) => m.id === alias.resolvesTo);
    return entry ? { kind: 'alias', alias: declared, entry } : { kind: 'unknown' };
  }
  const entry = reg.models.find((m) => m.id === declared || (m.aliasIds || []).includes(declared));
  return entry ? { kind: 'pinned', entry } : { kind: 'unknown' };
}

/** Effective status on `today`: a retirement date in the past wins over a stale `status` field. */
export function statusOn(entry, today) {
  if (entry.retires && entry.retires <= today) return 'retired';
  return entry.status;
}

function familyOf(res) {
  return res.entry ? res.entry.family : null;
}

/**
 * Audit declared agents.
 * @param {object} p
 * @param {object} p.registry     loaded registry
 * @param {object} p.classes      loaded classes file
 * @param {Array}  p.agents       parseAgent() results
 * @param {string} p.today        ISO date
 * @param {Array}  [p.settings]   [{ file, data }] parsed Claude Code settings files
 */
export function auditModels({ registry, classes, agents, today, settings = [], everyAgent = true }) {
  const fail = []; const cnm = []; const notes = []; const justified = []; const borderline = [];
  const efforts = registry.claudeCode.frontmatterEffort;
  const settingEfforts = registry.claudeCode.settingEffortLevel;
  let haikuAlias = 0;
  const seen = new Set();

  for (const a of agents) {
    seen.add(a.name);
    const id = a.name;
    if (!a.model) { fail.push({ agent: id, rule: 'model-missing', message: 'declares no model' }); continue; }
    if (!a.effort) { fail.push({ agent: id, rule: 'effort-missing', message: 'declares no effort' }); continue; }
    const res = resolveModel(registry, a.model);
    const just = hasJustification(a);

    if (res.kind === 'unknown') {
      fail.push({ agent: id, rule: 'model-unknown', message: `model "${a.model}" is not in the registry (${registry.checkedOn})` });
    } else if (res.kind === 'pinned') {
      const st = statusOn(res.entry, today);
      if (st === 'retired') {
        fail.push({ agent: id, rule: 'pinned-retired', message: `pinned id "${a.model}" retired on ${res.entry.retires}${res.entry.replacement ? `; replacement ${res.entry.replacement}` : ''}` });
      } else if (st === 'deprecated') {
        notes.push({ agent: id, rule: 'pinned-deprecated', message: `pinned id "${a.model}" is deprecated${res.entry.retires ? `, retires ${res.entry.retires}` : ', retirement not announced'}${res.entry.replacement ? `; replacement ${res.entry.replacement}` : ''}` });
      }
    }

    if (!efforts.includes(a.effort)) {
      fail.push({ agent: id, rule: 'effort-invalid', message: `effort "${a.effort}" is not one of ${efforts.join(', ')}` });
    } else if (res.entry && res.kind !== 'unknown') {
      const accepted = res.entry.effort;
      if (accepted === null || accepted === undefined) {
        if (res.kind === 'pinned' && statusOn(res.entry, today) !== 'retired') {
          fail.push({ agent: id, rule: 'effort-unsupported', message: `${res.entry.id} accepts no effort (${res.entry.effortNote || 'no effort support in the registry'}); "${a.effort}" has no effect` });
        }
      } else if (!accepted.includes(a.effort)) {
        fail.push({ agent: id, rule: 'effort-unsupported', message: `${res.entry.id} does not accept effort "${a.effort}" (accepts ${accepted.join(', ')}${res.entry.effortNote ? `; ${res.entry.effortNote}` : ''})` });
      }
    }
    if (a.effort === 'max') {
      notes.push({ agent: id, rule: 'effort-max', message: `effort "max" is valid in agent frontmatter but the effortLevel setting accepts only ${settingEfforts.join(', ')}` });
    }
    if (a.model === 'haiku') haikuAlias += 1;
    if (a.model === 'fable' && !just) {
      fail.push({ agent: id, rule: 'fable-unjustified', message: '"fable" is opt-in: declare it only with a one-line justification (https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md, section 2)' });
    }

    const clsName = classes.agents[a.name];
    const cls = typeof clsName === 'string' ? clsName : clsName && clsName.class;
    if (!cls) { cnm.push({ agent: id, rule: 'class-missing', message: 'has no entry in agent-classes.json' }); continue; }
    const row = classes.classes[cls];
    if (!row) { cnm.push({ agent: id, rule: 'class-unknown', message: `class "${cls}" is not defined in agent-classes.json` }); continue; }
    if (clsName && typeof clsName === 'object' && clsName.borderline) borderline.push({ agent: id, class: cls, reason: clsName.borderline });

    if (a.model === 'inherit') {
      if (cls === ADVERSARIAL_CLASS) fail.push({ agent: id, rule: 'inherit-adversarial', message: '"inherit" is not allowed for adversarial verification: the caller\'s model is not under this agent\'s control' });
      else notes.push({ agent: id, rule: 'inherit', message: 'declares "inherit": the model is the caller\'s, so the class cannot be checked' });
      continue;
    }
    if (res.kind === 'unknown') continue;
    const modelOk = row.model === a.model || (res.kind !== 'alias' ? familyOf(res) === row.model : false);
    const effortOk = row.effort === a.effort;
    if (!modelOk || !effortOk) {
      const m = `class "${cls}" expects ${row.model}/${row.effort}, declares ${a.model}/${a.effort}`;
      if (just) justified.push({ agent: id, class: cls, declared: `${a.model}/${a.effort}`, expected: `${row.model}/${row.effort}` });
      else fail.push({ agent: id, rule: cls === ADVERSARIAL_CLASS ? 'adversarial-weakened' : 'class-mismatch', message: `${m}, with no one-line justification` });
    }
  }
  // Where only the enabled plugins are read, an agent that is not there is not a stale line.
  if (everyAgent) for (const name of Object.keys(classes.agents)) {
    if (!seen.has(name)) notes.push({ agent: name, rule: 'class-stale', message: 'is in agent-classes.json but no agent file was found' });
  }
  if (haikuAlias) {
    notes.push({ agent: '*', rule: 'haiku-provider', message: `${haikuAlias} agent(s) use the "haiku" alias: Haiku 5.5 on the Anthropic API, Haiku 4.5 on every other provider, where effort has no effect (registry, ${registry.checkedOn})` });
  }

  for (const s of settings) {
    const d = s.data || {};
    if (typeof d.effortLevel === 'string' && !settingEfforts.includes(d.effortLevel)) {
      fail.push({ agent: s.file, rule: 'setting-effort-invalid', message: `effortLevel "${d.effortLevel}" is not accepted by Claude Code (accepts ${settingEfforts.join(', ')})` });
    }
    const env = d.env || {};
    if (env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE && env.CLAUDE_CODE_SUBAGENT_MODEL) {
      notes.push({ agent: s.file, rule: 'subagent-model-force', message: `CLAUDE_CODE_SUBAGENT_MODEL_FORCE overrides every agent's model with "${env.CLAUDE_CODE_SUBAGENT_MODEL}"; per-agent results above are not what runs` });
    } else if (env.CLAUDE_CODE_SUBAGENT_MODEL) {
      notes.push({ agent: s.file, rule: 'subagent-model', message: 'CLAUDE_CODE_SUBAGENT_MODEL does not override an agent\'s own model: field (it applies only below it); set CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 to force it' });
    }
  }

  const exitCode = fail.length ? 1 : cnm.length ? 2 : 0;
  return { exitCode, fail, cnm, notes, justified, borderline, agents: agents.length };
}

/** Collect agent files from directories (non-recursive `*.md`). */
export function readAgentDirs(dirs) {
  const out = [];
  for (const dir of dirs) {
    let names;
    try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort(); } catch { continue; }
    for (const f of names) {
      const file = path.join(dir, f);
      out.push(parseAgent(fs.readFileSync(file, 'utf8'), file));
    }
  }
  return out;
}

/**
 * The agent folders of our plugins that the settings enable, in the release of the running plugin: `{ dirs, missing }`.
 * `missing` are enabled plugins that this release does not hold here. A plugin that `root` has in its own plugins/ is
 * left to defaultAgentDirs().
 */
export function enabledAgentDirs(root, { enabled = enabledPluginNames({ root }) } = {}) {
  const isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
  const ours = [...(enabled ?? [])].filter((n) => ownPlugin(n) !== null && !isDir(path.join(root, 'plugins', n))).sort();
  const found = ours.map((name) => ({ name, dir: sameRelease(name).root }));
  return { dirs: found.map((p) => path.join(p.dir, 'agents')).filter(isDir), missing: found.filter((p) => !isDir(p.dir)).map((p) => p.name) };
}
export function defaultAgentDirs(root) {
  const dirs = [];
  const plugins = path.join(root, 'plugins');
  try {
    for (const p of pluginFolders(plugins)) dirs.push(path.join(plugins, p, 'agents'));
  } catch { /* no plugins/ directory */ }
  dirs.push(path.join(root, '.claude', 'agents'));
  return dirs.filter((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
}

/** The settings files the audit needs and cannot read, as could-not-measure rows. `ownOnly`: those of the project. */
export const settingsNotRead = (root, { ownOnly = false } = {}) => unreadSettings({ root }).filter((f) => !ownOnly || !f.name.startsWith('~'))
  .map((f) => ({ agent: f.name, rule: 'settings-unread', message: `${f.reason}, so the plugins it enables and the effort it sets are not known` }));

export function readSettings(root) {
  const out = [];
  for (const f of ['settings.json', 'settings.local.json']) {
    const file = path.join(root, '.claude', f);
    let raw;
    try { raw = readPlain(file); } catch { continue; }
    try { out.push({ file: path.join('.claude', f), data: JSON.parse(raw.replace(/^\uFEFF/, '')) }); } catch { /* unreadSettings() names it, and the audit reports it */ }
  }
  return out;
}

/** Names accepted as a `model:` value, derived from the registry (aliases plus `claude-` ids). */
export function acceptedModelAliases(reg) {
  return Object.keys(reg.aliases).filter((k) => !k.startsWith('_') && k !== 'best' && k !== 'opusplan');
}
