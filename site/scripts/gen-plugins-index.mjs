#!/usr/bin/env node
// Generates plugins/index (EN and IT): every plugin, grouped as the department it is, with the
// status, default enablement and agent and skill counts read from its plugin.json and tree.
//   node site/scripts/gen-plugins-index.mjs           write the pages
//   node site/scripts/gen-plugins-index.mjs --check   exit 1 on drift
// Group titles and one-line descriptions live in site/src/data/departments.json (also read by
// the home page). Node standard library only.
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pluginFolders } from '../../plugins/foundry-core/lib/plugins.mjs';
import { docsRoot, emit, readRepo, repoRoot, yamlString } from './lib/gen-util.mjs';

const dep = JSON.parse(readRepo('site/src/data/departments.json'));
const names = pluginFolders(join(repoRoot, 'plugins'))
  .filter((d) => existsSync(join(repoRoot, 'plugins', d, '.claude-plugin', 'plugin.json')));

const info = Object.fromEntries(
  names.map((n) => {
    const j = JSON.parse(readRepo(`plugins/${n}/.claude-plugin/plugin.json`));
    const n2 = (dir) => (existsSync(join(repoRoot, 'plugins', n, dir)) ? readdirSync(join(repoRoot, 'plugins', n, dir)).length : 0);
    return [n.replace(/^foundry-/, ''), { id: n, status: j.metadata?.foundry?.status ?? 'unknown', on: j.defaultEnabled === true, agents: n2('agents'), skills: n2('skills') }];
  }),
);

const grouped = dep.groups.flatMap((g) => g.plugins);
const missing = Object.keys(info).filter((s) => !grouped.includes(s));
const unknown = grouped.filter((s) => !info[s]);
if (missing.length || unknown.length || grouped.length !== new Set(grouped).size || Object.keys(dep.plugins).length !== names.length) {
  console.error(`gen-plugins-index: departments.json and plugins/ disagree (not grouped: ${missing.join(', ') || 'none'}; unknown: ${unknown.join(', ') || 'none'})`);
  process.exit(1);
}

// Newest last_reviewed among the plugin pages, so the date moves only when a page does.
const reviewed = (loc) =>
  names
    .map((n) => readRepo(`site/src/content/docs/${loc}/plugins/${n.replace(/^foundry-/, '')}.md`).match(/^last_reviewed: "(\d{4}-\d{2}-\d{2})"/m)?.[1] ?? '')
    .sort()
    .pop();

const T = {
  en: {
    title: 'Plugins',
    description: 'Every Foundry plugin presented as the department it is, grouped by kind, with its status, default enablement and the agents and skills it ships.',
    intro: (n) => `Foundry ships ${n} plugins. Each one is a department: a set of agents and skills for one kind of work. \`foundry-core\` is the kernel the others share. This page is generated from each plugin's \`plugin.json\` and directory tree.`,
    howHead: 'How to read the status',
    how: 'Status is the value `metadata.foundry.status` in the plugin manifest. It describes the maturity of the interface, not an evaluated outcome: no outcome run has measured what any department produces. [Limits](/foundry/en/start/limits/) lists what is and is not measured. Only `foundry-core` is enabled when installed; enable each other plugin yourself, as described on [Extensions](/foundry/en/plugins/extensions/).',
    cols: ['Plugin', 'What it covers', 'Status', 'Enabled on install', 'Agents', 'Skills'],
    yes: 'yes', no: 'no',
    statusWord: { stable: 'stable', incubating: 'incubating', unknown: 'unknown' },
  },
  it: {
    title: 'Plugin',
    description: 'Ogni plugin di Foundry presentato come il reparto che è, raggruppato per tipo, con stato, abilitazione predefinita e gli agenti e le skill che include.',
    intro: (n) => `Foundry include ${n} plugin. Ciascuno è un reparto: un insieme di agenti e skill per un tipo di lavoro. \`foundry-core\` è il kernel condiviso dagli altri. Questa pagina è generata dal \`plugin.json\` e dall'albero di directory di ogni plugin.`,
    howHead: 'Come leggere lo stato',
    how: 'Lo stato è il valore `metadata.foundry.status` nel manifest del plugin. Descrive la maturità dell\'interfaccia, non un risultato valutato: nessuna valutazione dei risultati ha misurato che cosa produce un reparto. [Limiti](/foundry/it/start/limits/) elenca che cosa è misurato e che cosa no. All\'installazione è abilitato solo `foundry-core`; gli altri plugin si abilitano a mano, come descritto in [Estensioni](/foundry/it/plugins/extensions/).',
    cols: ['Plugin', 'Che cosa copre', 'Stato', 'Abilitato all\'installazione', 'Agenti', 'Skill'],
    yes: 'sì', no: 'no',
    statusWord: { stable: 'stabile', incubating: 'in incubazione', unknown: 'sconosciuto' },
  },
};

function page(loc) {
  const t = T[loc];
  const out = [
    '---',
    `title: ${yamlString(t.title)}`,
    `description: ${yamlString(t.description)}`,
    'sidebar:',
    '  order: 0',
    `last_reviewed: "${reviewed(loc)}"`,
    '---',
    '',
    t.intro(names.length),
    '',
  ];
  for (const g of dep.groups) {
    out.push(`## ${g.title[loc]}`, '', g.lead[loc], '', `| ${t.cols.join(' | ')} |`, `|${t.cols.map(() => '---').join('|')}|`);
    for (const s of g.plugins) {
      const i = info[s];
      out.push(`| [\`${i.id}\`](/foundry/${loc}/plugins/${s}/) | ${dep.plugins[s][loc]} | ${t.statusWord[i.status] ?? i.status} | ${i.on ? t.yes : t.no} | ${i.agents} | ${i.skills} |`);
    }
    out.push('');
  }
  out.push(`## ${t.howHead}`, '', t.how, '');
  return out.join('\n');
}

emit(
  'gen-plugins-index',
  Object.fromEntries(['en', 'it'].map((l) => [`site/src/content/docs/${l}/plugins/index.md`, page(l)])),
  process.argv.slice(2),
);
