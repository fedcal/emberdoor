#!/usr/bin/env node
/**
 * Generates the Integrations section (EN and IT) from plugins/emberdoor-core/data/integrations.json,
 * the file the desktop app reads too. `--check` exits 1 when the committed pages differ.
 *
 *   integrations/index.md                     what connects to what, what leaves the machine, costs
 *   integrations/add-to-existing-project.md   the page a newcomer needs first
 *   integrations/<platform>.md                one page per platform
 */
import { emit, readRepo, reviewDate, yamlString } from './lib/gen-util.mjs';
import { table, code } from './lib/catalog.mjs';

const DATA_FILE = 'plugins/emberdoor-core/data/integrations.json';
const DATA = JSON.parse(readRepo(DATA_FILE));
const TODAY = reviewDate([DATA_FILE]);

const UI = {
  en: {
    overview: 'Integrations', overviewDesc: 'Which platforms Emberdoor connects to, how, what leaves your computer, which calls it asks about and who pays.',
    addDesc: 'The steps to add Emberdoor to a project you already have, check that it works and remove it.',
    generated: 'This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.',
    renamed: 'If you added the marketplace when the project was called Foundry, type `@foundry` where a command below says `@emberdoor`: [why](/en/start/upgrade/).',
    unofficial: 'Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here.',
    startHere: 'New here? First [add Emberdoor to your existing project](/en/integrations/add-to-existing-project/).',
    what: 'What connects to what', cols: ['Platform', 'Connects through', 'What Emberdoor does today'],
    notYet: 'Not available', notYetText: (u) => `These do not exist yet. There are no steps to follow. See the [roadmap](${u}).`,
    leaves: 'What leaves your computer', asks: 'Which calls Emberdoor asks about', examples: 'Examples of MCP tool names and how the gate classes them today:',
    exCols: ['Tool name', 'Class', 'Emberdoor asks'], yes: 'yes', no: 'no',
    secrets: 'Where a token goes', pays: 'Who pays',
    can: 'What Emberdoor can do', cannot: 'What it cannot do', how: 'How it connects', before: 'Before you start',
    perms: 'Permissions', permCols: ['Permission', 'Why'], safe: (u) => `Read [where a token goes](${u}) before you create one.`,
    steps: 'Steps', check: 'Check that it works', expect: 'Expected answer', ask: 'In Claude Code, ask',
    off: 'Disconnect and revoke', paid: 'Paid features', without: 'If missing',
    errors: 'Common errors', errCols: ['What you see', 'What to do'],
    sources: 'Sources', read: (d) => `read on ${d}`, unverified: 'Not verified', source: 'Source',
    remove: 'Remove it', next: 'Next', nextText: 'Connect a platform from the [integrations overview](/en/integrations/).',
    claudePrompt: 'Claude Code prompt', terminal: 'Terminal', unix: 'Terminal (macOS, Linux)',
    powershell: 'PowerShell (Windows, not tried)', addr: 'Address', words: 'Words used here', details: 'Details',
  },
  it: {
    overview: 'Integrazioni', overviewDesc: 'A quali piattaforme si collega Emberdoor, come, cosa esce dal computer, per quali chiamate chiede conferma e chi paga.',
    addDesc: 'I passaggi per aggiungere Emberdoor a un progetto che hai già, controllare che funzioni e rimuoverlo.',
    generated: 'Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.',
    renamed: 'Se hai aggiunto il marketplace quando il progetto si chiamava Foundry, scrivi `@foundry` dove un comando qui sotto dice `@emberdoor`: [perché](/it/start/upgrade/).',
    unofficial: 'Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro.',
    startHere: 'Sei nuovo? Prima [aggiungi Emberdoor al tuo progetto esistente](/it/integrations/add-to-existing-project/).',
    what: 'Cosa si collega a cosa', cols: ['Piattaforma', 'Si collega tramite', 'Cosa fa oggi Emberdoor'],
    notYet: 'Non disponibile', notYetText: (u) => `Queste integrazioni non esistono ancora. Non ci sono passaggi da seguire. Vedi la [roadmap](${u}).`,
    leaves: 'Cosa esce dal tuo computer', asks: 'Per quali chiamate Emberdoor chiede conferma', examples: 'Esempi di nomi di strumenti MCP e come il gate li classifica oggi:',
    exCols: ['Nome dello strumento', 'Classe', 'Emberdoor chiede'], yes: 'sì', no: 'no',
    secrets: 'Dove va un token', pays: 'Chi paga',
    can: 'Cosa può fare Emberdoor', cannot: 'Cosa non può fare', how: 'Come si collega', before: 'Prima di iniziare',
    perms: 'Permessi', permCols: ['Permesso', 'Perché'], safe: (u) => `Leggi [dove va un token](${u}) prima di crearne uno.`,
    steps: 'Passaggi', check: 'Controlla che funzioni', expect: 'Risposta attesa', ask: 'In Claude Code, chiedi',
    off: 'Scollegare e revocare', paid: 'Funzioni a pagamento', without: 'Se manca',
    errors: 'Errori comuni', errCols: ['Cosa vedi', 'Cosa fare'],
    sources: 'Fonti', read: (d) => `letta il ${d}`, unverified: 'Non verificato', source: 'Fonte',
    remove: 'Rimuoverlo', next: 'Prossimo passo', nextText: 'Collega una piattaforma dalla [panoramica delle integrazioni](/it/integrations/).',
    claudePrompt: 'Prompt di Claude Code', terminal: 'Terminale', unix: 'Terminale (macOS, Linux)',
    powershell: 'PowerShell (Windows, non provato)', addr: 'Indirizzo', words: 'Parole usate qui', details: 'Dettagli',
  },
};

// Commands, paths and names set as code; everything else is escaped so Markdown leaves it alone.
const AS_CODE = /(claude mcp add --transport http \S+ https:\/\/[^\s,]+[^\s,.]|\/emberdoor-[a-z]+:[a-z-]+|\/mcp\b|\/plugin install emberdoor-core|\/plugin\b|~\/\.claude\/settings\.json|\.claude\/settings\.json|\.emberdoor\b|CLAUDE\.md|mcp__|claude -p|claude mcp|node --version|gh auth refresh --scopes|--hostname|\$env:(?:NAME|NOME)|\.gitignore|JIRA_BASE_URL|xoxb-|api\.atlassian\.com|id\.atlassian\.com\/[A-Za-z/-]+[a-z]|brew install glab|winget install --id GitHub\.cli|winget install glab\.glab|scoop install glab|curl --version|gh --version|glab --version|\$PSVersionTable\.PSVersion|GH_TOKEN|CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1|\/reload-plugins --force|--dry-run|\/invite @YourApp|api\.slack\.com\/apps|project = PROJ)/;
const prose = (s) => String(s).split(new RegExp(AS_CODE.source, 'g'))
  .map((part, i) => (i % 2 ? code(part) : part.replace(/([\\*_~<>|[\]])/g, '\\$1'))).join('');

function build(lang) {
  const t = UI[lang];
  const tr = (v) => prose(v[lang]);
  const raw = (v) => v[lang];
  const base = `/${lang}/integrations/`;
  const roadmap = `/${lang}/project/roadmap/`;
  const secretsAnchor = `${base}#${t.secrets.toLowerCase().replace(/ /g, '-')}`;
  const src = (id) => `[${DATA.sources[id].title}](${DATA.sources[id].url})`;
  const front = (title, description, order, label) => [
    '---', `title: ${yamlString(title)}`, `description: ${yamlString(description)}`, 'sidebar:', `  order: ${order}`,
    ...(label ? [`  label: ${yamlString(label)}`] : []), `last_reviewed: "${TODAY}"`, '---', '',
  ].join('\n');
  const bullets = (list) => list.map((v) => `- ${tr(v)}`).join('\n');

  const fenceFor = ({ where, os }) => {
    if (where === 'claude') return ['text', t.claudePrompt];
    if (where === 'browser') return ['text', t.addr];
    if (where === 'powershell') return ['powershell', t.powershell];
    return ['bash', os === 'unix' ? t.unix : t.terminal];
  };
  const fences = (commands, indent = '') => {
    const groups = [];
    for (const c of commands) {
      const [language, title] = fenceFor(c);
      const last = groups.at(-1);
      if (last && last.title === title) last.lines.push(c.run);
      else groups.push({ language, title, lines: [c.run] });
    }
    return groups.map((g) => [`\`\`\`${g.language} title="${g.title}"`, ...g.lines, '```'].map((l) => indent + l).join('\n')).join('\n\n');
  };
  // A step marked `check` carries the platform's verify commands, so the check happens where they work.
  const steps = (list, verify) => list.map((s, i) => {
    const source = s.sources?.length ? ` ${t.source}: ${s.sources.map(src).join(', ')}.` : '';
    const body = `${i + 1}. ${tr(s.text)}${source}`;
    if (s.check) {
      return [body, fences(verify.commands, '   '), `   **${t.expect}.** ${tr(verify.expect)} ${t.source}: ${verify.sources.map(src).join(', ')}.`].join('\n\n');
    }
    return s.commands ? `${body}\n\n${fences(s.commands, '   ')}` : body;
  }).join('\n\n');
  // The first prerequisite of every platform: Emberdoor and its plugins, and how to see they are there.
  const plugins = (p) => [
    `- ${tr(common.plugins.intro)} [${raw(ex.title)}](${base}add-to-existing-project/).`,
    // One reload after all the installs.
    fences([...new Map(p.plugins.flatMap((x) => x.commands).filter((c) => c.run !== '/reload-plugins').map((c) => [c.run, c])).values(),
      ...p.plugins[0].commands.filter((c) => c.run === '/reload-plugins')], '  '),
    `  ${tr(common.plugins.see)}`,
    fences([{ run: common.plugins.check, where: 'terminal' }], '  '),
  ].join('\n\n');
  const sourceList = (ids) => ids.map((id) => `- ${src(id)}, ${t.read(DATA.sources[id].read)}`).join('\n');

  const { common, platforms, unavailable, existingProject: ex } = DATA;
  const files = {};
  const out = (name, parts) => { files[`site/src/content/docs/${lang}/integrations/${name}.md`] = `${parts.join('\n\n').replace(/\n{3,}/g, '\n\n')}\n`; };

  out('index', [
    front(t.overview, t.overviewDesc, 0),
    t.startHere,
    `${t.unofficial} ${t.generated}`,
    `## ${t.words}`,
    bullets(common.glossary),
    `## ${t.what}`,
    table(t.cols, platforms.map((p) => [`[${p.name}](${base}${p.id}/)`, [...new Set(p.connects.map((c) => c.kind))].join(', '), tr(p.summary)])),
    `## ${t.notYet}`,
    t.notYetText(roadmap),
    unavailable.map((u) => `- **${tr(u.name)}**: ${tr(u.reason)}`).join('\n'),
    `## ${t.leaves}`,
    bullets(common.leaves),
    `## ${t.asks}`,
    `${tr(common.gate.intro)} ${t.details}: [connector](/${lang}/reference/gates/connector/).`,
    bullets(common.gate.limits),
    t.examples,
    table(t.exCols, common.gate.examples.map((e) => [code(e.tool), code(e.class), e.class === 'read' ? t.no : t.yes])),
    `## ${t.secrets}`,
    bullets(common.secrets),
    `${t.source}: ${common.secretSources.map(src).join(', ')}.`,
    `## ${t.pays}`,
    tr(common.costs),
  ]);

  out('add-to-existing-project', [
    front(raw(ex.title), t.addDesc, 1),
    tr(ex.intro),
    `## ${t.before}`,
    bullets(ex.prerequisites),
    t.renamed,
    `## ${t.steps}`,
    steps(ex.steps),
    `## ${t.check}`,
    `${t.ask}:`,
    `\`\`\`text title="${t.claudePrompt}"\n${raw(ex.verify.prompt)}\n\`\`\``,
    `**${t.expect}.** ${tr(ex.verify.expect)}`,
    `## ${t.remove}`,
    steps(ex.remove),
    `## ${t.unverified}`,
    bullets(ex.unverified),
    `## ${t.next}`,
    t.nextText,
    t.generated,
  ]);

  platforms.forEach((p, i) => out(p.id, [
    front(lang === 'en' ? `Connect ${p.name}` : `Collegare ${p.name}`, raw(p.summary), i + 2, p.name),
    tr(p.summary),
    `## ${t.can}`, bullets(p.can),
    `## ${t.cannot}`, bullets(p.cannot),
    `## ${t.how}`, p.connects.map((c) => [`- **${c.kind}**: ${tr(c.text)}`, ...(c.commands ? [fences(c.commands, '  ')] : [])].join('\n\n')).join('\n'),
    `## ${t.before}`, t.renamed, plugins(p), bullets(p.prerequisites),
    `## ${t.perms}`,
    table(t.permCols, p.permissions.map((x) => [code(x.name), tr(x.why)])),
    t.safe(secretsAnchor),
    `## ${t.steps}`, steps(p.steps, p.verify),
    `## ${t.off}`, steps(p.disconnect),
    `## ${t.paid}`,
    p.paid.map((x) => `${tr(x.text)}\n\n**${t.without}.** ${tr(x.unprotected)} ${t.source}: ${x.sources.map(src).join(', ')}.`).join('\n\n'),
    `## ${t.errors}`,
    table(t.errCols, p.errors.map((x) => [tr(x.symptom), tr(x.fix)])),
    `## ${t.unverified}`, bullets(p.unverified),
    `## ${t.sources}`, sourceList(p.sources),
    `${t.unofficial} ${t.generated}`,
  ]));
  return files;
}

emit('gen-integrations', { ...build('en'), ...build('it') }, process.argv.slice(2));
