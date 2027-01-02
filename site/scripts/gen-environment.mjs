#!/usr/bin/env node
/**
 * Generates the tables of reference/environment.md (EN and IT).
 *
 * The set of variable names is derived from the code: every `process.env.X`, `env.CLAUDE_*` and
 * `${CLAUDE_*}` macro outside the test directories. The generator fails if the code reads a name
 * this file does not describe, or if a described name is no longer read in the file listed for it.
 * Only the one-line meanings below are written by hand.
 *
 *   node site/scripts/gen-environment.mjs           rewrite the blocks
 *   node site/scripts/gen-environment.mjs --check   exit 1 if a committed block is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, run, table } from './lib/b3.mjs';

const GLOBS = ['plugins', 'scripts'];
const SKIP = new Set(['test', 'node_modules', 'data']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(mjs|json)$/.test(e.name) && !/(package-lock|integrity)\.json$/.test(e.name)) out.push(full);
  }
  return out;
}

/** name -> sorted repo-relative files that read it */
function scan() {
  const found = new Map();
  const add = (name, file) => found.set(name, new Set([...(found.get(name) ?? []), path.relative(REPO, file).split(path.sep).join('/')]));
  for (const g of GLOBS) {
    for (const file of walk(path.join(REPO, g))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) add(m[1], file);
      for (const m of text.matchAll(/\benv\.(CLAUDE_[A-Z0-9_]+)/g)) add(m[1], file);
      for (const m of text.matchAll(/\benv\.(AI_AGENT)\b/g)) add(m[1], file);
      for (const m of text.matchAll(/\$\{(CLAUDE_[A-Z0-9_]+)\}/g)) add(m[1], file);
    }
  }
  return found;
}

/** audience: user = you may set it; runtime = Claude Code sets it for Emberdoor; app = the desktop app sets it for a run it starts; internal = repository tooling only */
const VARS = [
  {
    name: 'EMBERDOOR_PROJECT_DIR', audience: 'user',
    en: 'Pins the project root: the CLI and the MCP server both use the value as given, with no walk-up (one resolver, `resolveProjectRoot()` in `lib/emberdoor.mjs`). `quickstart-timing.mjs` reads it too. Hooks do not read it. The plugin\'s `.mcp.json` does not set it: it passes `CLAUDE_PROJECT_DIR` to the server, so set this variable yourself only to name an exact directory.',
    it: 'Fissa la radice del progetto: la CLI e il server MCP usano entrambi il valore così com\'è, senza risalita (un solo resolver, `resolveProjectRoot()` in `lib/emberdoor.mjs`). La legge anche `quickstart-timing.mjs`. Gli hook non la leggono. Il file `.mcp.json` del plugin non la imposta: passa al server `CLAUDE_PROJECT_DIR`, quindi imposta questa variabile solo per indicare una directory esatta.',
  },
  {
    name: 'CLAUDE_PROJECT_DIR', audience: 'runtime',
    en: 'Set by Claude Code on every session. Where the CLI, the hooks and the MCP server start the walk-up to the nearest `.emberdoor/` or `.git/` when no explicit directory is given; the working directory is the fallback. The plugin\'s `.mcp.json` passes it to the MCP server. `scripts/install.mjs` sets it for the `emberdoor` CLI it launches.',
    it: 'Impostata da Claude Code a ogni sessione. È da dove CLI, hook e server MCP iniziano a risalire fino al più vicino `.emberdoor/` o `.git/` quando non è data una directory esplicita; il fallback è la directory di lavoro. Il file `.mcp.json` del plugin la passa al server MCP. `scripts/install.mjs` la imposta per la CLI `emberdoor` che avvia.',
  },
  {
    name: 'AI_AGENT', audience: 'runtime',
    en: 'Set by Claude Code for the hooks and tools it starts, in the form `claude-code_2-1-339_harness` (measured in a hook on 2.1.339; a tool gets the suffix `_agent`, read again on 2.1.352; the variable is not in the Claude Code documentation). The compatibility preflight reads the running version from it; when it is absent or has another shape, Emberdoor asks `claude --version` instead. `scripts/quickstart-timing.mjs` sets it for the `emberdoor doctor` step, because a CI runner has no Claude Code.',
    it: 'Impostata da Claude Code per gli hook e gli strumenti che avvia, nella forma `claude-code_2-1-339_harness` (misurato in un hook sulla 2.1.339; uno strumento riceve il suffisso `_agent`, riletto sulla 2.1.352; la variabile non è nella documentazione di Claude Code). Il preflight di compatibilità legge da qui la versione in esecuzione; quando manca o ha un\'altra forma, Emberdoor interroga `claude --version`. `scripts/quickstart-timing.mjs` la imposta per il passo `emberdoor doctor`, perché un runner di CI non ha Claude Code.',
  },
  {
    name: 'EMBERDOOR_PROFILES_DIR', audience: 'user',
    en: 'Pins the directory that holds profile JSON files and `scales.json`, but only in a project that has no governing `.emberdoor/`. One rule (`lib/profiles-dir.mjs`) for `emberdoor profile`, `emberdoor doctor`, `emberdoor models audit` and the hooks: in an initialised project the variable and the project\'s own `./profiles/` are ignored and the profiles shipped with the installation are used. `emberdoor profile` says so on stderr. The `SessionStart` and `connector-gate` hooks only run in an initialised project, so they never read it. The `guard-bash` rule `emberdoor-config-write` denies an `emberdoor profile` or `emberdoor uninstall` command that sets it.',
    it: 'Fissa la directory con i file JSON dei profili e `scales.json`, ma solo in un progetto senza una `.emberdoor/` che lo governa. Una sola regola (`lib/profiles-dir.mjs`) per `emberdoor profile`, `emberdoor doctor`, `emberdoor models audit` e gli hook: in un progetto inizializzato la variabile e la cartella `./profiles/` del progetto vengono ignorate e si usano i profili distribuiti con l\'installazione. `emberdoor profile` lo dice su stderr. Gli hook `SessionStart` e `connector-gate` girano solo in un progetto inizializzato, quindi non la leggono mai. La regola `emberdoor-config-write` di `guard-bash` nega un comando `emberdoor profile` o `emberdoor uninstall` che la imposta.',
  },
  {
    name: 'CLAUDE_PLUGIN_ROOT', audience: 'runtime',
    en: 'Absolute path of the installed plugin. Claude Code expands `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` and `.mcp.json`; the installer and `emberdoor doctor` (MCP probe) expand it the same way when they run those entries themselves.',
    it: 'Percorso assoluto del plugin installato. Claude Code espande `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` e `.mcp.json`; l\'installer e `emberdoor doctor` (sonda MCP) lo espandono allo stesso modo quando eseguono loro quelle voci.',
  },
  {
    name: 'CLAUDE_PLUGIN_DATA', audience: 'runtime',
    en: 'Per-plugin data directory that Claude Code provides to installed plugins. In a local-mode install `scripts/install.mjs` resolves it to `.emberdoor/plugin-data/<plugin>`.',
    it: 'Directory dati per plugin che Claude Code fornisce ai plugin installati. In un\'installazione locale `scripts/install.mjs` la risolve in `.emberdoor/plugin-data/<plugin>`.',
  },
  {
    name: 'CLAUDE_CONFIG_DIR', audience: 'runtime',
    en: 'A Claude Code setting that moves your personal settings folder. The connector gate, the `SessionStart` hook and `emberdoor migrate` read your `settings.json` from it, or from `~/.claude` when it is unset, to find permission rules written under an earlier name of the plugin. `emberdoor profile` and `scripts/install.mjs` find there, in `plugins/`, the name the marketplace is registered under. The hooks write there only in the folder `emberdoor/`: `corrections.key`, which the learning from corrections uses to tell the sessions this computer saw, and a `.gitignore` beside it. `emberdoor migrate --apply`, when you run it, also changes your `settings.json` and can keep its former content in `before-migrate/`. Use a full path: a relative one names another folder in each place a command starts from, so the key then stays in `~/.claude`, `migrate` writes nothing there, and your deny and ask rules are looked for in every folder it can mean. `emberdoor doctor` also reads the server names, and nothing else, from the `.claude.json` in it, or in your home folder. The proposal of a task\'s team does not read settings from it: when it names a folder other than `~/.claude`, which plugins are on counts as not known, and the team is not ready.',
    it: 'Impostazione di Claude Code che sposta la tua cartella di impostazioni personali. Il gate dei connettori, l\'hook `SessionStart` e `emberdoor migrate` leggono da lì il tuo `settings.json`, o da `~/.claude` se non è impostata, per trovare le regole di permesso scritte con un nome precedente del plugin. `emberdoor profile` e `scripts/install.mjs` vi trovano, in `plugins/`, il nome con cui è registrato il marketplace. Gli hook vi scrivono solo nella cartella `emberdoor/`: `corrections.key`, che l\'apprendimento dalle correzioni usa per riconoscere le sessioni viste da questo computer, e un `.gitignore` accanto. `emberdoor migrate --apply`, quando lo lanci, cambia anche il tuo `settings.json` e può tenerne il contenuto precedente in `before-migrate/`. Usa un percorso completo: uno relativo indica una cartella diversa a seconda di dove parte il comando, quindi la chiave resta in `~/.claude`, `migrate` non vi scrive nulla, e le tue regole di divieto e di conferma vengono cercate in ogni cartella che può indicare. `emberdoor doctor` legge inoltre i nomi dei server, e nient\'altro, dal `.claude.json` che vi si trova, o in quello della tua cartella utente. La proposta del team di un\'attività non legge le impostazioni da lì: se indica una cartella diversa da `~/.claude`, quali plugin sono attivi vale come non noto e il team non è pronto.',
  },
  {
    name: 'CLAUDE_CODE_PLUGIN_CACHE_DIR', audience: 'runtime',
    en: 'A Claude Code setting that moves its plugins folder, `~/.claude/plugins` when unset. `emberdoor profile` and `scripts/install.mjs` read there, and never write, the name the marketplace is registered under.',
    it: 'Impostazione di Claude Code che sposta la sua cartella dei plugin, `~/.claude/plugins` se non è impostata. `emberdoor profile` e `scripts/install.mjs` vi leggono, senza mai scriverci, il nome con cui è registrato il marketplace.',
  },
  {
    name: 'CARGO_HOME', audience: 'user',
    en: 'The folder of Cargo. The Rust pack of `emberdoor stacks check` reads `config.toml` there, to see whether a setting hides the warnings of Clippy. Without it: `.cargo` in your home folder.',
    it: 'La cartella di Cargo. Il pacchetto Rust di `emberdoor stacks check` legge lì `config.toml`, per vedere se un\'impostazione nasconde gli avvisi di Clippy. Se manca: `.cargo` nella tua cartella personale.',
  },
  {
    name: 'XDG_CONFIG_HOME', audience: 'runtime',
    en: 'The base folder of personal settings on Linux and other systems. The code graph reads `git/ignore` under it, or under `~/.config` when unset, to leave out of the graph the files your own Git ignores.',
    it: 'La cartella base delle impostazioni personali su Linux e altri sistemi. Il grafo del codice vi legge `git/ignore`, o sotto `~/.config` se non è impostata, per lasciare fuori dal grafo i file che il tuo Git ignora.',
  },
  {
    name: 'HOME', audience: 'runtime',
    en: 'The folder bash takes as your home, also on Windows. The gate on shell commands reads it to know where `cd` alone, `~` and `$HOME` lead in a command of bash.',
    it: 'La cartella che bash considera la tua cartella personale, anche su Windows. Il gate sui comandi di shell la legge per sapere dove portano `cd` da solo, `~` e `$HOME` in un comando di bash.',
  },
  {
    name: 'CLAUDE_SKILL_DIR', audience: 'runtime',
    en: 'Macro `${CLAUDE_SKILL_DIR}` in skill prose. `scripts/validate-assets.mjs` checks that the file it points at exists. No Emberdoor code reads it as a variable.',
    it: 'Macro `${CLAUDE_SKILL_DIR}` nella prosa delle skill. `scripts/validate-assets.mjs` verifica che il file indicato esista. Nessun codice Emberdoor la legge come variabile.',
  },
  {
    name: 'CLAUDE_CODE_SUBAGENT_MODEL', audience: 'runtime',
    en: 'A Claude Code setting that `emberdoor models audit` and the `SessionStart` hook read from the process environment and from the `env` block of settings files, to report a session-level model override. Emberdoor does not set it.',
    it: 'Impostazione di Claude Code che `emberdoor models audit` e l\'hook `SessionStart` leggono dall\'ambiente del processo e dal blocco `env` dei file di impostazioni, per segnalare un override di modello a livello di sessione. Emberdoor non la imposta.',
  },
  {
    name: 'CLAUDE_CODE_SUBAGENT_MODEL_FORCE', audience: 'runtime',
    en: 'Same readers as `CLAUDE_CODE_SUBAGENT_MODEL`. When set with a model, every subagent uses that model and the per-agent `model:` field is ignored; the audit prints a note saying so.',
    it: 'Stessi lettori di `CLAUDE_CODE_SUBAGENT_MODEL`. Se impostata insieme a un modello, ogni subagente usa quel modello e il campo `model:` per agente viene ignorato; l\'audit stampa una nota in merito.',
  },
  {
    name: 'CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS', audience: 'runtime',
    en: 'A Claude Code setting for the shared `SessionEnd` budget (1.5 s when unset). Only `scripts/validate-assets.mjs` mentions it, in a warning when a plugin declares a longer `SessionEnd` timeout.',
    it: 'Impostazione di Claude Code per il budget condiviso di `SessionEnd` (1,5 s se non impostata). La cita solo `scripts/validate-assets.mjs`, in un avviso quando un plugin dichiara un timeout `SessionEnd` più lungo.',
  },
  {
    name: 'EMBERDOOR_WAVE', audience: 'user',
    en: 'Read only by a command inside the `run-sprint` skill (`process.env.EMBERDOOR_WAVE || \'current\'`) to name the wave directory. No hook or CLI code reads it.',
    it: 'Letta solo da un comando nella skill `run-sprint` (`process.env.EMBERDOOR_WAVE || \'current\'`) per nominare la directory della wave. Nessun codice di hook o CLI la legge.',
  },
  {
    name: 'EMBERDOOR_TASK_ORDER', audience: 'app',
    en: 'The task, the run and the folder of a run that the desktop app started: one JSON object on one line. With it, `blackboard_write` keeps each `handoff.v3` with its task, and what the gates deny is on record there. Absent, empty, or left as `.mcp.json` writes it, there is no order and nothing is different. Do not set it yourself. A hook inherits the environment of Claude Code. The plugin\'s `.mcp.json` names the variable for the server, in a form that the documentation of Claude Code describes; that the value arrives there has not been tried yet.',
    it: 'L\'attività, l\'esecuzione e la cartella di un\'esecuzione avviata dall\'app desktop: un oggetto JSON su una riga. Con questa variabile `blackboard_write` conserva ogni `handoff.v3` con la sua attività, e ciò che i gate negano vi resta registrato. Se manca, è vuota o è rimasta come la scrive `.mcp.json`, non c\'è un ordine e nulla cambia. Non impostarla da te. Un hook eredita l\'ambiente di Claude Code. Il file `.mcp.json` del plugin nomina la variabile per il server, in una forma descritta dalla documentazione di Claude Code; che il valore vi arrivi non è ancora stato provato.',
  },
  {
    name: 'EMBERDOOR_TODAY', audience: 'internal',
    en: 'The date the `go` and `react-next` pack checks compare with the expiry of their dated tables; unset, it is today. The tests set it. A date in the past makes an expired table look current.',
    it: 'La data che i controlli dei pack `go` e `react-next` confrontano con la scadenza delle loro tabelle datate; se non impostata, è oggi. La impostano le prove. Una data nel passato fa sembrare attuale una tabella scaduta.',
  },
  {
    name: 'EMBERDOOR_LIB_URL', audience: 'internal',
    en: '`scripts/quickstart-timing.mjs` passes the file URL of `lib/emberdoor.mjs` to its own child process. Repository tooling; not for users.',
    it: '`scripts/quickstart-timing.mjs` passa l\'URL del file `lib/emberdoor.mjs` al proprio processo figlio. Strumento del repository; non per gli utenti.',
  },
  {
    name: 'GITHUB_STEP_SUMMARY', audience: 'internal',
    en: 'GitHub Actions file that `scripts/quickstart-timing.mjs` appends its table to when set.',
    it: 'File di GitHub Actions a cui `scripts/quickstart-timing.mjs` aggiunge la propria tabella, se impostato.',
  },
  {
    name: 'GITHUB_ACTIONS', audience: 'internal',
    en: 'Set by GitHub Actions. `scripts/refresh-lifecycle.mjs` records `verifiedOn` only when it is `true`, stores the address of the run (from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`), and prints its errors as annotations.',
    it: 'Impostata da GitHub Actions. `scripts/refresh-lifecycle.mjs` registra `verifiedOn` solo quando vale `true`, salva l\'indirizzo dell\'esecuzione (da `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` e `GITHUB_RUN_ID`) e stampa gli errori come annotazioni.',
  },
  {
    name: 'GITHUB_EVENT_PATH', audience: 'internal',
    en: 'Set by the GitHub Actions runner. `scripts/mac-runner-hook.mjs`, the job-started hook of the maintainers\' own runner, reads the event payload from it to compare a pull request\'s head commit and head repository with the expected ones.',
    it: 'Impostata dal runner di GitHub Actions. `scripts/mac-runner-hook.mjs`, l\'hook di avvio job del runner dei maintainer, legge da lì il contenuto dell\'evento per confrontare il commit e il repository di origine di una pull request con quelli attesi.',
  },
  {
    name: 'PATH', audience: 'internal',
    en: 'The operating system search path. `scripts/trials/integration-guides.mjs` passes it to the commands of the integration guides, which it runs in a temporary home directory.',
    it: 'Il percorso di ricerca del sistema operativo. `scripts/trials/integration-guides.mjs` lo passa ai comandi delle guide di integrazione, che esegue in una cartella home temporanea.',
  },
  {
    name: 'RUNNER_OS', audience: 'internal',
    en: 'GitHub Actions runner name used by `scripts/quickstart-timing.mjs` to label its table; falls back to `os.type()`.',
    it: 'Nome del runner di GitHub Actions usato da `scripts/quickstart-timing.mjs` per etichettare la tabella; ripiega su `os.type()`.',
  },
];

const found = scan();
const described = new Set(VARS.map((v) => v.name));
for (const [name, files] of found) {
  if (!described.has(name)) throw new Error(`gen-environment: the code reads ${name} (${[...files].join(', ')}) but the page does not describe it`);
}
for (const v of VARS) {
  const files = found.get(v.name);
  // CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS appears in a comment string, EMBERDOOR_WAVE in a skill: check by text.
  if (files) { v.files = [...files].sort(); continue; }
  const hit = [];
  for (const g of ['plugins', 'scripts']) {
    for (const file of walk(path.join(REPO, g))) if (fs.readFileSync(file, 'utf8').includes(v.name)) hit.push(path.relative(REPO, file).split(path.sep).join('/'));
  }
  const md = [];
  const skillDir = path.join(REPO, 'plugins');
  const scanMd = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') scanMd(f); } else if (e.name.endsWith('.md') && fs.readFileSync(f, 'utf8').includes(v.name)) md.push(path.relative(REPO, f).split(path.sep).join('/')); } };
  scanMd(skillDir);
  v.files = [...new Set([...hit, ...md])].sort();
  if (!v.files.length) throw new Error(`gen-environment: ${v.name} appears nowhere in the code`);
}

const H = {
  en: { name: 'Variable', who: 'Who sets it', read: 'Where it is read', means: 'What it does', user: 'you', runtime: 'Claude Code', app: 'the desktop app', internal: 'repository CI and scripts' },
  it: { name: 'Variabile', who: 'Chi la imposta', read: 'Dove viene letta', means: 'Cosa fa', user: 'tu', runtime: 'Claude Code', app: 'l\'app desktop', internal: 'CI e script del repository' },
};
const fmtFiles = (fs_) => fs_.map((f) => `\`${f}\``).join('<br>');

function tableFor(aud, lang) {
  const h = H[lang];
  return table([h.name, h.who, h.read, h.means],
    VARS.filter((v) => v.audience === aud).map((v) => [`\`${v.name}\``, h[aud], fmtFiles(v.files), v[lang]]));
}

run({
  'reference/environment.md': (lang) => ({
    user: tableFor('user', lang),
    runtime: tableFor('runtime', lang),
    app: tableFor('app', lang),
    internal: tableFor('internal', lang),
  }),
});
