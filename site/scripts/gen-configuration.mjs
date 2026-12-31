#!/usr/bin/env node
/**
 * Generates the tables of reference/configuration.md (EN and IT) from lib/emberdoor.mjs.
 *
 * CONFIG_RULES and configDefaults() are not exported, so the generator reads the key list from
 * the source text and obtains everything else by running the public `readConfig()` against
 * throwaway config.json files: the defaults from an empty project, the "must be ..." wording and
 * every issue message from deliberately wrong values. Nothing in the page is typed by hand except
 * the reader table below, and `READERS` is verified: each file must mention its key.
 *
 *   node site/scripts/gen-configuration.mjs           rewrite the blocks
 *   node site/scripts/gen-configuration.mjs --check   exit 1 if a committed block is out of date
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CORE, code, fence, run, table } from './lib/b3.mjs';
import { readConfig, initialConfig, DEFAULT_PROTECTED_PATHS, KERNEL_CONFIG_KEYS } from '../../plugins/emberdoor-core/lib/emberdoor.mjs';
import { STATE_DIRS } from '../../plugins/emberdoor-core/lib/names.mjs';
import { ALWAYS_PROTECTED } from '../../plugins/emberdoor-core/lib/write-rules.mjs';
import { loadPluginConfigKeys } from '../../plugins/emberdoor-core/lib/plugin-config.mjs';

const read = (rel) => fs.readFileSync(path.join(CORE, rel), 'utf8');
const emberdoorSrc = read('lib/emberdoor.mjs');

/** Top-level keys of `const CONFIG_RULES = { ... }`, in source order. */
function ruleKeys() {
  const m = /const CONFIG_RULES = \{\n([\s\S]*?)\n\};/.exec(emberdoorSrc);
  if (!m) throw new Error('CONFIG_RULES not found in lib/emberdoor.mjs');
  return [...m[1].matchAll(/^  (\w+): /gm)].map((x) => x[1]);
}

function withConfig(text, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-cfg-'));
  try {
    if (text !== null) {
      fs.mkdirSync(path.join(dir, '.emberdoor'));
      fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), text);
    }
    return fn(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const issuesFor = (obj) => withConfig(typeof obj === 'string' ? obj : JSON.stringify(obj), (d) => readConfig(d).issues);
const defaults = withConfig(null, (d) => readConfig(d).config);

const KEYS = ruleKeys();
const TYPE = {
  indexTokenBudget: 'number', handoffSummaryTokenBudget: 'number', enforcement: 'string', protectedPaths: 'string[]', secretPaths: 'string[]', rebuildablePaths: 'string[]',
  readBeforeWrite: 'boolean', defaultBranchCommit: 'string', commitMessage: 'string', hookTiming: 'boolean', hookStdin: 'object', secretScan: 'boolean', securityLevels: 'object', verifyOnStop: 'boolean', memoryRetrieval: 'object',
  tokenBudgets: 'object', scale: 'string', lateral: 'object', lateralStrike: 'string', connectors: 'object', runtime: 'object', diagnose: 'object', learning: 'object', overheadBudget: 'object', verify: 'object', tdd: 'object', disciplines: 'object',
  stacks: 'object',
};
for (const k of KEYS) if (!TYPE[k]) throw new Error(`gen-configuration: add a type for new config key "${k}"`);

/** Readers per key. Each file is checked to mention its key; the words are the only hand-written part. */
const READERS = {
  indexTokenBudget: { files: ['hooks/session-start.mjs', 'mcp/server.mjs', 'bin/emberdoor.mjs'], en: 'session-start hook (index size); `emberdoor doctor`, `emberdoor tokens`; `token_report`', it: 'hook session-start (dimensione dell\'indice); `emberdoor doctor`, `emberdoor tokens`; `token_report`' },
  handoffSummaryTokenBudget: { files: ['hooks/subagent-firewall.mjs', 'mcp/server.mjs'], en: 'subagent-firewall hook (hard cap); `blackboard_write` reply text', it: 'hook subagent-firewall (limite rigido); testo di risposta di `blackboard_write`' },
  enforcement: { files: ['hooks/guard-bash.mjs', 'hooks/guard-write.mjs', 'hooks/connector-gate.mjs', 'hooks/subagent-firewall.mjs', 'hooks/stop-verify.mjs'], en: 'every blocking hook', it: 'ogni hook bloccante' },
  protectedPaths: { files: ['hooks/guard-write.mjs'], en: 'guard-write hook (protected-path gate)', it: 'hook guard-write (gate protected-path)' },
  secretPaths: { files: ['hooks/guard-read.mjs', 'hooks/guard-bash.mjs'], en: 'guard-read and guard-bash hooks ([secret-path-read](/en/reference/gates/secret-path-read/) gate)', it: 'hook guard-read e guard-bash (gate [secret-path-read](/it/reference/gates/secret-path-read/))' },
  rebuildablePaths: { files: ['hooks/guard-bash.mjs'], en: 'guard-bash hook ([worktree-files](/en/reference/gates/worktree-files/) gate)', it: 'hook guard-bash (gate [worktree-files](/it/reference/gates/worktree-files/))' },
  readBeforeWrite: { files: ['hooks/guard-write.mjs'], en: 'guard-write hook (read-before-write gate)', it: 'hook guard-write (gate read-before-write)' },
  defaultBranchCommit: { files: ['hooks/guard-bash.mjs'], en: 'guard-bash hook ([git-commit-default-branch](/en/reference/gates/git-commit-default-branch/) gate)', it: 'hook guard-bash (gate [git-commit-default-branch](/it/reference/gates/git-commit-default-branch/))' },
  commitMessage: { files: ['hooks/guard-bash.mjs'], en: 'guard-bash hook ([commit-message](/en/reference/gates/commit-message/) gate)', it: 'hook guard-bash (gate [commit-message](/it/reference/gates/commit-message/))' },
  verifyOnStop: { files: ['hooks/stop-verify.mjs', 'hooks/receipt-relay.mjs'], en: 'stop-verify and receipt-relay hooks', it: 'hook stop-verify e receipt-relay' },
  verify: { files: ['hooks/stop-verify.mjs', 'hooks/receipt-relay.mjs', 'lib/receipt-build.mjs', 'lib/stacks.mjs'], en: 'stop-verify hook (`verify.gate`, `verify.claims`, `verify.unrecognised`, `verify.refuse`, `verify.emptyRun`, `verify.warnings`, `verify.subagents`) and receipt-relay hook; `emberdoor doctor` (`verify.profiles`, the `verify profile` line); `lib/stacks.mjs` (`verify.stacks`)', it: 'hook stop-verify (`verify.gate`, `verify.claims`, `verify.unrecognised`, `verify.refuse`, `verify.emptyRun`, `verify.warnings`, `verify.subagents`) e hook receipt-relay; `emberdoor doctor` (`verify.profiles`, la riga `verify profile`); `lib/stacks.mjs` (`verify.stacks`)' },
  disciplines: { files: ['hooks/guard-write.mjs'], en: 'guard-write hook, through `lib/disciplines.mjs` ([below](#disciplines); it warns and never blocks)', it: 'hook guard-write, tramite `lib/disciplines.mjs` ([sotto](#disciplines); avvisa e non blocca mai)' },
  tdd: { files: ['lib/receipt-build.mjs'], en: 'stop-verify hook, through `lib/receipt-build.mjs` (`tdd.level`, `tdd.failFirst`; recorded in the receipt; never blocks)', it: 'hook stop-verify, tramite `lib/receipt-build.mjs` (`tdd.level`, `tdd.failFirst`; registrato nella ricevuta; non blocca mai)' },
  hookTiming: { files: ['lib/emberdoor.mjs'], en: 'every hook (hook_timing event, lib/emberdoor.mjs)', it: 'ogni hook (evento hook_timing, lib/emberdoor.mjs)' },
  hookStdin: { files: ['lib/emberdoor.mjs'], en: 'every hook, before it reads its input ([hookStdin](#hookstdin)); `emberdoor doctor`', it: 'ogni hook, prima di leggere il suo input ([hookStdin](#hookstdin)); `emberdoor doctor`' },
  secretScan: { files: ['lib/write-rules.mjs'], en: 'guard-write and guard-bash hooks, `memory_write`, `blackboard_write` (the search for credentials)', it: 'hook guard-write e guard-bash, `memory_write`, `blackboard_write` (la ricerca di credenziali)' },
  securityLevels: { files: ['lib/security-levels.mjs', 'lib/security-view.mjs'], en: 'guard-bash, guard-write and connector-gate hooks, for the gates of the category ([securityLevels](#securitylevels)); `emberdoor security`, `emberdoor doctor`', it: 'hook guard-bash, guard-write e connector-gate, per i gate della categoria ([securityLevels](#securitylevels)); `emberdoor security`, `emberdoor doctor`' },
  memoryRetrieval: { files: ['lib/prompt-recall.mjs', 'mcp/server.mjs'], en: '`maxFacts`: prompt-context hook, `memory_search`. `minScore`: `memory_search` only. `promptMinScore`: prompt-context hook only', it: '`maxFacts`: hook prompt-context, `memory_search`. `minScore`: solo `memory_search`. `promptMinScore`: solo hook prompt-context' },
  tokenBudgets: { files: ['hooks/session-end.mjs'], en: 'session-end hook (warn only)', it: 'hook session-end (solo avviso)' },
  learning: { files: ['hooks/prompt-context.mjs', 'bin/emberdoor.mjs'], en: 'prompt-context hook; `emberdoor memory candidates`', it: 'hook prompt-context; `emberdoor memory candidates`' },
  overheadBudget: { files: ['lib/token-overhead.mjs'], en: '`emberdoor tokens --budget`', it: '`emberdoor tokens --budget`' },
  scale: { files: ['hooks/connector-gate.mjs', 'bin/emberdoor.mjs'], en: 'connector-gate hook; `emberdoor doctor`, `emberdoor profile --scale`', it: 'hook connector-gate; `emberdoor doctor`, `emberdoor profile --scale`' },
  lateral: { files: ['hooks/strike-check.mjs', 'hooks/lateral-inject.mjs'], en: 'lateral-inject and strike-check hooks', it: 'hook lateral-inject e strike-check' },
  lateralStrike: { files: ['hooks/strike-check.mjs'], en: 'strike-check hook', it: 'hook strike-check' },
  connectors: { files: ['hooks/connector-gate.mjs'], en: 'connector-gate hook', it: 'hook connector-gate' },
  stacks: { files: ['lib/stacks-cli.mjs'], en: '`emberdoor stacks check` without a name: `stacks.packs`, the packs to run. With two state folders, only a pack that both name', it: '`emberdoor stacks check` senza un nome: `stacks.packs`, i pacchetti da eseguire. Con due cartelle di stato, solo un pacchetto che entrambe nominano' },
  diagnose: { files: ['lib/diagnose-session.mjs'], en: '`emberdoor transcript slice` and `emberdoor transcript diagnose` (`diagnose.maxFieldChars` bounds every excerpt; `diagnose.export` gates `--out`)', it: '`emberdoor transcript slice` e `emberdoor transcript diagnose` (`diagnose.maxFieldChars` limita ogni estratto; `diagnose.export` abilita `--out`)' },
  runtime: { files: ['lib/preflight.mjs', 'hooks/guard-bash.mjs', 'hooks/guard-write.mjs', 'hooks/connector-gate.mjs'], en: 'session-start hook (the preflight message); guard-bash, guard-write and connector-gate hooks (the block); `emberdoor doctor`', it: 'hook session-start (il messaggio del preflight); hook guard-bash, guard-write e connector-gate (il blocco); `emberdoor doctor`' },
};
for (const [k, r] of Object.entries(READERS)) {
  for (const f of r.files) if (!new RegExp(`\\b${k}\\b`).test(read(f))) throw new Error(`gen-configuration: ${f} no longer mentions "${k}"`);
}

/** Wrong-type probe: JSON null fails every rule, so each message is the real "must be ..." text. */
const probe = (key) => issuesFor({ [key]: null }).find((m) => m.includes(`"${key}"`)) ?? '';
const expectedOf = (key) => {
  const m = /must be (.*?), got null/.exec(probe(key));
  return m ? m[1] : '';
};

const ALLOWED = {
  indexTokenBudget: () => `${expectedOf('indexTokenBudget')}`,
  handoffSummaryTokenBudget: () => `${expectedOf('handoffSummaryTokenBudget')}`,
  enforcement: () => `${expectedOf('enforcement')}`,
  protectedPaths: () => `${expectedOf('protectedPaths')}`,
  secretPaths: () => expectedOf('secretPaths'),
  rebuildablePaths: () => expectedOf('rebuildablePaths'),
  readBeforeWrite: () => expectedOf('readBeforeWrite'),
  defaultBranchCommit: () => expectedOf('defaultBranchCommit'),
  commitMessage: () => expectedOf('commitMessage'),
  hookTiming: () => expectedOf('hookTiming'),
  hookStdin: () => expectedOf('hookStdin'),
  secretScan: () => expectedOf('secretScan'),
  securityLevels: () => '`{ "<category>": "relaxed"|"standard"|"strict"|"locked" }`, with the categories `shell`, `git`, `network`, `fileWrites`, `secrets`, `connectors`',
  verifyOnStop: () => expectedOf('verifyOnStop'),
  memoryRetrieval: () => `${expectedOf('memoryRetrieval')}; sub-keys \`maxFacts\` (${memExpected('maxFacts')}), \`minScore\` (${memExpected('minScore')}), \`promptMinScore\` (${memExpected('promptMinScore')})`,
  tokenBudgets: () => '`{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }`',
  learning: () => expectedOf('learning'),
  overheadBudget: () => expectedOf('overheadBudget'),
  scale: () => expectedOf('scale'),
  lateral: () => expectedOf('lateral'),
  lateralStrike: () => expectedOf('lateralStrike'),
  connectors: () => expectedOf('connectors'),
  runtime: () => expectedOf('runtime'),
  verify: () => expectedOf('verify'),
  tdd: () => expectedOf('tdd'),
  disciplines: () => expectedOf('disciplines'),
  stacks: () => expectedOf('stacks'),
  diagnose: () => expectedOf('diagnose'),
};
function memExpected(sub) {
  const m = /must be (.*?), got/.exec(issuesFor({ memoryRetrieval: { [sub]: -1 } }).find((x) => x.includes(`memoryRetrieval.${sub}`)) ?? '');
  return m ? m[1] : '';
}

const showDefault = (k, lang) => {
  const it = lang === 'it';
  if (k === 'protectedPaths') return `${DEFAULT_PROTECTED_PATHS.length} globs, ${it ? '[elenco sotto](#percorsi-protetti-predefiniti)' : '[listed below](#default-protected-paths)'}`;
  if (k === 'scale') return it ? 'non impostata (si risolve in `solo`)' : 'unset (resolves to `solo`)';
  if (k === 'stacks') return it ? 'non impostata (nessun pacchetto viene eseguito da solo)' : 'unset (no pack runs by itself)';
  if (k === 'securityLevels') return it ? 'non impostata (il livello segue `enforcement`)' : 'unset (the level follows `enforcement`)';
  if (defaults[k] === undefined) return it ? 'non impostata (gate attivo, nessuna classe di strumenti)' : 'unset (gate on, no custom tool classes)';
  return `\`${JSON.stringify(defaults[k])}\``;
};

const L = {
  en: {
    key: 'Key', type: 'Type', def: 'Default', allowed: 'Allowed values', readBy: 'Read by',
    situation: 'Situation', message: 'Exact message',
    s: {
      absent: '`.emberdoor/config.json` does not exist',
      invalid: 'the file is not valid JSON',
      notObject: 'the file holds a JSON value that is not an object',
      unknown: 'a key Emberdoor does not read',
      wrong: (k) => `\`${k}\` has the wrong type (probe value: \`null\`)`,
      memUnknown: 'an unknown key under `memoryRetrieval`',
      memWrong: (k) => `\`memoryRetrieval.${k}\` out of range (probe value: \`-1\`)`,
      tbMode: '`tokenBudgets.<name>.mode` is `"stop"`',
      tbModeOther: '`tokenBudgets.<name>.mode` is any other value (probe: `"x"`)',
      tbTokens: '`tokenBudgets.<name>.tokens` is missing, zero or negative',
      tbScope: '`tokenBudgets.<name>.scope` is not `wave` or `workflow`',
      tbObj: '`tokenBudgets` is not an object',
    },
    doctorAbsent: '`emberdoor doctor` when the file is absent',
    doctorType: '`emberdoor doctor` check line, one per run',
  },
  it: {
    key: 'Chiave', type: 'Tipo', def: 'Predefinito', allowed: 'Valori ammessi', readBy: 'Letta da',
    situation: 'Situazione', message: 'Messaggio esatto',
    s: {
      absent: '`.emberdoor/config.json` non esiste',
      invalid: 'il file non è JSON valido',
      notObject: 'il file contiene un valore JSON che non è un oggetto',
      unknown: 'una chiave che Emberdoor non legge',
      wrong: (k) => `\`${k}\` ha il tipo sbagliato (valore di prova: \`null\`)`,
      memUnknown: 'una chiave sconosciuta sotto `memoryRetrieval`',
      memWrong: (k) => `\`memoryRetrieval.${k}\` fuori intervallo (valore di prova: \`-1\`)`,
      tbMode: '`tokenBudgets.<name>.mode` vale `"stop"`',
      tbModeOther: '`tokenBudgets.<name>.mode` ha un altro valore (prova: `"x"`)',
      tbTokens: '`tokenBudgets.<name>.tokens` manca, è zero o è negativo',
      tbScope: '`tokenBudgets.<name>.scope` non è `wave` né `workflow`',
      tbObj: '`tokenBudgets` non è un oggetto',
    },
    doctorAbsent: '`emberdoor doctor` quando il file manca',
    doctorType: 'riga di controllo di `emberdoor doctor`',
  },
};

// Strings printed by bin/emberdoor.mjs doctor: verified present in the source so they cannot drift.
const binSrc = read('bin/emberdoor.mjs');
const DOCTOR_ABSENT = 'config.json missing — running on built-in defaults; run `emberdoor init`';
const DOCTOR_TYPE = 'every setting in config.json has the right type';
for (const s of [DOCTOR_ABSENT, DOCTOR_TYPE]) if (!binSrc.includes(s)) throw new Error(`gen-configuration: doctor string changed: ${s}`);

function keysBlock(lang) {
  const t = L[lang];
  return table([t.key, t.type, t.def, t.allowed, t.readBy],
    KEYS.map((k) => [`\`${k}\``, `\`${TYPE[k]}\``, showDefault(k, lang), ALLOWED[k](), READERS[k][lang]]));
}

function messagesBlock(lang) {
  const t = L[lang];
  const s = t.s;
  const rows = [];
  const m = (situation, msgs) => { for (const x of [].concat(msgs)) rows.push([situation, `\`${x}\``]); };
  m(s.absent, DOCTOR_ABSENT);
  m(s.invalid, issuesFor('{'));
  m(s.notObject, issuesFor('[]'));
  m(s.unknown, issuesFor({ protectedPath: ['**/*.lock'] }));
  for (const k of KEYS.filter((x) => x !== 'tokenBudgets')) m(s.wrong(k), issuesFor({ [k]: null }).filter((x) => x.includes(`"${k}"`)));
  m(s.memUnknown, issuesFor({ memoryRetrieval: { maxFact: 5 } }));
  m(s.memWrong('maxFacts'), issuesFor({ memoryRetrieval: { maxFacts: -1 } }));
  m(s.memWrong('minScore'), issuesFor({ memoryRetrieval: { minScore: -1 } }));
  m(s.memWrong('promptMinScore'), issuesFor({ memoryRetrieval: { promptMinScore: -1 } }));
  m(s.tbObj, issuesFor({ tokenBudgets: 'x' }));
  m(s.tbTokens, issuesFor({ tokenBudgets: { wave1: { tokens: 0 } } }));
  m(s.tbMode, issuesFor({ tokenBudgets: { wave1: { tokens: 5, mode: 'stop' } } }));
  m(s.tbModeOther, issuesFor({ tokenBudgets: { wave1: { tokens: 5, mode: 'x' } } }));
  m(s.tbScope, issuesFor({ tokenBudgets: { wave1: { tokens: 5, scope: 'x' } } }));
  return table([t.situation, t.message], rows);
}

/** Every key a shipped plugin declares in data/config-keys.json, with the two messages doctor prints for it. */
function pluginKeysBlock(lang) {
  const it = lang === 'it';
  const owned = loadPluginConfigKeys({ pluginsDir: path.dirname(CORE), enabled: null, reserved: KERNEL_CONFIG_KEYS });
  if (owned.problems.length) throw new Error(`gen-configuration: ${owned.problems.map((p) => `${p.plugin}: ${p.message}`).join('; ')}`);
  const rows = [];
  for (const [ns, entry] of Object.entries(owned.namespaces)) {
    for (const [key, decl] of Object.entries(entry.keys)) {
      const wrong = owned.issuesFor(ns, { [key]: null })[0];
      rows.push([`\`${ns}.${key}\``, `\`${decl.types.join(' or ')}\``, `\`${entry.plugin}\``, decl.readBy.map((f) => `\`${f}\``).join(', '), `\`${wrong}\``]);
    }
  }
  return table(it
    ? ['Chiave', 'Tipo', 'Dichiarata da', 'Letta da', 'Messaggio per un tipo sbagliato (valore di prova: `null`)']
    : ['Key', 'Type', 'Declared by', 'Read by', 'Message for a wrong type (probe value: `null`)'], rows);
}

/** The default list; that the state folder's files need no line in it is said only while it is true. */
function protectedBlock(lang) {
  if (ALWAYS_PROTECTED.length !== STATE_DIRS.length * 6) throw new Error('gen-configuration: the state folder is no longer protected under every name');
  return `${fence(DEFAULT_PROTECTED_PATHS.join('\n'))}\n\n${lang === 'it'
    ? 'I quattro file della configurazione, `decisions.jsonl` e `rules.json`, nella cartella di stato, sono protetti anche se il tuo elenco non li contiene, con ogni nome che la cartella ha avuto.'
    : 'The four configuration files, `decisions.jsonl` and `rules.json`, in the state folder, are protected even when your list leaves them out, under every name the folder has had.'}`;
}

/** The file `emberdoor init` writes, with the long list of globs left to the table below it. */
function initBlock() {
  return fence(JSON.stringify({ ...initialConfig(), protectedPaths: ['<the globs listed below>'] }, null, 2), 'json');
}

run({
  'reference/configuration.md': (lang) => ({
    keys: keysBlock(lang),
    messages: messagesBlock(lang),
    pluginKeys: pluginKeysBlock(lang),
    protected: protectedBlock(lang),
    init: initBlock(),
  }),
});
