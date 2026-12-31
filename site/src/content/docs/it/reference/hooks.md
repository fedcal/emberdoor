---
title: Hook e gate
description: Ogni hook di Emberdoor — evento, matcher, che cosa blocca, il messaggio esatto che restituisce e il percorso di override documentato.
sidebar:
  order: 3
last_reviewed: "2026-12-31"
---

<!-- gen:summary -->
`emberdoor-core` registra 16 script di hook su 12 eventi in `plugins/emberdoor-core/hooks/hooks.json`, in 20 voci (`guard-bash.mjs` è registrato quattro volte: `Bash` e `PowerShell`, ciascuno su `PreToolUse` e `PreSkillShellCommand`; su `PreToolUse` il primo copre anche lo strumento `Monitor`). Ogni voce che imposta `onFailure: "block"` è un gate: `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs`.
<!-- /gen:summary -->

Tutte le voci usano la *forma exec* degli hook (`command` + `args`, mai una pipeline di shell), così girano senza modifiche su Linux, macOS e Windows.

Sei di essi possono bloccare: i tre gate qui sopra, `subagent-firewall.mjs`, `stop-verify.mjs` e
`strike-check.mjs`, quest'ultimo solo quando `lateralStrike` è `block`. Gli altri iniettano contesto o
registrano una metrica.

## Tutti gli hook

<!-- gen:events -->
| Evento | Matcher | Script | Timeout | `onFailure` |
|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` | 15 s | — |
| `UserPromptSubmit` | tutti | `prompt-context.mjs` | 20 s | — |
| `PreToolUse` | `Bash\|Monitor` | `guard-bash.mjs` | 15 s | `block` |
| `PreToolUse` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` |
| `PreToolUse` | `Write\|Edit\|NotebookEdit` | `guard-write.mjs` | 15 s | `block` |
| `PreToolUse` | `mcp__.*` | `connector-gate.mjs` | 15 s | `block` |
| `PreSkillShellCommand` | `Bash` | `guard-bash.mjs` | 15 s | `block` |
| `PreSkillShellCommand` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` |
| `PostToolUse` | `Write\|Edit` | `validate-contract.mjs` | 20 s | — |
| `PostToolUse` | `Read\|Grep\|Write\|Edit\|NotebookEdit` | `track-read.mjs` | 10 s | — |
| `PostToolUse` | `Agent\|Task` | `receipt-relay.mjs` | 10 s | — |
| `SubagentStart` | tutti | `lateral-inject.mjs` | 10 s | — |
| `SubagentStop` | tutti | `subagent-firewall.mjs` | 15 s | — |
| `SubagentStop` | tutti | `strike-check.mjs` | 10 s | — |
| `SubagentStop` | tutti | `stop-verify.mjs` | 25 s | — |
| `Stop` | tutti | `stop-verify.mjs` | 25 s | — |
| `PreCompact` | tutti | `precompact-persist.mjs` | 20 s | — |
| `SessionEnd` | tutti | `session-end.mjs` | 5 s | — |
| `PostModelSwitch` | tutti | `model-switch.mjs` | 5 s | — |
| `PermissionDenied` | tutti | `permission-denied.mjs` | 10 s | — |
<!-- /gen:events -->

Ogni guardia legge `.emberdoor/config.json`. Quando `enforcement` è `off`, ogni guardia restituisce
subito nessuna opinione. Quando è `warn`, `guard-bash` degrada il diniego a un `ask` su
`PreToolUse`, ma non su `PreSkillShellCommand`: un comando iniettato non può chiedere conferma e
Claude Code tratta `ask` come un diniego, quindi nega e spiega perché. I rilevatori di segreti
continuano a negare. `subagent-firewall` e `stop-verify` sono governati dalle proprie
impostazioni — `handoffSummaryTokenBudget` e `verifyOnStop` — e vengono disattivati solo da
`enforcement: off`.

**Un input illeggibile viene negato.** `guard-bash`, `guard-write`, `connector-gate` e `guard-claims`
di `emberdoor-growth` falliscono in chiusura. Dopo `emberdoor init` e con la guardia attiva, negano una
chiamata il cui input è vuoto, non è JSON valido, non è un oggetto JSON oppure non ha il campo che la
guardia legge (`tool_input.command`, il percorso del file o `tool_name`). Il motivo inizia con
``Emberdoor gate `<name>` denied this tool call because its hook input was unreadable:``. Elenca al
massimo dodici nomi di campi di primo livello, utili a diagnosticare il payload di un altro strumento
che importa gli hook di `.claude/`, e mai un valore. `enforcement: "warn"` non attenua questo
diniego. Per lavorare senza le guardie, imposta `"enforcement": "off"`. Gli altri hook non bloccano
mai per un input illeggibile.

**A quale progetto obbedisce una guardia.** Una guardia non si ferma al primo `.git` sopra la
cartella di lavoro: un clone annidato, un submodule o un `mkdir x/.git` risolvevano a una radice
senza `.emberdoor/` e disattivavano ogni guardia. Ogni `.emberdoor/` fino al repository più esterno
governa la guardia, e combinarli non indebolisce mai una guardia, perché un `.emberdoor/` annidato
può essere stato piazzato da chiunque possa creare una cartella:

- vale l'`enforcement` più restrittivo, e l'interruttore di una guardia (`secretScan`,
  `readBeforeWrite`, `connectors.gate`, `growth.claimGuard`) è spento solo se lo spengono tutti;
- i `protectedPaths` si sommano, e un percorso viene confrontato rispetto a ogni progetto che
  governa, così un progetto annidato non può sottrarre il `.github/workflows/` esterno;
- `connectors.toolClasses`: le voci `outward` e `irreversible` valgono da qualunque livello; una voce
  `read` o `local`, che esenta uno strumento dalla guardia dei connettori, vale solo se tutti
  elencano lo stesso pattern;
- due valori di `scale` diversi si risolvono nella scala più restrittiva;
- un override in `overrides.json`, o un'attestazione in `approvals.json`, conta solo se ce l'hanno
  tutti.

Un progetto che non ha mai eseguito `emberdoor init` dentro un repository che lo ha fatto è quindi
sorvegliato.

**Quando una guardia fallisce.** Ogni voce di guardia in `hooks.json` imposta `onFailure: "block"`,
quindi una guardia che va in errore o in timeout blocca la chiamata invece di lasciarla passare
(Claude Code 2.1.295 o successivo). Prima di `emberdoor init` o con `enforcement: "off"` una guardia
che va in errore non esprime comunque alcuna opinione.

:::caution[Se `node` non parte, ogni chiamata sorvegliata è bloccata]
Le guardie eseguono `node` dal tuo `PATH`. Se manca, è rotto o è troppo vecchio per avviarsi, l'hook
fallisce prima che parta qualunque codice di Emberdoor, e `onFailure: "block"` blocca allora **ogni
chiamata Bash, Write, Edit, NotebookEdit e MCP in ogni progetto della macchina**, anche nei progetti
che non hanno mai eseguito `emberdoor init`. È voluto: una guardia che lascia passare in caso di errore
non protegge nulla. Per uscirne, disattiva il plugin: esegui `/plugin`, apri la scheda
**Installed** e disattiva `emberdoor-core` (e `emberdoor-growth`), oppure esegui `/plugin disable`. I
comandi slash non sono chiamate di strumenti, quindi le guardie non li bloccano. Poi sistema `node`
(Node 22 è la versione minima testata) e riattiva il plugin. `emberdoor doctor` riporta il percorso e
la versione di `node` come primo controllo.
:::

**Come viene inviato un diniego.** Un diniego è il codice di uscita 2, con il motivo su stderr e nulla
su stdout. Il riferimento degli hook di Claude Code («Exit code 2», «PreToolUse decision control»)
documenta che così la chiamata è bloccata e che Claude legge stderr come motivo. Anche altri
strumenti documentano lo stesso canale. Un `ask` è il codice 0 con
`hookSpecificOutput.permissionDecision: "ask"` su stdout.

---

## Gate: comandi Bash distruttivi

`PreToolUse` su `Bash` e `PreSkillShellCommand` su `Bash`. Nove regole con nome, ciascuna con una
ragione dichiarata e una via d'uscita. I comandi più lunghi di 100.000 caratteri vengono negati
senza essere letti: scrivili in un file di script ed esegui lo script.

Il secondo evento conta perché `PreToolUse` non scatta mai per un comando che una skill inietta
mentre viene caricata (`` !`cmd` `` in uno `SKILL.md`). Senza di esso, un comando distruttivo dentro
qualsiasi skill di terze parti installata aggirerebbe tutte le regole qui sotto. L'evento esiste da
Claude Code 2.1.332; nelle versioni precedenti i comandi iniettati girano senza controlli. Vengono controllati sia i comandi dello strumento `Bash` sia quelli dello strumento `PowerShell`: le voci con matcher `PowerShell` eseguono lo stesso script, che normalizza la sintassi PowerShell prima di applicare le regole (e aggiunge equivalenti specifici di PowerShell per alcune).

<!-- gen:rules -->
| Id regola | Motivo mostrato al modello | Pagina del gate |
|---|---|---|
| `emberdoor-config-write` | This command writes Emberdoor's own configuration (.emberdoor/config.json, overrides.json or approvals.json, or the .emberdoor directory itself), or the gate cannot prove that it does not, so a harmless command can be refused too. Create or edit an ordinary file whose text names these files with the Write or Edit tool; for an issue, a pull request or a commit, put the text in such a file and pass --body-file, or -F to git commit. The configuration decides whether every gate is on, so a person changes it, in an editor or in a reviewed commit. .emberdoor/decisions.jsonl is refused in the same way: only a person's own command writes it. To read one of these files, use the Read tool, or a plain `cat` in a command of its own; the same holds for a folder whose name only ends in `.emberdoor`. To move or remove a copy such as `config.json.bak`, do it in a call of its own, without another program. | [pagina del gate](/it/reference/gates/emberdoor-config-write/) |
| `rm-recursive-force` | Recursive forced delete. Delete specific paths, or move them to a scratch directory first. | [pagina del gate](/it/reference/gates/rm-recursive-force/) |
| `git-push-force` | Force push rewrites shared history. Use --force-with-lease, and never on the default branch. | [pagina del gate](/it/reference/gates/git-push-force/) |
| `git-reset-hard-remote` | Discards every local commit and working change down to that ref. Stash or branch first. | [pagina del gate](/it/reference/gates/git-reset-hard-remote/) |
| `git-clean-force` | Deletes untracked and ignored files, including .env files. List them with `git clean -n` first. | [pagina del gate](/it/reference/gates/git-clean-force/) |
| `db-drop` | Destructive schema change. Route it through a reviewed migration. | [pagina del gate](/it/reference/gates/db-drop/) |
| `chmod-777` | World-writable permissions. Grant the narrowest mode that works. | [pagina del gate](/it/reference/gates/chmod-777/) |
| `curl-pipe-shell` | Executes code nobody has read: a download piped into a shell or evaluator, or (PowerShell) an encoded command that cannot be decoded. Download or decode it, read it, then run it. | [pagina del gate](/it/reference/gates/curl-pipe-shell/) |
| `history-rewrite` | Rewrites the whole repository history. Coordinate with every collaborator first. | [pagina del gate](/it/reference/gates/history-rewrite/) |
<!-- /gen:rules -->

Il messaggio ha sempre la stessa forma:

```
Emberdoor gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
```

Quando il comando arriva da una skill, la prima riga la nomina — ``Emberdoor gate `git-push-force`
blocked a shell command that skill `acme-tools:deploy` injected while loading.`` — con il nome della
skill ridotto a lettere, cifre, `_`, `:`, `.` e `-` e limitato a 80 caratteri, perché è testo di
terze parti che Claude legge.

La decisione è `deny` con `enforcement: gate` e `ask` con `enforcement: warn`, tranne che per un
comando iniettato da una skill, che è sempre `deny`: non può chiedere conferma, e Claude Code
tratta comunque `ask` su `PreSkillShellCommand` come un diniego. In quel caso la ragione lo dice.
Gli override funzionano allo stesso modo su entrambi gli eventi.

## Gate: segreti e percorsi protetti

`PreToolUse` su `Write`, `Edit` e `NotebookEdit`. Due gate distinti in un solo script.

Le stesse due regole, dallo stesso elenco (`lib/write-rules.mjs`), sono applicate da
`guard-bash.mjs` ai file che un comando `Bash` o `PowerShell` scrive, quando la stringa del comando
nomina la destinazione e il contenuto: un segreto nel contenuto in linea è negato senza override, e
una destinazione protetta risale come `protected-path` (un diniego per un comando iniettato da una
skill, che non può chiedere conferma). La regola read-before-write lì non si applica. I
[Gate](/it/concepts/gates/) elencano che cosa è stato misurato e ogni forma che non è
giudicata, a partire dai processi figli.

### Rilevamento di credenziali — diniego netto

Attivo solo quando `secretScan` è `true`. I file che terminano in `.example`, `.sample` o
`.template` sono esclusi; nessuna cartella lo è.

<!-- gen:secrets -->
| Id rilevatore | Rileva | Pattern |
|---|---|---|
| `aws-access-key` | AWS access key id | `AKIA[0-9A-Z]{16}(?![0-9A-Z])` |
| `aws-secret-key` | AWS secret access key | `\b[Aa][Ww][Ss]_[Ss][Ee][Cc][Rr][Ee][Tt]_[Aa][Cc][Cc][Ee][Ss][Ss]_[Kk][Ee][Yy]\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}\|[Ss][Ee][Cc][Rr][Ee][Tt][_-]?(?:[Aa][Cc][Cc][Ee][Ss][Ss][_-]?)?[Kk][Ee][Yy](?:\\{0,16}["'\x60])?\]?(?:\s\|\\{1,16}[nrt])*(?:(?:=>\|:=\|[:=>,])(?:(?:\s\|\\{1,16}[nrt])\|[{[(=-])*(?:(?:\\{0,16}["'\x60])?[A-Za-z_]{1,20}(?:\\{0,16}["'\x60])?(?:\s\|\\{1,16}[nrt]){0,8}[:=](?:\s\|\\{1,16}[nrt]){0,8})?\|,?(?:\\{0,16}["'\x60])?[Vv][Aa][Ll][Uu][Ee](?:\\{0,16}["'\x60])?(?:\s\|\\{1,16}[nrt]){0,8}[:=](?:\s\|\\{1,16}[nrt]){0,8}\|(?<=[ \t]))(?:\\{0,16}["'\x60]\|\\{1,16}(?:x[0-9A-Fa-f]{2}\|u[0-9A-Fa-f]{4}\|[A-Za-z0-9])\|\s){0,8}(?=(?:[a-z0-9/+]\|\\{1,16}\/){0,39}[A-Z])(?=(?:[A-Z0-9/+]\|\\{1,16}\/){0,39}[a-z])(?=(?:[A-Za-z/]\|\\{1,16}\/){0,39}[0-9+])(?:[A-Za-z0-9/+]\|\\{1,16}\/){40}(?![A-Za-z0-9/+=]\|\\{1,16}\/)` |
| `github-token` | GitHub token | `gh[pousr]_[A-Za-z0-9]{36,}\|github_pat_(?:(?<=\bgithub_pat_)\|(?=[a-z_]{0,39}[0-9A-Z]))[A-Za-z0-9_]{40,}` |
| `anthropic-key` | Anthropic API key | `sk-ant-[A-Za-z0-9_-]{20,}\b` |
| `openai-key` | OpenAI-style API key | `sk-(?:(?:proj\|svcacct\|admin)-[A-Za-z0-9_-]{20,}\b\|[A-Za-z0-9]{32,})` |
| `stripe-key` | Stripe secret key | `(?:sk\|rk)_(?:live\|test)_[A-Za-z0-9]{16,}` |
| `slack-token` | Slack token | `xox[baprs]-[A-Za-z0-9-]{9,}[A-Za-z0-9]` |
| `private-key` | private key block | `-----BEGIN (RSA \|EC \|OPENSSH \|PGP )?PRIVATE KEY-----` |
| `jwt` | JWT | `eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b` |
| `connection-string` | database URL with inline password | `(postgres(ql)?\|mysql\|mongodb(\+srv)?):(?:\\{0,16}\/){2}[^\s:@/]+:[^\s:@/]+@` |

Valori ammessi per corrispondenza esatta in qualunque percorso (`DOCUMENTED_EXAMPLES`): `AKIAIOSFODNN7EXAMPLE`, `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY`, `AKIAI44QH8DHBEXAMPLE`.
<!-- /gen:secrets -->

```
Emberdoor blocked this write: it contains what looks like a GitHub token.
Move the value to an environment variable or a secret manager and reference it by name.
If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.
```

Questo gate **non ha override**. Se il valore è un segnaposto, rendilo palesemente finto o spostalo
in un file `.example`; se è reale, non dovrebbe stare in un file tracciato. Nell'indirizzo di un
database il segnaposto deve essere l'intera password: `REDACTED`, `<your-password>`, `${DB_PASSWORD}` o
`$DB_PASSWORD`. In quel caso il messaggio dà un esempio che passa.

### Percorsi protetti — escalation

I percorsi che corrispondono a `config.protectedPaths` vengono escalati all'utente invece di essere
negati. I predefiniti sono l'elenco completo in [Configurazione](/it/reference/configuration/#percorsi-protetti-predefiniti): workflow di CI, lockfile, migrazioni applicate, configurazioni di lint, formatter e soglie di copertura, e la plancia di Emberdoor stessa. Per
`.emberdoor/config.json`, `overrides.json`, `approvals.json` e `decisions.jsonl` la conferma è sempre
richiesta, anche quando i `protectedPaths` del progetto non li elencano o è attivo un override
`protected-path`: i primi tre decidono se ogni guardia è attiva e che cosa lascia passare, l'ultimo contiene
le tue decisioni.

```
`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.
Changes here affect CI, dependency integrity or applied migrations. Confirm this is intended.
```

Sovrascrivibile con l'id di gate `protected-path`.

### Lavoro che si può perdere, e un commit sul ramo predefinito — escalation

Il gate di shell chiede conferma prima di un comando git che può buttare via del lavoro
([git-discard-work](/it/reference/gates/git-discard-work/)), prima di un `git commit` sul ramo predefinito
([git-commit-default-branch](/it/reference/gates/git-commit-default-branch/)) e prima che la cartella del progetto sia
cancellata o spostata ([project-folder-removal](/it/reference/gates/project-folder-removal/)). In modalità headless la
richiesta è un diniego, e il messaggio dice come proseguire. Il progetto decide il livello per i commit con
`defaultBranchCommit`.

### La decisione di una persona — escalation

Un comando di shell che esegue `emberdoor decide` registra una tua decisione, quindi prima viene chiesta
conferma a te, con la domanda e la risposta scelta. In modalità headless la richiesta è un diniego. Né un
override né `enforcement: "warn"` la ammorbidiscono. Vedi la
[pagina del gate](/it/reference/gates/person-decision/).

## Gate: azioni tramite connettore (Tier 2)

`connector-gate.mjs` gira su `PreToolUse` con il matcher regex `mcp__.*` (ROADMAP M17). Classifica
il **nome** dello strumento MCP con `plugins/emberdoor-core/data/outward-tools.json`, mai i suoi
argomenti:

| Classe | Esempio | Cosa succede |
|---|---|---|
| `local` | `mcp__plugin_emberdoor-core_emberdoor__memory_write` (il server di Emberdoor) | niente |
| `read` | `mcp__acme__list_invoices` (un verbo di lettura in testa) | niente: una lettura Tier 1 |
| `outward` | `mcp__acme__send_invoice`, e **ogni nome che la tabella non conosce** | `ask` |
| `irreversible` | `mcp__stripe__create_refund`, una cancellazione, una pubblicazione o un rilascio | `ask` |

Quando una chiamata outward o irreversible viene eseguita, `emberdoor-business` scrive una riga in
`.emberdoor/audit/actions.jsonl` con nome dello strumento, server, classe ed esito. Non registra mai
input né output dello strumento. Una chiamata negata o rifiutata non viene eseguita e non lascia righe.

**Modalità headless.** Misurato su Claude Code 2.1.337 (2026-12-05): in `claude -p`, sia la modalità
di permesso `default` sia `dontAsk` trasformano questo `ask` in un diniego. La motivazione arriva al
modello nel risultato dello strumento e la chiamata compare in `permission_denials`.
`bypassPermissions` non è stato misurato. Per lasciare girare senza presidio uno strumento che legge
soltanto, classificalo in `.emberdoor/config.json`:

```json
{ "connectors": { "toolClasses": { "read": ["^mcp__analytics__run_report$"] } } }
```

**`scale: enterprise`.** La chiamata richiede anche un approvatore diverso da chi la prepara. Il
payload dell'hook non porta alcuna identità utente, quindi l'approvatore è un'attestazione in
`.emberdoor/approvals.json`:

```json
{ "approvals": [{ "tool": "mcp__acme__send_invoice", "preparer": "alice", "approver": "bob",
                  "expires": "2026-12-31", "ref": "TICKET-42" }] }
```

Senza una voce attiva (non scaduta, con preparatore e approvatore indicati e diversi) la chiamata è
**negata**. Con una voce attiva viene comunque chiesta conferma. Un'attestazione è un record
revisionato in git, non un'autenticazione.

**Interruttori.** Spento solo con `enforcement: "off"` o `connectors.gate: false`.
`enforcement: "warn"` chiede comunque (fact-0009). `emberdoor doctor` stampa una riga sui tier dei
connettori: letture Tier 1 e strumenti Tier 2 per ogni server MCP sano, `FAIL` quando il gate non è
registrato o è spento mentre sono esposti strumenti Tier 2, `could-not-measure` quando la tabella non
si legge.

## Gate: firewall di contesto sui ritorni dei subagent

`SubagentStop`, senza matcher. Attivo a ogni livello di enforcement tranne `off`.

Misura il messaggio restituito dal subagent. L'obiettivo è `handoffSummaryTokenBudget`
(predefinito 300); il limite rigido al quale nega è il **triplo**, quindi 900 token per impostazione
predefinita. Ogni ritorno viene registrato come metrica `subagent_return`, che sia passato o meno.

```
Emberdoor context firewall: this subagent returned ~1420 tokens, over the 900-token hard limit
(target: 300).

Write the full output to the blackboard with the `blackboard_write` tool of the `emberdoor` MCP
server, then reply with only:
- the artifact path
- a summary of at most 300 tokens
- any blocking question

Do not paste file contents, diffs or long listings into your reply.
```

Non esiste override per singola regola. Alza `handoffSummaryTokenBudget` in `.emberdoor/config.json`,
oppure porta `enforcement` a `off`.

## Gate: verifica prima di dichiarare

`Stop` e `SubagentStop`, senza matcher. Attivo quando `verifyOnStop` è `true` ed `enforcement` non è `off`. La [pagina del gate](/it/reference/gates/verify-before-claiming/) riporta la regola completa e i suoi limiti.

Nella sessione principale decide per primo il gate della 0.3.5: un ultimo messaggio con una delle sue frasi, come "all tests pass", viene rifiutato quando nessun comando di test, build o lint che conosce è terminato senza errori nel turno. Nulla di ciò che segue annulla quel rifiuto.

Per ogni altro stop l'hook ricostruisce una `receipt.v1` dalla fine del trascritto e da git; l'agente non può dichiarare un comando che non ha eseguito. Un turno è una dichiarazione di completamento quando l'ultimo messaggio fa una dichiarazione nota (test passati, build verde, lint pulito, tipi puliti, bug corretto, pronto per il merge) oppure, qualunque sia la formulazione, quando il turno ha modificato un file che non è documentazione (`verify.unrecognised: "claim"`).

La ricevuta dice `verified` solo se, per ogni tipo dichiarato, un comando di un tipo richiesto (`verify.claims`) è stato eseguito con una prova positiva:

- il gate legge il comando per intero: un comando semplice, o una lista il cui codice di uscita è quello del controllo;
- è stato eseguito nel progetto, dopo l'ultima modifica del turno, comprese le modifiche fatte tramite la shell o uno strumento MCP;
- è terminato: un risultato spostato in background, interrotto, scaduto o vuoto non è un successo;
- non ha opzioni che saltano i test, li filtrano fino a nessuno o ignorano i fallimenti;
- il suo output non contraddice il successo: nessun numero di fallimenti sopra 0, almeno un test eseguito e non saltato.

Un successo che è una parte dei controlli, o di meno test di un conteggio che riconosce nel messaggio, è `partly`. Tutto il resto è `not-verified`, e la ricevuta nomina il comando e dice perché non conta. Con le impostazioni predefinite non viene mostrato nulla: `verify.warnings` lo mostra, e `verify.refuse: "claims"` rifiuta di più.

Se il trascritto non è leggibile, l'hook non esprime parere e registra `gate_could_not_measure`.

Si disattiva con `"verifyOnStop": false` in `.emberdoor/config.json`.

## Validazione dei contratti

`PostToolUse` su `Write` ed `Edit`. Non bloccante per tipo di evento: restituisce
`additionalContext`, che il modello legge e su cui agisce.

Ispeziona solo i file `.json` sotto `.emberdoor/blackboard/`. Quattro messaggi, nell'ordine di
controllo:

| Situazione | Messaggio |
|---|---|
| JSON non analizzabile | `Emberdoor: <file> is not valid JSON, or not a plain file. Blackboard artifacts must be parseable JSON — rewrite it.` |
| Campo `schema` assente | `Emberdoor: this blackboard artifact has no \`schema\` field. Every artifact must declare its contract id (e.g. "finding.v1") and \`producedBy\`.` |
| Contratto sconosciuto | `Emberdoor: unknown contract "<id>". Available contracts: adr.v1, compliance-check.v1, …` |
| Validazione fallita | `Emberdoor: <file> violates <schema>. Fix it before continuing:` seguito da una riga `- ` per violazione |

Le violazioni vengono registrate come metrica `contract_violation`; un artefatto pulito registra
`contract_valid`. È questo il ciclo che permette a un agente di correggersi senza intervento umano.

## Iniezione di contesto

### `SessionStart`

Matcher `startup|resume|clear|compact|fork`. Non fa nulla se `.emberdoor/` non esiste. Altrimenti inietta, in
quest'ordine: l'avviso di compatibilità, quando una protezione accesa non è attiva o non è stata
misurata sulla tua versione di Claude Code; l'indice di memoria; l'elenco dei runbook con i loro trigger e l'istruzione di
seguirli anziché improvvisare; il branch git e l'ultimo commit; e
una riga finale che dice al modello di recuperare i fatti completi con `memory_search` invece di
leggere `.emberdoor/memory/facts/`.

Se il contesto assemblato supera `indexTokenBudget` (4000 token per impostazione predefinita) viene troncato a `indexTokenBudget * 4` caratteri (16000 per impostazione predefinita) con
`(truncated to protect the session token budget)` in coda.

### `UserPromptSubmit`

Salta i prompt più corti di 12 caratteri. Esegue una ricerca per parole chiave sui fatti (al massimo
5, punteggio minimo 3) e confronta i trigger dei runbook con il testo del prompt. Non inietta nulla
quando nessuno dei due corrisponde.

```
## Relevant project memory
- **fact-0004** (decision, high): Persistence layer uses Flyway, not Liquibase
  Chosen for the plain-SQL migration format the team already reads.
These are recorded project facts. If the request contradicts one, say so before acting.

## Runbook applies
- `deploy-production` — Deploy to production. Follow it; do not improvise an alternative path.
```

È basato su parole chiave e offline per scelta, perché il timeout di `UserPromptSubmit` è di 20
secondi e ogni prompt lo paga.

### `PreCompact`

Non blocca: istruisce. La compattazione riassume il trascritto, e tutto ciò che non è stato messo
per iscritto come fatto viene di fatto dimenticato.

```
Emberdoor compaction instruction (auto trigger; project memory holds 16 facts).
Preserve verbatim in the summary, because they cannot be recovered from the code afterwards:
every decision taken in this session and the reasoning behind it; every constraint or convention
agreed; every risk identified; every approach that was tried and rejected, with why it failed.
[...]
```

Qui conta il canale. `PreCompact` **non** è membro dell'unione `hookSpecificOutput`: un hook che
risponde con quella busta fallisce la validazione di schema del runtime, viene marcato
`outcome: "error"` e non consegna nulla — in silenzio, perché il JSON in sé è ben formato. Il
canale supportato è stdout in chiaro, che il runtime unisce alle istruzioni personalizzate passate
al sommarizzatore della compattazione. Perciò questo hook scrive prosa, e si rivolge al
sommarizzatore invece che all'agente.

## Hook di ambiente

Emberdoor non ne registra nessuno. L'evento `WorktreeCreate` esiste e Emberdoor lo lascia
deliberatamente stare: un hook lì annulla la creazione del worktree a ogni uscita non-zero, che è
un modo di fallire pesante per una comodità. Che cosa significhi in pratica per i worktree sta in
[Orchestrazione](/it/concepts/orchestration/).

### `SessionEnd`

Accoda una riga di metrica `session_end` con la ragione di chiusura e l'id di sessione. Gli hook
`SessionEnd` condividono un budget di 1,5 secondi fra tutti i plugin, quindi questo fa il minimo e
non tocca mai la rete.
Se una voce di `tokenBudgets` è superata aggiunge anche un campo `budgetWarnings` a quella riga e stampa una
riga su stderr; non blocca mai. Vedi [Contabilità dei token](/it/reference/token-accounting/).

### `PostModelSwitch`

Solo registrazione. Scrive un evento `model_switch` (`session`, `from`, `to`, origine del cambio) e non
stampa nulla. Non afferma nulla sulla cache del prompt.

---

### `ConfigChange`

Solo registrazione. Claude Code avvia questo evento quando un file di impostazioni cambia durante una sessione,
prima di caricare la modifica. L'hook scrive una riga `settings_change`, chiunque abbia fatto la modifica, e non la
blocca mai:

- `source`: `user_settings`, `project_settings`, `local_settings` o `policy_settings`;
- `holds`: che cosa dice ora il file. `all-hooks-off`, `managed-hooks-only` (le impostazioni gestite hanno
  `allowManagedHooksOnly`, quindi i gate girano solo se le impostazioni gestite accendono anche il plugin), `plugin-off` (un plugin di Emberdoor è a `false`),
  `nothing-off`, `no-file`, oppure `unread` quando non è stato possibile leggerlo;
- `pluginsOn` e `pluginsOff`: quanti plugin di Emberdoor il file accende e spegne.

L'evento non dice chi ha fatto la modifica né che cosa conteneva prima il file, quindi non lo dice nemmeno la riga.
Se la voce di un plugin è stata tolta, `pluginsOn` è più basso che nella riga precedente con la stessa origine. Non
c'è una riga per una modifica fatta senza sessioni aperte, per `--settings`, o per ciò che
[Claude Code applica senza questo evento](https://code.claude.com/docs/en/hooks), come una modifica fatta con
`/permissions` o `/model` nella stessa sessione. Il comportamento viene da quella pagina, letta il 2026-12-31; non è
stato misurato in una sessione reale.

## Cosa legge e scrive ogni script

I percorsi sono relativi alla radice del progetto. "Metrica" significa una riga aggiunta a
`.emberdoor/metrics/events.jsonl` (ignorato da git, ruotato in `events.1.jsonl` al limite di dimensione); la
scrittura di una metrica non fa mai fallire un hook.

**I nomi nel registro.** Un nome (strumento, agente, skill, sessione, ondata, workflow, modello) è salvato intero oppure come `other`:

| Campo | Salvato intero | Diventa `other` |
|---|---|---|
| strumento, agente, skill, plugin, sessione, id di chiamata, ondata, workflow | fino a 128 lettere, cifre, `.`, `_`, `:`, `-`; anche `@scope/nome` | un indirizzo e-mail, un percorso, una cartella di progetto codificata (`-Users-anna-prj`), un testo con spazi, e `team/reviewer`, che è identico nella forma a `Users/anna` |
| modello | gli stessi caratteri, `anthropic/claude-…`, `claude-…@<data>`, e `[1m]` alla fine | un indirizzo e-mail, un percorso, e `vendor/model` per qualsiasi altro fornitore |

`emberdoor usage` conserva un modello rifiutato come `other`, così i totali per modello tornano; ogni altro nome rifiutato
manca dall'evento di utilizzo. Un'espressione regolare non riconosce un indirizzo o una cartella già scritti con i
caratteri ammessi, come `anna.rossi` o `mcp__gmail_anna_example_com__send`: quelli vengono salvati. Un evento
`memory_search` salva la ricerca così come è stata scritta.

| Script | Legge | Scrive |
|---|---|---|
| `session-start.mjs` | `.emberdoor/memory/INDEX.md`, i runbook, il numero di candidati di correzione, `profiles/scales.json` (per la riga di override del modello), branch, stato e ultimo commit di `git` | `INDEX.md` solo se manca; contesto su stdout |
| `prompt-context.mjs` | il prompt (ignorato sotto i 12 caratteri), i fatti di memoria, i trigger dei runbook | candidati di correzione in `.emberdoor/scratch/corrections/candidates.jsonl` (la frase corrispondente, o solo il tipo di segreto che sembrava contenere, e gli id delle sessioni che l'hanno detta); un fatto, quando la stessa preferenza innocua è stata espressa in `learning.correctionSessions` sessioni, e un hash delle sue parole in `.emberdoor/memory/learned.jsonl`; `emberdoor/corrections.key` nella cartella di impostazioni di Claude Code (`CLAUDE_CONFIG_DIR`, o `~/.claude`), con un `.gitignore` accanto, creato quando una correzione viene catturata, `learning.correctionSessions` è attivo e la chiave manca o è rimasta tronca; contesto su stdout |
| `guard-bash.mjs` | il comando, `.emberdoor/config.json` e `overrides.json` di ogni `.emberdoor/` che governa | metriche `gate_blocked`, `gate_override_used` |
| `guard-write.mjs` | il testo scritto, il percorso di destinazione, `.emberdoor/config.json` e `overrides.json`, il registro di lettura della sessione | metriche `gate_blocked`, `gate_escalated`, `gate_override_used` |
| `connector-gate.mjs` | il nome dello strumento MCP (mai il suo input), `data/outward-tools.json`, `profiles/scales.json`, `.emberdoor/approvals.json` | metriche `gate_escalated`, `gate_blocked` |
| `validate-contract.mjs` | il `.json` scritto sotto `.emberdoor/blackboard/` | metriche `contract_valid`, `contract_violation` |
| `track-read.mjs` | il percorso nell'input dello strumento | `.emberdoor/scratch/<sessione>/read-ledger.txt`: uno sha256 del percorso normalizzato, nessun contenuto, nessun percorso |
| `lateral-inject.mjs` | `data/lateral-pilot.json`, la scheda del protocollo | contesto su stdout; nulla se `lateral.enabled` non è `true` |
| `subagent-firewall.mjs` | l'ultimo messaggio del subagente | metrica `subagent_return` (agente, token stimati) |
| `strike-check.mjs` | l'ultimo messaggio del subagente, `data/lateral-pilot.json` | metrica `strike_trace` |
| `stop-verify.mjs` | gli ultimi 64 KiB del trascritto, fino a 4 MiB dove serve; tutto quando il messaggio contiene una frase dell'elenco | metrica `gate_blocked` (`verify-before-claiming`) |
| `precompact-persist.mjs` | niente | testo semplice su stdout, passato al riassuntore della compattazione |
| `session-end.mjs` | gli eventi d'uso in `.emberdoor/metrics/`, `tokenBudgets` | metrica `session_end`, con `budgetWarnings` se un budget è superato; lo stesso avviso su stderr |
| `model-switch.mjs` | il payload di `PostModelSwitch` | metrica `model_switch` |
| `settings-change.mjs` | il payload di `ConfigChange` e il file di impostazioni che nomina | metrica `settings_change` |

Con `enforcement: "off"`, o prima di `emberdoor init`, gli hook bloccanti non esprimono alcun parere e non scrivono nulla.

## Override

I gate basati su regole leggono `.emberdoor/overrides.json`, creato da `emberdoor init`:

```json
{
  "_comment": "Each override must state why it exists and when it expires. Expired overrides stop applying.",
  "overrides": [
    { "gate": "git-push-force", "reason": "Rewriting a botched release tag on a private fork", "expires": "<YYYY-MM-DD>" }
  ]
}
```

- `gate` è l'id di regola preso dalle tabelle qui sopra, oppure `protected-path`.
- Un override con una data `expires` passata smette di applicarsi. Non serve rimuoverlo per renderlo
  inerte, ma `emberdoor doctor` lo segnalerà come residuo.
- L'uso di un override registra una metrica `gate_override_used` con la motivazione, così la traccia
  sopravvive alla sessione.
- Quando più cartelle `.emberdoor/` governano la cartella di lavoro (un progetto dentro un repository
  inizializzato), un override vale solo se è attivo in tutte.
- La scrittura di `overrides.json` chiede sempre conferma su Write ed Edit, ed è negata dalla shell
  da `emberdoor-config-write`.

Id di gate sovrascrivibili in `emberdoor-core`: le nove regole Bash, `git-discard-work`,
`git-commit-default-branch`, `protected-path`,
`read-before-write` e `runtime-unsupported`.

Non sovrascrivibili per singola regola: il rilevamento di credenziali (correggi il valore), il
firewall di contesto (alza `handoffSummaryTokenBudget`) e `verify-before-claiming` (imposta
`verifyOnStop: false`).

## Disattivare del tutto i gate

| Obiettivo | Modifica |
|---|---|
| Gate Bash più morbidi — chiedere invece di negare | `"enforcement": "warn"` |
| Nessuna guardia | `"enforcement": "off"` |
| Mantenere i gate, togliere la scansione dei segreti | `"secretScan": false` |
| Mantenere i gate, togliere il controllo di completamento | `"verifyOnStop": false` |
| Percorsi protetti diversi | sostituisci `protectedPaths` |
| Ritorni dei subagent più grandi | alza `handoffSummaryTokenBudget` |

`enforcement: off` disattiva ogni gate. `warn` addolcisce solo le regole Bash, e
solo per le chiamate allo strumento Bash (un comando iniettato da una skill non può chiedere
conferma, quindi resta negato): non
spegne il controllo di completamento né il context firewall, perché quelli hanno impostazioni
proprie e un livello che si chiama "warn" non deve disattivare in silenzio un gate il cui flag dice
che è attivo. Iniezione di contesto, validazione dei contratti e
metriche non sono influenzate da `enforcement` e girano sempre.
