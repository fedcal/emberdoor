#!/usr/bin/env node
/**
 * Generates reference/skills.md (EN and IT) from every plugins/<plugin>/skills/<name>/SKILL.md
 * frontmatter plus site/scripts/data/skill-examples.json. `--check` exits 1 on drift.
 */
import path from 'node:path';
import { DOCS, LOCALES, pluginNames, loadSkills, emit, finish } from './lib/catalog.mjs';
import { reviewDate } from './lib/gen-util.mjs';

// The review date is the last commit that touched this page's own inputs, so an unrelated change
// elsewhere under plugins/ (a README, a hook) does not make the page stale.
const TODAY = reviewDate(['plugins/*/skills', '.claude-plugin/marketplace.json']);
import { renderSkills } from './lib/render.mjs';

const T = {
  en: {
    title: 'Skills',
    description: 'Every Foundry skill: the exact slash command with its argument hint, one concrete example, runtime settings and input to output, generated from the skill files.',
    intro: (n) => `${n} skills ship in ${pluginNames().length} plugins. This page is generated from the frontmatter of each \`plugins/<plugin>/skills/<name>/SKILL.md\` and from \`site/scripts/data/skill-examples.json\`; do not edit it by hand. Regenerate with \`node site/scripts/gen-skills.mjs\`; CI runs it with \`--check\`.`,
    how: 'A skill is invoked as `/<plugin>:<skill> <arguments>`. In the invocation column, `<x>` is required and `[x]` is optional. Skills that do not set `model` or `effort` inherit them from the session.',
    plug: 'Plugin page', skills: 'skills',
  },
  it: {
    title: 'Skill',
    description: 'Ogni skill Foundry: il comando slash con il suo argument hint, un esempio, impostazioni di esecuzione e input/output, generati dai file delle skill.',
    intro: (n) => `${n} skill sono distribuite nei ${pluginNames().length} plugin. Questa pagina è generata dal frontmatter di ogni \`plugins/<plugin>/skills/<name>/SKILL.md\` e da \`site/scripts/data/skill-examples.json\`; non modificarla a mano. Rigenerala con \`node site/scripts/gen-skills.mjs\`; la CI la esegue con \`--check\`.`,
    how: 'Una skill si invoca come `/<plugin>:<skill> <argomenti>`. Nella colonna Invocazione `<x>` è obbligatorio e `[x]` è opzionale. Le skill che non impostano `model` o `effort` li ereditano dalla sessione.',
    plug: 'Pagina del plugin', skills: 'skill',
  },
};
const all = pluginNames().map((p) => ({ p, skills: loadSkills(p) }));
const total = all.reduce((n, x) => n + x.skills.length, 0);
for (const lang of LOCALES) {
  const t = T[lang];
  const parts = [`---\ntitle: ${t.title}\ndescription: ${JSON.stringify(t.description)}\nsidebar:\n  order: 12\nlast_reviewed: "${TODAY}"\n---\n`, `${t.intro(total)}\n\n${t.how}\n`];
  for (const { p, skills } of all) {
    parts.push(`## ${p}\n\n${skills.length} ${t.skills}. [${t.plug}](/foundry/${lang}/plugins/${p.replace('foundry-', '')}/)\n\n${renderSkills(skills, lang)}\n`);
  }
  emit(path.join(DOCS, lang, 'reference', 'skills.md'), parts.join('\n'));
}
finish('gen-skills');
