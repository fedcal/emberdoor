#!/usr/bin/env node
// Fills the region between `<!-- gen:models:start -->` and `<!-- gen:models:end -->` in
// reference/models.md (EN, IT) from plugins/emberdoor-core/data/models.json and
// data/agent-classes.json. `--check` exits 1 when a page differs. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.join(ROOT, 'plugins', 'emberdoor-core', 'data');
const check = process.argv.includes('--check');
const reg = JSON.parse(fs.readFileSync(path.join(DATA, 'models.json'), 'utf8'));
const cls = JSON.parse(fs.readFileSync(path.join(DATA, 'agent-classes.json'), 'utf8'));

const agents = Array.isArray(cls.agents) ? cls.agents : Object.entries(cls.agents).map(([name, v]) => ({ name, ...(typeof v === 'string' ? { class: v } : v) }));
// An agent marked `blind: false` was labelled with its declaration visible: it is left out.
const blind = agents.filter((a) => a.blind !== false);
const differ = blind.filter((a) => (a.independentClass || a.class) !== a.class).length;
const byClass = {};
for (const a of agents) byClass[a.class] = (byClass[a.class] || 0) + 1;

const cell = (v) => (v === null || v === undefined ? '-' : Array.isArray(v) ? v.join(', ') : String(v));
const aliasRows = Object.entries(reg.aliases).map(([k, a]) => `| \`${k}\` | ${a.resolvesTo ? `\`${a.resolvesTo}\`` : '-'} | ${cell(a.minClaudeCode)} | ${(a.caveat || a.note || a.providers || '').replace(/\|/g, '/')} |`);
const modelRows = reg.models.filter((m) => m.status !== 'retired').map((m) => `| \`${m.id}\` | ${m.status} | ${cell(m.context)} | ${cell(m.maxOutput)} | ${m.effort ? m.effort.join(', ') : '-'} | ${cell(m.claudeCodeAlias)} | ${cell(m.retires || m.retirementFloor)} |`);
const retired = reg.models.filter((m) => m.status === 'retired').map((m) => `\`${m.id}\``);

const T = {
  en: {
    h: 'Registry contents', meta: `Generated from \`plugins/emberdoor-core/data/models.json\` (schema \`${reg.schema}\`, checked ${reg.checkedOn}, Claude Code ${reg.claudeCode.checkedVersion}). **The registry expires on ${reg.expires}**: after that date \`emberdoor models audit\` reports it as expired and exits 2 until someone re-reads the sources and bumps both dates.`,
    ha: 'Aliases', aa: ['Alias', 'Resolves to', 'Since Claude Code', 'Note'], hm: 'Models', am: ['Id', 'Status', 'Context', 'Max output', 'Effort', 'Alias', 'Retires / retirement floor'],
    ret: `Retired ids still listed (a pinned agent on one fails the audit): ${retired.join(', ')}.`,
    eff: `Agent frontmatter \`effort\` accepts ${reg.claudeCode.frontmatterEffort.map((e) => `\`${e}\``).join(', ')}; the \`effortLevel\` setting accepts ${reg.claudeCode.settingEffortLevel.map((e) => `\`${e}\``).join(', ')}.`,
    hc: 'Agent classes', cl: `${agents.length} agents are classified in \`data/agent-classes.json\`: ${Object.entries(byClass).map(([k, n]) => `${n} ${k}`).join(', ')}. The blind second labelling (\`independentClass\`) agrees with \`class\` for ${blind.length - differ} of the ${blind.length} labelled that way and differs for ${differ}.`,
  },
  it: {
    h: 'Contenuto del registro', meta: `Generato da \`plugins/emberdoor-core/data/models.json\` (schema \`${reg.schema}\`, verificato il ${reg.checkedOn}, Claude Code ${reg.claudeCode.checkedVersion}). **Il registro scade il ${reg.expires}**: dopo quella data \`emberdoor models audit\` lo segnala come scaduto ed esce con 2 finché qualcuno non rilegge le fonti e aggiorna entrambe le date.`,
    ha: 'Alias', aa: ['Alias', 'Risolve in', 'Da Claude Code', 'Nota'], hm: 'Modelli', am: ['Id', 'Stato', 'Contesto', 'Output max', 'Effort', 'Alias', 'Ritiro / soglia di ritiro'],
    ret: `Id ritirati ancora elencati (un agente fissato su uno di essi fallisce l'audit): ${retired.join(', ')}.`,
    eff: `L'\`effort\` nel frontmatter degli agenti accetta ${reg.claudeCode.frontmatterEffort.map((e) => `\`${e}\``).join(', ')}; l'impostazione \`effortLevel\` accetta ${reg.claudeCode.settingEffortLevel.map((e) => `\`${e}\``).join(', ')}.`,
    hc: 'Classi degli agenti', cl: `${agents.length} agenti sono classificati in \`data/agent-classes.json\`: ${Object.entries(byClass).map(([k, n]) => `${n} ${k}`).join(', ')}. La seconda etichettatura cieca (\`independentClass\`) concorda con \`class\` in ${blind.length - differ} casi su ${blind.length} etichettati così e differisce per ${differ}.`,
  },
};
const table = (head, rows) => `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.join('\n')}`;
const block = (loc) => {
  const t = T[loc];
  return `## ${t.h}\n\n${t.meta}\n\n### ${t.ha}\n\n${table(t.aa, aliasRows)}\n\n### ${t.hm}\n\n${table(t.am, modelRows)}\n\n${t.ret}\n\n${t.eff}\n\n### ${t.hc}\n\n${t.cl}\n`;
};

const START = '<!-- gen:models:start -->';
const END = '<!-- gen:models:end -->';
let stale = 0;
for (const loc of ['en', 'it']) {
  const file = path.join(ROOT, 'site', 'src', 'content', 'docs', loc, 'reference', 'models.md');
  const cur = fs.readFileSync(file, 'utf8');
  const a = cur.indexOf(START); const b = cur.indexOf(END);
  if (a === -1 || b === -1) { console.error(`${file}: markers missing`); process.exit(2); }
  const next = `${cur.slice(0, a + START.length)}\n\n${block(loc)}\n${cur.slice(b)}`;
  if (next === cur) continue;
  stale += 1;
  if (check) console.error(`out of date: ${path.relative(ROOT, file)}`); else fs.writeFileSync(file, next);
}
if (check && stale) process.exit(1);
console.log(check ? 'models pages are current' : `updated ${stale} page(s)`);
