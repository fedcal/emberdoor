#!/usr/bin/env node
/**
 * Generates reference/agents.md (EN and IT) from every plugins/<plugin>/agents/*.md frontmatter
 * and Output contract section. `--check` exits 1 when the committed pages differ.
 */
import path from 'node:path';
import { DOCS, LOCALES, pluginNames, loadAgents, emit, finish } from './lib/catalog.mjs';
import { reviewDate } from './lib/gen-util.mjs';

// The review date is the last commit that touched this page's own inputs, so an unrelated change
// elsewhere under plugins/ (a README, a hook) does not make the page stale.
const TODAY = reviewDate(['plugins/*/agents', '.claude-plugin/marketplace.json']);
import { renderAgents } from './lib/render.mjs';

const T = {
  en: {
    title: 'Agents',
    description: 'Every Foundry agent: model, effort, turn limit, tool restrictions, output contract and blackboard path, generated from the agent files.',
    intro: (n) => `${n} agents ship in ${pluginNames().length} plugins. This page is generated from the frontmatter and the "Output contract" section of each \`plugins/<plugin>/agents/*.md\`; do not edit it by hand. Regenerate with \`node site/scripts/gen-agents.mjs\`; CI runs it with \`--check\`.`,
    how: 'Agents write their artifact with the `blackboard_write` tool of the `foundry` MCP server, which validates it against the contract before the file lands at `.foundry/blackboard/<wave>/<agent>.json`. Contracts are listed in [Contracts](/foundry/en/reference/contracts/). "Max turns" is the `maxTurns` value in the file at generation time.',
    count: (n) => `${n} agent${n === 1 ? '' : 's'}.`, plug: 'Plugin page',
  },
  it: {
    title: 'Agenti',
    description: 'Ogni agente Foundry: modello, effort, limite di turni, strumenti, contratto di output e percorso sulla blackboard, generati dai file degli agenti.',
    intro: (n) => `${n} agenti sono distribuiti nei ${pluginNames().length} plugin. Questa pagina è generata dal frontmatter e dalla sezione "Output contract" di ogni \`plugins/<plugin>/agents/*.md\`; non modificarla a mano. Rigenerala con \`node site/scripts/gen-agents.mjs\`; la CI la esegue con \`--check\`.`,
    how: 'Gli agenti scrivono l\'artefatto con lo strumento `blackboard_write` del server MCP `foundry`, che lo valida contro il contratto prima che il file arrivi in `.foundry/blackboard/<wave>/<agent>.json`. I contratti sono elencati in [Contratti](/foundry/it/reference/contracts/). "Turni max" è il valore `maxTurns` del file al momento della generazione.',
    count: (n) => `${n} agent${n === 1 ? 'e' : 'i'}.`, plug: 'Pagina del plugin',
  },
};

const all = pluginNames().map((p) => ({ p, agents: loadAgents(p) }));
const total = all.reduce((n, x) => n + x.agents.length, 0);
for (const lang of LOCALES) {
  const t = T[lang];
  const parts = [
    `---\ntitle: ${t.title}\ndescription: ${JSON.stringify(t.description)}\nsidebar:\n  order: 11\nlast_reviewed: "${TODAY}"\n---\n`,
    `${t.intro(total)}\n\n${t.how}\n`,
  ];
  for (const { p, agents } of all) {
    parts.push(`## ${p}\n\n${t.count(agents.length)} [${t.plug}](/foundry/${lang}/plugins/${p.replace('foundry-', '')}/)\n\n${renderAgents(agents, lang)}\n`);
  }
  emit(path.join(DOCS, lang, 'reference', 'agents.md'), parts.join('\n'));
}
finish('gen-agents');
