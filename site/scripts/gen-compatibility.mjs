#!/usr/bin/env node
/**
 * Generates the Node.js support table of reference/compatibility.md (EN and IT) from
 * scripts/data/node-lts.json, the file CI reads to choose its Node matrix, and the Claude Code
 * floors table from plugins/emberdoor-core/data/runtime-support.json, the file the preflight reads
 * (`emberdoor doctor`, the SessionStart hook, the `runtime.unsupported` block). The data file is
 * English; the Italian wording lives here, keyed by protection id, and a missing id is an error.
 *
 *   node site/scripts/gen-compatibility.mjs           rewrite the block
 *   node site/scripts/gen-compatibility.mjs --check   exit 1 if the committed block is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, RUNTIME_SUPPORT, byVersion, run, table } from './lib/b3.mjs';

const data = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'data', 'node-lts.json'), 'utf8'));

const L = {
  en: {
    head: ['Node line', 'Codename', 'Status on the retrieval date', 'End of life'],
    note: (d) => `Source: \`scripts/data/node-lts.json\`, retrieved ${d.retrieved} from the Node.js release schedule (commit \`${d.sourceCommit.slice(0, 7)}\`). The file expires ${d.expires}: ${d.expiresBecause} CI runs every line in the table. Lines up to and including 26 follow the older schedule. ${d.releasePolicy.summary.split('. ').slice(0, 1).join('')}.`,
    floor: `Emberdoor's floor is Node ${data.lines[0].node}, the oldest line listed.`,
  },
  it: {
    head: ['Linea Node', 'Nome in codice', 'Stato alla data di rilevazione', 'Fine vita'],
    note: (d) => `Fonte: \`scripts/data/node-lts.json\`, rilevato il ${d.retrieved} dal calendario di rilascio di Node.js (commit \`${d.sourceCommit.slice(0, 7)}\`). Il file scade il ${d.expires}: Node 27 entra in Current il ${d.releasePolicy.line27.current} e Node 22 raggiunge la fine vita il ${data.lines[0].eol}; rileggi il calendario prima di quelle date. La CI esegue ogni linea della tabella. Le linee fino alla 26 inclusa seguono il calendario precedente. Da Node 27 una nuova linea nasce ogni anno a ottobre e resta ${data.releasePolicy.totalMonths} mesi dalla prima release Current alla fine vita.`,
    floor: `Il minimo di Emberdoor è Node ${data.lines[0].node}, la linea più vecchia elencata.`,
  },
};

const STATUS = { en: { maintenance: 'maintenance LTS', active: 'active LTS' }, it: { maintenance: 'LTS in manutenzione', active: 'LTS attiva' } };

const F = {
  en: {
    head: ['Protection', 'Needs Claude Code', 'How the floor is known', 'What the preflight reports below it', 'Detail'],
    evidence: { traced: 'traced in the binary', documented: 'minimum version in the hooks reference', measured: 'one measurement, on that version' },
    version: (p) => (p.evidence === 'measured' ? `measured on **${p.floor}**` : `**${p.floor}** or later`),
    state: { inactive: '**INACTIVE**: `emberdoor doctor` fails (exit 1)', cnm: '**could-not-measure**: `emberdoor doctor` exits 2' },
    text: (p) => ({ title: p.title, below: p.below }),
    note: (d) => `Source: \`plugins/emberdoor-core/data/runtime-support.json\`, reviewed ${d.reviewed}; every floor is the one \`AUTHORING.md\` states, and a test fails when they differ. The newest version anything was checked on is ${[...d.checked].sort(byVersion).pop()}: on a newer one \`emberdoor doctor\` adds a note, because a floor is a minimum, not a test of that version.`,
  },
  it: {
    head: ['Protezione', 'Richiede Claude Code', 'Come è noto il minimo', 'Cosa riporta il preflight sotto il minimo', 'Dettaglio'],
    evidence: { traced: 'tracciato nel binario', documented: 'versione minima nel riferimento degli hook', measured: 'una sola misura, su quella versione' },
    version: (p) => (p.evidence === 'measured' ? `misurato su **${p.floor}**` : `**${p.floor}** o successiva`),
    state: { inactive: '**INACTIVE**: `emberdoor doctor` fallisce (exit 1)', cnm: '**could-not-measure**: `emberdoor doctor` esce con 2' },
    text: (p) => {
      const t = IT_ROWS[p.id];
      if (!t) throw new Error(`gen-compatibility: add the Italian wording for protection "${p.id}" to IT_ROWS`);
      return t;
    },
    note: (d) => `Fonte: \`plugins/emberdoor-core/data/runtime-support.json\`, rivisto il ${d.reviewed}; ogni minimo è quello dichiarato in \`AUTHORING.md\`, e un test fallisce se differiscono. La versione più recente su cui è stato verificato qualcosa è la ${[...d.checked].sort(byVersion).pop()}: su una più recente \`emberdoor doctor\` aggiunge una nota, perché un minimo non è un test di quella versione.`,
  },
};
const IT_ROWS = {
  'gate-failure-deny': {
    title: 'un gate che supera il timeout o non riesce ad avviarsi nega la chiamata (`onFailure: "block"`)',
    below: 'Ogni voce di gate in `hooks.json` lo imposta, così un crash o un timeout nega la chiamata. Il riferimento degli hook indica la 2.1.295 come prima versione con la chiave; il comportamento sotto quella versione non è stato misurato, quindi il preflight lo considera assente: un gate che supera il timeout o non riesce ad avviarsi lascia passare la chiamata',
  },
  'skill-shell-command': {
    title: 'i comandi shell che una skill inietta durante il caricamento sono controllati da guard-bash (`PreSkillShellCommand`)',
    below: 'Sotto il minimo la voce è ignorata con un avviso, gli altri hook si caricano comunque e un comando shell che una skill inietta durante il caricamento viene eseguito senza alcun hook (tracciato sulla 2.1.330; le versioni precedenti non sono state tracciate)',
  },
  'headless-ask': {
    title: 'in modalità headless (`claude -p`) un gate che chiede conferma riceve un diniego',
    below: 'Sulla 2.1.337, in `claude -p` con modalità di permesso `default` o `dontAsk`, ogni `ask` di un hook (percorso protetto, read-before-write, connector gate) diventa un diniego. `bypassPermissions` non è stato misurato, e nemmeno alcuna versione precedente: sotto la 2.1.337 il preflight riporta could-not-measure, non inactive',
  },
};
const floors = (lang) => {
  const f = F[lang];
  const rows = RUNTIME_SUPPORT.protections.map((p) => {
    const t = f.text(p);
    return [t.title, f.version(p), f.evidence[p.evidence], f.state[p.evidence === 'measured' ? 'cnm' : 'inactive'], t.below];
  });
  return `${table(f.head, rows)}\n\n${f.note(RUNTIME_SUPPORT)}`;
};

run({
  'reference/compatibility.md': (lang) => ({
    floors: floors(lang),
    node: `${table(L[lang].head, data.lines.map((l) => [`\`${l.node}\``, l.codename, STATUS[lang][l.status] ?? l.status, l.eol]))}\n\n${L[lang].floor} ${L[lang].note(data)}`,
  }),
});
