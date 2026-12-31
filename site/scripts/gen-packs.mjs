#!/usr/bin/env node
/**
 * Generates reference/packs.md (EN and IT) from every plugins/<plugin>/packs/*.json.
 * `--check` exits 1 when the committed pages differ. Control text is quoted from the packs and
 * stays English.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DOCS, LOCALES, PLUGINS_DIR, pluginNames, emit, finish, table, code } from './lib/catalog.mjs';
import { reviewDate } from './lib/gen-util.mjs';

// The review date is the last commit that touched this page's own inputs, so an unrelated change
// elsewhere under plugins/ (a README, a hook) does not make the page stale.
const TODAY = reviewDate(['plugins/*/packs', '.claude-plugin/marketplace.json']);

const T = {
  en: {
    title: 'Compliance packs',
    description: 'Every compliance pack the kernel loader reads: scope, sources and every control with its theme, severity and applicability, generated from the pack JSON.',
    intro: (n, c) => `${n} packs with ${c} controls ship today, all in \`emberdoor-legal\`. This page is generated from \`plugins/*/packs/*.json\`; do not edit it by hand. Regenerate with \`node site/scripts/gen-packs.mjs\`; CI runs it with \`--check\`.`,
    how: 'The kernel loader (`plugins/emberdoor-core/lib/packs.mjs`) reads the `packs/` directory of every enabled plugin. List what it loaded with `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`, print one resolved pack with `packs show <kind>/<id>`, and run a control\'s runnable checks with `packs check <kind>/<id>`. A pack is an automated technical checklist, not legal advice; the format is in `plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.',
    sum: ['Pack', 'Plugin', 'Format', 'Controls', 'Parent', 'Last reviewed', 'Sources'],
    ctl: ['Control', 'Theme', 'Severity', 'Instrument', 'Applies when'],
    scope: 'Scope', always: 'always', not: 'not set', allOf: 'all of', anyOf: 'any of', noneOf: 'none of',
    sev: 'Controls by severity', themes: 'Themes',
  },
  it: {
    title: 'Pack di conformità',
    description: 'Ogni pack di conformità letto dal loader del kernel: ambito, fonti e ogni controllo con tema, severità e applicabilità, generati dal JSON dei pack.',
    intro: (n, c) => `Oggi sono distribuiti ${n} pack con ${c} controlli, tutti in \`emberdoor-legal\`. Questa pagina è generata da \`plugins/*/packs/*.json\`; non modificarla a mano. Rigenerala con \`node site/scripts/gen-packs.mjs\`; la CI la esegue con \`--check\`.`,
    how: 'Il loader del kernel (`plugins/emberdoor-core/lib/packs.mjs`) legge la directory `packs/` di ogni plugin abilitato. Elenca ciò che ha caricato con `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`, stampa un pack risolto con `packs show <kind>/<id>` ed esegui i controlli eseguibili con `packs check <kind>/<id>`. Un pack è una checklist tecnica automatizzata, non una consulenza legale; il formato è in `plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.',
    sum: ['Pack', 'Plugin', 'Formato', 'Controlli', 'Parent', 'Ultima revisione', 'Fonti'],
    ctl: ['Controllo', 'Tema', 'Severità', 'Strumento normativo', 'Si applica quando'],
    scope: 'Ambito', always: 'sempre', not: 'non impostata', allOf: 'tutti di', anyOf: 'almeno uno di', noneOf: 'nessuno di',
    sev: 'Controlli per severità', themes: 'Temi',
  },
};

const SEV = ['critical', 'high', 'medium', 'low'];

function loadPacks() {
  const out = [];
  for (const plugin of pluginNames()) {
    const dir = path.join(PLUGINS_DIR, plugin, 'packs');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const json = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      // This page is about controls. A stack pack has none (gen-stacks.mjs lists those), nor has an industry pack (plugins/industry).
      if (['stack', 'industry'].includes(json.pack?.kind)) continue;
      out.push({ plugin, file: `plugins/${plugin}/packs/${f}`, json });
    }
  }
  return out;
}

function applies(a, t) {
  if (!a || a.always) return t.always;
  const parts = [];
  if (a.allOf?.length) parts.push(`${t.allOf} ${a.allOf.map(code).join(', ')}`);
  if (a.anyOf?.length) parts.push(`${t.anyOf} ${a.anyOf.map(code).join(', ')}`);
  if (a.noneOf?.length) parts.push(`${t.noneOf} ${a.noneOf.map(code).join(', ')}`);
  return parts.join('; ') || t.always;
}

const firstSentence = (s) => (/^.*?[.!?](?=\s|$)/.exec(String(s)) || [s])[0];
const packs = loadPacks();
const totalControls = packs.reduce((n, p) => n + p.json.controls.length, 0);

for (const lang of LOCALES) {
  const t = T[lang];
  const parts = [
    `---\ntitle: ${t.title}\ndescription: ${JSON.stringify(t.description)}\nsidebar:\n  order: 13\nlast_reviewed: "${TODAY}"\n---\n`,
    `${t.intro(packs.length, totalControls)}\n\n${t.how}\n`,
    table(t.sum, packs.map(({ plugin, json }) => [
      code(json.pack.id), plugin, json.schema || 'pack.v1', json.controls.length, json.pack.parent ? code(json.pack.parent) : '',
      json.pack.lastReviewed || t.not, (json.pack.sources || []).length,
    ])),
    '',
  ];
  for (const { file, json } of packs) {
    const p = json.pack;
    const bySev = SEV.map((s) => `${s} ${json.controls.filter((c) => c.severity === s).length}`).join(', ');
    const themes = [...new Set(json.controls.map((c) => c.theme))].sort().map(code).join(', ');
    parts.push(
      `## ${p.id}\n`,
      `**${p.name}** — ${code(file)}\n`,
      `${t.scope}: ${firstSentence(p.scope)}\n`,
      `${t.sev}: ${bySev}. ${t.themes}: ${themes}.\n`,
      table(t.ctl, json.controls.map((c) => [code(c.controlId), c.theme, c.severity, c.instrument, applies(c.appliesWhen, t)])),
      '',
    );
  }
  emit(path.join(DOCS, lang, 'reference', 'packs.md'), `${parts.join('\n')}\n`);
}
finish('gen-packs');
