/**
 * Markdown fragments shared by gen-agents, gen-skills and gen-plugin-pages, in both locales.
 * Descriptions, argument hints and file paths are quoted from the assets and stay English.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, cell, code, splitDescription, table, pluginManifest, loadHooks } from './catalog.mjs';

const STR = {
  en: {
    agent: 'Agent', model: 'Model', effort: 'Effort', turns: 'Max turns', tools: 'Tools', notes: 'Notes',
    useWhen: 'Use it when', writes: 'Writes', skill: 'Skill', invocation: 'Invocation', example: 'Example',
    io: 'Input → output', invokedBy: 'Invoked by', allowed: 'Allowed tools', disallowed: 'Disallowed tools',
    agentCol: 'Declared agent', fork: 'Forks', yes: 'yes', no: 'no',
    allTools: 'all tools', allExcept: (x) => `all tools except ${x}`,
    only: (x) => `only ${x}`,
    bothInvoke: 'you or Claude', userOnly: 'you only', modelOnly: 'Claude only',
    inherit: 'inherited', none: 'none',
    isolation: (v) => `isolation: ${v}`,
    viaMemory: (c) => `${c} through \`memory_write\``,
    noArgs: '(no arguments)',
    event: 'Event', matcher: 'Matcher', script: 'Script', timeout: 'Timeout', onFailure: 'On failure', purpose: 'What it does',
    allMatch: '(every occurrence)', sec: (n) => (n === null ? 'none' : `${n} s`),
    noHooks: 'This plugin registers no hooks.',
    noAgents: 'This plugin has no agents.',
    enableCore: 'Install it with the two lines below. `emberdoor-core` ships `defaultEnabled: true`, so no `/plugin enable` is needed; restart Claude Code or run `/reload-plugins` afterwards.',
    enableVert: (dep) => `Install and enable it with the three lines below. The plugin ships \`defaultEnabled: false\`, so nothing loads until \`/plugin enable\` runs, and it depends on \`${dep}\`, which the install pulls in. Restart Claude Code or run \`/reload-plugins\` afterwards.`,
    forkNote: 'Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.',
    count: (a, s) => `${a} agent${a === 1 ? '' : 's'}, ${s} skill${s === 1 ? '' : 's'}`,
  },
  it: {
    agent: 'Agente', model: 'Modello', effort: 'Effort', turns: 'Turni max', tools: 'Strumenti', notes: 'Note',
    useWhen: 'Quando usarlo', writes: 'Scrive', skill: 'Skill', invocation: 'Invocazione', example: 'Esempio',
    io: 'Input → output', invokedBy: 'Invocata da', allowed: 'Strumenti consentiti', disallowed: 'Strumenti vietati',
    agentCol: 'Agente dichiarato', fork: 'Fork', yes: 'sì', no: 'no',
    allTools: 'tutti gli strumenti', allExcept: (x) => `tutti gli strumenti tranne ${x}`,
    only: (x) => `solo ${x}`,
    bothInvoke: 'tu o Claude', userOnly: 'solo tu', modelOnly: 'solo Claude',
    inherit: 'ereditato', none: 'nessuno',
    isolation: (v) => `isolation: ${v}`,
    viaMemory: (c) => `${c} tramite \`memory_write\``,
    noArgs: '(nessun argomento)',
    event: 'Evento', matcher: 'Matcher', script: 'Script', timeout: 'Timeout', onFailure: 'In caso di errore', purpose: 'Cosa fa',
    allMatch: '(ogni occorrenza)', sec: (n) => (n === null ? 'nessuno' : `${n} s`),
    noHooks: 'Questo plugin non registra hook.',
    noAgents: 'Questo plugin non ha agenti.',
    enableCore: 'Installalo con le due righe qui sotto. `emberdoor-core` ha `defaultEnabled: true`, quindi `/plugin enable` non serve; poi riavvia Claude Code o esegui `/reload-plugins`.',
    enableVert: (dep) => `Installalo e abilitalo con le tre righe qui sotto. Il plugin ha \`defaultEnabled: false\`: finché non esegui \`/plugin enable\` non carica nulla, e dipende da \`${dep}\`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui \`/reload-plugins\`.`,
    forkNote: 'Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l\'agente soltanto nel proprio testo.',
    count: (a, s) => `${a} agent${a === 1 ? 'e' : 'i'}, ${s} skill`,
  },
};
export const strings = (lang) => STR[lang];

const HOOK_PURPOSES = JSON.parse(fs.readFileSync(path.join(REPO, 'site', 'scripts', 'data', 'hook-purposes.json'), 'utf8'));
const EXAMPLES = JSON.parse(fs.readFileSync(path.join(REPO, 'site', 'scripts', 'data', 'skill-examples.json'), 'utf8'));

export function toolsCell(a, S) {
  if (a.tools && a.disallowed.length) return `${S.only(a.tools.map(code).join(', '))}; ${S.disallowed.toLowerCase()}: ${a.disallowed.map(code).join(', ')}`;
  if (a.tools) return S.only(a.tools.map(code).join(', '));
  if (a.disallowed.length) return S.allExcept(a.disallowed.map(code).join(', '));
  return S.allTools;
}

function writesCell(a, S) {
  const { contracts, file, via } = a.output;
  const c = contracts.map(code).join(', ');
  if (file) return `${c ? `${c} → ` : ''}${code(file)}`;
  if (via === 'memory_write') return S.viaMemory(c);
  return c || S.none;
}

/** Two tables: runtime settings, then when to use and where the output lands. */
export function renderAgents(agents, lang) {
  const S = STR[lang];
  if (!agents.length) return S.noAgents;
  const runtime = table(
    [S.agent, S.model, S.effort, S.turns, S.tools, S.notes],
    agents.map((a) => [code(a.name), code(a.model), code(a.effort), a.maxTurns, toolsCell(a, S), [a.isolation && S.isolation(a.isolation), a.memory && `memory: ${a.memory}`].filter(Boolean).join(', ')]),
  );
  const when = table(
    [S.agent, S.useWhen, S.writes],
    agents.map((a) => {
      const d = splitDescription(a.description);
      return [code(a.name), d.when || d.what, writesCell(a, S)];
    }),
  );
  return `${runtime}\n\n${when}`;
}

export function invocationOf(skill) {
  const hint = String(skill.hint || '').trim();
  return `/${skill.plugin}:${skill.name}${hint ? ` ${hint}` : ''}`;
}

export function exampleOf(skill) {
  const key = `${skill.plugin}:${skill.name}`;
  if (!(key in EXAMPLES)) throw new Error(`no example for ${key} in site/scripts/data/skill-examples.json`);
  const args = EXAMPLES[key];
  return `/${key}${args ? ` ${args}` : ''}`;
}

function invokedBy(s, S) {
  if (!s.userInvocable) return S.modelOnly;
  return s.modelInvocable ? S.bothInvoke : S.userOnly;
}

function skillTools(s, S) {
  const parts = [];
  if (s.allowed.length) parts.push(`${S.allowed}: ${s.allowed.map(code).join(', ')}`);
  if (s.disallowed.length) parts.push(`${S.disallowed}: ${s.disallowed.map(code).join(', ')}`);
  return parts.join('; ') || S.allTools;
}

/** Invocation table with one concrete example per skill, then runtime and I/O tables. */
export function renderSkills(skills, lang) {
  const S = STR[lang];
  const inv = table(
    [S.skill, S.invocation, S.example],
    skills.map((s) => [code(s.name), skillInvocationCell(s, S), code(exampleOf(s))]),
  );
  const io = table(
    [S.skill, S.useWhen, S.io],
    skills.map((s) => [code(s.name), splitDescription(s.description).when || splitDescription(s.description).what, s.io || '']),
  );
  const runtime = table(
    [S.skill, S.model, S.effort, S.invokedBy, S.tools, S.agentCol, S.fork],
    skills.map((s) => [code(s.name), s.model ? code(s.model) : S.inherit, s.effort ? code(s.effort) : S.inherit, invokedBy(s, S), skillTools(s, S), s.agent ? code(s.agent) : '', s.context === 'fork' ? S.yes : S.no]),
  );
  return `${inv}\n\n${io}\n\n${runtime}\n\n${S.forkNote}`;
}

function skillInvocationCell(s, S) {
  return s.hint ? code(invocationOf(s)) : `${code(invocationOf(s))} ${S.noArgs}`;
}

export function renderHooks(plugin, lang) {
  const S = STR[lang];
  const rows = loadHooks(plugin);
  if (!rows.length) return S.noHooks;
  return table(
    [S.event, S.matcher, S.script, S.timeout, S.onFailure, S.purpose],
    rows.map((h) => {
      const purpose = HOOK_PURPOSES[h.script];
      if (!purpose) throw new Error(`no purpose for ${plugin} hook ${h.script} in site/scripts/data/hook-purposes.json`);
      return [code(h.event), h.matcher ? code(h.matcher) : S.allMatch, code(h.script), S.sec(h.timeout), h.onFailure ? code(h.onFailure) : '', purpose[lang]];
    }),
  );
}

export function renderEnable(plugin, lang) {
  const S = STR[lang];
  const m = pluginManifest(plugin);
  const lines = ['/plugin marketplace add fedcal/emberdoor', `/plugin install ${plugin}@emberdoor`];
  if (m.defaultEnabled !== true) lines.push(`/plugin enable ${plugin}@emberdoor`);
  const dep = (m.dependencies || []).map((d) => d.name).join(', ');
  const intro = m.defaultEnabled === true ? S.enableCore : S.enableVert(dep || 'emberdoor-core');
  return `${intro}\n\n\`\`\`text title="${lang === 'it' ? 'Prompt di Claude Code' : 'Claude Code prompt'}"\n${lines.join('\n')}\n\`\`\``;
}
